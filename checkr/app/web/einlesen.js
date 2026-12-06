// Einlesen im Browser: PDF (Textebene über pdf.js, gescannte Seiten über die lokale Texterkennung des
// ReplyR-Servers), Fotos/Scans (Texterkennung), eingefügter Text (als Seite gesetzt).
// Ergebnis: Seiten (Größe) und Zeilen mit Lage (0..1 je Seite) und Absatznummer, daraus der Text.
import * as pdfjs from '/lib/pdf.min.mjs'

pdfjs.GlobalWorkerOptions.workerSrc = '/lib/pdf.worker.min.mjs'
const PDF_OPT = { standardFontDataUrl: '/lib/standard_fonts/', cMapUrl: '/lib/cmaps/', cMapPacked: true, wasmUrl: '/lib/wasm/', iccUrl: '/lib/iccs/' }

export const pdfOeffnen = (bytes) => pdfjs.getDocument({ data: bytes.slice(0), ...PDF_OPT }).promise

/** Zeilen → Text. Zeilen eines Absatzes mit \n, Absätze mit Leerzeile. Merkt sich die Lage jeder Zeile im Text. */
export function textAusZeilen(zeilen) {
  let text = ''
  let absatz = null
  let seite = null
  for (const z of zeilen) {
    if (text) text += z.a !== absatz || z.s !== seite ? '\n\n' : '\n'
    z.von = text.length
    text += z.t
    z.bis = text.length
    absatz = z.a
    seite = z.s
  }
  return text
}

/** Leerraum-normierte Suche: Bereich [von, bis) einer Stelle im Text, oder null. */
export function stelleFinden(text, stelle) {
  const norm = []
  const karte = []
  let leer = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    const istLeer = c === ' ' || c === '\n' || c === '\t' || c === '\r' || c === ' '
    if (istLeer) {
      if (!leer && norm.length) { norm.push(' '); karte.push(i) }
      leer = true
    } else {
      norm.push(c); karte.push(i); leer = false
    }
  }
  const n = norm.join('')
  const s = String(stelle || '').split(/\s+/).filter(Boolean).join(' ')
  if (s.length < 8) return null
  const i = n.indexOf(s)
  if (i < 0) return null
  return { von: karte[i], bis: karte[i + s.length - 1] + 1 }
}

/** Kästen (je Zeile, anteilig gekürzt) für einen Textbereich. */
export function boxenFuer(zeilen, von, bis) {
  const aus = []
  for (const z of zeilen) {
    if (z.bis <= von || z.von >= bis) continue
    const len = Math.max(1, z.bis - z.von)
    const a = Math.max(0, (von - z.von) / len)
    const b = Math.min(1, (bis - z.von) / len)
    aus.push({ s: z.s, x: z.x + z.w * a, y: z.y, w: Math.max(0.01, z.w * (b - a)), h: z.h })
  }
  return aus
}

/** Text der Zeilen, die ein Rechteck (0..1) auf einer Seite schneiden. */
export function textImRechteck(zeilen, s, r) {
  const teile = []
  for (const z of zeilen) {
    if (z.s !== s) continue
    const ueber = Math.min(z.y + z.h, r.y + r.h) - Math.max(z.y, r.y)
    const quer = Math.min(z.x + z.w, r.x + r.w) - Math.max(z.x, r.x)
    if (ueber > z.h * 0.4 && quer > 0) teile.push(z)
  }
  return teile
}

async function ocr(blob) {
  const r = await fetch('/api/ocr', { method: 'POST', headers: { 'content-type': blob.type || 'image/jpeg' }, body: blob })
  const d = await r.json().catch(() => ({}))
  if (!r.ok || !d.ok) throw new Error(d.message || 'Texterkennung fehlgeschlagen.')
  return d
}

const leinwandBlob = (c, typ = 'image/jpeg', q = 0.9) => new Promise((ok) => c.toBlob(ok, typ, q))

