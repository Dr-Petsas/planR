// Prüft die PlanR-Ablage auf Pläne, die wahrscheinlich einen anderen Plan gleicher Nummer ersetzt haben.
// Findet auch leere Pläne, die ein Planer von selbst gespeichert hat.
// Liest nur. Gibt keine Patientennamen, Adressen oder Beträge aus, nur Praxis-Kennung, Planart, Nummer und Daten.
// Aufruf: node nummern-pruefen.mjs [Datenordner]   (Vorgabe /srv/planr/data)
// Auf dem Server ohne Datei: ssh asterisk-live "node --input-type=module" < Start/tools/nummern-pruefen.mjs
import { readFile, readdir } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'

const ORDNER = process.argv[2] || '/srv/planr/data'
const TEILE = /^[A-Za-z]{2,8}-(\d{4})-([A-Z])(\d{3})$/
const lesen = async (datei, leer) => { try { return JSON.parse(await readFile(datei, 'utf8')) } catch { return leer } }
const obj = (x) => (x && typeof x === 'object' && !Array.isArray(x) ? x : {})
/** "2026-12-08", "2026-12-08T…" oder "08.12.2026" als JJJJ-MM-TT, sonst '' */
const tag = (x) => {
  const s = String(x ?? '').trim()
  let t = s.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (t) return `${t[1]}-${t[2]}-${t[3]}`
  t = s.match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/)
  return t ? `${t[3]}-${t[2].padStart(2, '0')}-${t[1].padStart(2, '0')}` : ''
}
const glatt = (x) => String(x ?? '').normalize('NFKD').toLowerCase().replace(/[^a-z0-9]/g, '')
const gleich = (a, b) => glatt(a) === glatt(b)
const lage = (nummer) => {
  const t = String(nummer ?? '').match(TEILE)
  return t ? { jahr: Number(t[1]), kreis: t[2], lauf: (t[2].charCodeAt(0) - 65) * 999 + Number(t[3]) } : null
}

const mandanten = (await readdir(`${ORDNER}/mandanten`, { withFileTypes: true }).catch(() => [])).filter((d) => d.isDirectory()).map((d) => d.name).sort()
const pvsVermerke = obj(await lesen(`${ORDNER}/pvs-export.json`, {}))
let praxenMitFund = 0, plaeneGesamt = 0, mitDatum = 0, fundeGesamt = 0
console.log(`Datenordner: ${ORDNER}`)
console.log(`Praxen: ${mandanten.length}`)

