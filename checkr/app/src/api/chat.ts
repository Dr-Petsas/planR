// Chatzeile, "In Brief einfügen" und "Kontern" für die Oberfläche.
// Dieselben Regeln wie im Entwurf: Belege nur aus der Datenbank, Fundstellen setzt der Code, das Modell
// schreibt keine Paragraphen/Aktenzeichen selbst, Zahlen ohne Deckung werden markiert.
// Ohne Live-Modell (Testmodell) antwortet der Chat mit den Treffern der Wissenssuche im Wortlaut der
// Datenbank, und "Einfügen" übernimmt die Auswahl unverändert (keine Sprachglättung).
import type { Kontext } from '../erkennen/kontext.ts'
import { freihandZitat, zahlenAus } from '../entwurf/pruefen.ts'
import { jsonAus } from '../erkennen/schema.ts'
import type { Modell, Nachricht } from '../modell/adapter.ts'
import { fallPruefen } from '../pipeline.ts'
import type { Eintrag, FallEingabe, FertigerAbsatz } from '../typen.ts'
import { passt, zitierbar, type Wissen } from '../wissen/laden.ts'
import { planrSuchen, planrWissenLaden, type PlanrEintrag } from '../wissen/planr.ts'
import { suchen } from '../wissen/suche.ts'
import { istAussenZitat, zitatMitHinweis } from '../wissen/zitat.ts'

export interface Quelle {
  id: string
  titel: string
  kurz: string
  zitat: string | null
  url: string
  sicherheit: string
}

export interface ChatAntwort {
  absaetze: FertigerAbsatz[]
  quellen: Quelle[]
  modell: string
  live: boolean
  hinweis: string | null
}

const leererKontext = (): Kontext => ({ kostentraeger: null, land: null, einwaende: [], belege: [], gezeigt: new Set(), suche: 'wort' })
const kurz = (s: unknown, n: number) => String(s ?? '').split(/\s+/).join(' ').slice(0, n)

export function planrQuelle(e: PlanrEintrag): Quelle {
  return { id: e.id, titel: `PlanR: ${e.titel}`, kurz: kurz(e.text, 600), zitat: null, url: '', sicherheit: 'planr' }
}

export function quelleAus(e: Eintrag): Quelle {
  return {
    id: e.id,
    titel: String(e.titel),
    kurz: String(e.kurz ?? ''),
    zitat: istAussenZitat(e) ? zitatMitHinweis(e) : null,
    url: String(e.quelle_url ?? ''),
    sicherheit: String(e.sicherheit),
  }
}

/** Zitate eines Absatzes nur aus den Datenbank-Einträgen der ids. */
function zitateFuer(ids: string[], w: Wissen): string[] {
  const z: string[] = []
  for (const id of ids) {
    const e = w.nachId.get(id)
    if (e && istAussenZitat(e)) z.push(zitatMitHinweis(e))
  }
  return [...new Set(z)]
}

/** Zahlen, die weder in der Grundlage noch in der Eingabe stehen. */
function fremdeZahlen(text: string, erlaubt: Set<number>): number[] {
  return zahlenAus(text).filter((n) => !erlaubt.has(Math.round(n * 100) / 100))
}

function zahlenAusTexten(texte: string[]): Set<number> {
  const s = new Set<number>()
  for (const t of texte) for (const n of zahlenAus(t)) s.add(Math.round(n * 100) / 100)
  for (let n = 0; n <= 10; n++) s.add(n)
  return s
}

