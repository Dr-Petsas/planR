import { createServer, type Server } from 'node:http'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { MANDANT_AUS_CLIENT, sitzungHash } from './anmeldung'
import { sicherungLesen, type Sicherung } from './src/sicherung'

// Sicherung der Pläne auf dem PC des Nutzers: Die Übersicht holt alle Pläne der Praxis als eine Datei
// (POST /api/plaene/sicherung) und kann einzelne Pläne daraus über den Import zurückholen.
const CLIENT = 'zzzSicherungTest'
const PM = encodeURIComponent(MANDANT_AUS_CLIENT(CLIENT))
const TOKEN = 's'.repeat(43)
const JAHR = new Date().getFullYear()
const ordner = mkdtempSync(join(tmpdir(), 'planr-sicherung-'))

const json = (res: import('node:http').ServerResponse, status: number, d: unknown) => {
  res.writeHead(status, { 'Content-Type': 'application/json' })
  res.end(JSON.stringify(d))
}
let registerDa = true
const angelegt: { plan?: unknown }[] = []
const mas = createServer((req, res) => {
  const u = new URL(req.url ?? '', 'http://mas')
  if (u.pathname === '/planr/berechtigung') return json(res, 200, { ok: true, erlaubt: true, planr: true, clara: 'planr' })
  if (u.pathname === '/planr/entwuerfe') return json(res, 200, { ok: true, entwuerfe: [] })
  if (!registerDa && u.pathname.startsWith('/planr/hkp')) return json(res, 503, { ok: false })
  if (u.pathname === '/planr/hkp' && req.method === 'POST') {
    let text = ''
    req.on('data', (c) => { text += c })
    req.on('end', () => { angelegt.push(JSON.parse(text)); json(res, 200, { ok: true, hkp: { id: 'h-neu' } }) })
    return
  }
  if (u.pathname === '/planr/hkp') {
    return json(res, 200, { ok: true, hkps: [
      { id: 'h1', status: 'wartet_auf_freigabe', aktualisiert: '2026-12-01T08:00:00.000Z', patient: { label: 'Hans Kasse' }, summen: { gesamt: 900 }, versorgungText: 'Krone 16' },
      { id: 'h2', status: 'freigegeben', aktualisiert: '2026-12-02T08:00:00.000Z', patient: { label: 'Ina Ohne' }, summen: { gesamt: 400 } },
      { id: 'h3', status: 'verworfen', aktualisiert: '2026-12-03T08:00:00.000Z', patient: { label: 'Weg' } },
    ] })
  }
  if (u.pathname === '/planr/hkp/h1') return json(res, 200, { ok: true, hkp: { id: 'h1', status: 'wartet_auf_freigabe', version: 3, planJson: JSON.stringify({ zaehne: { 16: { TP: 'K' } }, patient: { name: 'Kasse' } }) } })
  return json(res, 404, { ok: false })
})

let planr: Server
let basis = ''
const KOPF = { Cookie: `planr_sitzung=${TOKEN}`, 'Content-Type': 'application/json' }
const holen = (pfad: string) => fetch(`${basis}${pfad}`, { headers: KOPF }).then((r) => r.json())
const posten = (pfad: string, daten: unknown, kopf: Record<string, string> = {}) => fetch(`${basis}${pfad}`, { method: 'POST', headers: { ...KOPF, ...kopf }, body: JSON.stringify(daten) })
const sichern = async () => sicherungLesen((await (await posten('/api/plaene/sicherung', {})).json() as { sicherung?: unknown }).sicherung).sicherung as Sicherung

let uhr = Date.now()
/** Meldung eines Planers (Browser-Ablage), wie _gemeinsam/src/ablage.ts sie schickt */
const melden = (modul: string, kuerzel: string, plaene: { nummer: string; patient: string }[]) =>
  fetch(`${basis}/api/plaene?pm=${PM}`, {
    method: 'PUT', headers: KOPF,
    body: JSON.stringify({
      modul, entfernt: [],
      plaene: plaene.map((p) => ({ modul, kuerzel, art: 'Privat', betrag: 10, ...p, status: 'entwurf', geaendert: new Date(uhr += 1000).toISOString(), plan: { nummer: p.nummer, patient: { name: p.patient }, leistungen: [p.patient] } })),
    }),
  })
