// Gegenprüfung der gebauten Engine-Kopien (MAS) gegen die Prüfsammlung »laut DPF 3.2.3«.
//
//   node tools/engine-stichprobe.mjs [Ordner mit hkp-engine.mjs, plan-ki-engine.mjs, privat-ze-engine.mjs]
//
// Ohne Angabe: F:/MAS-2/backend/src/vendor. Das Skript lädt nur die Bundle-Dateien, kein laufender MAS, keine
// Patientendaten (alle Befunde der Sammlung sind erfunden). Ende mit Code 1, sobald etwas abweicht.
//
// Das Bundle gibt die Regelversorgung nur über den gesprochenen Auftrag heraus (hkpEntwurf). Deshalb wird je Lage
// der Auftrag aus der Zeile R der DPF gebildet (»Krone auf 16«, »Brücke von 45 auf 47«, »Teleskopprothese im
// Oberkiefer mit Teleskopen auf 13 und 23« …). Lagen, zu denen der Auftragsweg zurückfragt (z. B. Modellgussprothese),
// lassen sich so nicht nachstellen; sie sind vollständig in src/engine/regelversorgung-dpf.test.ts geprüft – vor dem
// Bau laufen lassen. Verglichen werden Zeile R, Festzuschuss und die BEMA-Nummern der DPF.
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const ordner = resolve(process.argv[2] ?? 'F:/MAS-2/backend/src/vendor')
const laden = async (name) => {
  const pfad = resolve(ordner, name)
  return existsSync(pfad) ? import(`${pathToFileURL(pfad).href}?t=${Date.now()}`) : undefined
}
const lesen = (name) => JSON.parse(readFileSync(resolve(import.meta.dirname, '../src/engine/pruefsammlung', name), 'utf8'))
const sammlung = lesen('dpf-3.2.3.json')
const therapie = lesen('dpf-3.2.3-therapie.json')
const lage = (id) => {
  const f = therapie.faelle.find((x) => x.id === id)
  if (!f) throw new Error(`Lage ${id} fehlt in dpf-3.2.3-therapie.json`)
  return f
}

const OK = ['18', '17', '16', '15', '14', '13', '12', '11', '21', '22', '23', '24', '25', '26', '27', '28']
const UK = ['48', '47', '46', '45', '44', '43', '42', '41', '31', '32', '33', '34', '35', '36', '37', '38']
// Wie der MAS den Befund übergibt: alle Zähne genannt, ohne Befund leer (ein nicht genannter Zahn gälte dem Auftragsweg als unbekannt)
const befundVoll = (b) => ({ ...Object.fromEntries([...OK, ...UK].map((z) => [z, ''])), ...b })

const fehler = []
const melden = (wo, was) => { fehler.push(`${wo}: ${was}`) }
const fzText = (o) => Object.entries(o).sort(([a], [b]) => a.localeCompare(b, 'de', { numeric: true })).map(([k, v]) => `${k}×${v}`).join(' ') || '–'
const zeile = (zaehne, feld) => Object.entries(zaehne).filter(([, v]) => v[feld]).sort(([a], [b]) => a.localeCompare(b)).map(([z, v]) => `${z}:${v[feld]}`).join(' ')
// BEMA wie in regelversorgung-dpf.test.ts: 7b setzt nur die Engine an (Planungsmodelle, in der DPF nicht geführt)
const bemaVon = (plan) => {
  const bema = {}
  for (const p of plan.positionen ?? []) if (p.ebene === 'BEMA' && p.nr !== '7b') bema[p.nr] = (bema[p.nr] ?? 0) + p.anzahl
  return bema
}
const gozVon = (e) => {
  const goz = {}
  for (const p of e.positionen ?? []) if (p.ebene === 'GOZ') goz[p.nr] = (goz[p.nr] ?? 0) + p.anzahl
  return goz
}
const fzVon = (plan) => {
  const fz = {}
  for (const b of plan.befunde ?? []) fz[b.nr] = (fz[b.nr] ?? 0) + b.anzahl
  return fz
}

