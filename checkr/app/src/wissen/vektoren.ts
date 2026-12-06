// Bedeutungssuche wie in MAS (backend/src/hkp/wissen.js): Vektoren der Einträge werden einmal
// mit bge-m3 über das lokale Ollama berechnet (tools/index-bauen.ts) und in index/vektoren.json
// abgelegt; zur Laufzeit wird nur die Anfrage eingebettet. Ohne Ollama oder ohne Datei: nur Wortsuche.
import crypto from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import type { Eintrag } from '../typen.ts'

const HIER = path.dirname(fileURLToPath(import.meta.url))
export const VEKTOR_DATEI = () => process.env.REPLYR_VEKTOR_DATEI || path.resolve(HIER, '../../index/vektoren.json')
export const EMBED_URL = () => (process.env.REPLYR_EMBED_URL || 'http://127.0.0.1:11434').replace(/\/$/, '')
export const EMBED_MODELL = () => process.env.REPLYR_EMBED_MODEL || 'bge-m3'
export const bedeutungAn = () => process.env.REPLYR_EMBED !== '0'

export const kurzHash = (s: string) => crypto.createHash('sha1').update(s).digest('hex').slice(0, 12)

/** Text, der für einen Eintrag eingebettet wird. */
export function einbettText(e: Eintrag): string {
  const teile = [String(e.titel), String(e.kurz)]
  if (e.art === 'einwand') teile.push(String(e.typische_formulierung_versicherer ?? ''))
  if (e.art === 'gutachten_einwand') teile.push(String(e.typische_formulierung_gutachter ?? ''))
  return teile.filter(Boolean).join('. ').slice(0, 2000)
}

interface VektorDatei {
  modell: string
  erstellt: string
  eintraege: { id: string; hash: string; v: string }[]
}

let geladen: Map<string, Float32Array> | null = null

export function vektorenLaden(eintraege: Eintrag[], neu = false): Map<string, Float32Array> {
  if (geladen && !neu) return geladen
  geladen = new Map()
  const datei = VEKTOR_DATEI()
  if (!existsSync(datei)) return geladen
  try {
    const v = JSON.parse(readFileSync(datei, 'utf8')) as VektorDatei
    if (v.modell !== EMBED_MODELL()) return geladen
    const nachId = new Map(v.eintraege.map((x) => [x.id, x]))
    for (const e of eintraege) {
      const x = nachId.get(e.id)
      // Hat sich der Eintrag seit dem Aufbau geändert, gilt sein Vektor nicht mehr (dann nur Wortsuche).
      if (!x || x.hash !== kurzHash(einbettText(e))) continue
      const b = Buffer.from(x.v, 'base64')
      geladen.set(e.id, new Float32Array(b.buffer, b.byteOffset, b.byteLength / 4))
    }
  } catch {
    // kaputte Datei: Wortsuche
  }
  return geladen
}

export function vektorenSpeichern(eintraege: { id: string; hash: string; v: Float32Array }[]) {
  const daten: VektorDatei = {
    modell: EMBED_MODELL(),
    erstellt: new Date().toISOString(),
    eintraege: eintraege.map((x) => ({ id: x.id, hash: x.hash, v: Buffer.from(x.v.buffer, x.v.byteOffset, x.v.byteLength).toString('base64') })),
  }
  writeFileSync(VEKTOR_DATEI(), JSON.stringify(daten))
}

export async function einbetten(texte: string[], ms = 120_000): Promise<Float32Array[] | null> {
  if (!bedeutungAn()) return null
  try {
    const res = await fetch(`${EMBED_URL()}/api/embed`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ model: EMBED_MODELL(), input: texte, keep_alive: '1h' }),
      signal: AbortSignal.timeout(ms),
    })
    if (!res.ok) return null
    const v = ((await res.json()) as { embeddings?: number[][] })?.embeddings
    return Array.isArray(v) && v.length === texte.length ? v.map((x) => Float32Array.from(x)) : null
  } catch {
    return null
  }
}

export function kosinus(a: Float32Array, b: Float32Array) {
  let s = 0
  let na = 0
  let nb = 0
  for (let i = 0; i < a.length; i++) {
    s += a[i] * b[i]
    na += a[i] * a[i]
    nb += b[i] * b[i]
  }
  return s / (Math.sqrt(na * nb) || 1)
}
