/**
 * XML-Schnittstelle „Laborabrechnungsdaten“ (KZBV / VDZI / VDDS), Version 4.5 vom 05.11.2021: Auftrag an das
 * Fremdlabor schreiben, dessen Kostenvoranschlag bzw. Rechnung lesen. Beträge ganzzahlig in Cent, Mengen in
 * Tausendstel, Mehrwertsteuersatz in Promille. Gilt für jeden Planer mit Fremdlabor; was am Plan hängt
 * (Positionen, Zähne), regelt der Planer selbst.
 */
export const XML_VERSION = '4.5'

const ART = ['BEL', 'NBL', 'EDM', 'MAT', 'RBT'] as const
export type PositionsArt = (typeof ART)[number]

/** Gewerbliches Labor eines Plans: Name, Auftragsnummer und die eingelesene Rechnung */
export interface Fremdlabor {
  name: string
  auftragsnummer: string
  laufendeNr: number
  import?: {
    datei: string
    eingelesen: string
    rechnungsnummer: string
    lieferdatum: string
    herstellungsort: string
    abrechnungsbereich: string
    netto: number
    mwst: number
    brutto: number
    software?: string
  }
}

export const leeresFremdlabor = (): Fremdlabor => ({ name: '', auftragsnummer: '', laufendeNr: 1 })

/** Prüfziffer der Auftragsnummer nach dem KZBV-Algorithmus (pz_aufnr.c) */
export function pruefziffer(text: string): string {
  let summe = 0
  let gewicht2 = true
  for (const ch of text) {
    let wert: number
    if (ch === '0' || ch === '*' || ch === '-') wert = 0
    else if (/[1-9]/.test(ch)) wert = Number(ch)
    else if (/[a-z]/i.test(ch)) wert = ch.toLowerCase().charCodeAt(0) % 10
    else throw new Error(`Unzulässiges Zeichen „${ch}“ in der Auftragsnummer`)
    if (gewicht2 && (wert *= 2) > 9) wert -= 9
    summe += wert
    gewicht2 = !gewicht2
  }
  return String(summe % 10)
}

export function auftragsnummerGueltig(an: string): boolean {
  const m = /^(\d{6}-[A-Za-z0-9]+-(?:ZE|KB|KFO)-[A-Za-z0-9]+-\d+-)(\d)$/.exec(an)
  return !!m && an.length <= 50 && pruefziffer(m[1]) === m[2]
}

const nurZiffern = (s: string, n: number) => s.replace(/\D/g, '').slice(-n).padStart(n, '0')

/** Patientenpseudonym: Prüfsumme über Name und Geburtsdatum, nur A–Z/0–9 */
function pseudonym(patient: { name: string; vorname: string; geburtsdatum: string }): string {
  const quelle = `${patient.name}|${patient.vorname}|${patient.geburtsdatum}`.toLowerCase()
  let h = 2166136261
  for (const ch of quelle) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0
  return h.toString(36).toUpperCase().slice(0, 6)
}

export interface AuftragKopf {
  zahnarztNr: string
  plz: string
  patient: { name: string; vorname: string; geburtsdatum: string }
  /** Kennung des Plans: Antrags- bzw. Plannummer, sonst das Datum (nur Buchstaben und Ziffern zählen) */
  planId: string
  laufendeNr: number
  zaehler?: number
}

/**
 * Auftragsnummer: Standortnummer (letzte 2 Ziffern Zahnarzt-Nr. + letzte 2 Ziffern PLZ + Zähler),
 * Patientenpseudonym, „ZE“, Planidentifikation, laufende Nummer, Prüfziffer.
 */