function auftraege(regel) {
  let varianten = [[]]
  const dazu = (wahl) => { varianten = varianten.flatMap((v) => wahl.map((w) => [...v, w])) }
  for (const [name, reihe] of [['Oberkiefer', OK], ['Unterkiefer', UK]]) {
    const c = reihe.map((z) => regel[z] ?? '')
    if (!c.some(Boolean)) continue
    if (c.includes('E')) {
      const teleskope = reihe.filter((_, i) => c[i] === 'T' || c[i] === 'TV')
      // Brücke und Prothese im selben Kiefer: der Auftrag »Teleskopprothese« ersetzte auch die Brückenlücke mit der Prothese
      if (teleskope.length) dazu([!c.some((x) => x.startsWith('B')) ? `Teleskopprothese im ${name} mit Teleskopen auf ${teleskope.join(' und ')}` : `Teleskopprothese im ${name}`])
      else if (c.every((x) => x === 'E')) dazu([`Totalprothese im ${name}`])
      else dazu([`Modellgussprothese im ${name}`, `Klammerprothese im ${name}`, `Prothese im ${name}`])
      continue
    }
    const teile = []
    for (let i = 0; i < reihe.length; i++) {
      if (!c[i]) continue
      let j = i
      while (j + 1 < reihe.length && c[j + 1]) j++
      if (c.slice(i, j + 1).some((x) => x.startsWith('B'))) teile.push(`Brücke von ${reihe[i]} auf ${reihe[j]}`)
      else for (let k = i; k <= j; k++) teile.push(`Krone auf ${reihe[k]}`)
      i = j
    }
    if (teile.length) dazu([teile.join(' und ')])
  }
  return varianten.map((v) => v.join(' und ')).filter(Boolean)
}

const E = await laden('hkp-engine.mjs')
if (!E) {
  console.error(`Fehlt: ${resolve(ordner, 'hkp-engine.mjs')}`)
  process.exit(1)
}
console.log(`hkp-engine ${E.ENGINE_STAND} aus ${ordner}`)

// 1. Lagen der Sammlung über den Auftragsweg
let gleich = 0, rueckfrage = 0
for (const f of sammlung.faelle) {
  const regel = f.dpf.regel ?? {}
  if (f.dpf.fehlermeldung || f.kaestchen?.length || f.supraRegel?.length || !Object.keys(regel).length) continue
  let r
  for (const a of auftraege(regel)) {
    try { r = E.hkpEntwurf(a, befundVoll(f.befund)) } catch (e) { melden(f.id, `»${a}« wirft ${e?.message ?? e}`) }
    if (r?.status === 'ok') break
  }
  if (r?.status !== 'ok') { rueckfrage++; continue }
  const sollFz = fzText(f.dpf.festzuschuss ?? {}), istFz = fzText(fzVon(r.plan))
  if (istFz !== sollFz) { melden(f.id, `Festzuschuss DPF ${sollFz} / Engine ${istFz}`); continue }
  // Erneuerte Suprakonstruktionen stehen bewusst anders im Plan (Zeile R nur Rechengrundlage, Versorgung andersartig)
  const supra = Object.values(r.plan.zaehne).some((v) => /^S/.test(v.R || '') || /^S/.test(v.TP || ''))
  if (supra) { gleich++; continue }
  const sollR = Object.entries(regel).sort(([a], [b]) => a.localeCompare(b)).map(([z, k]) => `${z}:${k}`).join(' ')
  if (zeile(r.plan.zaehne, 'R') !== sollR) melden(f.id, `Zeile R DPF ${sollR} / Engine ${zeile(r.plan.zaehne, 'R')}`)
  else if (zeile(r.plan.zaehne, 'TP') !== sollR) melden(f.id, `Zeile TP nicht mit der Regelversorgung gefüllt: ${zeile(r.plan.zaehne, 'TP') || 'leer'}`)
  else if (r.ergebnis.versorgungsart !== 'regel') melden(f.id, `Versorgungsart ${r.ergebnis.versorgungsart} statt regel`)
  else if (f.dpf.bema && Object.values(f.dpf.gleichAnders ?? {}).every((a) => a === 'z' || a === 'e') && fzText(bemaVon(r.plan)) !== fzText(f.dpf.bema)) melden(f.id, `BEMA DPF ${fzText(f.dpf.bema)} / Engine ${fzText(bemaVon(r.plan))}`)
  else gleich++
}
console.log(`Sammlung über den Auftragsweg: ${gleich} Lagen stimmen mit der DPF überein, ${rueckfrage} nicht nachstellbar (Rückfrage des Auftragswegs)`)
// Stand 30.11.2026: 194 nachstellbar (mit den Teleskopprothesen). Fällt die Zahl, versteht der Auftragsweg weniger als beim Abgleich – dann nachsehen.
if (gleich < 190) melden('Sammlung', `nur ${gleich} Lagen nachstellbar, erwartet sind mindestens 190`)