export async function chatAntworten(
  frage: string,
  fall: Partial<FallEingabe> | null,
  modell: Modell | null,
  w: Wissen,
  verlauf: { rolle: 'ich' | 'replyr'; text: string }[] = [],
): Promise<ChatAntwort> {
  const kt = fall?.kostentraeger ?? null
  const land = fall?.land ?? null
  const { treffer } = await suchen({ texte: [frage], k: 12, filter: { kostentraeger: kt, land } }, w)
  const quellenE = treffer.map((t) => t.eintrag).filter((e) => zitierbar(e) && passt(e, kt, land, w)).slice(0, 6)
  // Zweiter Bestand: PlanR-Abrechnungswissen (Gebührenziffern, Bestimmungen, KZBV-Hinweise)
  const planrE = planrSuchen(frage, planrWissenLaden(), 4)
  const quellen = [...quellenE.map(quelleAus), ...planrE.map(planrQuelle)]
  const ids = new Set([...quellenE.map((e) => e.id), ...planrE.map((e) => e.id)])
  const textVonId = (id: string) => {
    const e = w.nachId.get(id)
    if (e) return `${String(e.text ?? '')} ${String(e.titel ?? '')}`
    const p = planrE.find((x) => x.id === id)
    return p ? `${p.text} ${p.titel}` : ''
  }

  if (!modell?.live) {
    return {
      absaetze: [
        ...quellenE.slice(0, 3).map((e) => ({ text: kurz(e.kurz || e.text, 900), beleg_ids: [e.id], zitate: zitateFuer([e.id], w), hinweise: [] })),
        ...planrE.slice(0, 2).map((e) => ({ text: kurz(`${e.titel}: ${e.text}`, 900), beleg_ids: [e.id], zitate: [], hinweise: [] })),
      ],
      quellen,
      modell: modell?.name ?? 'kein Modell',
      live: false,
      hinweis: quellenE.length || planrE.length
        ? 'Testmodell: Treffer aus der Wissensdatenbank im Wortlaut. Eine ausformulierte Antwort schreibt erst das Sprachmodell (Qwen).'
        : 'In der Wissensdatenbank nichts Passendes gefunden.',
    }
  }

  const system = `Du bist ReplyR, Assistent einer Zahnarztpraxis. Beantworte die Frage kurz und sachlich auf Deutsch,
NUR mit dem Wissen aus QUELLEN. Antworte als JSON {"absaetze":[{"text":"...","beleg_ids":["..."]}]}.
Regeln: jeder Absatz nennt mindestens eine id aus QUELLEN; Paragraphen, Aktenzeichen oder Beschlussnummern nur, wenn sie wörtlich
in der genannten Quelle stehen (sonst wird der Absatz gestrichen; die Fundstellen setzt das Programm ohnehin dazu); keine Zahlen, die nicht in QUELLEN oder im SCHREIBEN stehen.
Weißt du es aus den Quellen nicht, sag das in einem Absatz mit beleg_ids [] .`
  const nutzer = [
    fall?.schreiben ? `SCHREIBEN (gekürzt):\n${kurz(fall.schreiben, 4000)}\n` : '',
    `QUELLEN:\n${JSON.stringify([
      ...quellenE.map((e) => ({ id: e.id, titel: kurz(e.titel, 160), text: kurz(e.text, 1400) })),
      ...planrE.map((e) => ({ id: e.id, titel: kurz(`${e.titel} (${e.quelle})`, 200), text: kurz(e.text, 1400) })),
    ])}`,
    verlauf.length ? `BISHER:\n${verlauf.slice(-4).map((v) => `${v.rolle}: ${kurz(v.text, 400)}`).join('\n')}` : '',
    `FRAGE: ${frage}`,
  ].filter(Boolean).join('\n\n')
  const nachrichten: Nachricht[] = [{ role: 'system', content: system }, { role: 'user', content: nutzer }]
  const roh = await modell.antworten({ nachrichten, meta: { fall: { schreiben: fall?.schreiben ?? '' }, kontext: leererKontext() } })
  const erlaubt = zahlenAusTexten([...quellenE.map((e) => String(e.text)), ...planrE.map((e) => `${e.titel} ${e.text}`), fall?.schreiben ?? '', frage])
  const absaetze: FertigerAbsatz[] = []
  let gestrichen = 0
  try {
    const d = jsonAus(roh) as { absaetze?: { text?: unknown; beleg_ids?: unknown }[] }
    for (const a of d.absaetze ?? []) {
      let text = typeof a.text === 'string' ? a.text.trim() : ''
      if (!text) continue
      const bel = (Array.isArray(a.beleg_ids) ? a.beleg_ids : []).filter((x): x is string => typeof x === 'string' && ids.has(x))
      // Recherche im Chat: eine Fundstelle im Text bleibt nur, wenn der Absatz Belege nennt und jede Zahl darin
      // (Paragraph, Absatz, Datum, Aktenzeichen) im Wortlaut genau dieser Belege steht. Sonst gestrichen.
      if (freihandZitat(text)) {
        const belegt = bel.length > 0 && fremdeZahlen(text, zahlenAusTexten(bel.map(textVonId))).length === 0
        if (!belegt) { gestrichen++; continue }
      }
      const hinweise: string[] = []
      if (!bel.length) hinweise.push('ohne Beleg aus der Datenbank')
      const fremd = fremdeZahlen(text, erlaubt)
      if (fremd.length) { text += ' [Zahl prüfen]'; hinweise.push(`Zahl prüfen: ${fremd.join(', ')}`) }
      absaetze.push({ text, beleg_ids: bel, zitate: zitateFuer(bel, w), hinweise })
    }
  } catch {
    return { absaetze: [], quellen, modell: modell.name, live: true, hinweis: 'Die Antwort des Modells war nicht lesbar. Bitte noch einmal fragen.' }
  }
  return { absaetze, quellen, modell: modell.name, live: true, hinweis: gestrichen ? `${gestrichen} Absatz/Absätze mit selbst geschriebener Fundstelle gestrichen.` : null }
}