const uebersicht = async (modul: string) => {
  const d = await holen('/api/plaene') as { plaene: { modul: string; nummer: string; patient: string }[] }
  return Object.fromEntries(d.plaene.filter((k) => k.modul === modul).map((k) => [k.nummer, k.patient]))
}
/** Nummern im Papierkorb der Praxis, wie sie auf dem Server liegen */
const imPapierkorb = (modul: string) => {
  const f = join(ordner, 'mandanten', MANDANT_AUS_CLIENT(CLIENT), 'geloescht.json')
  return ((existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : []) as { modul: string; nummer: string }[]).filter((g) => g.modul === modul).map((g) => g.nummer)
}
const eingang = async (modul: string) => (await holen(`/api/plaene?nur=abgleich&modul=${modul}&pm=${PM}`) as { eingang: { nummer: string; plan: { nummer?: string; leistungen?: string[] } }[] }).eingang

beforeAll(async () => {
  await new Promise<void>((r) => mas.listen(0, '127.0.0.1', r))
  process.env.PLANR_DATEN = ordner
  process.env.PLANR_MAS = `http://127.0.0.1:${(mas.address() as { port: number }).port}`
  process.env.PLANR_HKP_KEY = 'k'
  process.env.PLANR_ENGINE = join(ordner, 'kein-bundle.mjs')
  const jetzt = Date.now()
  writeFileSync(join(ordner, 'sitzungen.json'), JSON.stringify([{
    hash: sitzungHash(TOKEN), erneuern: '', seit: new Date(jetzt).toISOString(), geprueft: jetzt, zuletzt: jetzt,
    konto: { uid: 'u1', email: 'test@example.org', name: 'Test', clientId: CLIENT, role: 'admin', admin: true },
  }]))
  const { plaeneMiddleware } = await import('./plaene-server')
  planr = createServer((req, res) => plaeneMiddleware(req, res, () => json(res, 404, { ok: false })))
  await new Promise<void>((r) => planr.listen(0, '127.0.0.1', r))
  basis = `http://127.0.0.1:${(planr.address() as { port: number }).port}`
})

afterAll(() => {
  planr?.close()
  mas.close()
  rmSync(ordner, { recursive: true, force: true })
})

const A1 = `PKB-${JAHR}-A001`, A2 = `PKB-${JAHR}-A002`, A3 = `PKB-${JAHR}-A003`

