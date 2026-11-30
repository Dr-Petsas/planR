import { createServer, type Server } from 'node:http'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { MANDANT_AUS_CLIENT } from './anmeldung'
import { schluesselHash } from './pvs-agent-server'

// Zählabfrage der Kassenstände: nur mit dem MAS-Schlüssel, nur für das Medical Center, nur Anzahlen und Kennzeichen.
const MEDICAL_CENTER = 'MEe4ZQHEzOPzLcexyhdT'
const ANDERE = 'zzzAnderePraxis'
const SCHLUESSEL: Record<string, string> = {
  [MANDANT_AUS_CLIENT(MEDICAL_CENTER)]: 'schluessel-medical-center',
  [MANDANT_AUS_CLIENT(ANDERE)]: 'schluessel-andere-praxis',
}
const ordner = mkdtempSync(join(tmpdir(), 'planr-zaehlung-'))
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

interface Auftrag { id: string; method: string; pfad: string }
class Bridge {
  auftraege: Auftrag[] = []
  private ende = new AbortController()
  private lauf: Promise<void> = Promise.resolve()
  antwort: (pfad: string) => { status: number; daten: unknown } = () => ({ status: 404, daten: { error: 'unbekannt' } })
  constructor(private kennung: string) {}
  private kopf() {
    return { ...VON_AUSSEN, 'X-PlanR-Mandant': this.kennung, Authorization: `Bearer ${SCHLUESSEL[this.kennung]}`, 'Content-Type': 'application/json' }
  }
  starten() {
    const abfrage = new URLSearchParams({ version: '2.0.15', status: 'bereit', pvs: 'dampsoft', kann: 'dampsoft' })
    this.lauf = (async () => {
      while (!this.ende.signal.aborted) {
        const r = await fetch(`${basis}/api/pvs-agent/auftrag?${abfrage}`, { headers: this.kopf(), signal: this.ende.signal }).catch(() => null)
        if (!r) return
        const d = r.status === 200 ? await r.json() as { auftrag?: Auftrag } : {}
        if (!d.auftrag) continue
        this.auftraege.push(d.auftrag)
        await fetch(`${basis}/api/pvs-agent/antwort`, { method: 'POST', headers: this.kopf(), body: JSON.stringify({ id: d.auftrag.id, ...this.antwort(d.auftrag.pfad) }) })
      }
    })()
  }
  async stoppen() {
    this.ende.abort()
    await this.lauf
  }
}
const medicalCenter = new Bridge(MANDANT_AUS_CLIENT(MEDICAL_CENTER))
const andere = new Bridge(MANDANT_AUS_CLIENT(ANDERE))

/** Antwort, wie die Bridge sie liefert (gekürzt). Erfundene Zahlen. */
const ZAEHLUNG = {
  mindestzahl: 5,
  praxisordner: 1,
  fassung: 3,
  tabellen: [{ tabelle: 'HKPPLAN', vorhanden: true, zuGross: false, saetze: 417, geloescht: 'wenige', felder: [{ feld: 'WNA', art: 'C', laenge: 1 }], fehlen: [], weitereFelder: 1, weitere: [{ art: 'D', laenge: 8 }] }],
  plaene: {
    aktiv: 417,
    werte: [{ feld: 'WNA', werte: [{ wert: 'N', anzahl: 380 }, { wert: 'J', anzahl: 35 }], selten: ['leer'], seltenMit: [], seltenAnzahl: 'wenige' }],
    belegt: [{ feld: 'ANTRAG', anzahl: 300 }],
    gruppen: { merkmale: ['zuschuss', 'wna'], zeilen: [{ zuschuss: false, wna: 'J', anzahl: 30 }, { zuschuss: null, wna: null, anzahl: 8 }] },
  },
  dokumente: {
    aktiv: 100,
    antwort: { merkmale: ['type', 'antwort'], zeilen: [{ type: '4', antwort: true, anzahl: 86 }, { type: '4', antwort: false, anzahl: 14 }] },
  },
}

const zaehlung = async (clientId: string, kopf: Record<string, string> = { 'X-PlanR-Key': 'k' }, method = 'GET') => {
  const r = await fetch(`${basis}/api/intern/pvs/hkp-zaehlung?${new URLSearchParams({ clientId })}`, { method, headers: { ...VON_AUSSEN, ...kopf } })
  const text = await r.text()
  return { status: r.status, text, d: JSON.parse(text || '{}') as { ok?: boolean; pvs?: string; meldung?: string; zaehlung?: unknown } }
}

beforeAll(async () => {
  await new Promise<void>((r) => mas.listen(0, '127.0.0.1', r))
  process.env.PLANR_DATEN = ordner
  process.env.PLANR_MAS = `http://127.0.0.1:${(mas.address() as { port: number }).port}`
  process.env.PLANR_HKP_KEY = 'k'
  const m1 = MANDANT_AUS_CLIENT(MEDICAL_CENTER), m2 = MANDANT_AUS_CLIENT(ANDERE)
  writeFileSync(join(ordner, 'zugaenge.json'), JSON.stringify({ mandanten: { [MEDICAL_CENTER]: { mandant: m1 }, [ANDERE]: { mandant: m2 } }, benutzer: {} }))
  writeFileSync(join(ordner, 'einstellungen.json'), JSON.stringify({ [m1]: { pvs: 'dampsoft', bridge: true }, [m2]: { pvs: 'dampsoft', bridge: true } }))
  writeFileSync(join(ordner, 'pvs-agenten.json'), JSON.stringify({ [m1]: { hash: schluesselHash(SCHLUESSEL[m1]) }, [m2]: { hash: schluesselHash(SCHLUESSEL[m2]) } }))
  const { plaeneMiddleware } = await import('./plaene-server')
  planr = createServer((req, res) => plaeneMiddleware(req, res, () => json(res, 404, { ok: false })))
  await new Promise<void>((r) => planr.listen(0, '127.0.0.1', r))
  basis = `http://127.0.0.1:${(planr.address() as { port: number }).port}`
  medicalCenter.starten()
  andere.starten()
  for (let i = 0; i < 100; i++) {
    if ((await zaehlung(MEDICAL_CENTER)).status !== 503) break
    await new Promise((r) => setTimeout(r, 20))
  }
  medicalCenter.auftraege = []
})

