// Zweiter Schritt: Konter je Beanstandung ausführlich ausarbeiten (ein Aufruf je Beanstandung, nacheinander).
// Der erste Aufruf erkennt und ordnet ein; hier schreibt das Modell für genau eine Beanstandung 2–4 Absätze wie ein
// erfahrener Abrechnungsexperte. Dieselben Schutzregeln: nur ids aus BELEGE, Fundstellen setzt das Programm,
// die Prüfschicht (entwurf/pruefen.ts) läuft danach über alle Absätze wie bisher.
import type { Modell } from '../modell/adapter.ts'
import { positionenVon } from '../einlesen/fall.ts'
import { saetzeTeilen } from '../entwurf/pruefen.ts'
import type { FallEingabe, Markierung, ModellAbsatz, ModellAntwort, Position } from '../typen.ts'
import { einwandBelege } from '../wissen/laden.ts'
import type { Kontext } from './kontext.ts'
import { belegeFuerPrompt, hintergrund, TONLAGE } from './prompt.ts'
import { jsonAus } from './schema.ts'
import { urteilPruefen } from './urteil.ts'

/** Interne Datenbank-ids (E-…, R-…, GE-… usw.) gehören nie in den Brieftext. */
const INTERNE_ID = /\b(?:E|R|B|GE|GA|T|P|K|U|BH|F|GZ|PLANR|MG)-[A-Z0-9ÄÖÜ][A-Za-z0-9ÄÖÜ_-]*|\[[A-ZÄÖÜ]{1,6}-[^\]]*\]/

/**
 * Berufung auf Gerichte, Beratungsforum, Kammern, KZBV oder Kommentare: nur, wenn ein Beleg des Absatzes diese Stelle wirklich
 * nennt (z. B. „OLG Köln“ steht im Belegtext) bzw. – bei allgemeinen Wörtern wie „Rechtsprechung“ – ein Beleg dieser Art dabei ist.
 */
export function autoritaetOhneBeleg(s: string, belegTexte: string[], arten: Set<string | undefined>): boolean {
  const alle = belegTexte.join(' \n ')
  const genannt = s.match(/\b(?:BGH|BVerwG|BSG|BFH|OLG|OVG|VGH|LSG|LG|VG)\b(?:\s+[A-ZÄÖÜ][a-zäöüß]+)?|Bundes(?:gerichtshof|sozialgericht|verwaltungsgericht)|BZÄK|KZBV|KZV|Bundeszahnärztekammer|Zahnärztekammer \w+|Beschluss(?:\s+Nr\.)?\s*\d+/g) ?? []
  if (genannt.some((g) => !alle.includes(g.trim()))) return true
  if (/gericht|Rechtsprechung|Urteil/i.test(s) && !arten.has('urteil')) return true
  if (/Beratungsforum/.test(s) && !arten.has('beschluss_beratungsforum')) return true
  if (/Kommentar|Fachpresse|Fachliteratur|Richtlinien der (KZBV|BZÄK)/.test(s) && !arten.has('kommentar')) return true
  return false
}

/** Forderungssätze mit Betrag („Wir erwarten die Erstattung von 41,92 €“): das Ergebnis am Ende nennt den Betrag einmal. */
const FORDERUNG_MIT_BETRAG = /\b(erwarten|fordern|bitten)\b[^.]*\d+,\d{2}\s*€|\b(Erstattung|Anerkennung)\b[^.]*\d+,\d{2}\s*€[^.]*\.?\s*$/

/** Gutachten der Kasse: keine „Erstattung“/„Kürzung“ – dort geht es um Genehmigung bzw. Einspruch. */
const ERSTATTUNG = /Erstattung|gekürzt|Kürzung/

/** Rechnungs- bzw. Planzeile zur Nummer der Beanstandung (Nummer ohne Leerzeichen und Groß/klein verglichen). */
function positionVon(fall: FallEingabe, nr: string | null): Position | null {
  if (!nr) return null
  const n = nr.replace(/\s+/g, '').toLowerCase()
  return positionenVon(fall).find((p) => p.nr.replace(/\s+/g, '').toLowerCase() === n) ?? null
}

