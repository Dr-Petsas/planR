// "Nichts erfinden": Prüfung der Modellantwort durch den Code.
// - Belege: nur ids aus der Datenbank, zitierbar, dem Modell gezeigt, passend zu Kostenträger/Land.
// - Absätze ohne gültigen Beleg und Absätze mit selbst geschriebenen Fundstellen werden gestrichen.
// - Zahlen und Beträge werden gegen Schreiben, Rechnung und Gebührenverzeichnis geprüft.
// - Unklares (keine Einwand-id, geringe Sicherheit, Kostenträger fehlt) wird zur Rückfrage.
// Die regulären Ausdrücke unten prüfen ausschließlich Modellausgaben auf Zitatform (Validierung von
// Ausgabefeldern); sie dienen nicht dazu, den Sinn eines Schreibens zu erkennen.
import { EMPFEHLUNGEN } from '../typen.ts'
import type {
  Eintrag, Empfehlung, FallEingabe, FertigeBeanstandung, FertigerAbsatz, KostentraegerHatRecht, Kostentraeger, Markierung, ModellAbsatz, ModellAntwort, Position,
} from '../typen.ts'
import type { Kontext } from '../erkennen/kontext.ts'
import { positionenVon } from '../einlesen/fall.ts'
import { amtlicheBetraege, gebuehrEintrag, gebuehrPruefen, nummerTeile } from '../wissen/gebuehren.ts'
import { istEinwand, passt, sekundaer, zitierbar, type Wissen } from '../wissen/laden.ts'
import { istAussenZitat, zitatMitHinweis } from '../wissen/zitat.ts'

export const MIN_SICHERHEIT = () => Number(process.env.REPLYR_MIN_SICHERHEIT || 0.6)

/**
 * Rangfolge der Gesamtempfehlung (beispiele/README). Kürzungen: widersprechen > pruefen > korrigieren >
 * patient_informieren > rueckfrage. Gutachten: einspruch_obergutachten > nachbesserung_anbieten >
 * neuer_antrag_mit_aenderungen > akzeptieren > einsicht_202_vvg > patient_informieren > rueckfrage.
 * EMPFEHLUNGEN ist in dieser gemeinsamen Reihenfolge angelegt.
 */
export const RANG: Empfehlung[] = [...EMPFEHLUNGEN]

// ---------------- Zahlen ----------------

/** Zahlen aus einem Text (deutsche Schreibweise). Zeichenweise, ohne Mustererkennung von Bedeutung. */
export function zahlenAus(text: string): number[] {
  const aus: number[] = []
  const s = String(text ?? '')
  let i = 0
  const ziffer = (c: string | undefined) => c !== undefined && c >= '0' && c <= '9'
  while (i < s.length) {
    if (!ziffer(s[i])) { i++; continue }
    let j = i
    while (j < s.length && (ziffer(s[j]) || ((s[j] === '.' || s[j] === ',') && ziffer(s[j + 1])))) j++
    const tok = s.slice(i, j)
    i = j
    const punkte = tok.split('.').length - 1
    const kommas = tok.split(',').length - 1
    if (kommas === 1) {
      aus.push(Number(tok.split('.').join('').replace(',', '.')))
    } else if (kommas === 0 && punkte === 0) {
      aus.push(Number(tok))
    } else if (kommas === 0 && punkte === 1) {
      const [a, b] = tok.split('.')
      aus.push(Number(`${a}.${b}`))
      if (b.length === 3) aus.push(Number(a + b))
    } else {
      // Datum oder Gliederung (24.03.2025): Teile einzeln
      for (const t of tok.split(/[.,]/)) if (t) aus.push(Number(t))
    }
  }
  return aus.filter((n) => Number.isFinite(n))
}

const FAKTOR_KONSTANTEN = [1, 1.0, 1.15, 1.3, 1.8, 2.3, 2.5, 3.5]