/** Textebene einer PDF-Seite als Zeilen. */
async function pdfSeitenText(seite, s, absatzStart) {
  const vp = seite.getViewport({ scale: 1 })
  const inhalt = await seite.getTextContent()
  const zeilen = []
  let akt = null
  const fertig = () => {
    if (akt && akt.t.trim()) zeilen.push(akt)
    akt = null
  }
  for (const it of inhalt.items) {
    if (typeof it.str !== 'string') continue
    const tx = pdfjs.Util.transform(vp.transform, it.transform)
    const hoehe = Math.hypot(tx[2], tx[3]) || 10
    const x = tx[4]
    const grund = tx[5]
    const breite = it.width * vp.scale
    if (it.str.trim()) {
      if (akt && Math.abs(akt.grund - grund) > hoehe * 0.5) fertig()
      if (!akt) akt = { t: '', x0: x, x1: x + breite, top: grund - hoehe, unten: grund + hoehe * 0.22, grund, hoehe }
      else {
        const luecke = x - akt.x1
        if (luecke > hoehe * 0.18 && !akt.t.endsWith(' ') && !it.str.startsWith(' ')) akt.t += ' '
        akt.x0 = Math.min(akt.x0, x); akt.x1 = Math.max(akt.x1, x + breite)
        akt.top = Math.min(akt.top, grund - hoehe); akt.unten = Math.max(akt.unten, grund + hoehe * 0.22)
      }
      akt.t += it.str
    }
    if (it.hasEOL) fertig()
  }
  fertig()
  // Absätze über den Abstand
  let absatz = absatzStart
  let vorher = null
  const aus = []
  for (const z of zeilen) {
    const h = z.unten - z.top
    if (vorher && z.top - vorher.unten > h * 0.75) absatz++
    aus.push({ s, a: absatz, t: z.t.trim(), x: z.x0 / vp.width, y: z.top / vp.height, w: (z.x1 - z.x0) / vp.width, h: h / vp.height })
    vorher = z
  }
  return { zeilen: aus, naechsterAbsatz: absatz + 1, breite: vp.width, hoehe: vp.height }
}

/**
 * Datei einlesen. fortschritt(text) meldet Zwischenstände.
 * Rückgabe: { typ: 'pdf'|'bild', mime, bytes (Uint8Array oder Blob), seiten:[{b,h}], zeilen, text }
 */
export async function dateiEinlesen(datei, fortschritt = () => {}) {
  const mime = datei.type || (datei.name.toLowerCase().endsWith('.pdf') ? 'application/pdf' : '')
  if (mime === 'application/pdf') {
    const bytes = new Uint8Array(await datei.arrayBuffer())
    const doc = await pdfOeffnen(bytes)
    const seiten = []
    const zeilen = []
    let absatz = 0
    const n = Math.min(doc.numPages, 30)
    for (let i = 1; i <= n; i++) {
      fortschritt(`Seite ${i} von ${n} lesen …`)
      const seite = await doc.getPage(i)
      const t = await pdfSeitenText(seite, i - 1, absatz)
      seiten.push({ b: t.breite, h: t.hoehe })
      const zeichen = t.zeilen.reduce((s, z) => s + z.t.length, 0)
      if (zeichen >= 40) {
        zeilen.push(...t.zeilen)
        absatz = t.naechsterAbsatz
      } else {
        fortschritt(`Seite ${i} von ${n}: Texterkennung (Scan) …`)
        const vp = seite.getViewport({ scale: Math.min(2.6, 2400 / Math.max(t.breite, t.hoehe) * 1.6) })
        const c = document.createElement('canvas')
        c.width = Math.round(vp.width); c.height = Math.round(vp.height)
        const ctx = c.getContext('2d')
        ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height)
        await seite.render({ canvasContext: ctx, viewport: vp, canvas: c }).promise
        const o = await ocr(await leinwandBlob(c))
        for (const z of o.zeilen) zeilen.push({ s: i - 1, a: absatz + z.absatz, t: z.text, x: z.x, y: z.y, w: z.w, h: z.h })
        absatz += (o.zeilen.at(-1)?.absatz ?? 0) + 1
      }
    }
    if (doc.numPages > n) fortschritt(`Hinweis: nur die ersten ${n} Seiten gelesen.`)
    const text = textAusZeilen(zeilen)
    return { typ: 'pdf', mime, bytes, seiten, zeilen, text }
  }
  if (mime.startsWith('image/')) {
    fortschritt('Bild vorbereiten …')
    const bild = await createImageBitmap(datei, { imageOrientation: 'from-image' })
    const f = Math.min(1, 2600 / Math.max(bild.width, bild.height))
    const c = document.createElement('canvas')
    c.width = Math.round(bild.width * f); c.height = Math.round(bild.height * f)
    const ctx = c.getContext('2d')
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height)
    ctx.drawImage(bild, 0, 0, c.width, c.height)
    const blob = await leinwandBlob(c, 'image/jpeg', 0.9)
    fortschritt('Texterkennung läuft (das dauert einen Moment) …')
    const o = await ocr(blob)
    const zeilen = o.zeilen.map((z) => ({ s: 0, a: z.absatz, t: z.text, x: z.x, y: z.y, w: z.w, h: z.h }))
    const text = textAusZeilen(zeilen)
    return { typ: 'bild', mime: 'image/jpeg', bytes: blob, seiten: [{ b: c.width, h: c.height }], zeilen, text }
  }
  throw new Error('Bitte ein PDF oder ein Foto/Scan (JPG, PNG) wählen.')
}