describe('Sicherung aller Pläne der Praxis (POST /api/plaene/sicherung)', () => {
  it('leere Praxis: eine leere Sicherung, kein Fehler', async () => {
    registerDa = false
    const s = await sichern()
    expect(s.format).toBe('planr-sicherung')
    expect([s.plaene, s.papierkorb, s.ersetzt, s.ohneInhalt]).toEqual([[], [], [], []])
    registerDa = true
  })

  it('enthält jeden Plan der Übersicht mit seinem Inhalt', async () => {
    await melden('privat-kb', 'KB', [{ nummer: A1, patient: 'Anna Alt' }, { nummer: A2, patient: 'Bert Zwei' }, { nummer: A3, patient: 'Gerd Weg' }])
    await melden('privat-kv', 'ZE', [{ nummer: `KV-${JAHR}-A001`, patient: 'Karl Krone' }])
    const s = await sichern()
    const eigene = s.plaene.filter((p) => p.modul !== 'hkp')
    expect(eigene.map((p) => `${p.nummer} ${p.patient}`).sort()).toEqual([`KV-${JAHR}-A001 Karl Krone`, `${A1} Anna Alt`, `${A2} Bert Zwei`, `${A3} Gerd Weg`].sort())
    const a1 = eigene.find((p) => p.nummer === A1)!
    expect(a1).toMatchObject({ format: 'planr-plan', modul: 'privat-kb', kuerzel: 'KB', art: 'Privat', betrag: 10 })
    expect(a1.plan).toEqual({ nummer: A1, patient: { name: 'Anna Alt' }, leistungen: ['Anna Alt'] })
    expect(a1.geaendert).toMatch(/^\d{4}-\d\d-\d\dT/)
  })

  it('HKPs kommen aus dem Register; einer ohne abrufbaren Inhalt steht ehrlich als Zeile drin, verworfene fehlen', async () => {
    const s = await sichern()
    const hkps = s.plaene.filter((p) => p.modul === 'hkp')
    expect(hkps.map((p) => [p.nummer, p.patient, p.betrag])).toEqual([['h1', 'Hans Kasse', 900]])
    expect(hkps[0].plan).toEqual({ zaehne: { 16: { TP: 'K' } }, patient: { name: 'Kasse' } })
    expect(s.ohneInhalt).toEqual([{ modul: 'hkp', kuerzel: 'HKP', nummer: 'h2', patient: 'Ina Ohne', geaendert: '2026-12-02T08:00:00.000Z' }])
  })

  it('ist das Register nicht erreichbar, kommen die übrigen Pläne trotzdem', async () => {
    registerDa = false
    const s = await sichern()
    registerDa = true
    expect(s.plaene.filter((p) => p.modul === 'hkp')).toEqual([])
    expect(s.plaene).toHaveLength(4)
  })

  it('gelöschte Pläne stehen mit Inhalt im Papierkorb der Sicherung, ersetzte Pläne bei „ersetzt“', async () => {
    expect((await posten('/api/plaene/loeschen', { modul: 'privat-kb', nummer: A3 })).status).toBe(200)
    // Ein älterer Planer (ohne Marke, ohne Basis) meldet unter A002 einen anderen Patienten: der Plan wird ersetzt und aufgehoben.
    await melden('privat-kv', 'ZE', [{ nummer: `KV-${JAHR}-A001`, patient: 'Nora Neu' }])
    const s = await sichern()
    expect(s.papierkorb.map((p) => [p.nummer, p.patient, p.plan.leistungen])).toEqual([[A3, 'Gerd Weg', ['Gerd Weg']]])
    expect(s.papierkorb[0].am).toMatch(/^\d{4}-/)
    expect(s.ersetzt.map((p) => [p.nummer, p.patient, p.plan.leistungen])).toEqual([[`KV-${JAHR}-A001`, 'Karl Krone', ['Karl Krone']]])
    expect(s.plaene.find((p) => p.modul === 'privat-kv')?.patient).toBe('Nora Neu')
    expect(s.plaene.some((p) => p.nummer === A3)).toBe(false)
  })

  it('nur aus der Übersicht selbst: kein GET, keine fremde Seite, nicht ohne Anmeldung', async () => {
    expect((await fetch(`${basis}/api/plaene/sicherung`, { headers: KOPF })).status).toBe(403)
    expect((await posten('/api/plaene/sicherung', {}, { Origin: 'https://fremd.example' })).status).toBe(403)
    const ohne = await fetch(`${basis}/api/plaene/sicherung`, { method: 'POST', body: '{}' })
    expect(ohne.status).toBe(401)
  })
})

