import { createServer, type Server } from 'node:http'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { MANDANT_AUS_CLIENT, sitzungHash } from './anmeldung'
import { schluesselHash } from './pvs-agent-server'

// Liste „Bei der Kasse“: Alle Pläne aus DS-Win kommen an, auch über 2.000. Fehlen welche, sagt die Antwort das.
const CLIENT = 'zzzKasseListeTest'
const MANDANT = MANDANT_AUS_CLIENT(CLIENT)
const SITZUNG = 'k'.repeat(43)
const BRIDGE_SCHLUESSEL = 'schluessel-kasse-liste'
const ordner = mkdtempSync(join(tmpdir(), 'planr-kasse-liste-'))
const VON_AUSSEN = { 'X-Forwarded-For': '203.0.113.7' }

const json = (res: import('node:http').ServerResponse, status: number, d: unknown) => {
  res.writeHead(status, { 'Content-Type': 'application/json' })
  res.end(JSON.stringify(d))
}
const mas = createServer((req, res) => {
  const u = new URL(req.url ?? '', 'http://mas')
  if (u.pathname === '/planr/berechtigung') return json(res, 200, { ok: true, erlaubt: true, planr: true, clara: 'planr' })
  return json(res, 404, { ok: false })
})

let planr: Server
let basis = ''
let bridgeAntwort: { status: number; daten: unknown } = { status: 200, daten: { items: [] } }
const ende = new AbortController()
let lauf: Promise<void> = Promise.resolve()

const bridgeKopf = { ...VON_AUSSEN, 'X-PlanR-Mandant': MANDANT, Authorization: `Bearer ${BRIDGE_SCHLUESSEL}`, 'Content-Type': 'application/json' }
const bridgeStarten = () => {
  const abfrage = new URLSearchParams({ version: '2.0.15', status: 'bereit', pvs: 'dampsoft', kann: 'dampsoft' })
  lauf = (async () => {
    while (!ende.signal.aborted) {
      const r = await fetch(`${basis}/api/pvs-agent/auftrag?${abfrage}`, { headers: bridgeKopf, signal: ende.signal }).catch(() => null)
      if (!r) return
      const d = r.status === 200 ? await r.json() as { auftrag?: { id: string; pfad: string } } : {}
      if (!d.auftrag) continue
      const antwort = d.auftrag.pfad === '/hkps/offen' ? bridgeAntwort : { status: 404, daten: { error: 'unbekannt' } }
      await fetch(`${basis}/api/pvs-agent/antwort`, { method: 'POST', headers: bridgeKopf, body: JSON.stringify({ id: d.auftrag.id, ...antwort }) })
    }
  })()
}

/** Erfundene Zeilen, wie die Bridge sie liefert: neueste zuerst, Nummer 1 ist der älteste Plan. */
const zeilen = (anzahl: number) => Array.from({ length: anzahl }, (_, i) => {
  const nr = anzahl - i
  const tag = new Date(Date.UTC(2015, 0, 1) + nr * 86_400_000).toISOString().slice(0, 10)
  return { praxis: 1, patient: String(nr), number: nr, title: '', name: 'Beispiel', vorname: 'Erika', date: tag, antrag: tag, genehmigt: null, eingliederung: null, wna: 'N', geaendert: null }
})

const liste = async () => {
  const r = await fetch(`${basis}/api/pvs/hkps-offen`, { headers: { ...VON_AUSSEN, Cookie: `planr_sitzung=${SITZUNG}` } })
  return { status: r.status, d: await r.json() as { ok?: boolean; meldung?: string; gekuerzt?: boolean; plaene?: { number: number; antrag: string }[] } }
}

beforeAll(async () => {
  await new Promise<void>((r) => mas.listen(0, '127.0.0.1', r))
  process.env.PLANR_DATEN = ordner
  process.env.PLANR_MAS = `http://127.0.0.1:${(mas.address() as { port: number }).port}`
  process.env.PLANR_HKP_KEY = 'k'
  const jetzt = Date.now()
  writeFileSync(join(ordner, 'sitzungen.json'), JSON.stringify([{
    hash: sitzungHash(SITZUNG), erneuern: '', seit: new Date(jetzt).toISOString(), geprueft: jetzt, zuletzt: jetzt,
    konto: { uid: 'praxis@example.org', email: 'praxis@example.org', name: 'Test', clientId: CLIENT, role: 'admin', admin: true },
  }]))
  writeFileSync(join(ordner, 'zugaenge.json'), JSON.stringify({ mandanten: { [CLIENT]: { mandant: MANDANT } }, benutzer: {} }))
  writeFileSync(join(ordner, 'einstellungen.json'), JSON.stringify({ [MANDANT]: { pvs: 'dampsoft', bridge: true } }))
  writeFileSync(join(ordner, 'pvs-agenten.json'), JSON.stringify({ [MANDANT]: { hash: schluesselHash(BRIDGE_SCHLUESSEL) } }))
  const { plaeneMiddleware } = await import('./plaene-server')
  planr = createServer((req, res) => plaeneMiddleware(req, res, () => json(res, 404, { ok: false })))
  await new Promise<void>((r) => planr.listen(0, '127.0.0.1', r))
  basis = `http://127.0.0.1:${(planr.address() as { port: number }).port}`
  bridgeStarten()
  for (let i = 0; i < 100; i++) {
    if ((await liste()).status !== 503) break
    await new Promise((r) => setTimeout(r, 20))
  }
})

