// Texterkennung für Scans und Fotos, ganz lokal (tesseract.js, deutsches Sprachpaket aus node_modules).
// Kein Netz, kein externer Dienst. Liefert Zeilen mit Lage (0..1 bezogen auf das Bild) und Absatznummer,
// damit die Oberfläche Einwände im Original markieren kann.
import { createRequire } from 'node:module'
import path from 'node:path'
import { mkdirSync } from 'node:fs'
import { DATEN_ORDNER } from './speicher.ts'

export interface OcrZeile {
  text: string
  /** Absatz-Nummer innerhalb der Seite (Leerzeile zwischen Absätzen). */
  absatz: number
  x: number
  y: number
  w: number
  h: number
}

export interface OcrErgebnis {
  breite: number
  hoehe: number
  zeilen: OcrZeile[]
}

const require = createRequire(import.meta.url)

type TWorker = {
  recognize: (bild: Buffer, o?: object, aus?: object) => Promise<{ data: { blocks: TBlock[] | null } }>
  terminate: () => Promise<unknown>
}
type TBox = { x0: number; y0: number; x1: number; y1: number }
type TBlock = { paragraphs: { lines: { text: string; bbox: TBox; confidence: number }[] }[] }

let arbeiter: Promise<TWorker> | null = null
let kette: Promise<unknown> = Promise.resolve()

function langOrdner() {
  const paket = path.dirname(require.resolve('@tesseract.js-data/deu/package.json'))
  return path.join(paket, '4.0.0_best_int')
}

async function worker(): Promise<TWorker> {
  if (!arbeiter) {
    arbeiter = (async () => {
      const { createWorker } = (await import('tesseract.js')) as unknown as { createWorker: (l: string, oem: number, o: object) => Promise<TWorker> }
      const cache = path.join(DATEN_ORDNER(), '.ocr-cache')
      mkdirSync(cache, { recursive: true })
      return createWorker('deu', 1, { langPath: langOrdner(), cachePath: cache, gzip: true, logger: () => {} })
    })()
    arbeiter.catch(() => (arbeiter = null))
  }
  return arbeiter
}

/** Bildgröße aus PNG/JPEG-Kopf (ohne Bildbibliothek). */
export function bildGroesse(b: Buffer): { breite: number; hoehe: number } | null {
  if (b.length >= 24 && b[0] === 0x89 && b[1] === 0x50) return { breite: b.readUInt32BE(16), hoehe: b.readUInt32BE(20) }
  if (b.length > 4 && b[0] === 0xff && b[1] === 0xd8) {
    let i = 2
    while (i + 9 < b.length) {
      if (b[i] !== 0xff) { i++; continue }
      const typ = b[i + 1]
      const laenge = b.readUInt16BE(i + 2)
      if (typ >= 0xc0 && typ <= 0xcf && typ !== 0xc4 && typ !== 0xc8 && typ !== 0xcc) return { hoehe: b.readUInt16BE(i + 5), breite: b.readUInt16BE(i + 7) }
      i += 2 + laenge
    }
  }
  return null
}

/** Eine Seite erkennen. Läuft nacheinander (ein Worker), damit der PC nicht überlastet. */
export function ocrSeite(bild: Buffer): Promise<OcrErgebnis> {
  const lauf = kette.then(async () => {
    const g = bildGroesse(bild)
    if (!g) throw Object.assign(new Error('Bildformat nicht erkannt (PNG oder JPEG).'), { status: 400 })
    const w = await worker()
    const { data } = await w.recognize(bild, {}, { blocks: true, text: false })
    const zeilen: OcrZeile[] = []
    let absatz = 0
    for (const block of data.blocks ?? []) {
      for (const p of block.paragraphs) {
        for (const l of p.lines) {
          const text = l.text.trimEnd()
          if (!text.trim()) continue
          zeilen.push({
            text,
            absatz,
            x: l.bbox.x0 / g.breite,
            y: l.bbox.y0 / g.hoehe,
            w: (l.bbox.x1 - l.bbox.x0) / g.breite,
            h: (l.bbox.y1 - l.bbox.y0) / g.hoehe,
          })
        }
        absatz++
      }
    }
    return { ...g, zeilen }
  })
  kette = lauf.catch(() => {})
  return lauf
}

export async function ocrBeenden() {
  if (arbeiter) await (await arbeiter).terminate().catch(() => {})
  arbeiter = null
}