for (const m of mandanten) {
  const basis = `${ORDNER}/mandanten/${m}`
  const karten = (await lesen(`${basis}/plaene.json`, [])).filter?.((k) => k && k.modul && k.modul !== 'hkp') ?? []
  if (!karten.length) continue
  const inhalte = obj(await lesen(`${basis}/inhalte.json`, {}))
  const versendet = obj(await lesen(`${basis}/versendet.json`, {}))
  const termine = obj(await lesen(`${basis}/termine.json`, {}))
  const pdf = obj(await lesen(`${basis}/pdf/vermerke.json`, {}))
  const graeber = await lesen(`${basis}/geloescht.json`, [])
  const grab = new Map((Array.isArray(graeber) ? graeber : []).map((g) => [`${g?.modul}|${g?.nummer}`, g]))
  const begraben = new Set(grab.keys())
  plaeneGesamt += karten.length

  const zeilen = karten.map((k) => {
    const s = `${k.modul}|${k.nummer}`
    const plan = obj(inhalte[s]?.plan)
    const d = tag(plan.datum)
    if (d) mitDatum++
    return { s, modul: k.modul, nummer: String(k.nummer), lage: lage(k.nummer), datum: d, plan, karte: k }
  })
  const funde = []
  const zaehlung = {}
  for (const z of zeilen) {
    zaehlung[z.modul] = (zaehlung[z.modul] ?? 0) + 1
    const gruende = []
    // Reihenfolge: Eine höhere Nummer derselben Planart und desselben Jahres trägt ein älteres Plandatum.
    if (z.lage && z.lage.kreis !== 'C' && z.datum) {
      const aelter = zeilen.filter((q) => q.modul === z.modul && q.lage && q.lage.kreis !== 'C' && q.lage.jahr === z.lage.jahr && q.lage.lauf > z.lage.lauf && q.datum && q.datum < z.datum)
      if (aelter.length) {
        const erste = aelter.sort((a, b) => a.datum.localeCompare(b.datum))[0]
        gruende.push(`Reihenfolge: Plandatum ${z.datum}, aber ${aelter.length} höhere Nummer(n) sind älter (z. B. ${erste.nummer} vom ${erste.datum})`)
      }
    }
    // Spuren eines früheren Plans unter derselben Nummer: Vermerke, die älter sind als das Plandatum.
    const spur = (name, am) => { const t = tag(am); if (t && z.datum && t < z.datum) gruende.push(`${name} vom ${t} ist älter als das Plandatum ${z.datum}`) }
    spur('Versand', versendet[z.s]?.am)
    spur('PDF für Clara', pdf[z.s]?.am)
    spur('Termin-Vermerk', termine[z.s]?.am)
    spur('Übertragung ins Praxisprogramm', pvsVermerke[z.s]?.am)
    const an = String(versendet[z.s]?.an ?? '').trim().toLowerCase()
    const mail = String(obj(z.plan.patient).email ?? '').trim().toLowerCase()
    if (an && mail && an !== mail) gruende.push('Versand ging an eine andere Adresse als die des jetzigen Patienten')
    // Leerer Plan: Ein Planer in einem Browser ohne Planer-Daten speicherte seinen leeren Startplan von selbst.
    // Steht er auf einer niedrigen Nummer, lag dort vorher wahrscheinlich ein Plan der Praxis.
    if (!String(z.karte.patient ?? '').trim() && !(Number(z.karte.betrag) > 0)) {
      const hoehere = z.lage ? zeilen.filter((q) => q.modul === z.modul && q.lage && q.lage.kreis !== 'C' && q.lage.jahr === z.lage.jahr && q.lage.lauf > z.lage.lauf).length : 0
      gruende.push(`Leerer Plan ohne Patient und Betrag${hoehere ? `, ${hoehere} höhere Nummer(n) derselben Planart vorhanden` : ''}`)
    }
    // Karte und Inhalt gehören zusammen: Der Nachname aus dem Inhalt steht in der Karte.
    const name = String(obj(z.plan.patient).name ?? '').trim().toLowerCase()
    if (name && !String(z.karte.patient ?? '').toLowerCase().includes(name)) gruende.push('Karte und Inhalt nennen verschiedene Patienten')
    if (gruende.length) funde.push({ z, gruende })
  }
  const praxis = obj(Object.values(obj(await lesen(`${basis}/praxisdaten.json`, {})))[0]).name
  const arten = Object.entries(zaehlung).map(([a, n]) => `${a} ${n}`).join(', ')
  if (!funde.length) { console.log(`\n${m}: ${karten.length} Pläne (${arten}), nichts auffällig`); continue }
  praxenMitFund++
  fundeGesamt += funde.length
  console.log(`\n${m}${praxis ? ` (${praxis})` : ''}: ${karten.length} Pläne (${arten}), ${funde.length} auffällig`)
  for (const f of funde.sort((a, b) => a.z.s.localeCompare(b.z.s))) {
    console.log(`  ${f.z.modul} ${f.z.nummer}${begraben.has(f.z.s) ? ' [Nummer stand schon im Papierkorb]' : ''}, zuletzt geändert ${tag(f.z.karte.geaendert)}`)
    for (const g of f.gruende) console.log(`    - ${g}`)
    const v = obj(pvsVermerke[f.z.s])
    if (v.am) {
      // Was damals ins Praxisprogramm ging, hebt PlanR unverändert auf (pvs-ablage): Quelle für den früheren Plan.
      const abbilder = (await readdir(`${ORDNER}/pvs-ablage/${m}`).catch(() => [])).filter((d) => d.endsWith(`-${v.patientId}.json`))
      console.log(`    - Im Praxisprogramm (${v.pvs}): Patient Nr. ${v.patientId}, Plan Nr. ${v.planNr}, übertragen ${String(v.am).slice(0, 16)}; aufgehobene Abbilder zu diesem Patienten: ${abbilder.length ? abbilder.join(', ') : 'keine'}`)
    }
    const alt = grab.get(f.z.s)
    if (alt) console.log(`    - Papierkorb: gelöscht am ${tag(alt.am)}, Stand des gelöschten Plans ${tag(alt.geaendert)}, ${gleich(alt.karte?.patient, f.z.karte.patient) ? 'derselbe Patient wie heute' : 'ein anderer Patient als heute'}`)
  }
  console.log('  Alle Pläne dieser Praxis (Planart, Nummer, Plandatum, zuletzt geändert):')
  for (const z of [...zeilen].sort((a, b) => a.s.localeCompare(b.s))) console.log(`    ${z.modul} ${z.nummer}, ${z.datum || 'ohne Datum'}, ${String(z.karte.geaendert ?? '').slice(0, 16)}`)
  if (grab.size) console.log('  Papierkorb (Planart, Nummer, gelöscht am):')
  for (const [s, g] of [...grab].sort((a, b) => a[0].localeCompare(b[0]))) console.log(`    ${s.replace('|', ' ')}, ${tag(g.am)}`)
}
console.log(`\nSumme: ${plaeneGesamt} Pläne (ohne HKP), davon ${mitDatum} mit Plandatum, ${fundeGesamt} auffällig in ${praxenMitFund} Praxen.`)
console.log('Hinweis: Am selben Tag ersetzte Pläne ohne Versand, Termin oder Übertragung hinterlassen keine Spur und fehlen hier.')