export function auftragsnummerBilden(k: AuftragKopf): string {
  const standort = nurZiffern(k.zahnarztNr, 2) + nurZiffern(k.plz, 2) + String((k.zaehler ?? 1) % 100).padStart(2, '0')
  const ohne = `${standort}-${pseudonym(k.patient)}-ZE-${k.planId || '1'}-${k.laufendeNr || 1}-`
  return ohne + pruefziffer(ohne)
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
const cent = (euro: number) => Math.round(euro * 100)

function herstellungsortXml(ort: string): string {
  const t = ort.trim()
  if (!t) return 'D-'
  if (/^D[\s-]/i.test(t)) return `D-${t.slice(2).trim()}`.slice(0, 50)
  return t.slice(0, 50)
}

/** Art einer Materialzeile im Auftrag: Edelmetall, sonstiges Material oder Rabatt (negativer Preis) */
export function materialArt(bezeichnung: string, einzelpreis: number): PositionsArt {
  if (einzelpreis < 0) return 'RBT'
  return /gold|edelmetall|legierung|platin|palladium/i.test(bezeichnung) ? 'EDM' : 'MAT'
}

export interface AuftragZeile {
  art: PositionsArt
  /** vierstellige BEL-Nummer (nur Art BEL) */
  nummer?: string
  text: string
  /** Euro je Einheit; bei Rabatt negativ */
  einzelpreis: number
  anzahl: number
}

export interface AuftragAngaben {
  /** Herkunft der Datei, steht als Kommentar am Anfang */
  kommentar: string
  laborname: string
  herstellungsort: string
  abrechnungsbereich: string
  auftragsnummer: string
  /** Mehrwertsteuersatz in Prozent */
  mwstSatz: number
}

/**
 * Auftrags-/KVA-Datei für das Fremdlabor im Format der Laborabrechnungsdaten 4.5: alle Zeilen mit den
 * vorläufigen Preisen; das Labor gibt sie mit seinen Preisen zurück.
 */
export function laborXmlSchreiben(a: AuftragAngaben, auftrag: AuftragZeile[]): string {
  const satz = Math.round(a.mwstSatz * 10)
  const zeilen = auftrag.map((p) => {
    const menge = Math.max(1, Math.round((p.anzahl || 1) * 1000))
    const einzel = Math.abs(cent(p.einzelpreis))
    const nummer = p.art === 'BEL' ? ` Nummer="${(p.nummer ?? '').padStart(4, '0')}"` : ''
    const betrag = Math.round((einzel * menge) / 1000) * (p.art === 'RBT' ? -1 : 1)
    return { xml: `      <Position Art="${p.art}"${nummer} Beschreibung="${esc(p.text.slice(0, 60))}" Einzelpreis="${einzel}" Menge="${menge}"/>`, betrag }
  })
  const netto = Math.max(0, zeilen.reduce((s, z) => s + z.betrag, 0))
  const mwst = Math.round((netto * satz) / 1000)
  const heute = new Date().toISOString().slice(0, 10)
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    `<!-- ${a.kommentar} -->`,
    `<Laborabrechnung Version="${XML_VERSION}">`,
    `  <Rechnung Laborname="${esc(a.laborname || 'Fremdlabor')}" Herstellungsort="${esc(herstellungsortXml(a.herstellungsort))}"` +
      ` Abrechnungsbereich="${a.abrechnungsbereich}" Laborlieferdatum="${heute}" Laborrechnungsnummer="KVA-${esc(a.auftragsnummer).slice(0, 46)}"` +
      ` Auftragsnummer="${esc(a.auftragsnummer)}" Gesamtbetrag_netto="${netto}" Mehrwertsteuer_gesamt="${mwst}" Gesamtbetrag_brutto="${netto + mwst}">`,
    `    <MWST-Gruppe Zwischensumme_netto="${netto}" Mehrwertsteuersatz="${satz}" Mehrwertsteuerbetrag="${mwst}">`,
    ...zeilen.map((z) => z.xml),
    '    </MWST-Gruppe>',
    '  </Rechnung>',
    '</Laborabrechnung>',
    '',
  ].join('\r\n')
}

export interface XmlPosition {
  art: PositionsArt
  nummer?: string
  beschreibung: string
  /** Euro je Einheit */
  einzelpreis: number
  /** Einheiten (Menge / 1000) */
  menge: number
  /** Euro, bei Rabatt negativ */
  betrag: number
  mwstSatz: number
}

export interface LaborXml {
  version: string
  laborname: string
  herstellungsort: string
  abrechnungsbereich: string
  lieferdatum: string
  rechnungsnummer: string
  auftragsnummer: string
  software?: string
  netto: number
  mwst: number
  brutto: number
  positionen: XmlPosition[]
  fehler: string[]
  warnungen: string[]
}

const entities = (s: string) =>
  s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n))).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
    .replace(/&amp;/g, '&')

