// Einlesen, Testweg: ein Fall aus checkr/beispiele/faelle.jsonl (Kürzungen) oder faelle_gutachten.jsonl
// (Gutachten) wird zur FallEingabe. Die Erwartung bleibt draußen; sie gehört nur dem Prüfstand.
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import type { FallEingabe, Kostentraeger, Land, Plan, Position, Rechnung } from '../typen.ts'

const HIER = path.dirname(fileURLToPath(import.meta.url))
const ORDNER = path.resolve(HIER, '../../../beispiele')
/** Kommagetrennt überschreibbar mit REPLYR_BEISPIELE. Fehlende Dateien werden übersprungen. */
export const BEISPIELE_DATEIEN = () =>
  process.env.REPLYR_BEISPIELE ? process.env.REPLYR_BEISPIELE.split(',') : [path.join(ORDNER, 'faelle.jsonl'), path.join(ORDNER, 'faelle_gutachten.jsonl')]

export interface ErwartungTeil {
  einwand_ids?: string[]
  gutachten_einwand_ids?: string[]
  empfehlung: string
  kostentraeger_hat_recht?: string
  gutachter_hat_recht?: string
  kuerzung?: number
  kernaussage: string
}

export interface Erwartung extends ErwartungTeil {
  belege_erlaubt: string[]
  teile?: ErwartungTeil[]
  [feld: string]: unknown
}

export interface BeispielFall extends FallEingabe {
  id: string
  saeule?: string
  erwartung: Erwartung
  schwierigkeit?: string
  tags?: string[]
}

/** Einheitliche Sicht auf die Erwartung beider Fallarten. */
export interface Teil {
  einwand_ids: string[]
  empfehlung: string
  recht: string
  kuerzung: number | null
}
const teilVon = (t: ErwartungTeil, kuerzung: number | null = null): Teil => ({
  einwand_ids: [...(t.einwand_ids ?? []), ...(t.gutachten_einwand_ids ?? [])],
  empfehlung: t.empfehlung,
  recht: t.kostentraeger_hat_recht ?? t.gutachter_hat_recht ?? 'offen',
  kuerzung: typeof t.kuerzung === 'number' ? t.kuerzung : kuerzung,
})
export function erwartungTeile(f: BeispielFall): Teil[] {
  const e = f.erwartung
  return e.teile?.length ? e.teile.map((t) => teilVon(t)) : [teilVon(e, f.rechnung?.kuerzung ?? null)]
}
export const erwartungGesamt = (f: BeispielFall): Teil => teilVon(f.erwartung, f.rechnung?.kuerzung ?? null)

export function beispieleLaden(dateien = BEISPIELE_DATEIEN()): { faelle: BeispielFall[]; fehler: number } {
  const faelle: BeispielFall[] = []
  let fehler = 0
  for (const datei of dateien) {
    if (!existsSync(datei)) continue
    for (const z of readFileSync(datei, 'utf8').split('\n')) {
      if (!z.trim()) continue
      try {
        const f = JSON.parse(z)
        if (f?.id && typeof f.schreiben === 'string' && f.erwartung) faelle.push(f)
        else fehler++
      } catch {
        fehler++
      }
    }
  }
  return { faelle, fehler }
}

const KT = new Set(['PKV', 'Beihilfe', 'Zusatz', 'GKV', 'Privatpatient'])
const LAENDER = new Set(['Bund', 'NRW', 'Bayern', 'BW'])

/** Nur die Felder, die ReplyR im Betrieb auch hätte (Schreiben, Rechnung/Plan, Praxisangaben). */
export function eingabeAusBeispiel(f: BeispielFall): FallEingabe {
  return eingabePruefen({
    schreiben: f.schreiben,
    rechnung: f.rechnung,
    plan: f.plan,
    praxis_kontext: f.praxis_kontext,
    kostentraeger: f.kostentraeger,
    land: f.land,
    datum: f.datum,
    adressat: f.adressat,
    bereich: f.bereich,
  })
}

/** Prüft die Form einer Eingabe (API und Prüfstand). Wirft bei unbrauchbarer Eingabe. */
export function eingabePruefen(roh: unknown): FallEingabe {
  const f = (roh ?? {}) as Record<string, unknown>
  if (typeof f.schreiben !== 'string' || !f.schreiben.trim()) throw new Error('schreiben fehlt')
  if (f.schreiben.length > 60_000) throw new Error('schreiben zu lang')
  const aus: FallEingabe = { schreiben: f.schreiben }
  const rechnung = rechnungPruefen(f.rechnung)
  if (rechnung) aus.rechnung = rechnung
  if (typeof f.plan === 'string') aus.plan = f.plan
  else if (f.plan && typeof f.plan === 'object' && !Array.isArray(f.plan)) {
    const text = JSON.stringify(f.plan)
    if (text.length > 100_000) throw new Error('plan zu groß')
    const plan = JSON.parse(text) as Plan
    const r = rechnungPruefen(plan)
    if (r) plan.positionen = r.positionen
    aus.plan = plan
  }
  if (typeof f.praxis_kontext === 'string') aus.praxis_kontext = f.praxis_kontext
  if (typeof f.kostentraeger === 'string' && KT.has(f.kostentraeger)) aus.kostentraeger = f.kostentraeger as Kostentraeger
  if (typeof f.land === 'string' && LAENDER.has(f.land)) aus.land = f.land as Land
  if (typeof f.datum === 'string') aus.datum = f.datum
  if (f.adressat === 'patient' || f.adressat === 'praxis') aus.adressat = f.adressat
  if (typeof f.bereich === 'string') aus.bereich = f.bereich
  if (typeof f.ton === 'number' && Number.isInteger(f.ton) && f.ton >= 1 && f.ton <= 5) aus.ton = f.ton
  return aus
}

/** Positionen aus Rechnung oder Plan (Gutachten-Fälle haben nur einen Plan). */
export function positionenVon(f: FallEingabe): Position[] {
  if (f.rechnung?.positionen?.length) return f.rechnung.positionen
  if (f.plan && typeof f.plan === 'object' && Array.isArray(f.plan.positionen)) return f.plan.positionen
  return []
}

function rechnungPruefen(r: unknown): Rechnung | null {
  if (!r || typeof r !== 'object') return null
  const x = r as Record<string, unknown>
  if (!Array.isArray(x.positionen)) return null
  const positionen = x.positionen
    .filter((p) => p && typeof p === 'object' && typeof (p as { nr?: unknown }).nr === 'string')
    .map((p) => {
      const q = p as Record<string, unknown>
      return {
        nr: String(q.nr),
        faktor: typeof q.faktor === 'number' ? q.faktor : null,
        anzahl: typeof q.anzahl === 'number' ? q.anzahl : 1,
        betrag: typeof q.betrag === 'number' ? q.betrag : 0,
        ...(typeof q.zahn === 'number' ? { zahn: q.zahn } : {}),
        ...(typeof q.begruendung === 'string' ? { begruendung: q.begruendung } : {}),
        ...(typeof q.bezeichnung === 'string' ? { bezeichnung: q.bezeichnung } : {}),
      }
    })
  return {
    datum: typeof x.datum === 'string' ? x.datum : undefined,
    positionen,
    summe: typeof x.summe === 'number' ? x.summe : undefined,
    kuerzung: typeof x.kuerzung === 'number' ? x.kuerzung : undefined,
  }
}