// 2. Zeile TP bei reiner Regelversorgung
if (typeof E.planMitRegelInTp !== 'function') melden('Zeile TP', 'planMitRegelInTp fehlt im Bundle')
else {
  const r = E.hkpEntwurf('Krone auf 16', befundVoll({ 16: 'ww' }))
  const leer = E.planNormalisieren(r.plan)
  if (leer.zaehne['16'].TP !== '') melden('Zeile TP', 'planNormalisieren nimmt die Kopie der Regelversorgung nicht heraus')
  const voll = E.planMitRegelInTp(leer)
  if (voll.zaehne['16'].TP !== 'K') melden('Zeile TP', `planMitRegelInTp füllt nicht: ${voll.zaehne['16'].TP || 'leer'}`)
  if (JSON.stringify(E.planMitRegelInTp(voll)) !== JSON.stringify(voll)) melden('Zeile TP', 'zweites Füllen ändert den Plan')
  const eigen = E.hkpEntwurf('Zirkonkrone auf 16', befundVoll({ 16: 'ww', 26: 'ww' }))
  if (eigen.status === 'ok' && JSON.stringify(E.planMitRegelInTp(eigen.plan).zaehne) !== JSON.stringify(eigen.plan.zaehne)) melden('Zeile TP', 'Plan mit eigener Planung wird verändert')
  const a = E.rechnen(leer).summen, b = E.rechnen(voll).summen
  if (JSON.stringify(a) !== JSON.stringify(b)) melden('Zeile TP', 'gefüllter und ungefüllter Plan rechnen verschieden')
}

