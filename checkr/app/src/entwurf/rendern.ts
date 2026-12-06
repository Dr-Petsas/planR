// Texte zusammensetzen. Fundstellen und Beträge kommen nur aus Datenbank und Rechnung.
import type { Eintrag, FallEingabe, FertigerAbsatz, FertigeBeanstandung } from '../typen.ts'
import type { Geprueft } from './pruefen.ts'
import { positionZu } from './pruefen.ts'

export const RDG_HINWEIS =
  'Rolle der Praxis: Die Praxis erläutert fachlich ihre eigene Rechnung bzw. ihren eigenen Plan. ' +
  'Widerspruch, Einsicht in Gutachten, Ombudsmann und Klage sind Sache des Patienten; ReplyR liefert dafür nur Vorlagen, ' +
  'die der Patient selbst prüft und unterschreibt. Alle Texte sind Entwürfe und vom Zahnarzt zu prüfen.'

const euro = (n: number | null | undefined) => (typeof n === 'number' ? `${n.toFixed(2).replace('.', ',')} €` : '[Betrag prüfen]')
const faktorText = (n: number | null | undefined) => (typeof n === 'number' ? String(n).replace('.', ',') : '–')
const datumDe = (d?: string | null) => {
  const [j, m, t] = String(d ?? '').split('-')
  return j && m && t ? `${t}.${m}.${j}` : '[Datum]'
}

const EMPFEHLUNG_TEXT: Record<string, string> = {
  widersprechen: 'Kürzung fachlich nicht berechtigt – Stellungnahme',
  einspruch_obergutachten: 'Gutachter liegt fachlich falsch – kollegiale Stellungnahme, sonst Einspruch der Praxis',
  neuer_antrag_mit_aenderungen: 'Auflage berechtigt – neuer Antrag mit den Änderungen',
  nachbesserung_anbieten: 'Kostenfreie Nachbesserung anbieten',
  akzeptieren: 'Anforderung annehmen (Unterlagen nachreichen bzw. Plan anpassen)',
  einsicht_202_vvg: 'Patient verlangt Einsicht in die Stellungnahme (Vorlage); Praxis liefert Befundbericht',
  pruefen: 'Unterlagen prüfen, dann entscheiden',
  korrigieren: 'Kostenträger hat recht – Rechnung korrigieren',
  patient_informieren: 'Kürzung betrifft den Tarif/die Beihilferegel – Patient informieren',
  rueckfrage: 'Rückfrage nötig',
}

function positionsZeile(fall: FallEingabe, b: FertigeBeanstandung): string {
  const p = positionZu(fall, b.nr)
  const teile = [b.nr ?? 'Position offen']
  if (p && p.faktor != null) teile.push(`Faktor ${faktorText(p.faktor)}`)
  if (p && p.betrag > 0) teile.push(`Rechnungsbetrag ${euro(p.betrag)}`)
  if (b.kuerzung != null) teile.push(`nicht anerkannt ${euro(b.kuerzung)}`)
  return `- ${teile.join(', ')}: ${EMPFEHLUNG_TEXT[b.empfehlung] ?? b.empfehlung}`
}

function absatzText(a: FertigerAbsatz, mitZitat: boolean): string {
  if (!mitZitat || !a.zitate.length) return a.text
  return `${a.text}\n(Fundstellen: ${a.zitate.join('; ')})`
}

export function stellungnahmeText(fall: FallEingabe, g: Geprueft, datum: string | null): string | null {
  if (g.empfehlung === 'rueckfrage' || !g.absaetze.stellungnahme_praxis.length) return null
  const planDatum = fall.plan && typeof fall.plan === 'object' && typeof fall.plan.datum === 'string' ? fall.plan.datum : null
  const eigenes = fall.rechnung ? 'zur eigenen Rechnung' : fall.plan ? 'zum eigenen Plan' : ''
  const eigenesDatum = fall.rechnung?.datum ?? planDatum
  const kopf = [
    'ENTWURF – vom Zahnarzt zu prüfen und freizugeben',
    '',
    `Fachliche Stellungnahme der Praxis ${eigenes}${eigenesDatum ? ` vom ${datumDe(eigenesDatum)}` : ''}`,
    `Bezug: Ihr Schreiben vom ${datumDe(datum)}`,
    '',
  ]
  const positionen = g.beanstandungen.length ? ['Beanstandete Positionen:', ...g.beanstandungen.map((b) => positionsZeile(fall, b)), ''] : []
  const text = g.absaetze.stellungnahme_praxis.map((a) => absatzText(a, true)).join('\n\n')
  return [...kopf, ...positionen, text, '', 'Mit freundlichen Grüßen', '[Praxis]'].join('\n')
}

export function briefText(g: Geprueft): string | null {
  if (!g.absaetze.brief_patient.length) return null
  const text = g.absaetze.brief_patient.map((a) => absatzText(a, true)).join('\n\n')
  return ['ENTWURF – vom Zahnarzt zu prüfen', '', 'Guten Tag [Name],', '', text, '', 'Freundliche Grüße', '[Praxis]'].join('\n')
}

export function vorlageAus(e: Eintrag | null) {
  if (!e) return null
  return {
    textbaustein_id: e.id,
    titel: String(e.titel),
    text: String(e.text),
    hinweis: 'Vorlage für den Patienten: selbst prüfen, ausfüllen und unterschreiben. Die Praxis reicht sie nicht im Namen des Patienten ein.',
  }
}
