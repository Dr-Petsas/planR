// Ablage je Mandant als JSON-Datei: daten/<mandant>/<fall-id>.json (Ordner ist gitignored).
import { randomUUID } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import type { Ergebnis, FallEingabe } from '../typen.ts'

const HIER = path.dirname(fileURLToPath(import.meta.url))
export const DATEN_ORDNER = () => process.env.REPLYR_DATEN || path.resolve(HIER, '../../daten')

export type FallStatus = 'offen' | 'freigegeben' | 'versendet' | 'erledigt'

export interface GespeicherterFall {
  id: string
  mandant: string
  angelegt: string
  status: FallStatus
  modell: string
  eingabe: FallEingabe
  ergebnis: Ergebnis
}

/** Mandanten- und Fall-ids: nur Kleinbuchstaben, Ziffern, Bindestrich (Schutz vor Pfadtricks). */
export function sichereId(s: unknown): s is string {
  if (typeof s !== 'string' || s.length < 1 || s.length > 64) return false
  for (const c of s) if (!((c >= 'a' && c <= 'z') || (c >= '0' && c <= '9') || c === '-')) return false
  return true
}

export function fallSpeichern(mandant: string, eingabe: FallEingabe, ergebnis: Ergebnis, modell: string): GespeicherterFall {
  if (!sichereId(mandant)) throw new Error('ungültiger Mandant')
  const fall: GespeicherterFall = { id: randomUUID(), mandant, angelegt: new Date().toISOString(), status: 'offen', modell, eingabe, ergebnis }
  const ordner = path.join(DATEN_ORDNER(), mandant)
  mkdirSync(ordner, { recursive: true })
  writeFileSync(path.join(ordner, `${fall.id}.json`), JSON.stringify(fall, null, 1))
  return fall
}

export function fallLaden(mandant: string, id: string): GespeicherterFall | null {
  if (!sichereId(mandant) || !sichereId(id)) return null
  const datei = path.join(DATEN_ORDNER(), mandant, `${id}.json`)
  if (!existsSync(datei)) return null
  return JSON.parse(readFileSync(datei, 'utf8')) as GespeicherterFall
}