// 3. Brücke bestellt, Regelversorgung ist eine Prothese: die Brücke steht ausdrücklich in TP. Die übrigen Lücken bleiben
//    ohne Ersatz (Teilplanung): Zeile R zeigt die ganze Regelversorgung des Kiefers (plan.zeileR), der Planer warnt.
{
  const r = E.hkpEntwurf('Brücke von 13 auf 15', befundVoll({ 14: 'f', 16: 'f', 17: 'f', 26: 'f', 27: 'f' }))
  if (r.status !== 'ok') melden('Brücke statt Prothese', `Rückfrage ${r.grund}`)
  else {
    if (zeile(r.plan.zaehne, 'TP') !== '13:KV 14:BV 15:KV') melden('Brücke statt Prothese', `Zeile TP ${zeile(r.plan.zaehne, 'TP') || 'leer'}`)
    if (fzText(fzVon(r.plan)) !== '3.1×1') melden('Brücke statt Prothese', `Festzuschuss ${fzText(fzVon(r.plan))} statt 3.1×1`)
    if (r.ergebnis.versorgungsart !== 'andersartig') melden('Brücke statt Prothese', `Versorgungsart ${r.ergebnis.versorgungsart}`)
    if (!r.hinweise.some((h) => h.includes('Regelversorgung ist bei diesem Befund eine Prothese'))) melden('Brücke statt Prothese', 'Hinweis fehlt')
    if ([...(r.plan.unversorgt ?? [])].sort().join(' ') !== '16 17 26 27') melden('Teilplanung', `unversorgt ${(r.plan.unversorgt ?? []).join(' ') || 'leer'} statt 16 17 26 27`)
    const ganz = ['17', '16', '14', '26', '27'].map((z) => r.plan.zeileR?.[z] ?? '–').join(' ')
    if (ganz !== 'E E E E E') melden('Teilplanung', `Zeile R des ganzen Kiefers an 17 16 14 26 27: ${ganz} statt E E E E E`)
    if (!(r.ergebnis.hinweise ?? []).some((h) => h.stufe === 'warnung' && h.text.startsWith('Teilplanung Oberkiefer: 17, 16, 26, 27 bleiben'))) melden('Teilplanung', 'Warnung des Planers fehlt')
  }
  // zwei Brückenlücken, bestellt ist eine: gerechnet wird nur die bestellte, Zeile R zeigt beide
  const z = E.hkpEntwurf('Brücke von 13 auf 15', befundVoll({ 14: 'f', 25: 'f' }))
  if (z.status !== 'ok') melden('Teilplanung', `Rückfrage ${z.grund}`)
  else {
    const rZeile = Object.entries(z.plan.zeileR ?? {}).filter(([, k]) => k).sort(([a], [b]) => a.localeCompare(b)).map(([zahn, k]) => `${zahn}:${k}`).join(' ')
    if (rZeile !== '13:KV 14:BV 15:KV 24:KV 25:BV 26:K') melden('Teilplanung', `Zeile R des ganzen Kiefers ${rZeile || 'leer'}`)
    if (zeile(z.plan.zaehne, 'R') !== '13:KV 14:BV 15:KV' || zeile(z.plan.zaehne, 'TP') !== '13:KV 14:BV 15:KV') melden('Teilplanung', `gerechnet R ${zeile(z.plan.zaehne, 'R')} / TP ${zeile(z.plan.zaehne, 'TP')}`)
    if (fzText(fzVon(z.plan)) !== '2.1×1 2.7×3') melden('Teilplanung', `Festzuschuss ${fzText(fzVon(z.plan))} statt 2.1×1 2.7×3`)
    if (z.ergebnis.versorgungsart !== 'regel') melden('Teilplanung', `Versorgungsart ${z.ergebnis.versorgungsart}`)
    if (!(z.ergebnis.hinweise ?? []).some((h) => h.stufe === 'warnung' && h.text.startsWith('Teilplanung Oberkiefer: 25 bleibt'))) melden('Teilplanung', 'Warnung des Planers fehlt (25)')
  }
  // ohne offene Lücke keine Teilplanung
  const k = E.hkpEntwurf('Brücke von 13 auf 15', befundVoll({ 14: 'f' }))
  if (k.status !== 'ok' || k.plan.unversorgt || k.plan.zeileR) melden('Teilplanung', 'Brücke ohne weitere Lücke trägt eine Teilplanung')
}

// 4. Befund, aus dem sich keine Regelversorgung bestimmen lässt: nichts setzen, Fehler sagen (in der DPF: Fehlermeldung)
{
  const r = E.hkpEntwurf('Brücke von 45 auf 47', befundVoll({ 46: 'bw' }))
  if (r.status !== 'ok') melden('Befundfehler', `Rückfrage ${r.grund}`)
  else {
    if (zeile(r.plan.zaehne, 'R') || (r.plan.befunde ?? []).length) melden('Befundfehler', `trotzdem gesetzt: R ${zeile(r.plan.zaehne, 'R')} FZ ${fzText(fzVon(r.plan))}`)
    if (!(r.ergebnis.hinweise ?? []).some((h) => h.stufe === 'fehler' && h.text.startsWith('Keine Regelversorgung gesetzt'))) melden('Befundfehler', 'Fehlerhinweis »Keine Regelversorgung gesetzt« fehlt')
  }
}