afterAll(async () => {
  ende.abort()
  await lauf
  planr?.closeAllConnections()
  planr?.close()
  mas.close()
  rmSync(ordner, { recursive: true, force: true })
})

describe('Bei der Kasse: die Liste ist vollständig', () => {
  it('3.113 Pläne wie im Medical Center kommen alle an, auch der älteste', async () => {
    bridgeAntwort = { status: 200, daten: { items: zeilen(3113), total: 3113 } }
    const r = await liste()
    expect(r.status).toBe(200)
    expect(r.d.plaene).toHaveLength(3113)
    expect(r.d.gekuerzt).toBeUndefined()
    expect(r.d.plaene![0].number).toBe(3113)
    expect(r.d.plaene![3112]).toMatchObject({ number: 1, antrag: '2015-01-02' })
  })

  it('meldet die Bridge mehr Pläne, als sie liefert, sagt die Antwort, dass welche fehlen', async () => {
    bridgeAntwort = { status: 200, daten: { items: zeilen(50), total: 80 } }
    const r = await liste()
    expect(r.d.plaene).toHaveLength(50)
    expect(r.d.gekuerzt).toBe(true)
  })

  it('eine Bridge vor 2.0.15 liefert genau 2.000 Zeilen ohne Gesamtzahl: vermutlich gekürzt', async () => {
    bridgeAntwort = { status: 200, daten: { items: zeilen(2000) } }
    const r = await liste()
    expect(r.d.plaene).toHaveLength(2000)
    expect(r.d.gekuerzt).toBe(true)
  })

  it('eine kurze Liste ohne Gesamtzahl ist vollständig', async () => {
    bridgeAntwort = { status: 200, daten: { items: zeilen(12) } }
    const r = await liste()
    expect(r.d.plaene).toHaveLength(12)
    expect(r.d.gekuerzt).toBeUndefined()
  })

  it('Privatpläne mit Antragsdatum stehen nicht in der Liste; Kassenpläne und Zeilen ohne Angabe bleiben', async () => {
    const [privat, mehrkosten, kasse, offen, alteBridge] = zeilen(5)
    bridgeAntwort = {
      status: 200,
      daten: {
        items: [
          { ...privat, kassenplan: false },
          { ...mehrkosten, kassenplan: false, genehmigt: mehrkosten.antrag },
          { ...kasse, kassenplan: true },
          { ...offen, kassenplan: null },
          alteBridge,
        ],
        total: 5,
      },
    }
    const r = await liste()
    expect(r.status).toBe(200)
    expect(r.d.plaene!.map((p) => p.number)).toEqual([kasse.number, offen.number, alteBridge.number])
    expect(r.d.plaene!.every((p) => !('kassenplan' in p))).toBe(true)
    // Ausgelassene Privatpläne sind keine fehlenden Pläne.
    expect(r.d.gekuerzt).toBeUndefined()
  })

  it('eHKP-Kennzeichen und „Antragsnummer vorhanden“ kommen als ja oder nein an, sonst nichts dazu', async () => {
    const [gesendet, ohneNummer, papier, alteBridge] = zeilen(4)
    bridgeAntwort = {
      status: 200,
      daten: {
        items: [
          { ...gesendet, kassenplan: true, ehkp: true, antragsnummer: true },
          { ...ohneNummer, kassenplan: true, ehkp: true, antragsnummer: false },
          { ...papier, kassenplan: true, ehkp: false, antragsnummer: false, antragNr: 'ZZ-ERFUNDEN-4711' },
          alteBridge,
        ],
        total: 4,
      },
    }
    const r = await liste()
    expect(r.status).toBe(200)
    const plaene = r.d.plaene as unknown as Record<string, unknown>[]
    expect(plaene.map((p) => [p.ehkp, p.antragsnummer])).toEqual([[true, true], [true, false], [false, undefined], [undefined, undefined]])
    expect(JSON.stringify(r.d)).not.toContain('ERFUNDEN')
  })

  it('keine Liste statt einer Liste: leer, kein Absturz', async () => {
    bridgeAntwort = { status: 200, daten: { items: 'kaputt', total: 'viele' } }
    const r = await liste()
    expect(r.status).toBe(200)
    expect(r.d.plaene).toEqual([])
    expect(r.d.gekuerzt).toBeUndefined()
  })
})
