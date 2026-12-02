import type { HkpPlan, Position } from '../types'
import { belNrNorm, laborVon, runden, type BerechnetePosition, type Listen } from './berechnung'
import { kzvNachNr } from '../data/kzv'
import {
  auftragsnummerBilden, fremdlaborMitRechnung, laborXmlSchreiben, materialArt, rechnungsZeile, type AuftragZeile, type LaborXml,
} from './laborabrechnung'

/** Format, Prüfziffer und Lesen der Labor-XML gelten für alle Planer mit Fremdlabor (_gemeinsam/src/engine/laborabrechnung.ts) */
export { XML_VERSION, auftragsnummerGueltig, laborXmlLesen, pruefziffer } from './laborabrechnung'
export type { LaborXml, PositionsArt, XmlPosition } from './laborabrechnung'

/** Auftragsnummer des Plans: Planidentifikation ist die Antragsnummer, sonst das Ausstellungsdatum */
export function auftragsnummerErzeugen(plan: HkpPlan, zaehler = 1): string {
  return auftragsnummerBilden({
    zahnarztNr: plan.verwaltung.zahnarztNr, plz: plan.einstellungen.praxisPlz, patient: plan.patient, zaehler,
    planId: (plan.verwaltung.antragsnummer.replace(/[^A-Za-z0-9]/g, '') || plan.verwaltung.ausstellungsdatum.replace(/\D/g, '').slice(2)).slice(0, 12),
    laufendeNr: plan.fremdlabor.laufendeNr,
  })
}

const BEREICHE: [RegExp, string][] = [
  [/sachsen-anhalt|sachsen anhalt/i, 'SAN'], [/niedersachsen/i, 'NS'], [/sachsen/i, 'SA'], [/bayern/i, 'BY'],
  [/berlin/i, 'BE'], [/brandenburg/i, 'BBG'], [/baden|w(ü|ue)rttemberg/i, 'BW'], [/bremen/i, 'HB'], [/hamburg/i, 'HH'],
  [/hessen/i, 'HS'], [/mecklenburg|vorpommern/i, 'MVO'], [/nordrhein/i, 'NR'], [/rheinland|pfalz/i, 'RP'],
  [/saarland/i, 'SAA'], [/schleswig|holstein/i, 'SH'], [/th(ü|ue)ringen/i, 'TH'], [/westfalen|lippe/i, 'WL'],
]

/** Abrechnungsbereich (KZV-Bereich) aus dem Namen der BEL-Liste */
export function abrechnungsbereich(listen: Listen): string {
  const kzv = listen.bel?.kzv ? kzvNachNr(listen.bel.kzv) : undefined
  if (kzv) return kzv.bereich
  const text = `${listen.bel?.id ?? ''} ${listen.bel?.name ?? ''}`
  return BEREICHE.find(([re]) => re.test(text))?.[1] ?? 'BY'
}

/**
 * Erstellt die Auftrags-/KVA-Datei für das Fremdlabor im Format der Laborabrechnungsdaten 4.5.
 * Enthält alle Fremdlabor-Positionen mit den vorläufigen Preisen; das Labor gibt sie mit seinen Preisen zurück.
 */
export function laborXmlErstellen(plan: HkpPlan, positionen: BerechnetePosition[], listen: Listen, auftragsnummer: string): string {
  const fremd = positionen.filter((p) => p.labor === 'fremd' && !p.material && (p.ebene === 'BEL' || p.ebene === 'BEB' || p.ebene === 'MAT'))
  const zeilen = fremd.map((p): AuftragZeile => ({
    art: p.ebene === 'BEL' ? 'BEL' : p.ebene === 'BEB' ? 'NBL' : materialArt(p.bezeichnung, p.einzelpreis),
    nummer: p.ebene === 'BEL' ? belNrNorm(p.nr) : undefined,
    text: p.ebene === 'BEB' && p.nr ? `${p.nr} ${p.bezeichnung}` : p.bezeichnung || 'Material',
    einzelpreis: p.einzelpreis, anzahl: p.anzahl,
  }))
  return laborXmlSchreiben({
    kommentar: 'Auftrag / Kostenvoranschlag aus dem HKP-Planer – vorläufige Preise, bitte durch die Laborpreise ersetzen',
    laborname: plan.fremdlabor.name, herstellungsort: plan.verwaltung.herstellungsort, abrechnungsbereich: abrechnungsbereich(listen),
    auftragsnummer, mwstSatz: plan.einstellungen.mwstLabor,
  }, zeilen)
}

let zaehler = 0
const xmlId = () => `xml-${Date.now().toString(36)}-${(zaehler++).toString(36)}`

/**
 * Ersetzt alle Fremdlabor-Positionen des Plans durch die Positionen der Labor-XML.
 * Zahnangaben werden von geplanten Positionen mit gleicher Nummer übernommen (die XML enthält keine Zähne).
 */
export function laborXmlUebernehmen(plan: HkpPlan, x: LaborXml, datei: string): { plan: HkpPlan; meldungen: string[] } {
  const meldungen = [...x.warnungen]
  const istFremd = (p: Position) => laborVon(p, plan) === 'fremd'
  const bisher = plan.positionen.filter(istFremd)
  const zahnFuer = (ebene: Position['ebene'], nr: string) =>
    [...new Set(bisher.filter((p) => p.ebene === ebene && p.nr && belNrNorm(p.nr).padStart(4, '0') === nr.padStart(4, '0')).map((p) => p.zahn).filter(Boolean))].join(',')

  const neu: Position[] = x.positionen.map((p) => {
    const z = rechnungsZeile(p)
    return {
      id: xmlId(), anzahl: z.anzahl, preis: z.preis, labor: 'fremd' as const, ausXml: true,
      ebene: z.ebene, nr: z.nr, zahn: z.ebene !== 'MAT' && z.nr ? zahnFuer(z.ebene, z.nr) : '', text: z.text,
    }
  })

  const fl = plan.fremdlabor
  if (fl.auftragsnummer && x.auftragsnummer && fl.auftragsnummer !== x.auftragsnummer)
    meldungen.push(`Auftragsnummer der Datei (${x.auftragsnummer}) weicht vom Plan (${fl.auftragsnummer}) ab.`)
  const satz = plan.einstellungen.mwstLabor
  if (x.positionen.some((p) => p.mwstSatz !== satz)) meldungen.push(`Die Laborrechnung enthält einen anderen Mehrwertsteuersatz als ${satz} %.`)
  let herstellungsort = plan.verwaltung.herstellungsort
  const ortLabor = x.herstellungsort.replace(/^D-/, 'D ')
  if (ortLabor.trim() && ortLabor.trim() !== 'D' && ortLabor !== herstellungsort) {
    meldungen.push(`Herstellungsort aus der Laborrechnung übernommen: ${ortLabor}.`)
    herstellungsort = ortLabor
  }
  meldungen.unshift(`${x.positionen.length} Positionen aus ${datei} übernommen (Rechnung ${x.rechnungsnummer}, ${runden(x.netto).toFixed(2)} € netto).`)

  return {
    plan: {
      ...plan,
      verwaltung: { ...plan.verwaltung, herstellungsort },
      positionen: [...plan.positionen.filter((p) => !istFremd(p)), ...neu],
      fremdlabor: fremdlaborMitRechnung(fl, x, datei),
    },
    meldungen,
  }
}