/** Ids des Gebührenverzeichnis-Eintrags zur Nummer (z. B. GZ-GOZ-0090). */
function gebuehrIds(nr: string | null): string[] {
  const m = String(nr ?? '').match(/^(GOZ|GOÄ|GOAE)\s*(\d{3,4}[a-z]?)$/i)
  return m ? [`GZ-${m[1].toUpperCase() === 'GOZ' ? 'GOZ' : 'GOAE'}-${m[2]}`] : []
}

/** Zahnnummern (FDI 11–48, 51–85), die im Text als „Zahn NN“ bzw. „Zähne NN“ genannt sind. */
function zaehneIn(s: string): Set<string> {
  const aus = new Set<string>()
  // Beträge (51,74 €) und Faktoren (2,3) vorher entfernen, sonst werden sie als Zahnliste gelesen
  const t = s.replace(/\d+,\d+\s*(?:€|Euro|EUR)?/g, ' ')
  for (const m of t.matchAll(/\bZ(?:a|ä)hn(?:e|en)?\s+((?:\d{2}(?:\s*(?:,|und|bis|–|-)\s*)?)+)/gi)) {
    for (const z of m[1].match(/\d{2}/g) ?? []) aus.add(z)
  }
  for (const m of s.matchAll(/"zahn":\s*(\d{2})/g)) aus.add(m[1])
  return aus
}

/** „innerhalb von 14 Tagen“, „bis zum …“: Fristen, die nicht im Schreiben stehen. */
function erfundeneFrist(s: string, schreiben: string): boolean {
  const m = s.match(/innerhalb\s+(?:von\s+)?(\d+)\s+(Tagen|Wochen)|binnen\s+(\d+)/i)
  return Boolean(m && !schreiben.includes(m[0]))
}

function saetzeOhne(text: string, weg: (s: string) => boolean): string {
  return saetzeTeilen(text).filter((s) => !weg(s)).join('').trim()
}

function ueberschrift(i: number, b: ModellAntwort['beanstandungen'][number], p: Position | null): string {
  const euro = (n: number | null | undefined) => (typeof n === 'number' ? `${n.toFixed(2).replace('.', ',')} €` : '')
  // Gutachten haben oft keine Gebührennummer (nr nur eine Zahl): dann das Stichwort als Überschrift
  const nr = b.nr && /[A-Za-zÄÖÜ]/.test(b.nr) ? b.nr : ''
  const teile = [nr || b.grund_stichwort, p?.anzahl && p.anzahl > 1 ? `${p.anzahl}×` : '', p?.zahn ? `Zahn ${p.zahn}` : '', euro(p?.betrag ?? b.betrag)].filter(Boolean)
  return `${i + 1}. ${teile.join(', ') || b.grund_stichwort}:`
}

/** Zwei Absätze sagen dasselbe, wenn sie zu mehr als 45 % dieselben Wörter (ab 4 Buchstaben) haben. */
function aehnlich(a: string, b: string): boolean {
  const w = (s: string) => new Set(s.toLowerCase().split(/[^a-zäöüß0-9]+/).filter((x) => x.length >= 4))
  const x = w(a), y = w(b)
  if (!x.size || !y.size) return false
  let gleich = 0
  for (const t of x) if (y.has(t)) gleich++
  return gleich / Math.min(x.size, y.size) > 0.45
}

const kurz = (s: unknown, n: number) => String(s ?? '').replace(/\s+/g, ' ').slice(0, n)

export const AUSARBEITUNG_SCHEMA = {
  type: 'object',
  required: ['urteil', 'absaetze', 'vorschlaege'],
  properties: {
    urteil: { type: 'string', enum: ['ja', 'nein', 'teilweise'] },
    absaetze: {
      type: 'array', minItems: 1, maxItems: 2,
      items: { type: 'object', required: ['text', 'beleg_ids'], properties: { text: { type: 'string' }, beleg_ids: { type: 'array', items: { type: 'string' } } } },
    },
    vorschlaege: { type: 'array', maxItems: 2, items: { type: 'string' } },
  },
}

