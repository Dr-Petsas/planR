// Strenges JSON, das das Modell liefern muss, und die Prüfung der Felder.
// Ungültige Felder werden nicht "repariert", sondern auf leer gesetzt und markiert.
import { EMPFEHLUNGEN, RECHT_WERTE, type Empfehlung, type Markierung, type ModellAbsatz, type ModellAntwort, type ModellBeanstandung } from '../typen.ts'

export const ANTWORT_SCHEMA = {
  type: 'object',
  required: ['felder', 'beanstandungen', 'empfehlung', 'rueckfrage', 'stellungnahme_praxis', 'brief_patient', 'vorlage_patient'],
  properties: {
    felder: {
      type: 'object',
      required: ['absender_art', 'kostentraeger', 'land', 'datum', 'fristen'],
      properties: {
        absender_art: { enum: ['versicherer', 'beihilfestelle', 'zusatzversicherer', 'krankenkasse', 'gutachter_kasse', 'beratungszahnarzt', 'maengelgutachter', 'unklar', null] },
        kostentraeger: { enum: ['PKV', 'Beihilfe', 'Zusatz', 'GKV', 'Privatpatient', null] },
        land: { enum: ['Bund', 'NRW', 'Bayern', 'BW', null] },
        datum: { type: ['string', 'null'], description: 'Datum des Schreibens, JJJJ-MM-TT' },
        fristen: { type: 'array', items: { type: 'object', required: ['beleg_id'], properties: { beleg_id: { type: 'string', description: 'id eines F-Eintrags aus dem Kontext' } } } },
      },
    },
    beanstandungen: {
      type: 'array',
      items: {
        type: 'object',
        required: ['nr', 'faktor', 'betrag', 'kuerzung', 'grund_stichwort', 'einwand_ids', 'empfehlung', 'kostentraeger_hat_recht', 'sicherheit'],
        properties: {
          nr: { type: ['string', 'null'], description: 'Nummer genau wie in der Rechnung, z. B. "GOZ 2080"' },
          faktor: { type: ['number', 'null'] },
          betrag: { type: ['number', 'null'], description: 'Rechnungsbetrag der Position' },
          kuerzung: { type: ['number', 'null'], description: 'nicht anerkannter Betrag' },
          grund_stichwort: { type: 'string' },
          einwand_ids: { type: 'array', items: { type: 'string' }, description: 'nur ids aus EINWAND-KANDIDATEN' },
          empfehlung: { enum: [...EMPFEHLUNGEN] },
          kostentraeger_hat_recht: { enum: [...RECHT_WERTE] },
          sicherheit: { type: 'number', minimum: 0, maximum: 1 },
          stelle: { type: ['string', 'null'], description: 'Satz oder Absatz WÖRTLICH aus dem Schreiben, in dem diese Beanstandung steht (für die Markierung)' },
        },
      },
    },
    empfehlung: { enum: [...EMPFEHLUNGEN] },
    rueckfrage: { type: 'object', required: ['noetig', 'fragen'], properties: { noetig: { type: 'boolean' }, fragen: { type: 'array', items: { type: 'string' } } } },
    stellungnahme_praxis: { $ref: '#/$defs/text' },
    brief_patient: { $ref: '#/$defs/text' },
    vorlage_patient: { type: ['object', 'null'], properties: { textbaustein_id: { type: 'string' } } },
  },
  $defs: {
    text: {
      type: 'object',
      required: ['absaetze'],
      properties: {
        absaetze: {
          type: 'array',
          items: {
            type: 'object',
            required: ['text', 'beleg_ids'],
            properties: {
              text: { type: 'string', description: 'ohne Paragraphen, Aktenzeichen, Beschlussnummern, Beträge' },
              beleg_ids: { type: 'array', items: { type: 'string' }, minItems: 1 },
              zu: { type: 'array', items: { type: 'integer' }, description: 'Nummern (ab 0) der Beanstandungen, auf die der Absatz antwortet' },
            },
          },
        },
      },
    },
  },
} as const

const ABSENDER = new Set(['versicherer', 'beihilfestelle', 'zusatzversicherer', 'krankenkasse', 'gutachter_kasse', 'beratungszahnarzt', 'maengelgutachter', 'unklar'])
const KT = new Set(['PKV', 'Beihilfe', 'Zusatz', 'GKV', 'Privatpatient'])
const LAND = new Set(['Bund', 'NRW', 'Bayern', 'BW'])

/** JSON aus der Antwort holen (Modelle setzen gern einen Codeblock darum). */
export function jsonAus(text: string): unknown {
  const a = text.indexOf('{')
  const b = text.lastIndexOf('}')
  if (a < 0 || b <= a) throw new Error('kein JSON-Objekt')
  return JSON.parse(text.slice(a, b + 1))
}

const istZahl = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x)
const zahlOderNull = (x: unknown) => (istZahl(x) ? x : null)
const strListe = (x: unknown) => (Array.isArray(x) ? x.filter((s): s is string => typeof s === 'string') : [])

export function leereAntwort(): ModellAntwort {
  return {
    felder: { absender_art: null, kostentraeger: null, land: null, datum: null, fristen: [] },
    beanstandungen: [],
    empfehlung: 'rueckfrage',
    rueckfrage: { noetig: true, fragen: [] },
    stellungnahme_praxis: { absaetze: [] },
    brief_patient: { absaetze: [] },
    vorlage_patient: null,
  }
}

