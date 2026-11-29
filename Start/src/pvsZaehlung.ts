/**
 * Antwort der Zählabfrage aus DS-Win (Bridge, /hkps/zaehlung): Wie oft kommt welcher Kassenstand und welche
 * Feldbelegung vor. PlanR gibt die Antwort nur weiter, wenn sie nichts als Anzahlen, feste Wörter und kurze
 * Kennzeichen enthält. Ein Name, eine Nummer als Text oder ein Datum lässt die ganze Antwort durchfallen.
 */

/** Unter dieser Anzahl nennt die Antwort keinen einzelnen Wert und keine Kombination von Merkmalen. */
export const ZAEHLUNG_MINDESTZAHL = 5

const SCHLUESSEL = new Set([
  'mindestzahl', 'praxisordner', 'tabellen', 'tabelle', 'vorhanden', 'saetze', 'geloescht', 'felder', 'feld', 'art', 'laenge',
  'fehlen', 'weitereFelder', 'plaene', 'plaene2', 'aktiv', 'werte', 'wert', 'anzahl', 'selten', 'seltenAnzahl', 'belegt',
  'gruppen', 'merkmale', 'zeilen', 'abrechnung', 'zuschuss', 'antrag', 'wna', 'ehkp', 'ehkpStatus', 'antragsnummer',
  'ursprung', 'eingliederung', 'gutachter', 'alter', 'ohnePlan', 'plaeneMitMehrerenSaetzen', 'verlauf', 'eintraegeJePlan',
  'eins', 'zwei', 'drei', 'mehr', 'folgen', 'von', 'nach', 'ehkpGegenVerlauf', 'letzterVerlauf', 'antworten', 'mitPlan',
  'antwortenJePlan', 'type', 'subtype', 'status', 'verarb',
])

const WOERTER = new Set([
  'leer', 'kein', 'fehlt', 'breit', 'unlesbar', 'ohne', 'bis3Monate', 'bis1Jahr', 'bis3Jahre', 'aelter',
  'HKPPLAN', 'HKPPLAN2', 'EHKP', 'EHKPSTATUS', 'EHEALTHANT', 'LETZTER',
  'STATUS', 'WNA', 'EXML', 'SEND', 'GA', 'GUEB', 'HKP24', 'PLAN_OK', 'PA_OK', 'TYPE', 'SUBTYPE', 'VERARB',
  'ANTRAG', 'ZUSCHUSS', 'EINGLIED', 'ABRECH', 'GUTACHTER', 'USCHRIFT', 'LETZTEAEND', 'ANTRAGNR', 'UANTRAG',
  'MITNR', 'UMITNR', 'URHKPNR', 'E_DATUM', 'G_DATUM', 'HKPNR', 'EHKP_ID', 'DATUM', 'PLANNR', 'PRAXIS',
])

const buchstabeOderZiffer = (c: string) => (c >= '0' && c <= '9') || (c >= 'A' && c <= 'Z') || (c >= 'a' && c <= 'z')

/** Festes Wort, Merkmalname, Kennzeichen aus höchstens zwei Buchstaben oder Ziffern, oder die Form eines längeren Werts. */
export function zaehlungText(s: string): boolean {
  if (WOERTER.has(s) || SCHLUESSEL.has(s)) return true
  if (s.length >= 1 && s.length <= 2) return [...s].every(buchstabeOderZiffer)
  if (!s.startsWith('form:')) return false
  const form = s.endsWith('+') ? s.slice(5, -1) : s.slice(5)
  return form.length >= 1 && form.length <= 8 && [...form].every((c) => c === '9' || c === 'A' || c === '?')
}

const istObjekt = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x)

/**
 * true, wenn die Antwort nur aus erlaubten Schlüsseln, Anzahlen, Wahrheitswerten, null und erlaubten Texten besteht
 * und keine Zeile unter der Mindestzahl einen Wert oder ein Merkmal nennt.
 */
export function zaehlungSicher(daten: unknown): boolean {
  if (!istObjekt(daten)) return false
  const mindest = daten.mindestzahl
  if (typeof mindest !== 'number' || !Number.isInteger(mindest) || mindest < ZAEHLUNG_MINDESTZAHL) return false
  let knoten = 0
  const pruefen = (x: unknown, tiefe: number, inZeilen: boolean): boolean => {
    if (++knoten > 50_000 || tiefe > 8) return false
    if (x === null || typeof x === 'boolean') return true
    // Kein Datum als Zahl (19630417): So viele Sätze hat keine Praxis.
    if (typeof x === 'number') return Number.isInteger(x) && x >= 0 && x <= 5_000_000
    if (typeof x === 'string') return zaehlungText(x)
    if (Array.isArray(x)) return x.every((e) => pruefen(e, tiefe + 1, inZeilen))
    if (!istObjekt(x)) return false
    const klein = typeof x.anzahl === 'number' && x.anzahl < mindest
    if ('wert' in x && (klein || typeof x.anzahl !== 'number')) return false
    if (inZeilen && (klein || typeof x.anzahl !== 'number') && Object.entries(x).some(([k, v]) => k !== 'anzahl' && v !== null)) return false
    return Object.entries(x).every(([k, v]) => SCHLUESSEL.has(k) && pruefen(v, tiefe + 1, k === 'zeilen'))
  }
  return pruefen(daten, 0, false)
}