export interface EinfuegenErgebnis {
  absatz: FertigerAbsatz
  geglaettet: boolean
  hinweis: string | null
}

/** Auswahl aus einer Chat-Antwort als Absatz für den Brief. Belege nur aus der Quelle der Auswahl. */
export async function einfuegen(
  auswahl: string,
  belegIds: string[],
  umfeld: { davor?: string; danach?: string; empfaenger?: string },
  modell: Modell | null,
  w: Wissen,
): Promise<EinfuegenErgebnis> {
  const roh = kurz(auswahl, 3000).trim()
  if (!roh) throw Object.assign(new Error('Keine Auswahl.'), { status: 400 })
  const ids = [...new Set(belegIds.filter((id) => zitierbar(w.nachId.get(id)) || Boolean(planrWissenLaden()?.nachId.has(id))))]
  const basis: FertigerAbsatz = { text: roh, beleg_ids: ids, zitate: zitateFuer(ids, w), hinweise: ids.length ? [] : ['ohne Beleg aus der Datenbank'] }
  if (!modell?.live) return { absatz: basis, geglaettet: false, hinweis: 'Unverändert eingefügt. Die Sprachglättung übernimmt das Sprachmodell (Qwen), sobald es freigegeben ist.' }

  const system = `Du überarbeitest EINEN Absatz für einen Brief einer Zahnarztpraxis (${umfeld.empfaenger === 'patient' ? 'an den Patienten, einfache Sprache' : 'an einen Kostenträger, sachlich'}).
Forme den AUSZUG zu einem gut lesbaren Absatz in ordentlichem Deutsch, der an den Text DAVOR anschließt.
Inhalt nicht verändern, nichts hinzufügen. Keine Paragraphen, Aktenzeichen, Beschlussnummern oder Zahlen, die nicht im AUSZUG stehen.
Antworte als JSON {"text":"..."}.`
  const nutzer = `DAVOR:\n${kurz(umfeld.davor, 1200)}\n\nAUSZUG:\n${roh}\n\nDANACH:\n${kurz(umfeld.danach, 600)}`
  try {
    const antwort = await modell.antworten({ nachrichten: [{ role: 'system', content: system }, { role: 'user', content: nutzer }], meta: { fall: { schreiben: '' }, kontext: leererKontext() } })
    const d = jsonAus(antwort) as { text?: unknown }
    const text = typeof d.text === 'string' ? d.text.trim() : ''
    const frei = freihandZitat(text) && !freihandZitat(roh)
    const fremd = fremdeZahlen(text, zahlenAusTexten([roh]))
    if (!text || frei || fremd.length) return { absatz: basis, geglaettet: false, hinweis: 'Die geglättete Fassung hätte Neues hinzugefügt; eingefügt wurde der Auszug unverändert.' }
    return { absatz: { ...basis, text }, geglaettet: true, hinweis: null }
  } catch {
    return { absatz: basis, geglaettet: false, hinweis: 'Sprachmodell nicht erreichbar; Auszug unverändert eingefügt.' }
  }
}