// 5. Zahn in der bestellten Brücke, den der Befund nicht nennt (Lage B12): Rückfrage statt stillem »fehlt«
{
  const r = E.hkpEntwurf('Brücke von 17 auf 13', { 14: 'f', 16: 'f' })
  if (r.status !== 'rueckfrage' || r.grund !== 'glied_unbekannt' || (r.zaehne ?? []).join(' ') !== '15') melden('B12', `statt der Rückfrage zu Zahn 15: ${r.status} ${r.grund ?? ''} ${(r.zaehne ?? []).join(' ')}`)
  const steht = E.hkpEntwurf('Brücke von 17 auf 13', befundVoll({ 14: 'f', 16: 'f' }))
  if (steht.status !== 'rueckfrage' || steht.grund !== 'glied_vorhanden') melden('B12', `15 steht laut Befund: ${steht.status} ${steht.grund ?? ''} statt Rückfrage glied_vorhanden`)
}

// 6. BEMA der Prothesen wie in der DPF: Modellgussbasis bei Befundklasse 4 mit Restzähnen (96c, 98g, 98b),
//    Deckprothese (97a) nur auf Bestellung, 98a bei jeder Modellgussprothese
{
  const rest = Object.fromEntries(OK.filter((z) => z !== '14' && z !== '24').map((z) => [z, 'f']))
  const mg = E.hkpEntwurf('Teleskopprothese im Oberkiefer mit Teleskopen auf 14 und 24', befundVoll(rest))
  if (mg.status !== 'ok') melden('BEMA Befundklasse 4', `Rückfrage ${mg.grund}`)
  else {
    const b = bemaVon(mg.plan)
    if (!(b['96c'] === 1 && b['98b'] === 1 && b['98g'] === 1) || b['97a'] || b['98a']) melden('BEMA Befundklasse 4', `Modellgussbasis: ${fzText(b)}`)
  }
  const cd = E.hkpEntwurf('Teleskopprothese im Oberkiefer mit Teleskopen auf 14 und 24 als Cover Denture', befundVoll(rest))
  if (cd.status !== 'ok') melden('BEMA Befundklasse 4', `Cover-Denture: Rückfrage ${cd.grund}`)
  else {
    const b = bemaVon(cd.plan)
    if (!(b['97a'] === 1 && b['98b'] === 1) || b['96c'] || b['98g']) melden('BEMA Befundklasse 4', `Cover-Denture: ${fzText(b)}`)
  }
}

// 7. Teleskopkronen statt der Kronen der Regelversorgung, an allen Ankern Befund 1.1: gleichartig (Lage GA03, laut DPF 3.2.3)
{
  const f = lage('GA03')
  const r = E.hkpEntwurf('Teleskopprothese im Unterkiefer mit Teleskopen auf 35 und 45', befundVoll(f.befund))
  if (r.status !== 'ok') melden('GA03', `Rückfrage ${r.grund}`)
  else {
    if (r.ergebnis.versorgungsart !== 'gleichartig') melden('GA03', `Versorgungsart ${r.ergebnis.versorgungsart} statt gleichartig`)
    if (fzText(fzVon(r.plan)) !== fzText(f.dpf.festzuschuss)) melden('GA03', `Festzuschuss DPF ${fzText(f.dpf.festzuschuss)} / Engine ${fzText(fzVon(r.plan))}`)
    if (fzText(bemaVon(r.ergebnis)) !== fzText(f.dpf.bema)) melden('GA03', `BEMA DPF ${fzText(f.dpf.bema)} / Engine ${fzText(bemaVon(r.ergebnis))}`)
    if (fzText(gozVon(r.ergebnis)) !== fzText(f.dpf.goz)) melden('GA03', `GOZ DPF ${fzText(f.dpf.goz)} / Engine ${fzText(gozVon(r.ergebnis))}`)
  }
}