// ---------- Eingefügter Text als Seite ----------

const SEITE = { b: 794, h: 1123, rand: 76, schrift: 15, zeile: 23, absatz: 12 }
const SCHRIFT = `${SEITE.schrift}px "Segoe UI", system-ui, sans-serif`

/** Text in Zeilen auf A4-Seiten setzen (feste Breite, damit die Markierungen stabil sitzen). */
export function textSetzen(text) {
  const c = document.createElement('canvas').getContext('2d')
  c.font = SCHRIFT
  const breite = SEITE.b - 2 * SEITE.rand
  const zeilen = []
  let s = 0
  let y = SEITE.rand
  const absaetze = String(text).replace(/\r/g, '').split(/\n\s*\n/)
  absaetze.forEach((abs, a) => {
    for (const roh of abs.split('\n')) {
      const woerter = roh.split(' ').filter((w) => w !== '')
      let zeile = ''
      const raus = () => {
        if (!zeile) return
        if (y + SEITE.zeile > SEITE.h - SEITE.rand) { s++; y = SEITE.rand }
        const w = c.measureText(zeile).width
        zeilen.push({ s, a, t: zeile, x: SEITE.rand / SEITE.b, y: (y - 2) / SEITE.h, w: w / SEITE.b, h: (SEITE.zeile) / SEITE.h })
        y += SEITE.zeile
        zeile = ''
      }
      for (const wort of woerter) {
        const probe = zeile ? `${zeile} ${wort}` : wort
        if (c.measureText(probe).width > breite && zeile) { raus(); zeile = wort } else zeile = probe
      }
      raus()
    }
    y += SEITE.absatz
  })
  const seiten = Array.from({ length: s + 1 }, () => ({ b: SEITE.b, h: SEITE.h }))
  return { typ: 'text', mime: 'text/plain', bytes: new Blob([text], { type: 'text/plain' }), seiten, zeilen, text: textAusZeilen(zeilen) }
}

/** Seite eines Text-Originals zeichnen. */
export function textSeiteZeichnen(canvas, zeilen, s, pixelBreite) {
  const f = pixelBreite / SEITE.b
  canvas.width = Math.round(SEITE.b * f)
  canvas.height = Math.round(SEITE.h * f)
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.fillStyle = '#1b2333'
  ctx.font = `${SEITE.schrift * f}px "Segoe UI", system-ui, sans-serif`
  ctx.textBaseline = 'alphabetic'
  for (const z of zeilen) if (z.s === s) ctx.fillText(z.t, z.x * canvas.width, (z.y * SEITE.h + 2 + SEITE.schrift) * f)
}