export function eingabeZahlen(fall: FallEingabe, w: Wissen): Set<number> {
  const z = new Set<number>()
  const add = (n: number | null | undefined) => {
    if (typeof n === 'number' && Number.isFinite(n)) z.add(Math.round(n * 100) / 100)
  }
  for (const n of zahlenAus(fall.schreiben)) add(n)
  for (const n of zahlenAus(fall.praxis_kontext ?? '')) add(n)
  if (fall.plan) for (const n of zahlenAus(typeof fall.plan === 'string' ? fall.plan : JSON.stringify(fall.plan))) add(n)
  const r = fall.rechnung
  if (r) {
    add(r.summe)
    add(r.kuerzung)
    if (r.summe != null && r.kuerzung != null) add(r.summe - r.kuerzung)
  }
  {
    for (const p of positionenVon(fall)) {
      add(p.betrag)
      add(p.faktor)
      add(p.anzahl)
      add(p.zahn)
      for (const n of zahlenAus(p.nr)) add(n)
      for (const n of zahlenAus(p.begruendung ?? '')) add(n)
      for (const n of amtlicheBetraege(gebuehrEintrag(w, p.nr))) add(n)
    }
  }
  for (const f of FAKTOR_KONSTANTEN) add(f)
  for (let n = 0; n <= 10; n++) add(n)
  return z
}

const enthalten = (z: Set<number>, n: number) => z.has(Math.round(n * 100) / 100)

// ---------------- Fundstellen im Freitext ----------------

const FREIHAND: { muster: RegExp; was: string }[] = [
  { muster: /§/, was: 'Paragraphenzeichen' },
  { muster: /\bArt\.\s*\d/, was: 'Artikel' },
  { muster: /\bAz\.?\s|\bAktenzeichen\b/i, was: 'Aktenzeichen' },
  { muster: /\d+\s*\/\s*\d{2}\b/, was: 'Aktenzeichen-Form' },
  { muster: /\b\d+\s+[A-Z]{1,3}\s+\d+\.\d{2,3}\b/, was: 'Aktenzeichen-Form (Verwaltungsgericht)' },
  { muster: /Beschlu(ss|ß)(\s*-?\s*Nr\.?|\s+\d)|\bBeschlussnummer/i, was: 'Beschlussnummer' },
  { muster: /\b(BGH|BVerwG|BSG|BVerfG|OLG|LG|AG|VG|VGH|OVG|LSG|SG)\b[^.]{0,40}\b(vom|v\.)\s*\d/, was: 'Gericht mit Datum' },
]

/** Fundstellen, die das Modell nur wörtlich aus Belegen/Schreiben übernehmen darf: Paragraphen, Artikel, Beschlussnummern. */
const FUNDSTELLE_RE = /(§§?|Art\.)\s*\d+[a-z]?(\s*(Abs\.|Absatz)\s*\d+[a-z]?)?(\s*(S\.|Satz)\s*\d+)?(\s*Nr\.\s*\d+[a-z]?)?(\s+[A-ZÄÖÜ][A-Za-zÄÖÜäöü-]*)?|Beschlu(ss|ß)\s*(-?\s*Nr\.?)?\s*\d+/g
const NUR_FUNDSTELLE = new Set(['Paragraphenzeichen', 'Artikel', 'Beschlussnummer'])

