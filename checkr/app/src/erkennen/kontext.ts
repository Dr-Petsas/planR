// Kontext für einen Fall: Einwand-Kandidaten und die Belege, die das Modell sehen darf.
// Nur was hier steht, darf das Modell nennen; alles andere streicht der Code (entwurf/pruefen.ts).
import type { Eintrag, FallEingabe, Kostentraeger, Land } from '../typen.ts'
import { positionenVon } from '../einlesen/fall.ts'
import { nummerTeile } from '../wissen/gebuehren.ts'
import { einwandBelege, passt, wissenLaden, zitierbar, type Wissen } from '../wissen/laden.ts'
import { suchen } from '../wissen/suche.ts'

export interface Kontext {
  kostentraeger: Kostentraeger | null
  land: Land | null
  einwaende: { eintrag: Eintrag; score: number }[]
  belege: Eintrag[]
  /** Alle ids, die das Modell gezeigt bekommt (Einwände und Belege). */
  gezeigt: Set<string>
  suche: 'vektor+wort' | 'wort'
}

export const KANDIDATEN_K = () => Number(process.env.REPLYR_KANDIDATEN || 12)
const BELEGE_MAX = 160

/** Absätze des Schreibens als zusätzliche Suchanfragen (reine Zerlegung an Leerzeilen). */
export function absaetze(text: string): string[] {
  return text
    .split('\n\n')
    .map((t) => t.trim())
    .filter((t) => t.length >= 60)
}

export async function kontextBauen(fall: FallEingabe, w: Wissen = wissenLaden()): Promise<Kontext> {
  const kt = fall.kostentraeger ?? null
  const land = fall.land ?? null
  const bereich = fall.bereich ?? null

  const anfragen = [fall.schreiben, ...absaetze(fall.schreiben)]
  const ew = await suchen(
    // Einwände dürfen zur EINORDNUNG auch "unsicher" sein (z. B. GE-ZE-STIFTAUFBAU); zitiert werden sie nie.
    { texte: anfragen, k: KANDIDATEN_K(), filter: { kostentraeger: kt, land, bereich, dateien: ['einwaende', 'gutachten_einwaende'], sicherheit: ['belegt', 'nur_sekundaerquelle', 'unsicher'] } },
    w,
  )

  const belege = new Map<string, Eintrag>()
  const nehmen = (id: string | Eintrag | undefined) => {
    const e = typeof id === 'string' ? w.nachId.get(id) : id
    if (!e || belege.size >= BELEGE_MAX || belege.has(e.id)) return
    if (!zitierbar(e) || !passt(e, kt, land, w)) return
    belege.set(e.id, e)
  }

  // 1. Belege der Einwand-Kandidaten (Gegenargumente, Textbausteine, Rückverweise)
  for (const t of ew.treffer) for (const id of einwandBelege(t.eintrag)) nehmen(id)

  // 2. Gebührennummern der Rechnung: Verzeichniseintrag, Position, Beschlüsse mit dieser Nummer
  for (const p of positionenVon(fall)) {
    const n = nummerTeile(p.nr)
    if (!n) continue
    const nr = `${n.verzeichnis} ${n.nummer}`
    nehmen(`GZ-${n.verzeichnis === 'GOZ' ? 'GOZ' : 'GOAE'}-${n.nummer}`)
    for (const e of w.eintraege) if ((e.gebuehren_nr ?? []).includes(nr) && e.art !== 'gebuehr') nehmen(e)
  }

  // 3. Landesregeln (Beihilfe), Fristen/Verfahren, Patienten-Textbausteine, allgemeine Treffer
  const filter = { kostentraeger: kt, land }
  if (kt === 'Beihilfe') {
    for (const t of (await suchen({ texte: anfragen, k: 6, filter: { ...filter, dateien: ['beihilfe'] } }, w)).treffer) nehmen(t.eintrag)
  }
  for (const t of (await suchen({ texte: [fall.schreiben], k: 5, filter: { ...filter, dateien: ['fristen_verfahren'] } }, w)).treffer) nehmen(t.eintrag)
  for (const e of w.eintraege) if (e.art === 'textbaustein' && e.zielgruppe === 'patient') nehmen(e)
  for (const t of (await suchen({ texte: anfragen, k: 8, filter: { ...filter, dateien: ['recht', 'urteile', 'beschluesse', 'kommentare', 'positionen'] } }, w)).treffer) nehmen(t.eintrag)

  const einwaende = ew.treffer.map((t) => ({ eintrag: t.eintrag, score: t.score }))
  const gezeigt = new Set<string>([...einwaende.map((e) => e.eintrag.id), ...belege.keys()])
  return { kostentraeger: kt, land, einwaende, belege: [...belege.values()], gezeigt, suche: ew.art }
}
