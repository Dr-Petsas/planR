import { mkdtempSync } from 'node:fs'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { serverBauen } from '../src/api/server.ts'
import { sichereId } from '../src/api/speicher.ts'
import { beispieleLaden, eingabeAusBeispiel } from '../src/einlesen/fall.ts'
import { BasisMock } from '../src/modell/mock.ts'

let basis = ''
let server: ReturnType<typeof serverBauen>
let modellAn = true

beforeAll(async () => {
  vi.stubEnv('REPLYR_DATEN', mkdtempSync(path.join(tmpdir(), 'replyr-daten-')))
  vi.stubEnv('REPLYR_DEV_ZUGANG', '1')
  server = serverBauen({ modell: () => (modellAn ? new BasisMock() : null) })
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()))
  basis = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
})
afterAll(() => {
  server.close()
  vi.unstubAllEnvs()
})

const fall = eingabeAusBeispiel(beispieleLaden().faelle[4])
const post = (body: unknown, mandant = 'praxis-1') =>
  fetch(`${basis}/api/fall`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-replyr-mandant': mandant }, body: JSON.stringify(body) })

describe('HTTP-API', () => {
  it('POST legt Fall an, GET liest ihn nur im eigenen Mandanten', async () => {
    const r = await post({ fall })
    expect(r.status).toBe(201)
    const d = (await r.json()) as { id: string; ergebnis: { empfehlung: string } }
    expect(d.ergebnis.empfehlung).toBeTruthy()
    const g = await fetch(`${basis}/api/fall/${d.id}`, { headers: { 'x-replyr-mandant': 'praxis-1' } })
    expect(g.status).toBe(200)
    const anderer = await fetch(`${basis}/api/fall/${d.id}`, { headers: { 'x-replyr-mandant': 'praxis-2' } })
    expect(anderer.status).toBe(404)
  })

  it('ohne Anmeldung 401, falsche Eingabe 400, ohne Modell 503', async () => {
    expect((await fetch(`${basis}/api/fall/x`)).status).toBe(401)
    expect((await post({ fall: { schreiben: '' } })).status).toBe(400)
    expect((await post({ fall }, '../boese')).status).toBe(401)
    modellAn = false
    expect((await post({ fall })).status).toBe(503)
    modellAn = true
  })

  it('sichere ids', () => {
    expect(sichereId('praxis-1')).toBe(true)
    expect(sichereId('../x')).toBe(false)
    expect(sichereId('A')).toBe(false)
  })
})