// Gibt es neben dem Datenordner eine Sicherung? Nur die Namen der Nachbarordner, kein Inhalt.
const oben = dirname(resolve(ORDNER))
const nachbarn = (await readdir(oben, { withFileTypes: true }).catch(() => [])).filter((d) => d.isDirectory()).map((d) => d.name).sort()
console.log(`Ordner neben den Daten (${oben}): ${nachbarn.join(', ') || 'keine lesbar'}`)

// Liegt neben den Daten eine Sicherung mit Plänen, wird verglichen: gleiche Nummer, anderer Patient? Plan verschwunden?
for (const n of nachbarn.filter((x) => /sicherung|backup|.bak/i.test(x))) {
  for (const wurzel of [`${oben}/${n}`, `${oben}/${n}/data`]) {
    const praxen = (await readdir(`${wurzel}/mandanten`, { withFileTypes: true }).catch(() => [])).filter((d) => d.isDirectory()).map((d) => d.name)
    if (!praxen.length) continue
    console.log(`
Vergleich mit ${wurzel}:`)
    for (const m of praxen.sort()) {
      const damals = (await lesen(`${wurzel}/mandanten/${m}/plaene.json`, [])).filter?.((k) => k && k.modul && k.modul !== 'hkp') ?? []
      if (!damals.length) continue
      const heute = new Map(((await lesen(`${ORDNER}/mandanten/${m}/plaene.json`, [])).filter?.((k) => k && k.modul) ?? []).map((k) => [`${k.modul}|${k.nummer}`, k]))
      const tonne = new Set(((await lesen(`${ORDNER}/mandanten/${m}/geloescht.json`, [])) ?? []).map?.((g) => `${g?.modul}|${g?.nummer}`) ?? [])
      let gleichGeblieben = 0
      const zeilen = []
      for (const k of damals) {
        const s = `${k.modul}|${k.nummer}`
        const jetzt = heute.get(s)
        if (!jetzt) zeilen.push(`    ${k.modul} ${k.nummer}: damals vorhanden (Stand ${tag(k.geaendert)}), heute nicht mehr in der Liste${tonne.has(s) ? ', Nummer steht im Papierkorb' : ', auch nicht im Papierkorb'}`)
        else if (!gleich(jetzt.patient, k.patient)) zeilen.push(`    ${k.modul} ${k.nummer}: heute ein anderer Patient als damals (damals Stand ${tag(k.geaendert)}, heute ${tag(jetzt.geaendert)})${tonne.has(s) ? ', Nummer steht im Papierkorb' : ''}`)
        else gleichGeblieben++
      }
      console.log(`  ${m}: ${damals.length} Pläne in der Sicherung, ${gleichGeblieben} unverändert zugeordnet`)
      for (const z of zeilen) console.log(z)
    }
  }
}
