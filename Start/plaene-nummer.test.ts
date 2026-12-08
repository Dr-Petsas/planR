import { createServer, type Server } from 'node:http'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { MANDANT_AUS_CLIENT, sitzungHash } from './anmeldung'

// Nummer für einen neuen Plan: Der Zähler eines Planers liegt im Browser. Ein Browser ohne Planer-Daten (neuer
// Arbeitsplatz, geleerter Browser) fing wieder bei 1 an, traf die Nummer eines vorhandenen Plans und ersetzte ihn
// beim ersten Speichern. Deshalb nennt die Übersicht dem Planer den nächsten freien Lauf der Praxis.
const CLIENT = 'zzzNummerTest'
const PM = encodeURIComponent(MANDANT_AUS_CLIENT(CLIENT))
const TOKEN = 'n'.repeat(43)
const JAHR = new Date().getFullYear()
const ordner = mkdtempSync(join(tmpdir(), 'planr-nummer-'))

const json = (res: import('node:http').ServerResponse, status: number, d: unknown) => {
  res.writeHead(status, { 'Content-Type': 'application/json' })
  res.end(JSON.stringify(d))
}
const mas = createServer((req, res) => {
  const u = new URL(req.url ?? '', 'http://mas')
  if (u.pathname === '/planr/berechtigung') return json(res, 200, { ok: true, erlaubt: true, planr: true, clara: 'planr' })
  if (u.pathname === '/planr/hkp') return json(res, 200, { ok: true, hkps: [] })
  if (u.pathname === '/planr/entwuerfe') return json(res, 200, { ok: true, entwuerfe: [] })
  return json(res, 404, { ok: false })
})

let planr: Server
let basis = ''
const KOPF = { Cookie: `planr_sitzung=${TOKEN}`, 'Content-Type': 'application/json' }
const holen = (pfad: string) => fetch(`${basis}${pfad}`, { headers: KOPF }).then((r) => r.json())
const posten = (pfad: string, daten: unknown) => fetch(`${basis}${pfad}`, { method: 'POST', headers: KOPF, body: JSON.stringify(daten) })
const lauf = async (modul: string) => (await (await posten('/api/plaene/nummer', { modul })).json() as { ok: boolean; lauf?: number }).lauf

let uhr = Date.now()
/** Meldung eines Planers (Browser-Ablage), wie _gemeinsam/src/ablage.ts sie schickt */
const melden = (modul: string, kuerzel: string, art: string, plaene: { nummer: string; patient: string }[]) =>
  fetch(`${basis}/api/plaene?pm=${PM}`, {
    method: 'PUT', headers: KOPF,
    body: JSON.stringify({
      modul, entfernt: [],
      plaene: plaene.map((p) => ({ modul, kuerzel, art, ...p, betrag: 10, status: 'entwurf', geaendert: new Date(uhr += 1000).toISOString(), plan: { nummer: p.nummer, patient: { name: p.patient } } })),
    }),
  })
const patienten = async (modul: string) => {
  const d = await holen('/api/plaene') as { plaene: { modul: string; nummer: string; patient: string }[] }
  return Object.fromEntries(d.plaene.filter((k) => k.modul === modul).map((k) => [k.nummer, k.patient]))
}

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

describe('Nummer für einen neuen Plan (POST /api/plaene/nummer)', () => {
  it('so entstand der Fehler: Ein zweiter Browser meldet einen neuen Plan unter vorhandener Nummer, der alte ist ersetzt', async () => {
    await melden('privat-kons', 'KONS', 'Privat', [{ nummer: `PK-${JAHR}-A001`, patient: 'Anna Alt' }])
    await melden('privat-kons', 'KONS', 'Privat', [{ nummer: `PK-${JAHR}-A001`, patient: 'Nora Neu' }])
    expect(await patienten('privat-kons')).toEqual({ [`PK-${JAHR}-A001`]: 'Nora Neu' })
  })

  it('leere Praxis: Lauf 1; jede Vergabe zählt weiter, auch ehe der Plan gespeichert ist', async () => {
    expect(await lauf('privat-par')).toBe(1)
    expect(await lauf('privat-par')).toBe(2)
  })

  it('nächster freier Lauf hinter den Plänen der Praxis; mit ihm bleibt der vorhandene Plan stehen', async () => {
    await melden('privat-kv', 'ZE', 'Privat', [
      { nummer: `KV-${JAHR}-A001`, patient: 'Anna Alt' }, { nummer: `KV-${JAHR}-A002`, patient: 'Erna Frisch' },
    ])
    const frei = await lauf('privat-kv')
    expect(frei).toBe(3)
    // Der Browser ohne Planer-Daten nimmt jetzt diesen Lauf statt seines eigenen Zählers (A002).
    await melden('privat-kv', 'ZE', 'Privat', [{ nummer: `KV-${JAHR}-A${String(frei).padStart(3, '0')}`, patient: 'Nora Neu' }])
    expect(await patienten('privat-kv')).toEqual({
      [`KV-${JAHR}-A001`]: 'Anna Alt', [`KV-${JAHR}-A002`]: 'Erna Frisch', [`KV-${JAHR}-A003`]: 'Nora Neu',
    })
    expect(await lauf('privat-kv')).toBe(4)
  })

  it('Clara-Nummern (Kreis C) und Nummern anderer Jahre zählen nicht mit', async () => {
    await melden('privat-impl', 'IMPL', 'Privat', [
      { nummer: `IMPL-${JAHR}-A004`, patient: 'A' }, { nummer: `IMPL-${JAHR}-C031`, patient: 'Clara' }, { nummer: `IMPL-${JAHR - 1}-A250`, patient: 'Vorjahr' },
    ])
    expect(await lauf('privat-impl')).toBe(5)
  })

  it('die Nummer eines gelöschten Plans wird nicht neu vergeben', async () => {
    await melden('privat-kb', 'KB', 'Privat', [{ nummer: `PKB-${JAHR}-A001`, patient: 'A' }, { nummer: `PKB-${JAHR}-A002`, patient: 'B' }])
    expect((await posten('/api/plaene/loeschen', { modul: 'privat-kb', nummer: `PKB-${JAHR}-A002` })).status).toBe(200)
    expect(Object.keys(await patienten('privat-kb'))).toEqual([`PKB-${JAHR}-A001`])
    expect(await lauf('privat-kb')).toBe(3)
  })

  it('zwei Plätze zur selben Zeit bekommen verschiedene Läufe', async () => {
    const [a, b, c] = await Promise.all([lauf('kons-mkv'), lauf('kons-mkv'), lauf('kons-mkv')])
    expect([a, b, c].sort()).toEqual([1, 2, 3])
  })

  it('HKP und unbekannte Planer: keine Vergabe; nur als POST', async () => {
    expect((await posten('/api/plaene/nummer', { modul: 'hkp' })).status).toBe(400)
    expect((await posten('/api/plaene/nummer', { modul: '../x' })).status).toBe(400)
    expect((await fetch(`${basis}/api/plaene/nummer`, { headers: KOPF })).status).toBe(403)
  })
})