const SYSTEM = `Du bist ein erfahrener Abrechnungsexperte einer Zahnarztpraxis und schreibst für EINE Beanstandung eines
Kostenträgers bzw. Gutachters den Abschnitt der fachlichen Stellungnahme der Praxis. Antworte NUR als JSON nach SCHEMA.

ERST URTEILEN, DANN SCHREIBEN. urteil: Hat der Kostenträger bzw. Gutachter in DIESEM Punkt nach den Fakten recht?
- "nein" nur, wenn FAKTEN aus SCHREIBEN, RECHNUNG/PLAN oder PRAXIS_KONTEXT den Einwand widerlegen.
- "ja", wenn die Fakten ihn stützen. Insbesondere: Steht im Kontext, dass etwas aus ästhetischen Gründen, auf Wunsch oder ohne
  medizinische Notwendigkeit gemacht wird, oder fehlt eine Indikation, die die Vorschrift verlangt, hat er recht.
- "teilweise", wenn beides zutrifft.
- Prüfe vor dem Urteil jede Voraussetzung des Einwands gegen die konkreten Fakten: Angaben in PRAXIS_KONTEXT und Begründungstexte
  auf der Rechnung gehen allgemeinen Datenbankeinträgen vor (z. B. andere Region bzw. getrenntes Operationsgebiet, andere Sitzung,
  Vereinbarung vorhanden, Begründung vorhanden, Messwerte vorhanden). Ein Beschluss oder Kommentar gilt nur, wenn seine
  Voraussetzungen im Fall wirklich vorliegen.
Bei "ja" schreibst du EINEN kurzen Absatz: Einwand ist berechtigt, die Praxis übernimmt das (z. B. Plan anpassen) bzw. was
Patient oder Praxis trotzdem tun können. Kein Widerspruch, keine Forderung.
Bei "nein"/"teilweise" schreibst du 2 Absätze (je 3 bis 5 Sätze):
1) Sachverhalt und Fakten: was berechnet bzw. geplant wurde (genau die Position dieser Beanstandung) und welche Fakten aus dem
   Kontext den Einwand widerlegen – jeden passenden Fakt ausdrücklich (Region, Messwerte, Befunde, Fotos, Karteivermerke,
   Vereinbarungen, Begründung auf der Rechnung).
2) Regel und Folge: was die Vorschrift sagt (Inhalt aus BELEGE und HINTERGRUND in eigenen Worten), warum die Begründung des
   Kostenträgers bzw. Gutachters deshalb nicht trägt, und EIN Satz, was die Praxis erwartet. Verweist der Kontext auf
   Unterlagen (Befund, Röntgen, Foto, Messprotokoll, Planung), biete an, sie vorzulegen.
Bei Gutachten der Kasse (Heil- und Kostenplan, PAR, Mängel) geht es um Genehmigung bzw. Einspruch, NICHT um „Erstattung eines
gekürzten Betrags“.

SPRACHE: wie ein erfahrener Praxisinhaber an einen Sachbearbeiter. Klare, kurze Sätze, aktiv, konkret. Keine Floskeln
(„offensichtlich“, „fachlich unhaltbar“, „rechtlich nicht haltbar“, „wir fordern Sie hiermit auf“), keine Wiederholungen,
keine internen Kürzel oder ids im Text. Nenne Vorschriften mit Namen (z. B. „die Abrechnungsbestimmung zu GOZ 0090 und 0100“).

BEISPIEL FÜR TON UND AUFBAU (anderer Fall, Inhalt NICHT übernehmen):
„Richtig ist: Nach § 4 Abs. 3 GOZ sind Praxiskosten mit den Gebühren abgegolten – aber nur, soweit nicht im Gebührenverzeichnis
etwas anderes bestimmt ist. Für die Anästhesie ist genau das bestimmt: Nach den Abrechnungsbestimmungen zu den Nummern 0090 und
0100 sind die Kosten der verwendeten Anästhetika gesondert berechnungsfähig. Berechnet wurden zwei Infiltrationsanästhesien nach
GOZ 0090 an Zahn 24 und die dabei verbrauchten zwei Zylinderampullen. Das ist eine ausdrücklich zugelassene Auslage und kein
allgemeiner Praxisbedarf. Wir erwarten die Anerkennung der Anästhetika.“

STRENGE REGELN: Jeder Absatz nennt mindestens eine id aus BELEGE in beleg_ids. Keine Aktenzeichen, Gerichte, Urteile,
Beschlussnummern, Kammern, KZBV/KZV oder „Rechtsprechung“ im Text, außer die zugehörige id steht in beleg_ids und
nennt genau diese Stelle. Keine Euro-Beträge in den Forderungssätzen: das Programm fasst die Beträge am Ende zusammen. Paragraphen nur, wenn sie
wörtlich so in BELEGE oder im SCHREIBEN stehen. Keine Zahlen, die nicht im Schreiben, in der Rechnung bzw. im Plan oder in der
Kartei stehen; nenne den gekürzten Betrag nur, wenn er im Schreiben steht. Keine Fristen.
NICHTS ERFINDEN: Behaupte keine Befunde, Diagnosen, Röntgenbilder, Dokumentationen, Vereinbarungen oder Unterlagen, die nicht
in SCHREIBEN, RECHNUNG, PLAN oder PRAXIS_KONTEXT stehen. Fehlt so ein Beleg, formuliere bedingt („Sofern … dokumentiert ist, …“)
und schlage das fehlende Stück in vorschlaege vor. Keine Patientennamen. Schreibe nur zu DIESER Beanstandung.
vorschlaege: höchstens 2 Einträge "art|text" mit art = argument, kartei, bild, plan oder dokument: was die Praxis noch
beilegen oder ausführen könnte, um diesen Punkt zu stärken (z. B. "bild|Röntgenbild Zahn 14 beilegen: zeigt die Insuffizienz").`
export async function konterAusarbeiten(
  fall: FallEingabe,
  k: Kontext,
  antwort: ModellAntwort,
  modell: Modell,
): Promise<{ absaetze: ModellAbsatz[]; vorschlaege: string[]; urteile: Record<number, string>; markierungen: Markierung[] }> {
  const ton = fall.ton ?? 3
  const belege = belegeFuerPrompt(k)
  const hg = hintergrund(fall)
  const absaetze: ModellAbsatz[] = []
  const artVon = new Map(k.belege.map((e) => [e.id, String(e.art)]))
  const textVon = new Map(k.belege.map((e) => [e.id, JSON.stringify(e)]))
  const gutachten = antwort.felder.absender_art === 'gutachter_kasse' || antwort.felder.absender_art === 'maengelgutachter'
  const vorschlaege: string[] = []
  const urteile: Record<number, string> = {}
  const markierungen: Markierung[] = []
  for (let i = 0; i < antwort.beanstandungen.length && i < 8; i++) {
    const b = antwort.beanstandungen[i]
    const einwaende = k.einwaende.filter(({ eintrag }) => b.einwand_ids.includes(eintrag.id)).map(({ eintrag }) => eintrag)
    const kandidaten = einwaende.map((e) => ({ id: e.id, titel: e.titel, kurz: kurz(e.kurz, 500), wann_berechtigt: kurz(e.wann_berechtigt, 900) }))
    // Nur die Position dieser Beanstandung (verhindert, dass Zähne/Nummern anderer Positionen hineingeraten)
    const position = positionVon(fall, b.nr)
    // Fundstellen nur zum Thema dieser Beanstandung: Belege ihrer Einwände und der Gebührennummer
    const thema = new Set<string>([...b.einwand_ids, ...einwaende.flatMap(einwandBelege), ...gebuehrIds(b.nr)])
    const belegeHier = belege.filter((x) => thema.has(x.id))
    const user = [
      `TONLAGE: Stufe ${ton} von 5 – ${TONLAGE[ton] ?? TONLAGE[3]}.`,
      '',
      `SCHREIBEN:\n${kurz(fall.schreiben, 6000)}`,
      fall.plan ? `PLAN:\n${kurz(typeof fall.plan === 'string' ? fall.plan : JSON.stringify(fall.plan), 3000)}` : '',
      fall.praxis_kontext ? `PRAXIS_KONTEXT (Kartei, Dokumente, Hinweise der Praxis):\n${kurz(fall.praxis_kontext, 6000)}` : '',
      '',
      `BEANSTANDUNG ${i}: ${JSON.stringify({ nr: b.nr, faktor: b.faktor, betrag: b.betrag, kuerzung: b.kuerzung, grund: b.grund_stichwort, stelle: b.stelle, empfehlung: b.empfehlung, kostentraeger_hat_recht: b.kostentraeger_hat_recht })}`,
      `POSITION DIESER BEANSTANDUNG (nur diese Zähne, Anzahl, Beträge nennen): ${JSON.stringify(position ?? 'keine eigene Rechnungszeile')}`,
      `WANN_BERECHTIGT (Einwände aus der Datenbank):\n${JSON.stringify(kandidaten)}`,
      '',
      `BELEGE (nur diese ids; nimm die, die zum Thema dieser Beanstandung passen):\n${JSON.stringify(belegeHier.length ? belegeHier : belege.slice(0, 20))}`,
      `HINTERGRUND (nur zum Argumentieren, NIE als beleg_id):\n${JSON.stringify(hg)}`,
      '',
      `SCHEMA:\n${JSON.stringify(AUSARBEITUNG_SCHEMA)}`,
    ].filter(Boolean).join('\n')
    // Mit eigener Rechnungszeile: nur deren Zahn und die Zähne der Stelle; ohne (Gutachten mit Plan als Text): alle Zähne aus den Unterlagen
    // Zähne aus den Angaben der Praxis (z. B. „Knochengewinnung regio 35, Augmentation regio 26“) sind Fakten zum Fall und bleiben erlaubt
    const praxisZaehne = ` ${fall.praxis_kontext ?? ''}`.replace(/(?<![\d,.])(\d{2})(?![\d,]|\.\d)/g, 'Zahn $1')
    const erlaubteZaehne = position
      ? zaehneIn(`${JSON.stringify(position)} ${b.stelle ?? ''} ${praxisZaehne}`)
      : zaehneIn(`${fall.schreiben} ${typeof fall.plan === 'string' ? fall.plan : JSON.stringify(fall.plan ?? '')} ${fall.praxis_kontext ?? ''}`.replace(/\b(\d{2})\b/g, 'Zahn $1'))
    const versuch = async (hinweis: string) => {
      const gestrichen: Markierung[] = []
      const roh = await modell.antworten({ nachrichten: [{ role: 'system', content: SYSTEM }, { role: 'user', content: hinweis ? `${user}

${hinweis}` : user }], meta: { fall, kontext: k }, schema: AUSARBEITUNG_SCHEMA })
      const d = jsonAus(roh) as { urteil?: unknown; absaetze?: { text?: unknown; beleg_ids?: unknown }[]; vorschlaege?: unknown }
      const urteil = d.urteil === 'ja' || d.urteil === 'nein' || d.urteil === 'teilweise' ? d.urteil : undefined
      const teile: ModellAbsatz[] = []
      for (const a of d.absaetze ?? []) {
        let text = typeof a.text === 'string' ? a.text.trim() : ''
        let ids = (Array.isArray(a.beleg_ids) ? a.beleg_ids : []).filter((x): x is string => typeof x === 'string' && artVon.has(x))
        const arten = new Set(ids.map((id) => artVon.get(id)))
        const belegTexte = ids.map((id) => textVon.get(id) ?? '')
        // Sätze fallen weg: fremde Zähne, erfundene Fristen, interne Datenbank-ids, Berufung auf Gerichte/Beratungsforum/Kammer
        // ohne passenden Beleg, Forderungssätze mit Betrag (das Ergebnis am Ende fasst zusammen), bei Gutachten „Erstattung/Kürzung“
        text = saetzeOhne(text, (s) => {
          const grund = [...zaehneIn(s)].some((z) => !erlaubteZaehne.has(z)) ? 'fremder Zahn'
            : erfundeneFrist(s, fall.schreiben) ? 'Frist nicht im Schreiben'
            : INTERNE_ID.test(s) ? 'interne Kennung'
            : autoritaetOhneBeleg(s, belegTexte, arten) ? 'Gericht/Gremium ohne Beleg'
            : FORDERUNG_MIT_BETRAG.test(s) ? 'Forderung mit Betrag (steht im Ergebnis)'
            : gutachten && ERSTATTUNG.test(s) ? 'Erstattung/Kürzung im Gutachten'
            : ''
          if (grund) gestrichen.push({ art: 'satz_gestrichen', ort: `ausarbeitung[${i}]`, detail: grund, wert: s.trim().slice(0, 200) })
          return Boolean(grund)
        })
        if (!text) continue
        if (absaetze.some((x) => aehnlich(x.text, text)) || teile.some((x) => aehnlich(x.text, text))) continue
        const passend = ids.filter((id) => thema.has(id))
        if (passend.length) ids = passend
        teile.push({ text, beleg_ids: ids, zu: [i] })
      }
      // Absatz ohne gültigen Beleg würde später ganz gestrichen (samt Überschrift): an den Nachbarabsatz desselben Punkts hängen
      for (let j = 0; j < teile.length && teile.length > 1; j++) {
        if (teile[j].beleg_ids.length) continue
        const n = j + 1 < teile.length ? j + 1 : j - 1
        teile[n].text = n > j ? `${teile[j].text} ${teile[n].text}` : `${teile[n].text} ${teile[j].text}`
        teile.splice(j, 1)
        j--
      }
      const woerter = teile.reduce((z, t) => z + t.text.split(/\s+/).length, 0)
      return { urteil, teile, woerter, gestrichen, vorschlaege: Array.isArray(d.vorschlaege) ? d.vorschlaege : [] }
    }
    try {
      // Der Schreiber urteilt zuerst selbst (er sieht alle Fakten und Regeln). Weicht sein Urteil von der ersten Einordnung ab,
      // entscheidet ein eigener Prüfschritt nur fürs Urteil als dritte Stimme (Mehrheit aus drei); der Text folgt der Mehrheit.
      let r = await versuch('')
      const erst = b.kostentraeger_hat_recht
      let fest: string | undefined = r.urteil ?? erst
      if (process.env.REPLYR_URTEIL_PRUEFEN !== '0' && r.urteil && erst && r.urteil !== erst) {
        try {
          const u = await urteilPruefen({ fall, k, modell, b, position, kandidaten })
          fest = urteilEntscheiden(r.urteil, erst, u)
          markierungen.push({ art: 'urteil_geprueft', ort: `ausarbeitung[${i}]`, detail: `schreiber=${r.urteil} ${u.notiz} → ${fest}` })
        } catch (e) {
          if ((e as { status?: number }).status === 503) throw e
        }
      }
      const festHinweis = fest ? `URTEIL (bereits geprüft, verbindlich): urteil = "${fest}". Schreibe den Abschnitt passend zu diesem Urteil.` : ''
      // Zweiter Anlauf, wenn der Text nicht zum Urteil passt oder der Konter nach den Schutzfiltern zu dünn ist
      const soll = fest
      const textJa = textGibtRecht(r.teile.map((x) => x.text).join(' '))
      const widerspruch = (r.urteil === 'ja' && soll === 'nein') || (r.urteil === 'nein' && soll === 'ja') || (soll === 'nein' && textJa)
      const duenn = soll !== 'ja' && r.woerter < 45
      if (widerspruch || duenn) {
        const hinweis = widerspruch
          ? `${festHinweis}\nACHTUNG: Dein Entwurf passte nicht zum Urteil "${soll}". Prüfe die FAKTEN genau (Region/Zahn, Begründung auf der Rechnung, Kartei, Vereinbarung, Datum) und schreibe passend.`
          : `${festHinweis}\nACHTUNG: Dein erster Entwurf war zu dünn. Nenne im ersten Absatz jeden passenden Fakt aus SCHREIBEN, RECHNUNG (auch Begründungstexte), PLAN und PRAXIS_KONTEXT und erkläre im zweiten Absatz die Regel. Keine Berufung auf Gerichte oder Verbände.`
        try {
          const r2 = await versuch(hinweis)
          if (r2.teile.length && (widerspruch || r2.woerter > r.woerter)) r = r2
        } catch (e) {
          if ((e as { status?: number }).status === 503) throw e
        }
      }
      if (fest) urteile[i] = fest
      else if (r.urteil) urteile[i] = r.urteil
      if (r.teile.length) r.teile[0].text = `${ueberschrift(i, b, position)} ${r.teile[0].text}`
      absaetze.push(...r.teile)
      markierungen.push(...r.gestrichen)
      // Text gibt dem Kostenträger/Gutachter recht, das Urteil sagt etwas anderes: dann zählt der Text (sonst „Einspruch“ zu einem Punkt, den wir anerkennen)
      if (urteile[i] !== 'ja' && textGibtRecht(r.teile.map((x) => x.text).join(' '))) urteile[i] = 'ja'
      for (const v of r.vorschlaege) {
        const [art, ...rest] = String(v).split('|')
        if (rest.length) vorschlaege.push(`${art.trim()}|${i}|${rest.join('|').trim()}`)
      }
    } catch (e) {
      if ((e as { status?: number }).status === 503) throw e
      // Ausarbeitung für diese Beanstandung fehlgeschlagen: die Absätze aus dem ersten Schritt bleiben
      absaetze.push(...antwort.stellungnahme_praxis.absaetze.filter((a) => (a.zu ?? []).includes(i)))
    }
  }
  // Fortlaufend nummerieren: fällt eine Beanstandung ganz weg (doppelt, alles gestrichen), entsteht keine Lücke
  const nummer = new Map<number, number>()
  for (const a of absaetze) for (const z of a.zu ?? []) if (!nummer.has(z)) nummer.set(z, nummer.size + 1)
  for (const a of absaetze) {
    const z = a.zu?.[0]
    if (z !== undefined && /^\d+\. /.test(a.text)) a.text = a.text.replace(/^\d+\. /, `${nummer.get(z)}. `)
  }
  const schluss = ergebnisAbsatz(fall, antwort, nummer, urteile)
  if (schluss) absaetze.push(schluss)
  return { absaetze, vorschlaege, urteile, markierungen }
}

