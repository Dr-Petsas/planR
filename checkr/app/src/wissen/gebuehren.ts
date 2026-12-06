// Gebührenverzeichnis aus wissen/gebuehren.jsonl: Nummer nachschlagen und Betrag nach der Formel
// der Wissensbasis rechnen (README "Beträge im Gebührenverzeichnis"): ganzzahlig, gerundet nach der
// Multiplikation mit dem Faktor.
import type { Eintrag } from '../typen.ts'
import type { Wissen } from './laden.ts'

export interface NummerTeile {
  verzeichnis: 'GOZ' | 'GOÄ'
  nummer: string
  analog: boolean
}

/**
 * Zerlegt eine Positionsnummer aus Rechnung oder Modellfeld ("GOZ 2060a", "GOÄ 5000") in ihre Teile.
 * Das ist Prüfung eines strukturierten Feldes, kein Verstehen von Brieftext.
 */
export function nummerTeile(nr: string | null | undefined): NummerTeile | null {
  const s = String(nr ?? '').trim()
  const [vz, rest] = [s.slice(0, s.indexOf(' ')), s.slice(s.indexOf(' ') + 1).trim()]
  const verzeichnis = vz === 'GOZ' ? 'GOZ' : vz === 'GOÄ' || vz === 'GOAE' ? 'GOÄ' : null
  if (!verzeichnis || !rest) return null
  const analog = rest.endsWith('a')
  const nummer = analog ? rest.slice(0, -1) : rest
  if (!nummer || [...nummer].some((c) => c < '0' || c > '9')) return null
  return { verzeichnis, nummer, analog }
}

export const gebuehrId = (t: NummerTeile) => `GZ-${t.verzeichnis === 'GOZ' ? 'GOZ' : 'GOAE'}-${t.nummer}`

export function gebuehrEintrag(w: Wissen, nr: string | null | undefined): Eintrag | undefined {
  const t = nummerTeile(nr)
  return t ? w.nachId.get(gebuehrId(t)) : undefined
}

const PUNKTWERT_MILLIONSTEL_CENT: Record<string, number> = { GOZ: 562421, 'GOÄ': 582873 }

/** Betrag in Cent für einmal die Leistung: (Punktzahl × Punktwert × Faktor·10 + 500000) div 1000000. */
export function betragCent(punktzahl: number, verzeichnis: 'GOZ' | 'GOÄ', faktor: number): number {
  const pw = PUNKTWERT_MILLIONSTEL_CENT[verzeichnis]
  const f10 = Math.round(faktor * 10)
  return Math.floor((punktzahl * pw * f10 + 500000) / 1000000)
}

export interface GebuehrPruefung {
  nr: string
  gefunden: boolean
  analog: boolean
  erwartet: number | null
  rechnung: number
  abweichung: boolean
  hinweis: string
}

/**
 * Vergleicht den Rechnungsbetrag einer Position mit dem Gebührenverzeichnis.
 * Analognummern: Betrag der Bezugsnummer (gleiche Punktzahl), deshalb mit Hinweis.
 */
export function gebuehrPruefen(w: Wissen, p: { nr: string; faktor: number | null; anzahl?: number; betrag: number }): GebuehrPruefung | null {
  const t = nummerTeile(p.nr)
  if (!t || p.faktor == null) return null
  const e = w.nachId.get(gebuehrId(t))
  if (!e) return { nr: p.nr, gefunden: false, analog: t.analog, erwartet: null, rechnung: p.betrag, abweichung: false, hinweis: `${p.nr} steht nicht im Gebührenverzeichnis der Wissensbasis.` }
  const pz = typeof e.punktzahl === 'number' ? e.punktzahl : null
  if (pz === null) return { nr: p.nr, gefunden: true, analog: t.analog, erwartet: null, rechnung: p.betrag, abweichung: false, hinweis: `${p.nr}: keine Punktzahl im Verzeichnis.` }
  const anzahl = p.anzahl ?? 1
  const einzel = betragCent(pz, t.verzeichnis, p.faktor)
  const kandidaten = [einzel * anzahl, Math.round((pz * PUNKTWERT_MILLIONSTEL_CENT[t.verzeichnis] * Math.round(p.faktor * 10) * anzahl) / 1000000)]
  const rechnungCent = Math.round(p.betrag * 100)
  const passt = kandidaten.some((c) => Math.abs(c - rechnungCent) <= 1)
  const erwartet = kandidaten[0] / 100
  return {
    nr: p.nr,
    gefunden: true,
    analog: t.analog,
    erwartet,
    rechnung: p.betrag,
    abweichung: !passt,
    hinweis: passt
      ? ''
      : `${p.nr} (${p.faktor}-fach, ${anzahl}x): Rechnung ${p.betrag.toFixed(2)} €, Gebührenverzeichnis ${erwartet.toFixed(2)} €${t.analog ? ' (Bezugsnummer der Analogleistung)' : ''}.`,
  }
}

/** Amtliche Beträge einer Nummer (für die Prüfung von Zahlen im Text). */
export function amtlicheBetraege(e: Eintrag | undefined): number[] {
  if (!e) return []
  const aus: number[] = []
  for (const [k, v] of Object.entries(e)) if (k.startsWith('betrag_') && typeof v === 'number') aus.push(v)
  return aus
}
