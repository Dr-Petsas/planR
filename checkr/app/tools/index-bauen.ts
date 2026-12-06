// Baut index/vektoren.json: einmal je Eintrag ein bge-m3-Vektor über das lokale Ollama.
// Unveränderte Einträge (gleicher Hash) werden aus der alten Datei übernommen.
//   npm run index
import { existsSync, readFileSync } from 'node:fs'
import { wissenLaden } from '../src/wissen/laden.ts'
import { EMBED_MODELL, EMBED_URL, VEKTOR_DATEI, einbetten, einbettText, kurzHash, vektorenSpeichern } from '../src/wissen/vektoren.ts'

const w = wissenLaden(undefined, true)
const alt = new Map<string, { hash: string; v: string }>()
if (existsSync(VEKTOR_DATEI())) {
  try {
    const d = JSON.parse(readFileSync(VEKTOR_DATEI(), 'utf8'))
    if (d.modell === EMBED_MODELL()) for (const x of d.eintraege) alt.set(x.id, x)
  } catch {}
}
const aus: { id: string; hash: string; v: Float32Array }[] = []
const offen: { id: string; hash: string; text: string }[] = []
for (const e of w.eintraege) {
  const text = einbettText(e)
  const hash = kurzHash(text)
  const a = alt.get(e.id)
  if (a && a.hash === hash) {
    const b = Buffer.from(a.v, 'base64')
    aus.push({ id: e.id, hash, v: new Float32Array(b.buffer, b.byteOffset, b.byteLength / 4) })
  } else offen.push({ id: e.id, hash, text })
}
console.log(`${w.eintraege.length} Einträge, ${aus.length} unverändert, ${offen.length} neu einzubetten (${EMBED_MODELL()} @ ${EMBED_URL()})`)
const STAPEL = 32
for (let i = 0; i < offen.length; i += STAPEL) {
  const teil = offen.slice(i, i + STAPEL)
  const v = await einbetten(teil.map((t) => t.text), 300_000)
  if (!v) {
    console.error('Ollama/bge-m3 nicht erreichbar – Index nicht gebaut. ReplyR nutzt dann nur die Wortsuche.')
    process.exit(1)
  }
  teil.forEach((t, j) => aus.push({ id: t.id, hash: t.hash, v: v[j] }))
  process.stdout.write(`\r${Math.min(i + STAPEL, offen.length)}/${offen.length}`)
}
vektorenSpeichern(aus)
console.log(`\nGespeichert: ${VEKTOR_DATEI()} (${aus.length} Vektoren)`)
if (w.fehler.length) console.log(`Hinweis: ${w.fehler.length} unlesbare Zeilen in der Wissensbasis übersprungen.`)
