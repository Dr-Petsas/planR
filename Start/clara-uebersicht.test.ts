import { createServer, type Server } from 'node:http'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { MANDANT_AUS_CLIENT, sitzungHash } from './anmeldung'

// KI-Zeile auf der Übersicht: der Browser schickt Zahlen je Spaltenkombination mit, der Server reicht sie geprüft
// an die Text-Clara weiter (internal/ki-zeile-uebersicht-schnittstelle.md, Fassung 1). Was nicht passt, geht nicht mit.
const CLIENT = 'zzzUebersichtTest'
const MANDANT = MANDANT_AUS_CLIENT(CLIENT)
const SITZUNG = 'u'.repeat(43)
const ordner = mkdtempSync(join(tmpdir(), 'planr-uebersicht-'))

const json = (res: import('node:http').ServerResponse, status: number, d: unknown) => {
  res.writeHead(status, { 'Content-Type': 'application/json' })
  res.end(JSON.stringify(d))
}
const mas = createServer((req, res) => {
  const u = new URL(req.url ?? '', 'http://mas')
  if (u.pathname === '/planr/berechtigung') return json(res, 200, { ok: true, erlaubt: true, planr: true, clara: 'planr' })
  return json(res, 404, { ok: false })
})

const STROM = [
  { type: 'agent', werkzeug: 'plan_uebersicht', stand: 'wartet' },
  { type: 'agent', werkzeug: 'plan_uebersicht', stand: 'fertig' },
  { type: 'sage', text: '2 Pläne sind genehmigt. Ich zeige sie in der Liste.' },
  { type: 'uebersicht', filter: { genehmigung: 'genehmigt' } },
].map((e) => JSON.stringify(e)).join('\n') + '\n'

/** Die Text-Clara, wie PlanR sie ruft: merkt sich, was ankam, und antwortet mit einem festen Strom. */
let angekommen: Record<string, unknown>[] = []
const clara = createServer((req, res) => {
  let roh = ''
  req.on('data', (c) => { roh += c })
  req.on('end', () => {
    angekommen.push(JSON.parse(roh))
    res.writeHead(200, { 'Content-Type': 'application/x-ndjson; charset=utf-8' })
    res.end(STROM)
  })
})

let planr: Server
let basis = ''

const BLOCK = {
  v: 1,
  gesamt: 5,
  eingegrenzt: false,
  zeilen: [
    { freigabe: 'entwurf', uebertragung: 'leer', genehmigung: 'leer', art: 'kasse', anzahl: 2 },
    { freigabe: 'freigegeben', uebertragung: 'uebertragen', genehmigung: 'genehmigt', art: 'kasse', anzahl: 2 },
    { freigabe: 'freigegeben', uebertragung: 'leer', genehmigung: 'privat', art: 'privat', anzahl: 1 },
  ],
}

const senden = (koerper: Record<string, unknown>, kopf: Record<string, string> = {}) => fetch(`${basis}/api/clara/text`, {
  method: 'POST',
  headers: { 'X-Forwarded-For': '203.0.113.7', Cookie: `planr_sitzung=${SITZUNG}`, 'Content-Type': 'application/json', ...kopf },
  body: JSON.stringify({ text: 'zeig mir die genehmigten pläne nur', sitzung: 'sitzung-123', ...koerper }),
})

beforeAll(async () => {
  await new Promise<void>((r) => mas.listen(0, '127.0.0.1', r))
  await new Promise<void>((r) => clara.listen(0, '127.0.0.1', r))
  process.env.PLANR_DATEN = ordner
  process.env.PLANR_MAS = `http://127.0.0.1:${(mas.address() as { port: number }).port}`
  process.env.PLANR_HKP_KEY = 'k'
  process.env.CLARA_TEXT_URL = `http://127.0.0.1:${(clara.address() as { port: number }).port}/zug`
  const jetzt = Date.now()
  writeFileSync(join(ordner, 'sitzungen.json'), JSON.stringify([{
    hash: sitzungHash(SITZUNG), erneuern: '', seit: new Date(jetzt).toISOString(), geprueft: jetzt, zuletzt: jetzt,
    konto: { uid: 'praxis@example.org', email: 'praxis@example.org', name: 'Test', clientId: CLIENT, role: 'admin', admin: true },
  }]))
  writeFileSync(join(ordner, 'zugaenge.json'), JSON.stringify({ mandanten: { [CLIENT]: { mandant: MANDANT } }, benutzer: {} }))
  const { plaeneMiddleware } = await import('./plaene-server')
  planr = createServer((req, res) => plaeneMiddleware(req, res, () => json(res, 404, { ok: false })))
  await new Promise<void>((r) => planr.listen(0, '127.0.0.1', r))
  basis = `http://127.0.0.1:${(planr.address() as { port: number }).port}`
})

beforeEach(() => { angekommen = [] })

afterAll(() => {
  planr?.closeAllConnections()
  planr?.close()
  clara.closeAllConnections()
  clara.close()
  mas.close()
  delete process.env.CLARA_TEXT_URL
  rmSync(ordner, { recursive: true, force: true })
})