export function antwortLesen(text: string): { antwort: ModellAntwort; markierungen: Markierung[] } {
  const m: Markierung[] = []
  let roh: Record<string, unknown>
  try {
    roh = jsonAus(text) as Record<string, unknown>
  } catch (e) {
    m.push({ art: 'json_ungueltig', ort: 'antwort', detail: String((e as Error).message) })
    return { antwort: leereAntwort(), markierungen: m }
  }
  const a = leereAntwort()
  const fehlt = (ort: string, detail: string) => m.push({ art: 'feld_fehlt', ort, detail })

  const f = (roh.felder ?? {}) as Record<string, unknown>
  a.felder.absender_art = typeof f.absender_art === 'string' && ABSENDER.has(f.absender_art) ? f.absender_art : null
  a.felder.kostentraeger = typeof f.kostentraeger === 'string' && KT.has(f.kostentraeger) ? (f.kostentraeger as ModellAntwort['felder']['kostentraeger']) : null
  if (f.kostentraeger != null && !a.felder.kostentraeger) fehlt('felder.kostentraeger', `ungültig: ${String(f.kostentraeger)}`)
  a.felder.land = typeof f.land === 'string' && LAND.has(f.land) ? (f.land as ModellAntwort['felder']['land']) : null
  a.felder.datum = typeof f.datum === 'string' ? f.datum : null
  a.felder.fristen = Array.isArray(f.fristen)
    ? f.fristen.filter((x) => x && typeof (x as { beleg_id?: unknown }).beleg_id === 'string').map((x) => ({ beleg_id: (x as { beleg_id: string }).beleg_id }))
    : []

  const bs = Array.isArray(roh.beanstandungen) ? roh.beanstandungen : []
  if (!Array.isArray(roh.beanstandungen)) fehlt('beanstandungen', 'keine Liste')
  a.beanstandungen = bs.map((x, i): ModellBeanstandung => {
    const b = (x ?? {}) as Record<string, unknown>
    const empf = EMPFEHLUNGEN.includes(b.empfehlung as Empfehlung) ? (b.empfehlung as Empfehlung) : null
    if (!empf) fehlt(`beanstandungen[${i}].empfehlung`, `ungültig: ${String(b.empfehlung)}`)
    const recht = RECHT_WERTE.includes(b.kostentraeger_hat_recht as (typeof RECHT_WERTE)[number]) ? (b.kostentraeger_hat_recht as ModellBeanstandung['kostentraeger_hat_recht']) : 'offen'
    const sicherheit = istZahl(b.sicherheit) && b.sicherheit >= 0 && b.sicherheit <= 1 ? b.sicherheit : 0
    if (!istZahl(b.sicherheit)) fehlt(`beanstandungen[${i}].sicherheit`, 'fehlt')
    return {
      nr: typeof b.nr === 'string' && b.nr.trim() ? b.nr.trim() : null,
      faktor: zahlOderNull(b.faktor),
      betrag: zahlOderNull(b.betrag),
      kuerzung: zahlOderNull(b.kuerzung),
      grund_stichwort: typeof b.grund_stichwort === 'string' ? b.grund_stichwort.slice(0, 300) : '',
      einwand_ids: strListe(b.einwand_ids),
      empfehlung: empf ?? 'rueckfrage',
      kostentraeger_hat_recht: recht,
      sicherheit,
      stelle: typeof b.stelle === 'string' && b.stelle.trim() ? b.stelle.trim().slice(0, 2000) : null,
    }
  })

  a.empfehlung = EMPFEHLUNGEN.includes(roh.empfehlung as Empfehlung) ? (roh.empfehlung as Empfehlung) : 'rueckfrage'
  const r = (roh.rueckfrage ?? {}) as Record<string, unknown>
  a.rueckfrage = { noetig: r.noetig === true, fragen: strListe(r.fragen).slice(0, 10) }

  const absaetze = (x: unknown, ort: string): ModellAbsatz[] => {
    const liste = (x as { absaetze?: unknown })?.absaetze
    if (!Array.isArray(liste)) return []
    return liste.map((p, i) => {
      const q = (p ?? {}) as Record<string, unknown>
      if (typeof q.text !== 'string') fehlt(`${ort}[${i}].text`, 'fehlt')
      const zu = Array.isArray(q.zu) ? q.zu.filter((n): n is number => Number.isInteger(n) && (n as number) >= 0) : []
      return { text: typeof q.text === 'string' ? q.text : '', beleg_ids: strListe(q.beleg_ids), ...(zu.length ? { zu } : {}) }
    })
  }
  a.stellungnahme_praxis = { absaetze: absaetze(roh.stellungnahme_praxis, 'stellungnahme_praxis') }
  a.brief_patient = { absaetze: absaetze(roh.brief_patient, 'brief_patient') }
  const v = roh.vorlage_patient as Record<string, unknown> | null | undefined
  a.vorlage_patient = v && typeof v.textbaustein_id === 'string' ? { textbaustein_id: v.textbaustein_id } : null
  return { antwort: a, markierungen: m }
}