// 8. Die beiden anderen Kopien tragen denselben Rechenkern
const S = await laden('plan-ki-engine.mjs')
if (!S) console.log('plan-ki-engine.mjs nicht im Ordner – übersprungen')
else {
  console.log(`plan-ki-engine ${S.ENGINE_STAND}`)
  for (const [auftrag, befund] of [['Krone auf 16', { 16: 'ww' }], ['Brücke von 45 auf 47', { 46: 'f' }], ['Brücke von 13 auf 15', { 14: 'f', 16: 'f', 17: 'f', 26: 'f', 27: 'f' }]]) {
    const r = E.hkpEntwurf(auftrag, befundVoll(befund))
    const soll = E.rechnen(r.plan).summen.eigenanteil
    const ist = S.bewerten('hkp', r.plan).betrag
    if (Math.abs(ist - soll) > 0.005) melden('plan-ki-engine', `»${auftrag}«: Eigenanteil ${ist} statt ${soll}`)
  }
  const kaputt = E.planNormalisieren({ zaehne: { 45: { B: 'k' }, 46: { B: 'bw' }, 47: { B: 'k' } } })
  const hinweise = S.blick('hkp', kaputt).hinweise ?? []
  if (!hinweise.some((h) => String(h.text ?? h).includes('Keine Regelversorgung gesetzt'))) melden('plan-ki-engine', 'Fehlerhinweis »Keine Regelversorgung gesetzt« fehlt im Blick der KI-Zeile')
}

const P = await laden('privat-ze-engine.mjs')
if (!P) console.log('privat-ze-engine.mjs nicht im Ordner – übersprungen')
else {
  console.log(`privat-ze-engine ${P.ENGINE_STAND}`)
  const r = P.privatZeEntwurf('Brücke von 13 auf 15', befundVoll({ 14: 'f', 16: 'f', 17: 'f', 26: 'f', 27: 'f' }))
  if (r.status !== 'ok') melden('privat-ze-engine', `Rückfrage ${r.grund} auf »Brücke von 13 auf 15«`)
}

// 9. und 10. Runde 3 (Entscheidungen vom 30.11.2026, jeweils »laut DPF 3.2.3«): Lage der Therapie-Sammlung über den
// Auftragsweg nachstellen und Versorgungsart, Festzuschuss, BEMA und GOZ mit der DPF vergleichen.
// Die Wurzelstiftkappen (BEMA 98f, BEMA 21, GOZ 5030/5080) lassen sich über den Auftragsweg nicht nachstellen; sie sind in
// src/engine/regelversorgung-dpf.test.ts und regelversorgung-dpf-therapie.test.ts Lage für Lage geprüft.
const artLautDpf = (f) => {
  const a = Object.values(f.dpf.gleichAnders ?? {})
  return a.includes('a') ? 'andersartig' : a.includes('g') ? 'gleichartig' : 'regel'
}
function gegenLage(id, saetze, optionen = {}) {
  const f = lage(id)
  let r
  for (const satz of saetze) {
    r = E.hkpEntwurf(satz, befundVoll(f.befund), optionen)
    if (r.status === 'ok') break
  }
  if (r.status !== 'ok') { melden(id, `Rückfrage ${r.grund} auf »${saetze.join('« / »')}«`); return undefined }
  if (r.ergebnis.versorgungsart !== artLautDpf(f)) melden(id, `Versorgungsart ${r.ergebnis.versorgungsart} statt ${artLautDpf(f)}`)
  if (fzText(fzVon(r.plan)) !== fzText(f.dpf.festzuschuss ?? {})) melden(id, `Festzuschuss DPF ${fzText(f.dpf.festzuschuss ?? {})} / Engine ${fzText(fzVon(r.plan))}`)
  if (fzText(bemaVon(r.ergebnis)) !== fzText(f.dpf.bema ?? {})) melden(id, `BEMA DPF ${fzText(f.dpf.bema ?? {})} / Engine ${fzText(bemaVon(r.ergebnis))}`)
  if (fzText(gozVon(r.ergebnis)) !== fzText(f.dpf.goz ?? {})) melden(id, `GOZ DPF ${fzText(f.dpf.goz ?? {})} / Engine ${fzText(gozVon(r.ergebnis))}`)
  return r
}

