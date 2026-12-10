// Serverbetrieb hinter Caddy: keine Ausnahme für 127.0.0.1, Passwort, signierte Sitzung, Bremse, Suchmaschinen aus.
import { mkdtempSync } from 'node:fs'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { bremseZuruecksetzen, passwortHash, sitzungAusstellen, sitzungGueltig, sitzungLesen } from '../src/api/anmeldung.ts'
import { serverBauen } from '../src/api/server.ts'
import { BasisMock } from '../src/modell/mock.ts'

let basis = ''
let server: ReturnType<typeof serverBauen>

beforeAll(async () => {
  vi.stubEnv('REPLYR_DATEN', mkdtempSync(path.join(tmpdir(), 'replyr-server-')))
  vi.stubEnv('REPLYR_SERVER', '1')
  vi.stubEnv('REPLYR_LOKAL', '1')
  vi.stubEnv('REPLYR_DEV_ZUGANG', '1')
  vi.stubEnv('REPLYR_PASSWORT_HASH', passwortHash('richtig-langes-passwort'))
  vi.stubEnv('REPLYR_SITZUNG_GEHEIM', 'x'.repeat(48))
  vi.stubEnv('REPLYR_DEV_TOKEN', 'd'.repeat(40))
  vi.stubEnv('REPLYR_BASIS', '/app/')
  server = serverBauen({ modell: () => new BasisMock() })
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()))
  basis = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
})
afterAll(() => {
  server.close()
  vi.unstubAllEnvs()
})
beforeEach(() => bremseZuruecksetzen())

