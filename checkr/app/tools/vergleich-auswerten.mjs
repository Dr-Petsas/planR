// Wertet einen Vergleichslauf (tools/vergleich-lauf.mjs) aus: Länge, Doppelungen, fremde Zähne, erfundene Fristen, Fehler.
// Aufruf: node tools/vergleich-auswerten.mjs <ordner> [<ordner2>]
import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { existsSync } from 'node:fs'
const KP = 'F:/PlanR/checkr/vergleich/kernpunkte.json'
const kernpunkte = existsSync(KP) ? JSON.parse(readFileSync(KP, 'utf8')) : {}

const woerter = (s) => new Set(s.toLowerCase().split(/[^a-zäöüß0-9]+/).filter((x) => x.length >= 4))
const aehnlich = (a, b) => { const x = woerter(a), y = woerter(b); let g = 0; for (const t of x) if (y.has(t)) g++; return x.size && y.size && g / Math.min(x.size, y.size) > 0.45 }
const zaehne = (s) => [...s.replace(/\d+,\d+\s*(?:€|Euro|EUR)?/g, ' ').matchAll(/\bZ(?:a|ä)hn(?:e|en)?\s+((?:\d{2}(?:\s*(?:,|und|bis|–|-)\s*)?)+)/gi)].flatMap((m) => m[1].match(/\d{2}/g) ?? [])

/** Kernpunkte aus den Musterbriefen: wie viele trifft der Entwurf (gesamter Brief an den Kostenträger)? */
function kernBewertung(fall, text) {
  const kp = kernpunkte[fall]
  if (!kp) return {}
  const fehlt = kp.filter((p) => !p.muster.some((m) => new RegExp(m, 'i').test(text))).map((p) => p.punkt)
  return { kern: `${kp.length - fehlt.length}/${kp.length}`, _fehlt: fehlt }
}

function auswerten(ordner) {
  const zeilen = []
  for (const f of readdirSync(ordner).filter((x) => x.endsWith('.json')).sort()) {
    const { fall, antwort } = JSON.parse(readFileSync(path.join(ordner, f), 'utf8'))
    const e = antwort?.ergebnis
    if (!antwort?.ok || !e) { zeilen.push({ fall: f, fehler: antwort?.message || 'kein Ergebnis' }); continue }
    const ab = e.stellungnahme_praxis?.absaetze ?? []
    const text = ab.map((a) => a.text).join(' ')
    const quelle = `${fall.schreiben} ${JSON.stringify(fall.rechnung ?? '')} ${JSON.stringify(fall.plan ?? '')} ${fall.praxis_kontext ?? ''}`
    // Zähne in einem Absatz, die nicht zur Position seiner Beanstandung (bzw. ihrer Stelle im Schreiben) gehören
    const positionen = [...(fall.rechnung?.positionen ?? []), ...((typeof fall.plan === 'object' && fall.plan?.positionen) || [])]
    let falsch = 0
    for (const a of ab) {
      for (const i of a.zu ?? []) {
        const b = e.beanstandungen[i]
        if (!b) continue
        const pos = positionen.filter((p) => p.nr.replace(/\s+/g, '').toLowerCase() === String(b.nr ?? '').replace(/\s+/g, '').toLowerCase())
        const erlaubt = new Set([...pos.map((p) => String(p.zahn ?? '')), ...zaehne(b.stelle ?? '')].filter(Boolean))
        if (zaehne(a.text).some((z) => !erlaubt.has(z))) { falsch++; break }
      }
    }
    let doppelt = 0
    for (let i = 0; i < ab.length; i++) for (let j = 0; j < i; j++) if (aehnlich(ab[i].text, ab[j].text)) { doppelt++; break }
    zeilen.push({
      fall: f.replace('.json', ''), sek: antwort.sekunden, einwaende: e.beanstandungen.length, absaetze: ab.length,
      woerter: text ? text.split(/\s+/).length : 0, doppelt,
      fremde_zaehne: [...new Set(zaehne(text).filter((z) => !quelle.includes(z)))].join(' '),
      falsch_zugeordnet: falsch,
      fristen: (text.match(/innerhalb\s+(?:von\s+)?\d+\s+(?:Tagen|Wochen)/gi) ?? []).length,
      json_fehler: e.markierungen.filter((m) => m.art === 'json_ungueltig').length,
      gestrichen: e.markierungen.filter((m) => m.art === 'freihand_zitat' || m.art === 'absatz_ohne_beleg').length,
      vorschlaege: (e.rueckfrage?.fragen ?? []).length,
      ...kernBewertung(f.replace('.json', ''), text),
    })
  }
  return zeilen
}

for (const o of process.argv.slice(2)) {
  console.log(`\n== ${o}`)
  const z = auswerten(o)
  console.table(z.map(({ _fehlt, ...r }) => r))
  for (const x of z) if (x._fehlt?.length) console.log(`  ${x.fall} fehlt: ${x._fehlt.join(' | ')}`)
  const ok = z.filter((x) => !x.fehler)
  const summe = (k) => ok.reduce((s, x) => s + (Number(x[k]) || 0), 0)
  console.log(`ok ${ok.length}/${z.length} · Ø Wörter ${Math.round(summe('woerter') / (ok.length || 1))} · Doppelungen ${summe('doppelt')} · Fristen ${summe('fristen')} · fremde Zähne ${ok.filter((x) => x.fremde_zaehne).length} Fälle · falsch zugeordnete Absätze ${summe('falsch_zugeordnet')} · JSON-Fehler ${summe('json_fehler')} · Ø s ${Math.round(summe('sek') / (ok.length || 1))} · Kernpunkte ${ok.reduce((s, x) => s + Number(String(x.kern || '0/0').split('/')[0]), 0)}/${ok.reduce((s, x) => s + Number(String(x.kern || '0/0').split('/')[1]), 0)}`)
}