function attribute(tag: string): Record<string, string> {
  const r: Record<string, string> = {}
  for (const m of tag.matchAll(/([\w-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) r[m[1]] = entities(m[2] ?? m[3] ?? '')
  return r
}

const ganz = (s: string | undefined) => (s && /^\d+$/.test(s.trim()) ? Number(s) : NaN)

/** Liest eine Labor-XML (Laborabrechnungsdaten 4.x) und prüft Pflichtfelder und Summen. */
export function laborXmlLesen(text: string): LaborXml {
  const fehler: string[] = []
  const warnungen: string[] = []
  const xml = text.replace(/^\uFEFF/, '').replace(/<!--[\s\S]*?-->/g, '')
  const wurzel = /<Laborabrechnung\b([^>]*)>/.exec(xml)
  const rechnungTag = /<Rechnung\b([^>]*)>/.exec(xml)
  if (!wurzel || !rechnungTag) {
    return { version: '', laborname: '', herstellungsort: '', abrechnungsbereich: '', lieferdatum: '', rechnungsnummer: '', auftragsnummer: '', netto: 0, mwst: 0, brutto: 0, positionen: [], fehler: ['Keine Laborabrechnungsdaten: Element <Laborabrechnung>/<Rechnung> fehlt.'], warnungen }
  }
  const version = attribute(wurzel[1]).Version ?? ''
  if (!/^4\.\d$/.test(version)) warnungen.push(`Schnittstellenversion ${version || 'unbekannt'} – erwartet wird 4.x (aktuell ${XML_VERSION}).`)
  const r = attribute(rechnungTag[1])
  for (const feld of ['Laborname', 'Herstellungsort', 'Abrechnungsbereich', 'Laborlieferdatum', 'Laborrechnungsnummer', 'Auftragsnummer', 'Gesamtbetrag_netto', 'Mehrwertsteuer_gesamt', 'Gesamtbetrag_brutto'])
    if (r[feld] === undefined) fehler.push(`Pflichtattribut ${feld} fehlt.`)

  const positionen: XmlPosition[] = []
  let summeGruppen = 0
  let summeMwst = 0
  for (const g of xml.matchAll(/<MWST-Gruppe\b([^>]*)>([\s\S]*?)<\/MWST-Gruppe>/g)) {
    const ga = attribute(g[1])
    const satz = ganz(ga.Mehrwertsteuersatz)
    let summe = 0
    for (const p of g[2].matchAll(/<Position\b([^>]*?)\/?>/g)) {
      const pa = attribute(p[1])
      const art = pa.Art as PositionsArt
      const einzel = ganz(pa.Einzelpreis)
      const menge = ganz(pa.Menge)
      if (!ART.includes(art)) { fehler.push(`Unbekannte Positionsart „${pa.Art}“.`); continue }
      if (Number.isNaN(einzel) || Number.isNaN(menge) || menge === 0) { fehler.push(`Position „${pa.Beschreibung ?? ''}“: Einzelpreis/Menge ungültig.`); continue }
      if (art === 'BEL' && !/^\d{4}$/.test(pa.Nummer ?? '')) fehler.push(`BEL-Position „${pa.Beschreibung ?? ''}“ ohne gültige vierstellige Nummer.`)
      const betragCent = Math.round((einzel * menge) / 1000) * (art === 'RBT' ? -1 : 1)
      summe += betragCent
      positionen.push({
        art, nummer: art === 'BEL' ? pa.Nummer : undefined, beschreibung: pa.Beschreibung ?? '',
        einzelpreis: einzel / 100, menge: menge / 1000, betrag: betragCent / 100, mwstSatz: Number.isNaN(satz) ? 0 : satz / 10,
      })
    }
    const zw = ganz(ga.Zwischensumme_netto)
    if (!Number.isNaN(zw) && Math.abs(zw - summe) > 1) warnungen.push(`MWST-Gruppe ${satz / 10} %: Summe der Positionen ${(summe / 100).toFixed(2)} € ≠ Zwischensumme ${(zw / 100).toFixed(2)} €.`)
    summeGruppen += Number.isNaN(zw) ? summe : zw
    summeMwst += ganz(ga.Mehrwertsteuerbetrag) || 0
  }
  if (!positionen.length) fehler.push('Die Datei enthält keine Positionen.')
  const netto = ganz(r.Gesamtbetrag_netto)
  const mwst = ganz(r.Mehrwertsteuer_gesamt)
  const brutto = ganz(r.Gesamtbetrag_brutto)
  if (!Number.isNaN(netto) && netto !== summeGruppen) warnungen.push(`Gesamtbetrag netto ${(netto / 100).toFixed(2)} € ≠ Summe der MWST-Gruppen ${(summeGruppen / 100).toFixed(2)} €.`)
  if (!Number.isNaN(mwst) && mwst !== summeMwst) warnungen.push('Mehrwertsteuer gesamt ≠ Summe der Mehrwertsteuerbeträge der Gruppen.')
  if (!Number.isNaN(brutto) && brutto !== netto + mwst) warnungen.push('Gesamtbetrag brutto ≠ netto + Mehrwertsteuer.')
  if (r.Auftragsnummer && !auftragsnummerGueltig(r.Auftragsnummer)) warnungen.push(`Auftragsnummer „${r.Auftragsnummer}“ entspricht nicht dem Format der Version 4 (Prüfziffer).`)
  if (r.Herstellungsort && !/^D-/.test(r.Herstellungsort)) warnungen.push(`Herstellungsort im Ausland: ${r.Herstellungsort}.`)
  const software = [r.Laborsoftwarehersteller, r.Laborsoftware, r.Laborsoftwareversion].filter(Boolean).join(' ')

  return {
    version, laborname: r.Laborname ?? '', herstellungsort: r.Herstellungsort ?? '', abrechnungsbereich: r.Abrechnungsbereich ?? '',
    lieferdatum: r.Laborlieferdatum ?? '', rechnungsnummer: r.Laborrechnungsnummer ?? '', auftragsnummer: r.Auftragsnummer ?? '',
    software: software || undefined,
    netto: (Number.isNaN(netto) ? summeGruppen : netto) / 100, mwst: (Number.isNaN(mwst) ? summeMwst : mwst) / 100,
    brutto: (Number.isNaN(brutto) ? summeGruppen + summeMwst : brutto) / 100,
    positionen, fehler, warnungen,
  }
}

/** Zeile der Laborrechnung, wie ein Plan sie führt: BEL mit Nummer, NBL mit der BEB-Nummer am Textanfang, sonst Material */
export interface RechnungsZeile {
  ebene: 'BEL' | 'BEB' | 'MAT'
  nr: string
  text: string
  /** Euro je Einheit, bei Rabatt negativ */
  preis: number
  anzahl: number
}

export function rechnungsZeile(p: XmlPosition): RechnungsZeile {
  if (p.art === 'BEL') return { ebene: 'BEL', nr: p.nummer ?? '', text: p.beschreibung, preis: p.einzelpreis, anzahl: p.menge }
  if (p.art === 'NBL') {
    const nr = /^\s*(\d{4})\b/.exec(p.beschreibung)?.[1] ?? ''
    return { ebene: 'BEB', nr, text: p.beschreibung.replace(/^\s*\d{4}\s*/, '') || p.beschreibung, preis: p.einzelpreis, anzahl: p.menge }
  }
  const rabatt = p.art === 'RBT'
  return {
    ebene: 'MAT', nr: '', preis: rabatt ? -p.einzelpreis : p.einzelpreis, anzahl: p.menge,
    text: `${rabatt ? 'Rabatt' : p.art === 'EDM' ? 'Edelmetall' : 'Material'}: ${p.beschreibung}`,
  }
}

/** Fremdlabor des Plans nach dem Einlesen der Rechnung: Name und Auftragsnummer bleiben, wenn sie schon stehen */
export function fremdlaborMitRechnung(fl: Fremdlabor, x: LaborXml, datei: string): Fremdlabor {
  return {
    ...fl,
    name: x.laborname || fl.name,
    auftragsnummer: fl.auftragsnummer || x.auftragsnummer,
    import: {
      datei, eingelesen: new Date().toISOString().slice(0, 10), rechnungsnummer: x.rechnungsnummer, lieferdatum: x.lieferdatum,
      herstellungsort: x.herstellungsort, abrechnungsbereich: x.abrechnungsbereich, netto: x.netto, mwst: x.mwst, brutto: x.brutto,
      software: x.software,
    },
  }
}