/**
 * Markierten Text im Brief nach Anweisung neu schreiben (ersetzt die Stelle im Brief).
 * Schutz wie beim Einfügen: keine neuen Paragraphen/Aktenzeichen, keine Zahlen, die nicht im Absatz oder in der Anweisung stehen.
 */
export async function umschreiben(
  auswahl: string,
  absatz: string,
  anweisung: string,
  opt: { ton?: number; empfaenger?: string },
  modell: Modell | null,
): Promise<{ text: string | null; hinweis: string | null }> {
  const roh = kurz(auswahl, 3000).trim()
  if (!roh) throw Object.assign(new Error('Keine Auswahl.'), { status: 400 })
  if (!modell?.live) return { text: null, hinweis: 'Neu schreiben braucht das Sprachmodell (Qwen); im Testmodell nicht verfügbar.' }
  const ton = opt.ton && opt.ton >= 1 && opt.ton <= 5 ? opt.ton : 3
  const TON = ['', 'sehr verbindlich und höflich', 'freundlich', 'sachlich', 'bestimmt und deutlich', 'sehr bestimmt und nachdrücklich (ohne Drohungen)']
  const system = `Du überarbeitest eine markierte Stelle in einem Brief einer Zahnarztpraxis ${opt.empfaenger === 'patient' ? 'an einen Patienten (einfache Sprache)' : 'an einen Kostenträger'}.
Schreibe NUR den Ersatz für die AUSWAHL, so dass er nahtlos in den ABSATZ passt (gleiche Grammatik am Anfang und Ende), nach der ANWEISUNG.
Tonlage: ${TON[ton]}. Inhaltlich nichts erfinden. Keine Paragraphen, Aktenzeichen, Urteile, Beschlussnummern oder Zahlen, die nicht im ABSATZ oder in der ANWEISUNG stehen.
Antworte als JSON {"text":"..."}.`
  const nutzer = `ABSATZ:\n${kurz(absatz, 4000)}\n\nAUSWAHL:\n${roh}\n\nANWEISUNG:\n${kurz(anweisung, 600)}`
  try {
    const antwort = await modell.antworten({ nachrichten: [{ role: 'system', content: system }, { role: 'user', content: nutzer }], meta: { fall: { schreiben: '' }, kontext: leererKontext() } })
    const d = jsonAus(antwort) as { text?: unknown }
    const text = typeof d.text === 'string' ? d.text.trim() : ''
    if (!text) return { text: null, hinweis: 'Das Modell hat keine neue Fassung geliefert.' }
    if (freihandZitat(text) && !freihandZitat(`${absatz} ${anweisung}`)) return { text: null, hinweis: 'Die neue Fassung enthielt eine selbst geschriebene Fundstelle; der Text bleibt unverändert.' }
    const fremd = fremdeZahlen(text, zahlenAusTexten([absatz, anweisung]))
    if (fremd.length) return { text: null, hinweis: `Die neue Fassung enthielt neue Zahlen (${fremd.join(', ')}); der Text bleibt unverändert.` }
    return { text, hinweis: null }
  } catch (e) {
    const status = (e as { status?: number }).status
    if (status === 503) throw e
    return { text: null, hinweis: 'Sprachmodell nicht erreichbar; der Text bleibt unverändert.' }
  }
}

/**
 * Ganzen Brief in eine andere Tonlage bringen (Regler über der KI-Zeile). Ein Aufruf für alle Absätze.
 * Je Absatz derselbe Schutz wie beim Umschreiben; fällt ein Absatz durch, bleibt er unverändert (null).
 */
