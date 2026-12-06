// Zählt richtige Urteile je Punkt gegen vergleich/urteile-soll.json. Aufruf: node tools/urteile-auswerten.mjs <ordner>...
import { readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'
const soll = JSON.parse(readFileSync(new URL('../../vergleich/urteile-soll.json', import.meta.url), 'utf8'))
for (const ordner of process.argv.slice(2)) {
  let richtig = 0, gesamt = 0
  const fehler = []
  for (const f of readdirSync(ordner).filter((x) => x.endsWith('.json'))) {
    const id = f.replace('.json', '')
    const regeln = soll[id]
    if (!regeln) continue
    const e = JSON.parse(readFileSync(path.join(ordner, f), 'utf8')).antwort?.ergebnis
    const a = e?.stellungnahme_praxis?.absaetze ?? []
    const kopf = new Map()
    for (const x of a) { const m = x.text.match(/^(\d+)\. ([^:]*)/); if (m) kopf.set(Number(m[1]), m[2]) }
    const erg = a[a.length - 1]?.text ?? ''
    const folgen = new Set()
    for (const m of erg.matchAll(/Zu (?:Punkt|den Punkten) ([\d, und]+) folgen/g)) for (const n of m[1].match(/\d+/g)) folgen.add(Number(n))
    for (const [n, titel] of kopf) {
      const r = regeln.find(([muster]) => new RegExp(muster, 'i').test(titel))
      if (!r) continue
      gesamt++
      const ist = folgen.has(n) ? 'ja' : 'nein'
      if (ist === r[1]) richtig++
      else fehler.push(`${id} ${n}. ${titel.slice(0, 30)}: ist ${ist}, soll ${r[1]}`)
    }
  }
  console.log(`${path.basename(ordner)}: ${richtig}/${gesamt} Urteile richtig`)
  for (const x of fehler) console.log('   ', x)
}