// 9. Adhäsivbrücke: mit Metallgerüst an Schneidezähnen Regelversorgung (BEMA 93a/93b), mit Keramikgerüst gleichartig (GOZ 5150);
//    was die DPF nicht annimmt, wird gefragt und nicht still zur üblichen Brücke
{
  const metall = gegenLage('GA08', ['Adhäsivbrücke von 11 auf 22'])
  if (metall) {
    if (zeile(metall.plan.zaehne, 'R') !== '11:A 21:ABV 22:A') melden('GA08', `Zeile R ${zeile(metall.plan.zaehne, 'R') || 'leer'}`)
    // Laden nimmt die Kopie der Regelversorgung aus Zeile TP – Flügel und Glied bleiben, sonst rechnete der Plan die übliche Brücke
    const geladen = E.planNormalisieren(metall.plan)
    if (zeile(geladen.zaehne, 'TP') !== '11:A 21:ABV 22:A') melden('GA08', `nach dem Laden Zeile TP ${zeile(geladen.zaehne, 'TP') || 'leer'}`)
    if (fzText(bemaVon(E.rechnen(geladen))) !== '93b×1') melden('GA08', `nach dem Laden BEMA ${fzText(bemaVon(E.rechnen(geladen)))}`)
  }
  gegenLage('GA09', ['Einflügelige Adhäsivbrücke an 11 für 21'])
  const keramik = gegenLage('GA16', ['Adhäsivbrücke von 11 auf 22 aus Zirkon'])
  if (keramik && zeile(keramik.plan.zaehne, 'TP') !== '11:A 21:ABM 22:A') melden('GA16', `Zeile TP ${zeile(keramik.plan.zaehne, 'TP') || 'leer'}`)
  for (const [satz, befund] of [['Adhäsivbrücke von 45 auf 47', { 46: 'f' }], ['Adhäsivbrücke von 14 auf 12', { 13: 'f' }], ['Adhäsivbrücke von 11 auf 22', { 21: 'f', 22: 'ww' }]]) {
    const r = E.hkpEntwurf(satz, befundVoll(befund))
    if (r.status !== 'rueckfrage' || r.grund !== 'adhaesiv') melden('Adhäsivbrücke', `»${satz}«: ${r.status} ${r.grund ?? ''} statt Rückfrage adhaesiv`)
  }
}

// 10. Teleskop am Zahn ohne Kronenbefund: andersartig, der herausnehmbare Zahnersatz des Kiefers nach GOZ (GD09);
//     im Kiefer mit Regel-Teleskopen (Befund 3.2) sind weitere Teleskope gleichartig, die Prothese bleibt BEMA (GD05)
gegenLage('GD09', ['Teleskopprothese im Unterkiefer mit Teleskopen auf 35 und 45'])
gegenLage('GD05', ['Teleskopprothese im Oberkiefer mit Teleskopen auf 17, 13, 23 und 27'])

if (fehler.length) {
  console.error(`\n${fehler.length} Abweichung${fehler.length > 1 ? 'en' : ''}:`)
  for (const f of fehler) console.error(`  ${f}`)
  process.exit(1)
}
console.log('Alles gleich.')
