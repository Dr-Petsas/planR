// Briefkopf der Praxis – derselbe Weg wie bei Nadine im MAS (backend/src/mail/letterhead.js, letterSettings.js):
// Die Praxis hinterlegt ihr Briefpapier als PDF oder Bild; es liegt als Hintergrund unter jedem Brief.
// Wo Datum, Empfänger, Betreff, Text und Unterschrift stehen, legt sie als Felder in Millimetern fest (A4, von oben links).
// Ablage je Mandant: daten/<mandant>/briefkopf.(pdf|png|jpg) und briefkopf.json.
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { DATEN_ORDNER, sichereId } from './speicher.ts'

export interface Feld { x: number; y: number; w?: number }
export interface BriefLayout {
  date: Feld
  recipient: Feld
  subject: Feld
  body: Feld
  signature: Feld
  /** Oberkante des Textes auf Folgeseiten (mm). */
  folgeTop: number
  /** Unterkante des Textbereichs (mm), damit eine Fußzeile im Briefpapier frei bleibt. */
  unten: number
}

/** Wie Nadine: DIN-5008-nahe Vorgaben; body.y/signature.y = 0 heißt „fließt nach dem Vorherigen“. */
export const STANDARD_LAYOUT: BriefLayout = {
  date: { x: 125, y: 50 },
  recipient: { x: 25, y: 50, w: 85 },
  subject: { x: 25, y: 100 },
  body: { x: 25, y: 0, w: 165 },
  signature: { x: 25, y: 0 },
  folgeTop: 30,
  unten: 270,
}

const ARTEN: Record<string, string> = { 'application/pdf': 'pdf', 'image/png': 'png', 'image/jpeg': 'jpg' }
const ordner = (mandant: string) => {
  if (!sichereId(mandant)) throw Object.assign(new Error('ungültiger Mandant'), { status: 400 })
  return path.join(DATEN_ORDNER(), mandant)
}

function zahl(v: unknown, max: number): number | null {
  const n = Number(v)
  return Number.isFinite(n) ? Math.max(0, Math.min(max, Math.round(n * 10) / 10)) : null
}

/** Koordinaten in einem sinnvollen A4-Rahmen halten (wie clampLayout bei Nadine). */
export function layoutPruefen(roh: unknown): BriefLayout {
  const r = (roh ?? {}) as Record<string, Record<string, unknown> | number>
  const aus: BriefLayout = JSON.parse(JSON.stringify(STANDARD_LAYOUT))
  for (const slot of ['date', 'recipient', 'subject', 'body', 'signature'] as const) {
    const q = r[slot]
    if (!q || typeof q !== 'object') continue
    const x = zahl(q.x, 210)
    const y = zahl(q.y, 297)
    const w = zahl(q.w, 200)
    if (x != null) aus[slot].x = x
    if (y != null) aus[slot].y = y
    if (w != null && 'w' in aus[slot]) aus[slot].w = Math.max(30, w)
  }
  const ft = zahl(r.folgeTop, 150)
  const un = zahl(r.unten, 297)
  if (ft != null) aus.folgeTop = ft
  if (un != null) aus.unten = Math.max(150, un)
  return aus
}

export function briefkopfLesen(mandant: string): { typ: string; bytes: Buffer } | null {
  for (const [typ, end] of Object.entries(ARTEN)) {
    const f = path.join(ordner(mandant), `briefkopf.${end}`)
    if (existsSync(f)) return { typ, bytes: readFileSync(f) }
  }
  return null
}

export function briefkopfSchreiben(mandant: string, typ: string, bytes: Buffer) {
  const end = ARTEN[typ]
  if (!end) throw Object.assign(new Error('Nur PDF, PNG oder JPG.'), { status: 415 })
  if (!bytes.length) throw Object.assign(new Error('Datei ist leer.'), { status: 400 })
  const o = ordner(mandant)
  mkdirSync(o, { recursive: true })
  for (const e of Object.values(ARTEN)) rmSync(path.join(o, `briefkopf.${e}`), { force: true })
  writeFileSync(path.join(o, `briefkopf.${end}`), bytes)
}

export function briefkopfEntfernen(mandant: string) {
  for (const e of Object.values(ARTEN)) rmSync(path.join(ordner(mandant), `briefkopf.${e}`), { force: true })
}

export function layoutLesen(mandant: string): BriefLayout {
  const f = path.join(ordner(mandant), 'briefkopf.json')
  if (!existsSync(f)) return { ...STANDARD_LAYOUT }
  try { return layoutPruefen(JSON.parse(readFileSync(f, 'utf8'))) } catch { return { ...STANDARD_LAYOUT } }
}

export function layoutSchreiben(mandant: string, roh: unknown): BriefLayout {
  const l = layoutPruefen(roh)
  mkdirSync(ordner(mandant), { recursive: true })
  writeFileSync(path.join(ordner(mandant), 'briefkopf.json'), JSON.stringify(l, null, 1))
  return l
}