/**
 * Urteil bei Streit zwischen Schreiber und erster Einordnung (gemessen an den 10 Beispielen, Runden 12–14):
 * - Ein wörtlich belegter Fakt der Praxis schließt eine Bedingung des Einwands aus → „nein“ (Praxis-Fakten gehen vor).
 * - Gegen den Schreiber „ja“ nur, wenn erste Einordnung UND Prüfung „ja“ sagen und die Prüfung das mit einem belegten
 *   Fakt stützt (z. B. „Erneuerung ästhetisch gewünscht“, „Einzelzahnlücke ohne Kiefergelenkerkrankung“).
 * - Sonst bleibt das Urteil des Schreibers (er sieht alle Fakten und Regeln).
 */
export function urteilEntscheiden(schreiber: string, erst: string, u: { pruefung?: string; belegtJa: boolean; belegtNein: boolean }): string {
  if (u.belegtNein && !u.belegtJa) return 'nein'
  if (u.pruefung === 'ja' && erst === 'ja' && u.belegtJa && !u.belegtNein) return 'ja'
  return schreiber
}

/** Der Abschnitt gibt dem Kostenträger bzw. Gutachter recht („Die Kürzung ist berechtigt“, „wir folgen dem Gutachter“). */
export function textGibtRecht(t: string): boolean {
  return saetzeTeilen(t).some((s) => !/unberechtigt|nicht berechtigt|nicht zutreffend|nicht korrekt|zu Unrecht/i.test(s)
    && /(Kürzung|Einwand|Beanstandung|Ablehnung|Begrenzung|Einschätzung)[^.]*\b(ist|sind|war)\s+(damit\s+|daher\s+|insoweit\s+)?(berechtigt|zutreffend|korrekt|richtig)|(Kürzung|Einwand|Beanstandung|Ablehnung|Begrenzung)[^.]*\b(berechtigt|zutreffend|korrekt|richtig)\s+(ist|sind|war)\b|Anerkennung der Kürzung|\bfolgen wir\b|\bhat (der Gutachter|die Beihilfestelle|der Kostenträger|der Versicherer)?\s*recht\b|Notwendigkeit[^.]*nicht gegeben/i.test(s))
}

