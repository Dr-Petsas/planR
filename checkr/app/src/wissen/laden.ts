// Wissensbasis laden (checkr/wissen/*.jsonl) und die Regeln, wann ein Eintrag zitiert werden darf.
import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import type { Eintrag, Kostentraeger, Land } from '../typen.ts'

const HIER = path.dirname(fileURLToPath(import.meta.url))
export const WISSEN_ORDNER = () => process.env.REPLYR_WISSEN_DIR || path.resolve(HIER, '../../../wissen')

export interface Wissen {
  eintraege: Eintrag[]
  nachId: Map<string, Eintrag>
  datei: Map<string, string>
  /** Zeilen, die beim Laden nicht lesbar waren (z. B. während jemand die Datei schreibt). */
  fehler: { datei: string; zeile: number }[]
}

let zwischenspeicher: Wissen | null = null

export function wissenLaden(ordner = WISSEN_ORDNER(), neu = false): Wissen {
  if (zwischenspeicher && !neu && ordner === WISSEN_ORDNER()) return zwischenspeicher
  const eintraege: Eintrag[] = []
  const nachId = new Map<string, Eintrag>()
  const datei = new Map<string, string>()
  const fehler: Wissen['fehler'] = []
  for (const name of readdirSync(ordner).filter((f) => f.endsWith('.jsonl')).sort()) {
    const zeilen = readFileSync(path.join(ordner, name), 'utf8').split('\n')
    zeilen.forEach((z, i) => {
      if (!z.trim()) return
      try {
        const e = JSON.parse(z) as Eintrag
        if (!e?.id || nachId.has(e.id)) return
        eintraege.push(e)
        nachId.set(e.id, e)
        datei.set(e.id, name.slice(0, -'.jsonl'.length))
      } catch {
        fehler.push({ datei: name, zeile: i + 1 })
      }
    })
  }
  const w = { eintraege, nachId, datei, fehler }
  if (ordner === WISSEN_ORDNER()) zwischenspeicher = w
  return w
}

/**
 * Darf der Eintrag in einem Schreiben als Beleg stehen?
 * - "unsicher": nie.
 * - Urteile mit veraltet=true oder ergebnis "offen" (README: nicht als Beleg für eine Richtung): nie.
 * - Aufgehobene Beschlüsse: nie.
 * - "nur_sekundaerquelle": ja, aber mit Hinweis (siehe sekundaer()).
 */
export function zitierbar(e: Eintrag | undefined): e is Eintrag {
  if (!e) return false
  if (e.sicherheit !== 'belegt' && e.sicherheit !== 'nur_sekundaerquelle') return false
  if (e.art === 'urteil' && (e.veraltet === true || e.ergebnis === 'offen')) return false
  if (e.art === 'beschluss_beratungsforum' && e.aufgehoben === true) return false
  return true
}

export const sekundaer = (e: Eintrag) => e.sicherheit === 'nur_sekundaerquelle'

/** Fall-Land (Prüfstand: "BW") auf die Schreibweise der Wissensbasis ("Baden-Württemberg"). */
export const landWissen = (land: Land | null | undefined) => (land === 'BW' ? 'Baden-Württemberg' : land ?? null)

/**
 * Für welchen Kostenträger bzw. welches Land gilt eine Norm? Zuordnung über das Feld `norm`
 * (Datenfeld der Wissensbasis, kein Verstehen von Text). Nicht genannte Normen gelten für alle.
 */
const NORM_GELTUNG: { anfang: string; kt: Kostentraeger[]; land?: string }[] = [
  { anfang: 'VVG', kt: ['PKV', 'Zusatz'] },
  { anfang: 'MB/KK', kt: ['PKV', 'Zusatz'] },
  { anfang: 'BBhV', kt: ['Beihilfe'], land: 'Bund' },
  { anfang: 'BBG', kt: ['Beihilfe'], land: 'Bund' },
  { anfang: 'BayBhV', kt: ['Beihilfe'], land: 'Bayern' },
  { anfang: 'BayBG', kt: ['Beihilfe'], land: 'Bayern' },
  { anfang: 'AGVwGO Bayern', kt: ['Beihilfe'], land: 'Bayern' },
  { anfang: 'BVO NRW', kt: ['Beihilfe'], land: 'NRW' },
  { anfang: 'LBG NRW', kt: ['Beihilfe'], land: 'NRW' },
  { anfang: 'JustG NRW', kt: ['Beihilfe'], land: 'NRW' },
  { anfang: 'BVO BW', kt: ['Beihilfe'], land: 'Baden-Württemberg' },
  { anfang: 'AGVwGO BW', kt: ['Beihilfe'], land: 'Baden-Württemberg' },
  { anfang: 'VwGO', kt: ['Beihilfe'] },
  { anfang: 'BeamtStG', kt: ['Beihilfe'] },
  { anfang: 'SGB V', kt: ['GKV'] },
  { anfang: 'SGG', kt: ['GKV'] },
  { anfang: 'BMV-Z', kt: ['GKV'] },
  { anfang: 'Zahnersatz-Richtlinie', kt: ['GKV'] },
  { anfang: 'Festzuschuss-Richtlinie', kt: ['GKV'] },
  { anfang: 'PAR-Richtlinie', kt: ['GKV'] },
  { anfang: 'Kieferorthopädie-Richtlinien', kt: ['GKV'] },
  { anfang: 'Behandlungsrichtlinie', kt: ['GKV'] },
]

/** Beihilfe-Einträge, die laut Wissensbasis sinngemäß für alle Länder gelten (wissen/README, beispiele/README). */
const BEIHILFE_ALLE_LAENDER = new Set(['BH-BUND-INNENVERHAELTNIS'])

export function passt(e: Eintrag, kt: Kostentraeger | null | undefined, land: Land | null | undefined, w?: Wissen, tiefe = 0): boolean {
  if (!kt) return true
  const l = landWissen(land)
  if (Array.isArray(e.kostentraeger) && e.kostentraeger.length && !(e.kostentraeger as string[]).includes(kt)) return false
  if (e.art === 'beihilfe_regel') {
    if (kt !== 'Beihilfe') return false
    if (l && e.land !== l && !BEIHILFE_ALLE_LAENDER.has(e.id)) return false
  }
  if (typeof e.norm === 'string') {
    const g = NORM_GELTUNG.find((n) => (e.norm as string).startsWith(n.anfang))
    if (g && !g.kt.includes(kt)) return false
    if (g?.land && l && g.land !== l) return false
  }
  // Textbausteine erben die Geltung ihrer Belege (z. B. § 202 VVG-Muster nur PKV/Zusatz).
  if (e.art === 'textbaustein' && w && tiefe === 0 && Array.isArray(e.belege)) {
    for (const b of e.belege as string[]) {
      const be = w.nachId.get(b)
      if (be && !passt(be, kt, land, w, 1)) return false
    }
  }
  return true
}

/** Alle Beleg-ids, auf die ein Einwand (PKV oder Gutachten) verweist. */
export function einwandBelege(e: Eintrag): string[] {
  const ids: string[] = []
  for (const g of (e.gegenargumente as { belege?: string[] }[] | undefined) ?? []) ids.push(...(g.belege ?? []))
  for (const f of ['textbaustein_ids', 'recht_ids', 'urteil_ids', 'beschluss_ids', 'kommentar_ids', 'positions_ids', 'leitlinie_ids']) {
    const v = e[f]
    if (Array.isArray(v)) ids.push(...(v as string[]))
  }
  return [...new Set(ids)]
}

export const istEinwand = (e: Eintrag) => e.art === 'einwand' || e.art === 'gutachten_einwand'