describe('Plan aus der Sicherung zurückholen (POST /api/plaene/import)', () => {
  let s: Sicherung

  it('ein verlorener Plan kommt unter seiner Nummer zurück und liegt für den Planer im Eingang', async () => {
    s = await sichern()
    // Der Planer löscht A002 (Meldung ohne ihn, mit „entfernt“): Karte und Inhalt sind weg.
    const stand = ((await holen('/api/plaene') as { plaene: { nummer: string; geaendert: string }[] }).plaene.find((k) => k.nummer === A2))!.geaendert
    await fetch(`${basis}/api/plaene?pm=${PM}`, { method: 'PUT', headers: KOPF, body: JSON.stringify({ modul: 'privat-kb', plaene: [], entfernt: [{ nummer: A2, geaendert: stand }] }) })
    expect(Object.keys(await uebersicht('privat-kb'))).not.toContain(A2)

    // So schickt es das Fenster „Sicherung der Pläne“: immer als Kopie. Die Nummer ist frei, der Plan behält sie.
    const r = await posten('/api/plaene/import', { datei: s.plaene.find((p) => p.nummer === A2), kopie: true })
    expect(await r.json()).toMatchObject({ ok: true, nummer: A2 })
    expect((await uebersicht('privat-kb'))[A2]).toBe('Bert Zwei')
    expect((await eingang('privat-kb')).find((e) => e.nummer === A2)?.plan.leistungen).toEqual(['Bert Zwei'])
  })

  it('derselbe Plan noch einmal: Die Nummer ist jetzt vergeben, er kommt als Kopie unter der nächsten freien dazu', async () => {
    const r = await (await posten('/api/plaene/import', { datei: s.plaene.find((p) => p.nummer === A2), kopie: true })).json() as { ok: boolean; nummer: string }
    expect(r).toMatchObject({ ok: true, nummer: `PKB-${JAHR}-A004` })
    expect(await uebersicht('privat-kb')).toMatchObject({ [A2]: 'Bert Zwei', [`PKB-${JAHR}-A004`]: 'Bert Zwei' })
  })

  it('liegt unter der Nummer ein anderer Plan im Papierkorb, bleibt der dort und der zurückgeholte bekommt eine neue Nummer', async () => {
    // A003 (Gerd Weg) liegt im Papierkorb. Eine Datei nennt dieselbe Nummer für einen anderen Patienten.
    const fremd = { ...s.plaene.find((p) => p.nummer === A1)!, nummer: A3, patient: 'Petra Anders' }
    const r = await (await posten('/api/plaene/import', { datei: fremd, kopie: true })).json() as { ok: boolean; nummer: string }
    expect(r).toMatchObject({ ok: true, nummer: `PKB-${JAHR}-A005` })
    expect(imPapierkorb('privat-kb')).toContain(A3)
  })

  it('der gelöschte Plan selbst kommt aus dem Papierkorb unter seiner Nummer zurück', async () => {
    const r = await (await posten('/api/plaene/import', { datei: s.papierkorb.find((p) => p.nummer === A3), kopie: true })).json() as { ok: boolean; nummer: string }
    expect(r).toMatchObject({ ok: true, nummer: A3 })
    expect((await uebersicht('privat-kb'))[A3]).toBe('Gerd Weg')
    expect(imPapierkorb('privat-kb')).not.toContain(A3)
  })

  it('als Kopie: Der ersetzte Plan kommt unter der nächsten freien Nummer zurück, der Plan unter der alten Nummer bleibt', async () => {
    const alt = s.ersetzt.find((p) => p.patient === 'Karl Krone')!
    const r = await (await posten('/api/plaene/import', { datei: alt, kopie: true })).json() as { ok: boolean; nummer: string }
    expect(r).toMatchObject({ ok: true, nummer: `KV-${JAHR}-A002` })
    expect(await uebersicht('privat-kv')).toEqual({ [`KV-${JAHR}-A001`]: 'Nora Neu', [`KV-${JAHR}-A002`]: 'Karl Krone' })
    const e = (await eingang('privat-kv')).find((x) => x.nummer === `KV-${JAHR}-A002`)
    expect(e?.plan).toMatchObject({ nummer: `KV-${JAHR}-A002`, leistungen: ['Karl Krone'] })
    // Die vergebene Nummer ist gemerkt: Der nächste neue Plan bekommt die folgende.
    expect((await (await posten('/api/plaene/nummer', { modul: 'privat-kv' })).json() as { lauf: number }).lauf).toBe(3)
  })

  it('zweite Kopie desselben Plans: wieder eine neue Nummer, nichts wird ersetzt', async () => {
    const alt = s.ersetzt.find((p) => p.patient === 'Karl Krone')!
    const r = await (await posten('/api/plaene/import', { datei: alt, kopie: true })).json() as { ok: boolean; nummer: string }
    expect(r.nummer).toBe(`KV-${JAHR}-A004`)
    expect(Object.keys(await uebersicht('privat-kv')).sort()).toEqual([`KV-${JAHR}-A001`, `KV-${JAHR}-A002`, `KV-${JAHR}-A004`])
  })

  it('vergebene Nummer, aus der sich keine neue bilden lässt: klare Absage, nichts ersetzt', async () => {
    await melden('kassen-kb', 'KB', [{ nummer: 'Sonderfall 7', patient: 'Susi Sonder' }])
    const fremd = { ...s.plaene.find((p) => p.nummer === A1)!, modul: 'kassen-kb', nummer: 'Sonderfall 7', patient: 'Petra Anders' }
    const r = await posten('/api/plaene/import', { datei: fremd, kopie: true })
    expect(r.status).toBe(400)
    expect(await uebersicht('kassen-kb')).toEqual({ 'Sonderfall 7': 'Susi Sonder' })
  })

  it('ein HKP aus der Sicherung wird im Register neu angelegt und wartet auf Freigabe', async () => {
    const hkp = s.plaene.find((p) => p.modul === 'hkp')!
    const r = await (await posten('/api/plaene/import', { datei: hkp, kopie: true })).json() as { ok: boolean; nummer: string }
    expect(r).toMatchObject({ ok: true, nummer: 'h-neu' })
    expect(angelegt.at(-1)).toMatchObject({ plan: { zaehne: { 16: { TP: 'K' } } }, status: 'wartet_auf_freigabe' })
  })
})
