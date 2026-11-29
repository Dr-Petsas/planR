// Gegenprüfung der gebauten Engine-Kopien (MAS) gegen die Prüfsammlung »laut DPF 3.2.3«.
//
//   node tools/engine-stichprobe.mjs [Ordner mit hkp-engine.mjs, plan-ki-engine.mjs, privat-ze-engine.mjs]
//
// Ohne Angabe: F:/MAS-2/backend/src/vendor. Das Skript lädt nur die Bundle-Dateien, kein laufender MAS, keine
// Patientendaten (alle Befunde der Sammlung sind erfunden). Ende mit Code 1, sobald etwas abweicht.
//
// Das Bundle gibt die Regelversorgung nur über den gesprochenen Auftrag heraus (hkpEntwurf). Deshalb wird je Lage
// der Auftrag aus der Zeile R der DPF gebildet (»Krone auf 16«, »Brücke von 45 auf 47«, »Teleskopprothese im
// Oberkiefer« …). Lagen, zu denen der Auftragsweg zurückfragt (z. B. Modellgussprothese), lassen sich so nicht
// nachstellen; sie sind vollständig in src/engine/regelversorgung-dpf.test.ts geprüft – vor dem Bau laufen lassen.
import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const ordner = resolve(process.argv[2] ?? 'F:/MAS-2/backend/src/vendor')
const laden = async (name) => {
  const pfad = resolve(ordner, name)
  return existsSync(pfad) ? import(`${pathToFileURL(pfad).href}?t=${Date.now()}`) : undefined
}
const sammlung = JSON.parse(readFileSync(resolve(import.meta.dirname, '../src/engine/pruefsammlung/dpf-3.2.3.json'), 'utf8'))

const OK = ['18', '17', '16', '15', '14', '13', '12', '11', '21', '22', '23', '24', '25', '26', '27', '28']
const UK = ['48', '47', '46', '45', '44', '43', '42', '41', '31', '32', '33', '34', '35', '36', '37', '38']
// Wie der MAS den Befund übergibt: alle Zähne genannt, ohne Befund leer (ein nicht genannter Zahn gälte dem Auftragsweg als unbekannt)
const befundVoll = (b) => ({ ...Object.fromEntries([...OK, ...UK].map((z) => [z, ''])), ...b })

const fehler = []
const melden = (wo, was) => { fehler.push(`${wo}: ${was}`) }
const fzText = (o) => Object.entries(o).sort(([a], [b]) => a.localeCompare(b, 'de', { numeric: true })).map(([k, v]) => `${k}×${v}`).join(' ') || '–'
const zeile = (zaehne, feld) => Object.entries(zaehne).filter(([, v]) => v[feld]).sort(([a], [b]) => a.localeCompare(b)).map(([z, v]) => `${z}:${v[feld]}`).join(' ')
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
      if (c.some((x) => x === 'T' || x === 'TV')) dazu([`Teleskopprothese im ${name}`])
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
  else gleich++
}
console.log(`Sammlung über den Auftragsweg: ${gleich} Lagen stimmen mit der DPF überein, ${rueckfrage} nicht nachstellbar (Rückfrage des Auftragswegs)`)
// Stand 29.11.2026: 136 nachstellbar. Fällt die Zahl, versteht der Auftragsweg weniger als beim Abgleich – dann nachsehen.
if (gleich < 130) melden('Sammlung', `nur ${gleich} Lagen nachstellbar, erwartet sind mindestens 130`)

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

// 3. Brücke bestellt, Regelversorgung ist eine Prothese: die Brücke steht ausdrücklich in TP
{
  const r = E.hkpEntwurf('Brücke von 13 auf 15', befundVoll({ 14: 'f', 16: 'f', 17: 'f', 26: 'f', 27: 'f' }))
  if (r.status !== 'ok') melden('Brücke statt Prothese', `Rückfrage ${r.grund}`)
  else {
    if (zeile(r.plan.zaehne, 'TP') !== '13:KV 14:BV 15:KV') melden('Brücke statt Prothese', `Zeile TP ${zeile(r.plan.zaehne, 'TP') || 'leer'}`)
    if (fzText(fzVon(r.plan)) !== '3.1×1') melden('Brücke statt Prothese', `Festzuschuss ${fzText(fzVon(r.plan))} statt 3.1×1`)
    if (r.ergebnis.versorgungsart !== 'andersartig') melden('Brücke statt Prothese', `Versorgungsart ${r.ergebnis.versorgungsart}`)
    if (!r.hinweise.some((h) => h.includes('Regelversorgung ist bei diesem Befund eine Prothese'))) melden('Brücke statt Prothese', 'Hinweis fehlt')
  }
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

// 5. Die beiden anderen Kopien tragen denselben Rechenkern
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

if (fehler.length) {
  console.error(`\n${fehler.length} Abweichung${fehler.length > 1 ? 'en' : ''}:`)
  for (const f of fehler) console.error(`  ${f}`)
  process.exit(1)
}
console.log('Alles gleich.')