export async function tonAnpassen(
  absaetze: string[],
  ton: number,
  empfaenger: string,
  modell: Modell | null,
): Promise<{ absaetze: (string | null)[]; hinweis: string | null }> {
  const liste = absaetze.slice(0, 30).map((t) => kurz(t, 3000))
  if (!modell?.live) return { absaetze: liste.map(() => null), hinweis: 'Umformulieren braucht das Sprachmodell (Qwen); im Testmodell nicht verfügbar.' }
  const t = ton >= 1 && ton <= 5 ? Math.round(ton) : 3
  const TON = ['', 'sehr verbindlich: Dank, Verständnis, Bitte um erneute Prüfung, Konjunktiv, keine Wörter wie „unberechtigt“',
    'freundlich: kooperativ, Einwände weich formuliert', 'sachlich: neutral und klar, ohne Wertung',
    'bestimmt: Indikativ, klare Wertung („Die Kürzung ist unberechtigt.“), Erstattung einfordern',
    'sehr bestimmt: kurze harte Sätze, Fehler des Kostenträgers direkt benennen, vollständige Erstattung verlangen, keine Drohungen']
  const system = `Du formulierst die Absätze eines Briefes einer Zahnarztpraxis ${empfaenger === 'patient' ? 'an einen Patienten (einfache Sprache, immer freundlich)' : 'an einen Kostenträger'} in eine andere Tonlage um.
Tonlage: ${TON[t]}.
Inhalt, Argumente, Gebührennummern, Beträge und Fundstellen bleiben gleich. Nichts hinzufügen, nichts weglassen. Keine neuen Paragraphen, Aktenzeichen oder Zahlen.
Antworte als JSON {"absaetze":["...", ...]} mit genau so vielen Einträgen wie ABSÄTZE, in derselben Reihenfolge.`
  const nutzer = `ABSÄTZE:\n${JSON.stringify(liste)}`
  try {
    const antwort = await modell.antworten({ nachrichten: [{ role: 'system', content: system }, { role: 'user', content: nutzer }], meta: { fall: { schreiben: '' }, kontext: leererKontext() } })
    const d = jsonAus(antwort) as { absaetze?: unknown }
    const neu = Array.isArray(d.absaetze) ? d.absaetze : []
    let verworfen = 0
    const aus = liste.map((alt, i) => {
      const n = typeof neu[i] === 'string' ? (neu[i] as string).trim() : ''
      if (!n) { verworfen++; return null }
      if (freihandZitat(n) && !freihandZitat(alt)) { verworfen++; return null }
      if (fremdeZahlen(n, zahlenAusTexten([alt])).length) { verworfen++; return null }
      return n
    })
    return { absaetze: aus, hinweis: verworfen ? `${verworfen} Absatz/Absätze unverändert gelassen (neue Fundstelle oder Zahl).` : null }
  } catch (e) {
    if ((e as { status?: number }).status === 503) throw e
    return { absaetze: liste.map(() => null), hinweis: 'Sprachmodell nicht erreichbar; der Brief bleibt unverändert.' }
  }
}

/** Eigene Markierung "kontern": dieselbe Prüfkette wie der ganze Fall, beschränkt auf die Stelle. */
export async function kontern(fall: FallEingabe, stelle: string, modell: Modell, w: Wissen) {
  const s = kurz(stelle, 4000).trim()
  if (s.length < 10) throw Object.assign(new Error('Markierte Stelle ist zu kurz.'), { status: 400 })
  const eingabe: FallEingabe = modell.live
    ? { ...fall, praxis_kontext: [fall.praxis_kontext, `Die Praxis möchte NUR diese Stelle des Schreibens beantwortet haben: «${s}»`].filter(Boolean).join('\n') }
    : { ...fall, schreiben: s }
  const lauf = await fallPruefen(eingabe, modell, { w })
  const e = lauf.ergebnis
  return {
    beanstandung: e.beanstandungen[0] ?? null,
    absaetze: e.stellungnahme_praxis?.absaetze ?? [],
    rueckfrage: e.rueckfrage,
    markierungen: e.markierungen,
  }
}
