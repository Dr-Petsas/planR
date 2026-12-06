// PVS-Kontext über PlanR: nur erlaubte Lese-Abfragen, Zeitraum für die Karteikarte
import { afterEach, describe, expect, it, vi } from 'vitest'
import { karteiText, planrPvs } from '../src/api/kontext.ts'

afterEach(() => vi.unstubAllEnvs())

describe('PVS-Kontext', () => {
  it('ohne Einrichtung 501, unbekannte Abfrage 400', async () => {
    expect((await planrPvs('patienten', { q: 'x' })).status).toBe(501)
    expect((await planrPvs('doku', {})).status).toBe(400)
  })

  it('ruft die interne PlanR-Schnittstelle mit Schlüssel und clientId, nur GET', async () => {
    vi.stubEnv('REPLYR_PLANR_URL', 'http://planr')
    vi.stubEnv('REPLYR_PLANR_KEY', 'k')
    vi.stubEnv('REPLYR_PLANR_CLIENT', 'C1')
    let gerufen = ''
    let init: RequestInit | undefined
    const holen = (async (u: string, i?: RequestInit) => { gerufen = u; init = i; return new Response(JSON.stringify({ ok: true, patienten: [] })) }) as unknown as typeof fetch
    const r = await planrPvs('patienten', { q: 'Muster' }, holen)
    expect(r.status).toBe(200)
    expect(gerufen).toBe('http://planr/api/intern/pvs/patienten?clientId=C1&q=Muster')
    expect((init?.headers as Record<string, string>)['x-planr-key']).toBe('k')
    expect(init?.method).toBeUndefined()
  })

  it('Karteikarte nur im Zeitraum', () => {
    const t = karteiText([{ date: '2026-01-05', nr: '0010', text: 'Untersuchung' }, { date: '2025-03-01', nr: '2210', text: 'Krone', zahn: '31' }], '2026-01-01', '2026-12-31')
    expect(t).toBe('05.01.2026  0010  Untersuchung')
  })
})