/** Sätze trennen: an . ! ? vor Leerraum und Großbuchstabe/Ende, nicht nach üblichen Abkürzungen (Az., Abs., Nr. …). */
const ABK = /(?:\b(?:Az|Abs|Nr|Dr|ca|bzw|ggf|gem|vgl|S|Art|Ziff|Buchst|Urt|Beschl|lt|inkl|zzgl|v|Prof|Dipl|med|dent)\.|(?:^|[\s(])[A-Za-zÄÖÜäöü]\.)$/
export function saetzeTeilen(text: string): string[] {
  const aus: string[] = []
  let start = 0
  for (let i = 0; i < text.length; i++) {
    if (!/[.!?]/.test(text[i])) continue
    const rest = text.slice(i + 1)
    if (rest && !/^\s+(?=[A-ZÄÖÜ„"(\[]|$)/.test(rest)) continue
    if (text[i] === '.' && ABK.test(text.slice(start, i + 1))) continue
    aus.push(text.slice(start, i + 1))
    start = i + 1
  }
  if (start < text.length) aus.push(text.slice(start))
  return aus.filter((s) => s.trim())
}

export function freihandZitat(text: string): string | null {
  for (const f of FREIHAND) if (f.muster.test(text)) return f.was
  return null
}

// ---------------- Stelle im Schreiben ----------------

/** Leerraum vereinheitlichen (Zeilenumbrüche aus dem Einlesen), sonst wörtlicher Vergleich. */
export const leerraumEinheitlich = (s: string) => String(s ?? '').split(/\s+/).filter(Boolean).join(' ')

export function stelleImText(schreiben: string, stelle: string): boolean {
  const s = leerraumEinheitlich(stelle)
  return s.length >= 8 && leerraumEinheitlich(schreiben).includes(s)
}

// ---------------- Belege ----------------

export type BelegUrteil = 'ok' | 'beleg_unbekannt' | 'beleg_unsicher' | 'beleg_nicht_im_kontext' | 'beleg_passt_nicht'

export function belegPruefen(id: string, w: Wissen, k: Kontext, kt: Kostentraeger | null, land: FallEingabe['land'] | null): BelegUrteil {
  const e = w.nachId.get(id)
  if (!e) return 'beleg_unbekannt'
  if (!zitierbar(e)) return 'beleg_unsicher'
  if (!k.gezeigt.has(id)) return 'beleg_nicht_im_kontext'
  if (!passt(e, kt, land ?? null, w)) return 'beleg_passt_nicht'
  return 'ok'
}

// ---------------- Positionen ----------------

const nrNorm = (s: string) => {
  const t = nummerTeile(s)
  return t ? `${t.verzeichnis} ${t.nummer}${t.analog ? 'a' : ''}` : s.trim().toLowerCase()
}

export function positionZu(fall: FallEingabe, nr: string | null): Position | null {
  if (!nr) return null
  return positionenVon(fall).find((p) => nrNorm(p.nr) === nrNorm(nr)) ?? null
}

// ---------------- Gesamtprüfung ----------------

export interface Geprueft {
  kt: Kostentraeger | null
  empfehlung: Empfehlung
  kostentraeger_hat_recht: KostentraegerHatRecht
  beanstandungen: FertigeBeanstandung[]
  rueckfrageGruende: string[]
  absaetze: { stellungnahme_praxis: FertigerAbsatz[]; brief_patient: FertigerAbsatz[] }
  fristen: { beleg_id: string; titel: string; frist: string }[]
  vorlage: Eintrag | null
  markierungen: Markierung[]
}

export function gesamtRecht(werte: KostentraegerHatRecht[]): KostentraegerHatRecht {
  const s = new Set(werte)
  if (!s.size) return 'offen'
  if (s.size === 1) return [...s][0]
  if (s.has('teilweise')) return 'teilweise'
  if (s.has('ja')) return 'teilweise'
  return 'nein'
}

export function antwortPruefen(a: ModellAntwort, fall: FallEingabe, k: Kontext, w: Wissen): Geprueft {
  const m: Markierung[] = []
  const gruende: string[] = []

  // Kostenträger: Angabe der Praxis geht vor, sonst das gelesene Feld.
  const kt = fall.kostentraeger ?? a.felder.kostentraeger ?? null
  if (fall.kostentraeger && a.felder.kostentraeger && fall.kostentraeger !== a.felder.kostentraeger) {
    m.push({ art: 'kostentraeger_abweichend', ort: 'felder.kostentraeger', detail: `Praxis: ${fall.kostentraeger}, gelesen: ${a.felder.kostentraeger}` })
  }
  if (!kt) gruende.push('Kostenträger nicht erkannt.')
  const land = fall.land ?? a.felder.land ?? null
  if (kt === 'Beihilfe' && !land) gruende.push('Bundesland der Beihilfe nicht erkannt.')

  const zahlen = eingabeZahlen(fall, w)
  const kandidaten = new Set(k.einwaende.map((x) => x.eintrag.id))

  // ---- Beanstandungen ----
  const beanstandungen: FertigeBeanstandung[] = a.beanstandungen.map((b, i) => {
    const ort = `beanstandungen[${i}]`
    const ids: string[] = []
    for (const id of b.einwand_ids) {
      const e = w.nachId.get(id)
      if (!e || !istEinwand(e)) m.push({ art: 'einwand_unbekannt', ort, detail: 'Einwand-id gibt es nicht', wert: id })
      else if (!kandidaten.has(id)) m.push({ art: 'einwand_unbekannt', ort, detail: 'Einwand war kein Kandidat', wert: id })
      else if (!passt(e, kt, land, w)) m.push({ art: 'beleg_passt_nicht', ort, detail: 'Einwand gilt nicht für diesen Kostenträger', wert: id })
      else {
        ids.push(id)
        // Einordnung erlaubt, Zitat nie: unsichere Einwände tragen einen Hinweis für die Fachprüfung.
        if (e.sicherheit === 'unsicher') m.push({ art: 'einwand_unsicher', ort, detail: 'Einwand in der Wissensbasis "unsicher": fachlich prüfen, nicht zitieren', wert: id })
      }
    }
    let empfehlung = b.empfehlung
    // Keine Rückfragen mehr (Michael, 01.12.2026): ohne gültigen Einwand bleibt die Beanstandung zur fachlichen Prüfung stehen.
    if (empfehlung === 'rueckfrage') empfehlung = 'pruefen'
    if (!ids.length) {
      empfehlung = 'pruefen'
      gruende.push(`Beanstandung ${i + 1}${b.nr ? ` (${b.nr})` : ''}: kein gültiger Einwand zugeordnet.`)
    }
    if (b.sicherheit < MIN_SICHERHEIT()) {
      m.push({ art: 'geringe_sicherheit', ort, detail: `Sicherheit ${b.sicherheit} unter ${MIN_SICHERHEIT()}` })
      gruende.push(`Beanstandung ${i + 1}${b.nr ? ` (${b.nr})` : ''}: Zuordnung unsicher.`)
    }

    // Zahlen gegen Eingabe
    const pos = positionZu(fall, b.nr)
    const aus: FertigeBeanstandung = { ...b, einwand_ids: ids, empfehlung, empfehlung_datenbank: [], wann_berechtigt: [] }
    if (b.nr && !pos) {
      const imText = fall.schreiben.includes(b.nr) || (fall.plan != null && (typeof fall.plan === 'string' ? fall.plan : JSON.stringify(fall.plan)).includes(b.nr))
      if (!imText) m.push({ art: 'zahl_abweichung', ort: `${ort}.nr`, detail: 'Nummer steht weder in Rechnung noch Schreiben', wert: b.nr })
    }
    if (pos) {
      if (b.faktor != null && pos.faktor != null && Math.abs(b.faktor - pos.faktor) > 0.001) {
        m.push({ art: 'zahl_abweichung', ort: `${ort}.faktor`, detail: `Modell ${b.faktor}, Rechnung ${pos.faktor}`, wert: String(b.faktor) })
        aus.faktor = pos.faktor
      }
      if (b.betrag != null && Math.abs(b.betrag - pos.betrag) > 0.005) {
        m.push({ art: 'zahl_abweichung', ort: `${ort}.betrag`, detail: `Modell ${b.betrag}, Rechnung ${pos.betrag}`, wert: String(b.betrag) })
        aus.betrag = pos.betrag
      }
      const g = gebuehrPruefen(w, pos)
      if (g?.abweichung) m.push({ art: 'gebuehr_abweichung', ort: `${ort}.betrag`, detail: g.hinweis })
    } else {
      if (b.faktor != null && !enthalten(zahlen, b.faktor)) m.push({ art: 'zahl_abweichung', ort: `${ort}.faktor`, detail: 'Faktor steht nicht in der Eingabe', wert: String(b.faktor) })
      if (b.betrag != null && !enthalten(zahlen, b.betrag)) m.push({ art: 'zahl_abweichung', ort: `${ort}.betrag`, detail: 'Betrag steht nicht in der Eingabe', wert: String(b.betrag) })
    }
    if (b.kuerzung != null && !enthalten(zahlen, b.kuerzung)) {
      m.push({ art: 'zahl_abweichung', ort: `${ort}.kuerzung`, detail: 'Kürzungsbetrag steht nicht in Schreiben oder Rechnung', wert: String(b.kuerzung) })
      aus.kuerzung = null
    }
    // Stelle im Original: muss wörtlich (bis auf Leerraum) im Schreiben stehen, sonst keine Markierung.
    if (b.stelle && !stelleImText(fall.schreiben, b.stelle)) {
      m.push({ art: 'stelle_nicht_gefunden', ort: `${ort}.stelle`, detail: 'Stelle steht so nicht im Schreiben', wert: b.stelle.slice(0, 160) })
      aus.stelle = null
    }
    for (const id of ids) {
      const e = w.nachId.get(id)!
      aus.empfehlung_datenbank.push(String(e.empfehlung ?? ''))
      aus.wann_berechtigt.push(String(e.wann_berechtigt ?? ''))
    }
    return aus
  })

  // ---- Empfehlung ----
  const teile = beanstandungen.filter((b) => b.empfehlung !== 'rueckfrage')
  let empfehlung: Empfehlung = teile.length ? RANG.find((r) => teile.some((t) => t.empfehlung === r)) ?? 'pruefen' : 'pruefen'
  if (!beanstandungen.length) gruende.push('Keine nachprüfbare Beanstandung erkannt.')
  if (!kt) gruende.push('Kostenträger nicht sicher erkannt.')
  if (a.empfehlung !== empfehlung) m.push({ art: 'empfehlung_abweichend', ort: 'empfehlung', detail: `Modell: ${a.empfehlung}, aus den Teilen: ${empfehlung}` })
  const recht = empfehlung === 'rueckfrage' ? 'offen' : gesamtRecht(teile.map((t) => t.kostentraeger_hat_recht))

  // ---- Absätze ----
  const absatzPruefen = (liste: ModellAbsatz[], ort: string): FertigerAbsatz[] => {
    const aus: FertigerAbsatz[] = []
    liste.forEach((p, i) => {
      const o = `${ort}[${i}]`
      if (p.vomCode) { if (p.text.trim()) aus.push({ text: p.text.trim(), beleg_ids: [], zitate: [], hinweise: [] }); return }
      const gut: string[] = []
      for (const id of p.beleg_ids) {
        const u = belegPruefen(id, w, k, kt, land)
        if (u === 'ok') gut.push(id)
        else m.push({ art: u, ort: o, detail: 'Beleg entfernt', wert: id })
      }
      if (!gut.length || !p.text.trim()) {
        m.push({ art: 'absatz_ohne_beleg', ort: o, detail: 'Absatz ohne gültigen Beleg gestrichen', wert: p.text.slice(0, 160) })
        return
      }
      // Selbst geschriebene Fundstellen: früher ganzer Absatz gestrichen (oft blieb dann kein Konter übrig).
      // Jetzt satzweise: Ein Satz mit Paragraph/Aktenzeichen bleibt nur, wenn jede Zahl darin im Wortlaut der
      // genannten Belege oder im Schreiben selbst steht; sonst fällt nur dieser Satz weg.
      let rohText = p.text.trim()
      if (freihandZitat(rohText)) {
        const deckung = [fall.schreiben, ...gut.map((id) => `${String(w.nachId.get(id)?.text ?? '')} ${String(w.nachId.get(id)?.titel ?? '')}`)]
        const deckungText = leerraumEinheitlich(deckung.join(' \n '))
        const saetze = saetzeTeilen(rohText)
        const bleiben: string[] = []
        for (const s of saetze) {
          const frei = freihandZitat(s)
          if (!frei) { bleiben.push(s); continue }
          // Aktenzeichen, Gerichte, Beschlussnummern: nie selbst geschrieben. Paragraphen nur, wenn wörtlich gedeckt.
          const andere = FREIHAND.filter((f) => !NUR_FUNDSTELLE.has(f.was) && f.muster.test(s))
          const refs = s.match(FUNDSTELLE_RE) ?? []
          const ungedeckt = refs.filter((r) => !deckungText.includes(leerraumEinheitlich(r)))
          if (!andere.length && refs.length && !ungedeckt.length) { bleiben.push(s); continue }
          // Nur ungedeckte Paragraphen: die Fundstelle (samt "gemäß/nach …") herausnehmen, das Argument bleibt.
          // Die richtige Fundstelle setzt das Programm aus den Beleg-ids darunter.
          if (!andere.length && ungedeckt.length) {
            let s2 = s
            for (const r of ungedeckt) {
              const esc = r.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s*')
              s2 = s2.replace(new RegExp(`(\\s*,?\\s*(gemäß|gem\\.|nach|laut|lt\\.|mit|durch|in|im|siehe|des|der|dem|den|im Sinne (des|der)|i\\.\\s?S\\.\\s?d\\.|aus|entsprechend|vgl\\.)\\s+(den\\s+|dem\\s+|des\\s+|der\\s+)?)?([A-Za-zÄÖÜäöü]+-)?${esc}(\\s*(und|sowie)\\s*(?=§))?`, 'i'), (...g: unknown[]) => {
                // Gesetz bleibt genannt, damit der Satz grammatisch bleibt: "Gemäß § 9 Abs. 1 GOZ sind" -> "Nach der GOZ sind"
                const gesetz = r.match(/\b(GOZ|GOÄ|BBhV|BayBhV|BVO|VVG|BMV-Z|SGB [IVX]+)\b/)?.[1]
                // Fundstelle ohne Präposition am Satzanfang ist Subjekt: "§ 10 Abs. 3 GOZ verlangt" -> "Die GOZ verlangt"
                const pos = g[g.length - 2] as number
                if (gesetz && !g[1] &&!s2.slice(0, pos).trim()) return `Die ${gesetz} `
                return gesetz ? ` nach der ${gesetz}` : ''
              })
            }
            s2 = s2.replace(/^(\s*)([a-zäöü])/, (_m, v: string, c: string) => v + c.toUpperCase()).replace(/\s+([,.;:!?])/g, '$1').replace(/,\s*,/g, ',').replace(/\(\s*\)/g, '').replace(/\s{2,}/g, ' ')
            const rest = freihandZitat(s2)
            const restRefs = rest ? (s2.match(FUNDSTELLE_RE) ?? []) : []
            const restOk = !rest || (restRefs.length > 0 && restRefs.every((r) => deckungText.includes(leerraumEinheitlich(r))) && !FREIHAND.some((f) => !NUR_FUNDSTELLE.has(f.was) && f.muster.test(s2)))
            if (restOk && leerraumEinheitlich(s2).length > 25) {
              bleiben.push(s2)
              m.push({ art: 'freihand_zitat', ort: o, detail: `Fundstelle aus dem Satz entfernt (${ungedeckt.join(', ')})`, wert: s.trim().slice(0, 160) })
              continue
            }
          }
          m.push({ art: 'freihand_zitat', ort: o, detail: `Satz gestrichen (${andere[0]?.was ?? frei}${ungedeckt.length ? `: ${ungedeckt.join(', ')}` : ''})`, wert: s.trim().slice(0, 160) })
        }
        rohText = bleiben.join('').trim()
        if (!rohText) {
          m.push({ art: 'freihand_zitat', ort: o, detail: 'Absatz gestrichen (nur ungedeckte Fundstellen)', wert: p.text.slice(0, 160) })
          return
        }
      }
      const hinweise: string[] = []
      let text = rohText
      const fremd = zahlenAus(text).filter((n) => !enthalten(zahlen, n))
      if (fremd.length) {
        m.push({ art: 'zahl_im_text', ort: o, detail: 'Zahl ohne Deckung in Eingabe/Gebührenverzeichnis', wert: fremd.join(', ') })
        hinweise.push(`Zahl prüfen: ${fremd.join(', ')}`)
        text += ' [Zahl prüfen]'
      }
      const zitate: string[] = []
      for (const id of gut) {
        const e = w.nachId.get(id)!
        if (sekundaer(e)) {
          hinweise.push(`${id}: nur Sekundärquelle, vorsichtig formulieren`)
          m.push({ art: 'sekundaerquelle', ort: o, detail: 'nur Sekundärquelle', wert: id })
        }
        if (istAussenZitat(e)) zitate.push(zitatMitHinweis(e))
      }
      const zu = (p.zu ?? []).filter((n) => n < beanstandungen.length)
      aus.push({ text, beleg_ids: [...new Set(gut)], zitate: [...new Set(zitate)], hinweise, ...(zu.length ? { zu: [...new Set(zu)] } : {}) })
    })
    return aus
  }
  const stellungnahme = absatzPruefen(a.stellungnahme_praxis.absaetze, 'stellungnahme_praxis')
  const brief = absatzPruefen(a.brief_patient.absaetze, 'brief_patient')

  // ---- Fristen (nur F-Einträge, Text aus der Datenbank) ----
  const fristen: Geprueft['fristen'] = []
  for (const f of a.felder.fristen) {
    const e = w.nachId.get(f.beleg_id)
    const u = belegPruefen(f.beleg_id, w, k, kt, land)
    if (u !== 'ok' || e?.art !== 'frist_verfahren') {
      m.push({ art: u === 'ok' ? 'feld_fehlt' : u, ort: 'felder.fristen', detail: 'Frist-id ungültig', wert: f.beleg_id })
      continue
    }
    fristen.push({ beleg_id: e.id, titel: String(e.titel), frist: String(e.frist ?? '') })
  }

  // ---- Vorlage für den Patienten ----
  let vorlage: Eintrag | null = null
  if (a.vorlage_patient) {
    const id = a.vorlage_patient.textbaustein_id
    const e = w.nachId.get(id)
    const u = belegPruefen(id, w, k, kt, land)
    if (u !== 'ok' || e?.art !== 'textbaustein' || e.zielgruppe !== 'patient' || e.baustein_typ !== 'muster_patient') {
      m.push({ art: 'vorlage_ungueltig', ort: 'vorlage_patient', detail: u === 'ok' ? 'kein Muster für den Patienten' : u, wert: id })
    } else vorlage = e
  }

  return {
    kt,
    empfehlung,
    kostentraeger_hat_recht: recht,
    beanstandungen,
    rueckfrageGruende: empfehlung === 'rueckfrage' ? [...new Set(gruende)] : [...new Set(gruende)].filter(Boolean),
    absaetze: { stellungnahme_praxis: stellungnahme, brief_patient: brief },
    fristen,
    vorlage,
    markierungen: m,
  }
}