/** Ergebnis-Satz am Ende, vom Code gebaut: welche Punkte wir halten, welche wir anerkennen; Betrag nur, wenn er so im Schreiben steht. */
export function ergebnisAbsatz(fall: FallEingabe, antwort: ModellAntwort, nummer: Map<number, number>, urteile: Record<number, string>): ModellAbsatz | null {
  const da = [...nummer.keys()]
  if (!da.length) return null
  const recht = (i: number) => (urteile[i] ?? antwort.beanstandungen[i].kostentraeger_hat_recht) === 'ja'
  const halten = da.filter((i) => !recht(i))
  const folgen = da.filter((i) => recht(i))
  const liste = (idx: number[]) => {
    const n = idx.map((i) => nummer.get(i)!)
    return n.length === 1 ? `Punkt ${n[0]}` : `den Punkten ${n.slice(0, -1).join(', ')} und ${n[n.length - 1]}`
  }
  const art = antwort.felder.absender_art
  const gutachten = art === 'gutachter_kasse' || art === 'maengelgutachter'
  const saetze: string[] = []
  if (halten.length) {
    if (gutachten) saetze.push(`Zu ${liste(halten)} legen wir fristgerecht Einspruch ein und beantragen ein Obergutachten.`)
    else {
      const alleMitKuerzung = halten.every((i) => (antwort.beanstandungen[i].kuerzung ?? 0) > 0)
      const summe = alleMitKuerzung ? halten.reduce((s, i) => s + (antwort.beanstandungen[i].kuerzung ?? 0), 0) : 0
      const keineKuerzung = halten.every((i) => !(antwort.beanstandungen[i].kuerzung ?? 0) && !(antwort.beanstandungen[i].betrag ?? 0))
      const betrag = summe > 0 ? `${summe.toFixed(2).replace('.', ',')} €` : ''
      const imSchreiben = betrag && fall.schreiben.replace(/\s+/g, ' ').includes(betrag.replace(' €', ''))
      if (art === 'beihilfestelle') saetze.push(`Zu ${liste(halten)} ist die Leistung beihilfefähig; wir bitten um Neufestsetzung.`)
      else if (art === 'beratungszahnarzt' || keineKuerzung) saetze.push(`Zu ${liste(halten)} bitten wir, die Einschätzung anhand unserer Unterlagen zu überprüfen.`)
      else saetze.push(imSchreiben ? `Wir bitten, die Kürzung von ${betrag} aufzuheben.` : `Zu ${liste(halten)} bitten wir, die Kürzung aufzuheben.`)
    }
  }
  if (folgen.length) saetze.push(gutachten ? `Zu ${liste(folgen)} folgen wir dem Gutachter.` : `Zu ${liste(folgen)} folgen wir Ihrer Einschätzung.`)
  return { text: `${gutachten ? 'Vorgehen' : 'Ergebnis'}: ${saetze.join(' ')}`, beleg_ids: [], vomCode: true }
}