afterAll(async () => {
  await Promise.all([medicalCenter.stoppen(), andere.stoppen()])
  planr?.closeAllConnections()
  planr?.close()
  mas.close()
  rmSync(ordner, { recursive: true, force: true })
})

describe('Zählabfrage der Kassenstände aus DS-Win', () => {
  it('ohne oder mit falschem MAS-Schlüssel: 401, kein Auftrag an die Bridge', async () => {
    expect((await zaehlung(MEDICAL_CENTER, {})).status).toBe(401)
    expect((await zaehlung(MEDICAL_CENTER, { 'X-PlanR-Key': 'x' })).status).toBe(401)
    expect((await zaehlung(MEDICAL_CENTER, { Cookie: `planr_sitzung=${'s'.repeat(43)}` })).status).toBe(401)
    expect(medicalCenter.auftraege).toEqual([])
  })

  it('eine andere Praxis: 403, kein Auftrag an deren Bridge', async () => {
    const r = await zaehlung(ANDERE)
    expect(r.status).toBe(403)
    expect(r.d.meldung).toContain('nicht freigegeben')
    expect((await zaehlung('gibtEsNicht')).status).toBe(404)
    expect(andere.auftraege).toEqual([])
  })

  it('nur lesen: POST wird abgewiesen', async () => {
    expect((await zaehlung(MEDICAL_CENTER, { 'X-PlanR-Key': 'k' }, 'POST')).status).toBe(405)
    expect(medicalCenter.auftraege).toEqual([])
  })

  it('Bridge kennt die Abfrage noch nicht: klare Meldung', async () => {
    const r = await zaehlung(MEDICAL_CENTER)
    expect(r.status).toBe(502)
    expect(r.d.meldung).toContain('Update nötig')
  })

  it('Medical Center mit MAS-Schlüssel: die Anzahlen kommen an, ein einziger Leseauftrag geht an die Bridge', async () => {
    medicalCenter.auftraege = []
    medicalCenter.antwort = (pfad) => pfad === '/hkps/zaehlung/ehealth' ? { status: 200, daten: ZAEHLUNG } : { status: 404, daten: { error: 'unbekannt' } }
    const r = await zaehlung(MEDICAL_CENTER)
    expect(r.status).toBe(200)
    expect(r.d).toEqual({ ok: true, pvs: 'DS-Win', zaehlung: ZAEHLUNG })
    // Die Zählung der Bridge bis 2.0.15 (/hkps/zaehlung, mit Anhängen) ruft PlanR nicht mehr auf.
    expect(medicalCenter.auftraege.map((a) => `${a.method} ${a.pfad}`)).toEqual(['GET /hkps/zaehlung/ehealth'])
  })

  it('steht in der Antwort der Bridge ein Name, eine Nummer oder ein Geburtsdatum, gibt PlanR nichts davon weiter', async () => {
    const faelle: unknown[] = [
      { ...ZAEHLUNG, plaene: { ...ZAEHLUNG.plaene, werte: [{ feld: 'WNA', werte: [{ wert: 'Markname', anzahl: 9 }], selten: [], seltenAnzahl: 0 }] } },
      { ...ZAEHLUNG, patient: { name: 'Markname', nummer: '4711', geburt: '1963-04-17' } },
      { ...ZAEHLUNG, plaene: { ...ZAEHLUNG.plaene, gruppen: { merkmale: ['zuschuss', 'wna'], zeilen: [{ zuschuss: false, wna: 'Z77123456789012345', anzahl: 30 }] } } },
      { ...ZAEHLUNG, plaene: { ...ZAEHLUNG.plaene, aktiv: 19630417 } },
      // Eine Anzahl unter der Mindestzahl, wie sie die Bridge 2.0.14 noch nannte.
      { ...ZAEHLUNG, plaene: { ...ZAEHLUNG.plaene, belegt: [{ feld: 'GUTACHTER', anzahl: 3 }] } },
      { items: [{ patient: '4711', name: 'Markname', vorname: 'Markvorname', antrag: '2026-09-13' }] },
    ]
    for (const daten of faelle) {
      medicalCenter.antwort = () => ({ status: 200, daten })
      const r = await zaehlung(MEDICAL_CENTER)
      expect(r.status).toBe(502)
      expect(r.d.zaehlung).toBeUndefined()
      for (const marke of ['Mark', '4711', '1963', 'Z77', '2026']) expect(r.text).not.toContain(marke)
    }
    // Auch eine Fehlermeldung der Bridge geht nicht im Wortlaut weiter.
    medicalCenter.antwort = () => ({ status: 500, daten: { error: 'Markname 4711 nicht lesbar' } })
    const r = await zaehlung(MEDICAL_CENTER)
    expect(r.status).toBe(502)
    expect(r.text).not.toContain('Mark')
    expect(r.text).not.toContain('4711')
  })
})