describe('KI-Zeile auf der Übersicht: Zahlen der Liste gehen geprüft an die Text-Clara', () => {
  it('reicht den Block weiter und den Strom samt Ereignis „uebersicht“ unverändert zurück', async () => {
    const r = await senden({ uebersicht: BLOCK })
    expect(r.status).toBe(200)
    expect(await r.text()).toBe(STROM)
    expect(angekommen).toHaveLength(1)
    expect(angekommen[0]).toEqual({ clientId: CLIENT, sitzung: 'sitzung-123', text: 'zeig mir die genehmigten pläne nur', uebersicht: BLOCK })
  })

  it('baut den Block aus den erlaubten Feldern neu auf: Namen, Nummern und Beträge gehen nicht mit', async () => {
    const mitFremdem = {
      ...BLOCK,
      patient: 'Anna Meier',
      plaene: [{ nummer: 'PAR-2026-A017', patient: 'Anna Meier', betrag: 4711 }],
      zeilen: BLOCK.zeilen.map((z) => ({ ...z, patient: 'Anna Meier', nummer: 'PAR-2026-A017', betrag: 4711 })),
    }
    await (await senden({ uebersicht: mitFremdem })).text()
    expect(angekommen[0].uebersicht).toEqual(BLOCK)
    expect(JSON.stringify(angekommen[0])).not.toMatch(/Meier|A017|4711/)
  })

  it('der Stand „unklar“ geht als eigener Wert mit', async () => {
    const unklar = { freigabe: 'freigegeben', uebertragung: 'uebertragen', genehmigung: 'unklar', art: 'kasse', anzahl: 2 }
    const mit = { ...BLOCK, gesamt: BLOCK.gesamt + 2, zeilen: [...BLOCK.zeilen, unklar] }
    await (await senden({ uebersicht: mit })).text()
    expect(angekommen[0].uebersicht).toEqual(mit)
  })

  it('fehlt „eingegrenzt“, gilt nein; steht es, geht es mit', async () => {
    const { eingegrenzt: _weg, ...ohne } = BLOCK
    await (await senden({ uebersicht: ohne })).text()
    await (await senden({ uebersicht: { ...BLOCK, eingegrenzt: true } })).text()
    expect((angekommen[0].uebersicht as typeof BLOCK).eingegrenzt).toBe(false)
    expect((angekommen[1].uebersicht as typeof BLOCK).eingegrenzt).toBe(true)
  })

  it('passt ein Wert nicht, entfällt der ganze Block; der Satz geht trotzdem an Clara', async () => {
    const kaputt = [
      { ...BLOCK, v: 2 },
      { ...BLOCK, gesamt: 6 },
      { ...BLOCK, zeilen: [{ ...BLOCK.zeilen[0], genehmigung: 'bewilligt' }, ...BLOCK.zeilen.slice(1)] },
      { ...BLOCK, zeilen: [{ ...BLOCK.zeilen[0], anzahl: 2.5 }, ...BLOCK.zeilen.slice(1)] },
      { ...BLOCK, gesamt: 7, zeilen: [...BLOCK.zeilen, BLOCK.zeilen[0]] },
      'alle',
      [BLOCK],
    ]
    for (const uebersicht of kaputt) {
      const r = await senden({ uebersicht })
      expect(r.status).toBe(200)
      await r.text()
    }
    expect(angekommen).toHaveLength(kaputt.length)
    for (const a of angekommen) {
      expect(a).not.toHaveProperty('uebersicht')
      expect(a.text).toBe('zeig mir die genehmigten pläne nur')
    }
  })

  it('mit offenem Plan geht kein Block mit', async () => {
    await (await senden({ uebersicht: BLOCK, plan: { patient: 'Anna Meier', nummer: 'PAR-1', modul: 'kassen-par' } })).text()
    expect(angekommen[0]).not.toHaveProperty('uebersicht')
    expect(angekommen[0].plan).toEqual({ patient: 'Anna Meier', nummer: 'PAR-1', modul: 'kassen-par' })
  })

  it('ohne Block bleibt der Aufruf, wie er war', async () => {
    await (await senden({})).text()
    expect(angekommen[0]).toEqual({ clientId: CLIENT, sitzung: 'sitzung-123', text: 'zeig mir die genehmigten pläne nur' })
  })

  it('der größte erlaubte Block passt mit einem langen Satz durch die Grenze von 8.000 Bytes', async () => {
    const zeilen = []
    for (const uebertragung of ['uebertragen', 'leer'])
      for (const genehmigung of ['leer', 'gesendet', 'genehmigt', 'nicht genehmigt', 'privat'])
        for (const art of ['kasse', 'privat']) zeilen.push({ freigabe: 'freigegeben', uebertragung, genehmigung, art, anzahl: 4999 })
    expect(zeilen).toHaveLength(20)
    const voll = { v: 1, gesamt: 20 * 4999, eingegrenzt: true, zeilen }
    const r = await senden({ uebersicht: voll, text: 'ä'.repeat(2000) })
    expect(r.status).toBe(200)
    await r.text()
    expect(angekommen[0].uebersicht).toEqual(voll)
    expect(String(angekommen[0].text)).toHaveLength(2000)
  })

  it('von einer fremden Seite: abgelehnt, nichts geht an Clara', async () => {
    const r = await senden({ uebersicht: BLOCK }, { Origin: 'https://fremd.example' })
    expect(r.status).toBe(403)
    expect(angekommen).toEqual([])
  })
})
