// Dateiablage der Oberfläche ("Akten"): je Mandant ein Ordner mit Akten (Zustand als JSON) und dem
// Original (PDF/Bild) daneben. Löschen legt in den Papierkorb, endgültig löschen nur von dort.
//   daten/<mandant>/akten/<id>.json  + <id>.orig
//   daten/<mandant>/papierkorb/<id>.json + <id>.orig
import { randomUUID } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { DATEN_ORDNER, sichereId } from './speicher.ts'

export type Ort = 'akten' | 'papierkorb'
export const AKTE_MAX = 8_000_000
export const ORIGINAL_MAX = 25_000_000
const ERLAUBTE_TYPEN = new Set(['application/pdf', 'image/jpeg', 'image/png', 'image/webp', 'text/plain'])

export interface AktenKopf {
  id: string
  titel: string
  angelegt: string
  geaendert: string
  status: string
  kostentraeger: string | null
  empfehlung: string | null
  original: string | null
  ort: Ort
}

const ordner = (mandant: string, ort: Ort) => {
  if (!sichereId(mandant)) throw Object.assign(new Error('ungültiger Mandant'), { status: 401 })
  return path.join(DATEN_ORDNER(), mandant, ort)
}
const pruefeId = (id: string) => {
  if (!sichereId(id)) throw Object.assign(new Error('ungültige Akte'), { status: 400 })
}

export const neueAktenId = () => randomUUID()

function kopfAus(roh: Record<string, unknown>, id: string, ort: Ort, stand: Date): AktenKopf {
  const t = (x: unknown) => (typeof x === 'string' && x.trim() ? x.trim().slice(0, 200) : null)
  const orig = roh.original as { name?: unknown } | undefined
  const erg = roh.ergebnis as { empfehlung?: unknown } | undefined
  return {
    id,
    titel: t(roh.titel) ?? 'Ohne Titel',
    angelegt: t(roh.angelegt) ?? stand.toISOString(),
    geaendert: t(roh.geaendert) ?? stand.toISOString(),
    status: t(roh.status) ?? 'offen',
    kostentraeger: t(roh.kostentraeger),
    empfehlung: t(erg?.empfehlung),
    original: t(orig?.name),
    ort,
  }
}

export function aktenListe(mandant: string, ort: Ort = 'akten'): AktenKopf[] {
  const o = ordner(mandant, ort)
  if (!existsSync(o)) return []
  const aus: AktenKopf[] = []
  for (const f of readdirSync(o)) {
    if (!f.endsWith('.json')) continue
    const id = f.slice(0, -5)
    if (!sichereId(id)) continue
    try {
      const datei = path.join(o, f)
      aus.push(kopfAus(JSON.parse(readFileSync(datei, 'utf8')), id, ort, statSync(datei).mtime))
    } catch {
      /* unlesbare Akte überspringen */
    }
  }
  return aus.sort((a, b) => b.geaendert.localeCompare(a.geaendert))
}

export function akteLesen(mandant: string, id: string, ort: Ort = 'akten'): Record<string, unknown> | null {
  pruefeId(id)
  const datei = path.join(ordner(mandant, ort), `${id}.json`)
  if (!existsSync(datei)) return null
  return JSON.parse(readFileSync(datei, 'utf8')) as Record<string, unknown>
}

export function akteSchreiben(mandant: string, id: string, akte: Record<string, unknown>): AktenKopf {
  pruefeId(id)
  if (!akte || typeof akte !== 'object' || Array.isArray(akte)) throw Object.assign(new Error('Akte fehlt'), { status: 400 })
  const text = JSON.stringify({ ...akte, id, geaendert: new Date().toISOString() })
  if (text.length > AKTE_MAX) throw Object.assign(new Error('Akte zu groß'), { status: 413 })
  const o = ordner(mandant, 'akten')
  mkdirSync(o, { recursive: true })
  const ziel = path.join(o, `${id}.json`)
  writeFileSync(`${ziel}.neu`, text)
  renameSync(`${ziel}.neu`, ziel)
  return kopfAus(JSON.parse(text), id, 'akten', new Date())
}

export function originalSchreiben(mandant: string, id: string, typ: string, bytes: Buffer) {
  pruefeId(id)
  if (!ERLAUBTE_TYPEN.has(typ)) throw Object.assign(new Error('Dateityp nicht erlaubt'), { status: 415 })
  if (bytes.length > ORIGINAL_MAX) throw Object.assign(new Error('Datei zu groß'), { status: 413 })
  const o = ordner(mandant, 'akten')
  mkdirSync(o, { recursive: true })
  writeFileSync(path.join(o, `${id}.orig`), bytes)
  writeFileSync(path.join(o, `${id}.typ`), typ)
}

export function originalLesen(mandant: string, id: string, ort: Ort = 'akten'): { typ: string; bytes: Buffer } | null {
  pruefeId(id)
  const o = ordner(mandant, ort)
  const datei = path.join(o, `${id}.orig`)
  if (!existsSync(datei)) return null
  const typ = existsSync(path.join(o, `${id}.typ`)) ? readFileSync(path.join(o, `${id}.typ`), 'utf8') : 'application/octet-stream'
  return { typ: ERLAUBTE_TYPEN.has(typ) ? typ : 'application/octet-stream', bytes: readFileSync(datei) }
}

function verschieben(mandant: string, id: string, von: Ort, nach: Ort): boolean {
  pruefeId(id)
  const a = ordner(mandant, von)
  const b = ordner(mandant, nach)
  if (!existsSync(path.join(a, `${id}.json`))) return false
  mkdirSync(b, { recursive: true })
  for (const endung of ['.json', '.orig', '.typ']) {
    const q = path.join(a, `${id}${endung}`)
    if (existsSync(q)) renameSync(q, path.join(b, `${id}${endung}`))
  }
  return true
}

export const inPapierkorb = (mandant: string, id: string) => verschieben(mandant, id, 'akten', 'papierkorb')
export const wiederherstellen = (mandant: string, id: string) => verschieben(mandant, id, 'papierkorb', 'akten')

/** Endgültig löschen – nur aus dem Papierkorb. */
export function endgueltigLoeschen(mandant: string, id: string): boolean {
  pruefeId(id)
  const o = ordner(mandant, 'papierkorb')
  if (!existsSync(path.join(o, `${id}.json`))) return false
  for (const endung of ['.json', '.orig', '.typ']) rmSync(path.join(o, `${id}${endung}`), { force: true })
  return true
}

/** Kopie einer Akte (neue id), z. B. "Speichern unter". */
export function akteKopieren(mandant: string, id: string, titel: string): AktenKopf | null {
  const akte = akteLesen(mandant, id)
  if (!akte) return null
  const neu = neueAktenId()
  const kopf = akteSchreiben(mandant, neu, { ...akte, titel, angelegt: new Date().toISOString(), versand: [] })
  const orig = originalLesen(mandant, id)
  if (orig) originalSchreiben(mandant, neu, orig.typ, orig.bytes)
  return kopf
}
