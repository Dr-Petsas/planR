import { createServer, type Server } from 'node:http'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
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
const melden = (modul: string, kuerzel: string, art: string, plaene: { nummer: string; patient: string; betrag?: number; basis?: string; marke?: string }[]) =>
  fetch(`${basis}/api/plaene?pm=${PM}`, {
    method: 'PUT', headers: KOPF,
    body: JSON.stringify({
      modul, entfernt: [],
      plaene: plaene.map((p) => ({ modul, kuerzel, art, betrag: 10, ...p, status: 'entwurf', geaendert: new Date(uhr += 1000).toISOString(), plan: { nummer: p.nummer, patient: { name: p.patient } } })),
    }),
  })
/** Stand eines Plans in der Übersicht (so nennt ihn der Planer beim nächsten Speichern als Basis) */
const stand = async (modul: string, nummer: string) =>
  ((await holen('/api/plaene') as { plaene: { modul: string; nummer: string; geaendert: string }[] }).plaene.find((k) => k.modul === modul && k.nummer === nummer)?.geaendert ?? '')
/** Was der Planer beim Öffnen aus der Übersicht bekommt */
const inhalt = (modul: string, nummer: string) => holen(`/api/plaene?nur=inhalt&modul=${modul}&nummer=${nummer}&pm=${PM}`) as Promise<{ marke?: string; plan?: { patient?: { name?: string } } }>
/** Aufgehobene Pläne der Praxis, wie sie auf dem Server liegen */
const aufgehoben = (modul: string) => {
  const datei = join(ordner, 'mandanten', MANDANT_AUS_CLIENT(CLIENT), 'ersetzt.json')
  const alle = (existsSync(datei) ? JSON.parse(readFileSync(datei, 'utf8')) : []) as { modul: string; nummer: string; karte: { patient: string }; inhalt?: { plan?: { patient?: { name?: string } } } }[]
  return alle.filter((e) => e.modul === modul)
}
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
  it('so entstand der Fehler: Ein zweiter Browser meldet einen neuen Plan unter vorhandener Nummer, der alte ist ersetzt (und seither wenigstens aufgehoben)', async () => {
    await melden('privat-kons', 'KONS', 'Privat', [{ nummer: `PK-${JAHR}-A001`, patient: 'Anna Alt' }])
    await melden('privat-kons', 'KONS', 'Privat', [{ nummer: `PK-${JAHR}-A001`, patient: 'Nora Neu' }])
    expect(await patienten('privat-kons')).toEqual({ [`PK-${JAHR}-A001`]: 'Nora Neu' })
    expect(aufgehoben('privat-kons').map((e) => e.karte.patient)).toEqual(['Anna Alt'])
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

// Zweiter Weg zum selben Schaden: Ein Planer, direkt in einem Browser ohne Planer-Daten geöffnet, speicherte nach
// einer halben Sekunde seinen leeren Startplan (A001) von selbst. In der Übersicht stand danach ein leerer Plan,
// wo vorher der Plan der Praxis lag. Der Server lässt das nicht mehr zu und hebt jeden Plan auf, den eine Meldung
// ersetzt, ohne auf ihm aufzubauen.
describe('Meldung eines Planers trifft eine vergebene Nummer (PUT /api/plaene)', () => {
  const A001 = `PPAR-${JAHR}-A001`

  it('der leere Startplan ersetzt keinen Plan mit Patient, auch nicht den Inhalt', async () => {
    await melden('privat-par', 'PAR', 'Privat', [{ nummer: A001, patient: 'Anna Alt', basis: '' }])
    const r = await melden('privat-par', 'PAR', 'Privat', [{ nummer: A001, patient: '', betrag: 0, basis: '' }])
    expect(r.status).toBe(200)
    expect(await patienten('privat-par')).toEqual({ [A001]: 'Anna Alt' })
    // Implantologie rechnet schon im leeren Plan Grundleistungen; ein älterer Planer nennt keine Basis.
    await melden('privat-par', 'PAR', 'Privat', [{ nummer: A001, patient: '', betrag: 314.75 }])
    expect(await patienten('privat-par')).toEqual({ [A001]: 'Anna Alt' })
    expect((await inhalt('privat-par', A001)).plan?.patient?.name).toBe('Anna Alt')
    expect(aufgehoben('privat-par')).toEqual([])
  })

  it('Weiterarbeit am selben Plan (Basis = abgelegter Stand): nichts wird aufgehoben', async () => {
    await melden('privat-par', 'PAR', 'Privat', [{ nummer: A001, patient: 'Anna Altmann', basis: await stand('privat-par', A001) }])
    expect(await patienten('privat-par')).toEqual({ [A001]: 'Anna Altmann' })
    expect(aufgehoben('privat-par')).toEqual([])
  })

  it('Patient im abgelegten Plan herausgenommen (Basis = abgelegter Stand): Das ist kein Startplan, es wird gespeichert', async () => {
    const nummer = `PPAR-${JAHR}-A002`
    await melden('privat-par', 'PAR', 'Privat', [{ nummer, patient: 'Berta Bleibt', basis: '' }])
    await melden('privat-par', 'PAR', 'Privat', [{ nummer, patient: '', basis: await stand('privat-par', nummer) }])
    expect((await patienten('privat-par'))[nummer]).toBe('')
    await melden('privat-par', 'PAR', 'Privat', [{ nummer, patient: 'Berta Bleibt', basis: await stand('privat-par', nummer) }])
    expect(aufgehoben('privat-par')).toEqual([])
  })

  it('zweiter Arbeitsplatz mit veraltetem Stand (Basis passt nicht): Der abgelegte Plan liegt mit Inhalt im Archiv', async () => {
    await melden('privat-par', 'PAR', 'Privat', [{ nummer: A001, patient: 'A', basis: '2026-01-01T00:00:00.000Z' }])
    expect((await patienten('privat-par'))[A001]).toBe('A')
    const archiv = aufgehoben('privat-par')
    expect(archiv.map((e) => [e.modul, e.nummer, e.karte.patient, e.inhalt?.plan?.patient?.name])).toEqual([['privat-par', A001, 'Anna Altmann', 'Anna Altmann']])
  })

  it('älterer Planer ohne Basis: Ein anderer Patient wird aufgehoben, ein wachsender Name nicht', async () => {
    const nummer = `PKFO-${JAHR}-A001`
    await melden('privat-kfo', 'KFO', 'Privat', [{ nummer, patient: 'Er' }])
    await melden('privat-kfo', 'KFO', 'Privat', [{ nummer, patient: 'Erna Frisch' }])
    expect(aufgehoben('privat-kfo')).toEqual([])
    await melden('privat-kfo', 'KFO', 'Privat', [{ nummer, patient: 'Nora Neuerplatz' }])
    expect(aufgehoben('privat-kfo').map((e) => e.karte.patient)).toEqual(['Erna Frisch'])
  })

  it('neuer Plan (Basis leer) unter vergebener Nummer: abgelehnt, nichts ersetzt, nichts ins Archiv', async () => {
    const vorher = await patienten('privat-par')
    const r = await melden('privat-par', 'PAR', 'Privat', [{ nummer: A001, patient: 'Nora Neuerplatz', basis: '' }])
    expect((await r.json() as { vergeben?: string[] }).vergeben).toEqual([A001])
    expect(await patienten('privat-par')).toEqual(vorher)
    expect(aufgehoben('privat-par')).toHaveLength(1)
  })

  it('jede Meldung und der Abgleich nennen dem Planer den nächsten freien Lauf, ohne ihn zu vergeben', async () => {
    const r = await melden('kassen-kfo', 'KFO', 'Kasse', [{ nummer: `KFO-${JAHR}-A004`, patient: 'Vier', basis: '' }])
    expect((await r.json() as { lauf?: number }).lauf).toBe(5)
    const abgleich = await holen(`/api/plaene?nur=abgleich&modul=kassen-kfo&pm=${PM}`) as { lauf?: number }
    expect(abgleich.lauf).toBe(5)
    expect((await holen(`/api/plaene?nur=abgleich&modul=kassen-kfo&pm=${PM}`) as { lauf?: number }).lauf).toBe(5)
  })
})

// Jeder neue Plan bekommt im Planer eine eigene Kennung (Marke). Trifft er eine Nummer, unter der die Praxis schon
// einen anderen Plan hat, nimmt PlanR ihn nicht an und nennt die Nummer als vergeben: Der Planer nimmt die nächste freie.
describe('Neuer Plan mit eigener Marke trifft eine vergebene Nummer (PUT /api/plaene)', () => {
  const M1 = 'marke-eins-0001', M2 = 'marke-zwei-0002', M3 = 'marke-drei-0003'
  const A001 = `KB-${JAHR}-A001`, A002 = `KB-${JAHR}-A002`, A003 = `KB-${JAHR}-A003`
  const kb = (plaene: Parameters<typeof melden>[3]) => melden('kassen-kb', 'KB', 'Kasse', plaene)
  const antwort = async (r: Response) => await r.json() as { ok: boolean; vergeben?: string[]; lauf?: number }

  it('Plan der Praxis aus der Zeit vor den Marken: Der neue Plan wird nicht gespeichert, die Antwort nennt Nummer und freien Lauf', async () => {
    await kb([{ nummer: A001, patient: 'Paula Praxis' }])
    const d = await antwort(await kb([{ nummer: A001, patient: 'Nils Neu', basis: '', marke: M1 }]))
    expect(d.vergeben).toEqual([A001])
    expect(d.lauf).toBe(2)
    expect(await patienten('kassen-kb')).toEqual({ [A001]: 'Paula Praxis' })
    expect((await inhalt('kassen-kb', A001)).plan?.patient?.name).toBe('Paula Praxis')
    // Weitergetippt, bevor die Ablehnung im Planer ankam: Die Basis ist der eigene, nie angenommene Stand.
    const d2 = await antwort(await kb([{ nummer: A001, patient: 'Nils Neumann', basis: new Date(uhr).toISOString(), marke: M1 }]))
    expect(d2.vergeben).toEqual([A001])
    expect(await patienten('kassen-kb')).toEqual({ [A001]: 'Paula Praxis' })
    expect(aufgehoben('kassen-kb')).toEqual([])
  })

  it('der Planer nimmt den freien Lauf: Unter der neuen Nummer wird der Plan angenommen und weitergeschrieben', async () => {
    const d = await antwort(await kb([{ nummer: A002, patient: 'Nils Neumann', basis: '', marke: M1 }]))
    expect(d.vergeben ?? []).toEqual([])
    expect(d.lauf).toBe(3)
    await kb([{ nummer: A002, patient: 'Nils Neumann-Lang', basis: await stand('kassen-kb', A002), marke: M1 }])
    expect(await patienten('kassen-kb')).toEqual({ [A001]: 'Paula Praxis', [A002]: 'Nils Neumann-Lang' })
    expect((await inhalt('kassen-kb', A002)).marke).toBe(M1)
    expect(aufgehoben('kassen-kb')).toEqual([])
  })

  it('zwei Browser legen unter derselben Nummer je einen neuen Plan an: Der zweite wird abgelehnt', async () => {
    await kb([{ nummer: A003, patient: 'Erster Browser', basis: '', marke: M2 }])
    const d = await antwort(await kb([{ nummer: A003, patient: 'Zweiter Browser', basis: '', marke: M3 }]))
    expect(d.vergeben).toEqual([A003])
    expect((await patienten('kassen-kb'))[A003]).toBe('Erster Browser')
  })

  it('älterer Planer ohne Marke schreibt an einem Plan mit Marke weiter: Die Marke bleibt', async () => {
    await kb([{ nummer: A003, patient: 'Erster Browser-Lang' }])
    expect((await patienten('kassen-kb'))[A003]).toBe('Erster Browser-Lang')
    expect((await inhalt('kassen-kb', A003)).marke).toBe(M2)
    expect(aufgehoben('kassen-kb')).toEqual([])
  })

  it('Nummer eines gelöschten Plans (Papierkorb): Ein neuer Plan bekommt sie nicht, der gelöschte bleibt zurückholbar', async () => {
    await posten('/api/plaene/loeschen', { modul: 'kassen-kb', nummer: A001 })
    expect((await patienten('kassen-kb'))[A001]).toBeUndefined()
    const d = await antwort(await kb([{ nummer: A001, patient: 'Nach dem Löschen', basis: '', marke: M3 }]))
    expect(d.vergeben).toEqual([A001])
    expect(d.lauf).toBe(4)
    expect((await patienten('kassen-kb'))[A001]).toBeUndefined()
    await posten('/api/plaene/zurueck', { modul: 'kassen-kb', nummer: A001 })
    expect((await patienten('kassen-kb'))[A001]).toBe('Paula Praxis')
  })
})