const anmelden = (pin: string, ip = '203.0.113.7') =>
  fetch(`${basis}/api/pin`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-forwarded-for': ip }, body: JSON.stringify({ pin }) })

describe('Serverbetrieb', () => {
  it('von 127.0.0.1 ohne Sitzung gesperrt, auch mit Entwicklerkopfzeile', async () => {
    const r = await fetch(`${basis}/api/status`, { headers: { 'x-replyr-mandant': 'praxis' } })
    expect(r.status).toBe(401)
    const d = (await r.json()) as { anmelden: boolean }
    expect(d.anmelden).toBe(true)
    expect((await fetch(`${basis}/api/akten`)).status).toBe(401)
  })

  it('falsches Passwort 401, richtiges gibt sichere Sitzung', async () => {
    expect((await anmelden('falsch')).status).toBe(401)
    const r = await anmelden('richtig-langes-passwort')
    expect(r.status).toBe(200)
    const c = r.headers.get('set-cookie') ?? ''
    expect(c).toContain('HttpOnly')
    expect(c).toContain('Secure')
    const wert = c.split(';')[0]
    const s = await fetch(`${basis}/api/status`, { headers: { cookie: wert } })
    expect(s.status).toBe(200)
    expect(((await s.json()) as { server: boolean }).server).toBe(true)
  })

  it('gefälschte oder abgelaufene Sitzung gilt nicht', () => {
    expect(sitzungGueltig(`${Date.now() + 1e6}.${'a'.repeat(64)}`)).toBe(false)
    expect(sitzungGueltig('abc')).toBe(false)
  })

  it('Bremse nach 5 Fehlversuchen je Adresse, auch das richtige Passwort wartet', async () => {
    for (let i = 0; i < 5; i++) expect((await anmelden('falsch', '198.51.100.1')).status).toBe(401)
    expect((await anmelden('richtig-langes-passwort', '198.51.100.1')).status).toBe(429)
    expect((await anmelden('richtig-langes-passwort', '198.51.100.2')).status).toBe(200)
  })

  it('Geräte-Link: falsches Token 401, richtiges meldet für ein Jahr an und leitet weiter', async () => {
    expect((await fetch(`${basis}/api/dev-zugang?t=falsch`, { redirect: 'manual' })).status).toBe(401)
    const r = await fetch(`${basis}/api/dev-zugang?t=${'d'.repeat(40)}`, { redirect: 'manual' })
    expect(r.status).toBe(303)
    expect(r.headers.get('location')).toBe('/app/')
    const c = r.headers.get('set-cookie') ?? ''
    expect(c).toContain('Max-Age=31536000')
    expect((await fetch(`${basis}/api/status`, { headers: { cookie: c.split(';')[0] } })).status).toBe(200)
  })

  it('Beispielschreiben nur mit Anmeldung und nur aus der Liste', async () => {
    expect((await fetch(`${basis}/api/beispiele`)).status).toBe(401)
    const c = (await anmelden('richtig-langes-passwort')).headers.get('set-cookie')!.split(';')[0]
    const l = (await (await fetch(`${basis}/api/beispiele`, { headers: { cookie: c } })).json()) as { beispiele: { datei: string }[] }
    expect(l.beispiele.length).toBeGreaterThan(5)
    const pdf = await fetch(`${basis}/api/beispiele/${l.beispiele[0].datei}`, { headers: { cookie: c } })
    expect(pdf.headers.get('content-type')).toBe('application/pdf')
    expect((await fetch(`${basis}/api/beispiele/..%2Fpackage.json`, { headers: { cookie: c } })).status).toBe(404)
  })

  it('Briefkopf: PDF hinterlegen, Felder speichern (in A4 begrenzt), entfernen', async () => {
    const c = (await anmelden('richtig-langes-passwort')).headers.get('set-cookie')!.split(';')[0]
    const kopf = { cookie: c }
    expect((await fetch(`${basis}/api/briefkopf`, { headers: kopf })).status).toBe(404)
    expect((await fetch(`${basis}/api/briefkopf`, { method: 'PUT', headers: { ...kopf, 'content-type': 'text/html' }, body: 'x' })).status).toBe(415)
    expect((await fetch(`${basis}/api/briefkopf`, { method: 'PUT', headers: { ...kopf, 'content-type': 'application/pdf' }, body: '%PDF-1.4 test' })).status).toBe(200)
    expect((await fetch(`${basis}/api/briefkopf`, { headers: kopf })).headers.get('content-type')).toBe('application/pdf')
    const l = await (await fetch(`${basis}/api/briefkopf/layout`, { method: 'PUT', headers: { ...kopf, 'content-type': 'application/json' }, body: JSON.stringify({ layout: { date: { x: 999, y: 40 } } }) })).json() as { layout: { date: { x: number; y: number } } }
    expect(l.layout.date).toEqual({ x: 210, y: 40 })
    expect(((await (await fetch(`${basis}/api/briefkopf/layout`, { headers: kopf })).json()) as { vorhanden: boolean }).vorhanden).toBe(true)
    await fetch(`${basis}/api/briefkopf`, { method: 'DELETE', headers: kopf })
    expect((await fetch(`${basis}/api/briefkopf`, { headers: kopf })).status).toBe(404)
  })

  it('PVS-Daten nur mit Pickadoc-Anmeldung (Praxis aus dem Konto), auch im offenen Entwicklungsbetrieb', async () => {
    vi.stubEnv('REPLYR_DEV_OFFEN', '1')
    expect((await fetch(`${basis}/api/status`)).status).toBe(200)
    expect((await fetch(`${basis}/api/kontext/pvs/patienten?q=x`)).status).toBe(401)
    // Die alte Passwort-Sitzung kennt keine Praxis: keine Daten aus dem PVS
    const c = (await anmelden('richtig-langes-passwort')).headers.get('set-cookie')!.split(';')[0]
    const ohne = await fetch(`${basis}/api/kontext/pvs/patienten?q=x`, { headers: { cookie: c } })
    expect(ohne.status).toBe(401)
    expect(((await ohne.json()) as { anmelden: boolean }).anmelden).toBe(true)
    const s = sitzungAusstellen(Date.now(), 1, 'C1')
    const mit = await fetch(`${basis}/api/kontext/pvs/patienten?q=x`, { headers: { cookie: `replyr_sitzung=${s.wert}` } })
    expect(mit.status).toBe(501) // im Test ist kein PlanR eingetragen
    const st = (await (await fetch(`${basis}/api/status`, { headers: { cookie: `replyr_sitzung=${s.wert}` } })).json()) as { angemeldet: boolean; mandant: string }
    expect(st).toMatchObject({ angemeldet: true, mandant: 'p-c1' })
    vi.stubEnv('REPLYR_DEV_OFFEN', '')
  })

  it('Sitzung mit Praxis: gefaelschte oder fremde Praxis gilt nicht', () => {
    const s = sitzungAusstellen(Date.now(), 1, 'C1')
    expect(sitzungLesen(s.wert)).toEqual({ praxis: 'C1' })
    const [bis, , sig] = s.wert.split('.')
    expect(sitzungLesen(`${bis}.C2.${sig}`)).toBeNull()
    expect(sitzungLesen(`${bis}.${sig}`)).toBeNull()
  })

  it('Suchmaschinen ausgesperrt', async () => {
    const r = await fetch(`${basis}/robots.txt`)
    expect(await r.text()).toContain('Disallow: /')
    expect(r.headers.get('x-robots-tag')).toContain('noindex')
    expect((await fetch(`${basis}/`)).headers.get('x-robots-tag')).toContain('noindex')
  })
})
