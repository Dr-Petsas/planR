import type { Einstellungen, Fremdlabor, Labor, Laborwahl, Plan, Position } from '../types'
import { kzvAusPlz, kzvNachNr } from '../../../HKP/src/data/kzv'
import { laborVon, positionen, runden, type Kalkulation } from './berechnung'
import {
  auftragsnummerBilden, fremdlaborMitRechnung, laborXmlSchreiben, leeresFremdlabor, materialArt, rechnungsZeile, type AuftragZeile, type LaborXml,
} from './laborabrechnung'

/** Format, Prüfziffer und Lesen der Labor-XML sind dieselben wie im HKP-Planer (_gemeinsam/src/engine/laborabrechnung.ts) */
export { XML_VERSION, auftragsnummerGueltig, laborXmlLesen } from './laborabrechnung'

export const fremdlaborVon = (plan: Pick<Plan, 'fremdlabor'>): Fremdlabor => plan.fremdlabor ?? leeresFremdlabor()

/** Auftragsnummer des Kostenvoranschlags: Planidentifikation ist seine Nummer, sonst das Datum */
export function auftragsnummerErzeugen(plan: Plan, e: Einstellungen, zaehler = 1): string {
  return auftragsnummerBilden({
    zahnarztNr: e.praxis.zahnarztNr, plz: e.praxis.plz, patient: plan.patient, zaehler,
    planId: (plan.nummer.replace(/[^A-Za-z0-9]/g, '') || plan.datum.replace(/\D/g, '').slice(2)).slice(0, 12),
    laufendeNr: fremdlaborVon(plan).laufendeNr,
  })
}

/** Abrechnungsbereich (KZV-Bereich) der Praxis: fest gewählte KZV, sonst aus der Praxis-PLZ */
export function abrechnungsbereich(e: Einstellungen): string {
  return kzvNachNr(e.praxis.kzvNr || kzvAusPlz(e.praxis.plz))?.bereich ?? 'BY'
}

/**
 * Auftrags-/KVA-Datei für das Fremdlabor im Format der Laborabrechnungsdaten 4.5: die Laborleistungen des
 * Fremdlabors mit den vorläufigen Preisen; das Labor gibt sie mit seinen Preisen zurück. Kronenmaterial und
 * Konfektionszähne schätzt der Planer nur, sie stehen nicht im Auftrag (wie im HKP).
 */
export function laborXmlErstellen(plan: Plan, kalk: Kalkulation, e: Einstellungen, auftragsnummer: string): string {
  const zeilen = kalk.labor.filter((z) => z.labor === 'fremd' && !z.material).map((z): AuftragZeile => ({
    art: z.ausXml ?? (z.ebene === 'BEB' ? 'NBL' : materialArt(z.text, z.einzel)),
    nummer: z.ausXml === 'BEL' ? z.nr : undefined,
    text: z.ebene === 'BEB' && z.ausXml !== 'BEL' && z.nr ? `${z.nr} ${z.text}` : z.text || 'Material',
    einzelpreis: z.einzel, anzahl: z.anzahl,
  }))
  return laborXmlSchreiben({
    kommentar: 'Auftrag / Kostenvoranschlag aus dem Privat-ZE-Planer – vorläufige Preise, bitte durch die Laborpreise ersetzen',
    laborname: fremdlaborVon(plan).name, herstellungsort: e.praxis.ort ? `D ${e.praxis.ort}` : '', abrechnungsbereich: abrechnungsbereich(e),
    auftragsnummer, mwstSatz: e.mwst,
  }, zeilen)
}

let zaehler = 0
const xmlId = () => `xml-${Date.now().toString(36)}-${(zaehler++).toString(36)}`

/**
 * Übernimmt die Rechnung bzw. den Kostenvoranschlag des Fremdlabors: deren Zeilen stehen danach als Positionen
 * im Plan und ersetzen, was der Plan dem Fremdlabor bisher zurechnete. BEL-Zeilen behalten ihre BEL-Nummer.
 * Zahnangaben kommen von geplanten Positionen mit gleicher Nummer (die XML enthält keine Zähne).
 */
export function laborXmlUebernehmen(plan: Plan, x: LaborXml, datei: string, e: Einstellungen): { plan: Plan; meldungen: string[] } {
  const meldungen = [...x.warnungen]
  const istFremd = (p: Position) => laborVon(p, plan) === 'fremd'
  const bisher = positionen({ ...plan, fremdlabor: { ...fremdlaborVon(plan), import: undefined } }).positionen.filter(istFremd)
  const zahnFuer = (nr: string) => [...new Set(bisher.filter((p) => p.ebene === 'BEB' && !p.ausXml && p.nr === nr).map((p) => p.zahn).filter(Boolean))].join(',')

  const neu: Position[] = x.positionen.map((p) => {
    const z = rechnungsZeile(p)
    return {
      id: xmlId(), ebene: z.ebene === 'MAT' ? 'MAT' : 'BEB', nr: z.nr, zahn: z.ebene === 'BEB' && z.nr ? zahnFuer(z.nr) : '',
      anzahl: z.anzahl, preis: z.preis, text: z.text, labor: 'fremd', ausXml: p.art,
    }
  })

  const fl = fremdlaborVon(plan)
  if (fl.auftragsnummer && x.auftragsnummer && fl.auftragsnummer !== x.auftragsnummer)
    meldungen.push(`Auftragsnummer der Datei (${x.auftragsnummer}) weicht vom Plan (${fl.auftragsnummer}) ab.`)
  if (x.positionen.some((p) => p.mwstSatz !== e.mwst)) meldungen.push(`Die Laborrechnung enthält einen anderen Mehrwertsteuersatz als ${e.mwst} %.`)
  if (!bisher.length) meldungen.push('Der Plan rechnet bisher alles dem Eigenlabor zu: Die Rechnung kommt zu dessen Leistungen hinzu – Laborwahl prüfen.')
  meldungen.unshift(`${x.positionen.length} Positionen aus ${datei} übernommen (Rechnung ${x.rechnungsnummer}, ${runden(x.netto).toFixed(2)} € netto).`)

  return {
    plan: { ...plan, manuell: [...plan.manuell.filter((p) => !istFremd(p)), ...neu], fremdlabor: fremdlaborMitRechnung(fl, x, datei) },
    meldungen,
  }
}

/** Nimmt die eingelesene Rechnung zurück: Die Planung rechnet die Leistungen des Fremdlabors wieder selbst (vorläufige Preise). */
export function rechnungVerwerfen(plan: Plan): Plan {
  return { ...plan, manuell: plan.manuell.filter((p) => !p.ausXml), fremdlabor: { ...fremdlaborVon(plan), import: undefined } }
}

/**
 * Laborwahl des Plans umstellen: Alle Laborleistungen folgen der Wahl, einzelne Zuweisungen (→E / →F) entfallen.
 * Zeilen einer eingelesenen Rechnung bleiben dem Fremdlabor.
 */
export function laborUmstellen(plan: Plan, labor: Laborwahl): Plan {
  const ohne = <T extends { labor?: Labor }>(x: T): T => {
    const { labor: _weg, ...rest } = x
    return rest as T
  }
  return {
    ...plan, labor,
    anpassungen: Object.fromEntries(Object.entries(plan.anpassungen).map(([id, a]) => [id, ohne(a)]).filter(([, a]) => Object.keys(a as object).length)),
    manuell: plan.manuell.map((p) => (p.ausXml || p.ebene !== 'BEB' ? p : ohne(p))),
  }
}
