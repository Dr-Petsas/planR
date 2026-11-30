/**
 * Antwort der Zählabfrage aus DS-Win (Bridge, /hkps/zaehlung/ehealth): Wie oft kommt welcher Kassenstand, welche
 * Feldbelegung und welcher Stand eines e-health-Dokuments vor. PlanR gibt die Antwort nur weiter, wenn sie nichts als
 * Anzahlen, feste Wörter und kurze Kennzeichen enthält. Ein Name, eine Nummer als Text oder ein Datum lässt die ganze
 * Antwort durchfallen, ebenso jede Anzahl zwischen 1 und der Mindestzahl.
 */

/** Unter dieser Anzahl nennt die Antwort keine Zahl, keinen einzelnen Wert und keine Kombination von Merkmalen. */
export const ZAEHLUNG_MINDESTZAHL = 5

/** Aufbau der Antwort und der Tabellen: Zahlen, die keine Pläne, Antworten oder Dokumente zählen. */
const AUFBAU = new Set(['fassung', 'mindestzahl', 'praxisordner', 'laenge', 'weitereFelder'])

/** Nur unter diesen Schlüsseln steht eine Anzahl. Statt 1 bis 4 steht dort „wenige“, statt „alle bis auf 1 bis 4“ „fastAlle“. */
const ANZAHL = new Set(['anzahl', 'seltenAnzahl', 'aktiv', 'saetze', 'geloescht', 'eins', 'zwei', 'drei', 'mehr'])
const KNAPP = new Set(['wenige', 'fastAlle'])

const SCHLUESSEL = new Set([
  ...AUFBAU, ...ANZAHL,
  'tabellen', 'tabelle', 'vorhanden', 'zuGross', 'felder', 'feld', 'art', 'fehlen', 'weitere',
  'plaene', 'antworten', 'dokumente', 'werte', 'wert', 'selten', 'seltenMit', 'belegt', 'gruppen', 'merkmale', 'zeilen',
  'abrechnung', 'zuschuss', 'antrag', 'wna', 'ehkp', 'antragsnummer', 'ursprung', 'eingliederung', 'gutachter', 'alter',
  'ehealth', 'dokumentStatus', 'antwortStatus', 'dokument', 'type', 'subtype', 'status', 'verarb',
  'verbindung', 'weg', 'dokumentType', 'gegenPlan', 'folgen', 'von', 'nach', 'jePlan',
  'stand', 'antwort', 'praxis', 'quartal', 'quartalStatus', 'form', 'pnr', 'patient', 'filter', 'gelesen', 'archiv', 'fehler',
  'antwortVerbindung', 'pkAntwort', 'antinr', 'emlinr', 'guid', 'bezug', 'dokuref', 'bezugType', 'verweise', 'stornoref',
])

const WOERTER = new Set([
  'leer', 'kein', 'fehlt', 'breit', 'unlesbar', 'ohne', 'bis3Monate', 'bis1Jahr', 'bis3Jahre', 'aelter',
  'passt', 'mehrere', 'plan', 'plannummer', 'erstellt', 'signiert', 'gesendet', 'storniert',
  'aktuell', 'vorig', 'frueher', 'spaeter',
  'HKPPLAN', 'EHEALTHANT', 'GUIDDAT',
  'STATUS', 'WNA', 'EHKP', 'EXML', 'SEND', 'GA', 'GUEB', 'HKP24', 'TYPE', 'SUBTYPE', 'VERARB',
  'ANTRAG', 'ZUSCHUSS', 'EINGLIED', 'ABRECH', 'GUTACHTER', 'USCHRIFT', 'LETZTEAEND', 'ANTRAGNR', 'UANTRAG', 'MITNR', 'UMITNR', 'URHKPNR',
  'PK', 'PLANNR', 'PRAXIS', 'DATUM', 'ZEIT', 'GUID', 'EMLINR', 'DATA', 'MAILBODY', 'EXTFILE',
  'GELESEN', 'ARCHIV', 'EPASTATUS', 'GTYPE', 'BEKVART', 'KIMINDEX', 'PVSWECHSEL',
  'PATNR', 'PNR', 'SIGNDATE', 'SENDEDAT', 'STORNDAT', 'TIMEOUTDAT', 'DRUCKDAT', 'ANTINR', 'PK_ANTWORT', 'DOKUREF', 'STORNOREF',
  'SIGNEDDATA', 'ERRORMSG', 'SIGSTATUS', 'PDF', 'FREMDNR',
])

const kennzeichenZeichen = (c: string) => (c >= '0' && c <= '9') || (c >= 'A' && c <= 'Z') || (c >= 'a' && c <= 'z') || 'ÄÖÜäöüß'.includes(c)

/** Festes Wort, Merkmalname, Kennzeichen aus höchstens zwei Buchstaben oder Ziffern, oder die Form eines längeren Werts. */
export function zaehlungText(s: string): boolean {
  if (WOERTER.has(s) || SCHLUESSEL.has(s)) return true
  if (s.length >= 1 && s.length <= 2) return [...s].every(kennzeichenZeichen)
  if (!s.startsWith('form:')) return false
  const form = s.endsWith('+') ? s.slice(5, -1) : s.slice(5)
  return form.length >= 1 && form.length <= 8 && [...form].every((c) => c === '9' || c === 'A' || c === '?')
}

const istObjekt = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x)

/**
 * true, wenn die Antwort nur aus erlaubten Schlüsseln, Anzahlen, Wahrheitswerten, null und erlaubten Texten besteht,
 * keine Anzahl zwischen 1 und der Mindestzahl nennt und keine Zeile ohne volle Anzahl einen Wert oder ein Merkmal.
 */
export function zaehlungSicher(daten: unknown): boolean {
  if (!istObjekt(daten)) return false
  const mindest = daten.mindestzahl
  if (typeof mindest !== 'number' || !Number.isInteger(mindest) || mindest < ZAEHLUNG_MINDESTZAHL) return false
  let knoten = 0
  const pruefen = (x: unknown, tiefe: number, unter: string, inZeilen: boolean): boolean => {
    if (++knoten > 50_000 || tiefe > 8) return false
    if (x === null || typeof x === 'boolean') return true
    if (typeof x === 'number') {
      // Kein Datum als Zahl (19630417): So viele Sätze hat keine Praxis.
      if (!Number.isInteger(x) || x < 0 || x > 5_000_000) return false
      return AUFBAU.has(unter) || (ANZAHL.has(unter) && (x === 0 || x >= mindest))
    }
    if (typeof x === 'string') return KNAPP.has(x) ? ANZAHL.has(unter) : zaehlungText(x)
    if (Array.isArray(x)) return x.every((e) => pruefen(e, tiefe + 1, '', inZeilen))
    if (!istObjekt(x)) return false
    const voll = typeof x.anzahl === 'number' && x.anzahl >= mindest
    if ('wert' in x && !voll) return false
    if (inZeilen && !voll && Object.entries(x).some(([k, v]) => k !== 'anzahl' && v !== null)) return false
    return Object.entries(x).every(([k, v]) => SCHLUESSEL.has(k) && pruefen(v, tiefe + 1, k, k === 'zeilen'))
  }
  return pruefen(daten, 0, '', false)
}
