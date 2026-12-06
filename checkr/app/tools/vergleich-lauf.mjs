// Schickt alle Beispielschreiben (beispiele/pdf/index.json) nacheinander durch die Online-ReplyR (Qwen) und speichert die Ergebnisse.
// Aufruf: node tools/vergleich-lauf.mjs <ausgabeordner> [ton]
import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'

const BASIS = 'https://replyr.pickadoc.de'
const ziel = process.argv[2]
const ton = Number(process.argv[3] || 4)
mkdirSync(ziel, { recursive: true })
const liste = (await (await fetch(`${BASIS}/api/beispiele`)).json()).beispiele
for (const b of liste) {
  const { fall } = await (await fetch(`${BASIS}/api/beispiel?nr=${b.nr}`)).json()
  fall.ton = ton
  let d = null
  for (let versuch = 0; versuch < 10; versuch++) {
    const t0 = Date.now()
    const r = await fetch(`${BASIS}/api/erkennen`, { method: 'POST', headers: { 'content-type': 'application/json', 'sec-fetch-site': 'same-origin' }, body: JSON.stringify({ fall }) })
    d = await r.json()
    d.sekunden = Math.round((Date.now() - t0) / 1000)
    if (d.ok) break
    await new Promise((ok) => setTimeout(ok, 20_000)) // Clara hat Vorrang
  }
  writeFileSync(path.join(ziel, `${b.datei.replace('.pdf', '')}.json`), JSON.stringify({ beispiel: b, fall, antwort: d }, null, 1))
  console.log(b.datei, d.ok ? `${d.sekunden} s` : d.message)
}
