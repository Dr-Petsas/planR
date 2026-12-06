// Tests für die Teile der Oberfläche auf dem Server: Ablage (Dateibrowser), Stelle/Verbinder,
// Chat und Einfügen (Regeln gegen Erfinden), Versand (Riegel, SMTP gegen ein Test-Postfach, Nadine-Übergabe),
// Auslieferung der Seite.
import { existsSync, mkdtempSync, readdirSync, readFileSync } from 'node:fs'
import { createServer as netServer, type Server as NetServer } from 'node:net'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { chatAntworten, einfuegen } from '../src/api/chat.ts'
import { bildGroesse } from '../src/api/ocr.ts'
import { serverBauen } from '../src/api/server.ts'
import { adresseGueltig, empfaengerErlaubt, senden } from '../src/api/versand.ts'
import { beispieleLaden, eingabeAusBeispiel } from '../src/einlesen/fall.ts'
import { stelleImText } from '../src/entwurf/pruefen.ts'
import type { Modell } from '../src/modell/adapter.ts'
import { SucheMock } from '../src/modell/mock.ts'
import { fallPruefen } from '../src/pipeline.ts'
import { wissenLaden } from '../src/wissen/laden.ts'

const w = wissenLaden()
let basis = ''
let server: ReturnType<typeof serverBauen>
let daten = ''

beforeAll(async () => {
  daten = mkdtempSync(path.join(tmpdir(), 'replyr-ui-'))
  vi.stubEnv('REPLYR_DATEN', daten)
  vi.stubEnv('REPLYR_DEV_ZUGANG', '1')
  vi.stubEnv('REPLYR_EMBED', '0')
  server = serverBauen({ modell: () => new SucheMock(w) })
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', () => r()))
  basis = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
})
afterAll(() => {
  server.close()
  vi.unstubAllEnvs()
})

const kopf = (mandant = 'praxis-a') => ({ 'content-type': 'application/json', 'x-replyr-mandant': mandant })
const holen = (pfad: string, init: RequestInit = {}, mandant = 'praxis-a') =>
  fetch(`${basis}${pfad}`, { ...init, headers: { ...kopf(mandant), ...(init.headers as Record<string, string> | undefined) } })

/** Testmodell, das eine feste Antwort liefert (für "live"-Pfade ohne echtes Modell). */
const festesModell = (antwort: unknown): Modell => ({ name: 'test-fest', live: true, antworten: async () => JSON.stringify(antwort) })

describe('Ablage (Dateibrowser)', () => {
  const id = '11111111-2222-3333-4444-555555555555'
  it('speichert, listet, lädt, Original, Papierkorb, Wiederherstellen, endgültig löschen', async () => {
    let r = await holen(`/api/akten/${id}`, { method: 'PUT', body: JSON.stringify({ akte: { titel: 'PKV vom 03.11.', status: 'offen', kostentraeger: 'PKV', original: { name: 'a.pdf' } } }) })
    expect(r.status).toBe(200)
    r = await holen(`/api/akten/${id}/original`, { method: 'PUT', body: new Uint8Array([37, 80, 68, 70]), headers: { 'content-type': 'application/pdf' } })
    expect(r.status).toBe(200)
    const liste = (await (await holen('/api/akten')).json()) as { akten: { id: string; titel: string }[] }
    expect(liste.akten.map((a) => a.titel)).toContain('PKV vom 03.11.')
    const o = await holen(`/api/akten/${id}/original`)
    expect(o.headers.get('content-type')).toBe('application/pdf')
    expect(new Uint8Array(await o.arrayBuffer())).toEqual(new Uint8Array([37, 80, 68, 70]))

    // anderer Mandant sieht nichts
    expect((await holen(`/api/akten/${id}`, {}, 'praxis-b')).status).toBe(404)
    expect(((await (await holen('/api/akten', {}, 'praxis-b')).json()) as { akten: unknown[] }).akten).toHaveLength(0)

    // Kopie
    const k = (await (await holen(`/api/akten/${id}/kopie`, { method: 'POST', body: JSON.stringify({ titel: 'Kopie' }) })).json()) as { kopf: { id: string } }
    expect((await holen(`/api/akten/${k.kopf.id}/original`)).status).toBe(200)

    // Papierkorb und zurück
    expect((await holen(`/api/akten/${id}/papierkorb`, { method: 'POST' })).status).toBe(200)
    expect((await holen(`/api/akten/${id}`)).status).toBe(404)
    expect((await holen(`/api/akten/${id}?ort=papierkorb`)).status).toBe(200)
    expect((await holen(`/api/akten/${id}/loeschen`, { method: 'POST' })).status).toBe(200) // endgültig nur aus dem Papierkorb
    expect((await holen(`/api/akten/${id}?ort=papierkorb`)).status).toBe(404)
    // Löschen ohne Papierkorb geht nicht
    expect((await holen(`/api/akten/${k.kopf.id}/loeschen`, { method: 'POST' })).status).toBe(404)
    expect((await holen(`/api/akten/${k.kopf.id}`)).status).toBe(200)
  })

  it('lehnt fremde Dateitypen und Pfadtricks ab', async () => {
    expect((await holen(`/api/akten/${id}/original`, { method: 'PUT', body: 'x', headers: { 'content-type': 'text/html' } })).status).toBe(415)
    expect((await holen('/api/akten/..%2F..%2Fx')).status).toBe(400)
    expect((await fetch(`${basis}/api/akten`)).status).toBe(401)
  })
})

describe('Stelle im Original und Verbinder', () => {
  it('Testmodell: Stellen stehen wörtlich im Schreiben, Absätze verweisen auf Beanstandungen', async () => {
    const { faelle } = beispieleLaden()
    let geprueft = 0
    for (const f of faelle.filter((x) => x.saeule !== 'gutachten').slice(0, 15)) {
      const fall = eingabeAusBeispiel(f)
      const { ergebnis } = await fallPruefen(fall, new SucheMock(w), { w })
      for (const b of ergebnis.beanstandungen) if (b.stelle) { expect(stelleImText(fall.schreiben, b.stelle)).toBe(true); geprueft++ }
      for (const a of ergebnis.stellungnahme_praxis?.absaetze ?? []) for (const i of a.zu ?? []) expect(i).toBeLessThan(ergebnis.beanstandungen.length)
      expect(ergebnis.markierungen.filter((m) => m.art === 'freihand_zitat')).toHaveLength(0)
    }
    expect(geprueft).toBeGreaterThan(5)
  })

  it('erfundene Stelle wird entfernt und markiert', async () => {
    const f = eingabeAusBeispiel(beispieleLaden().faelle[3])
    const ehrlich = await fallPruefen(f, new SucheMock(w), { w })
    const roh = JSON.parse(JSON.stringify(ehrlich.ergebnis))
    const antwort = {
      felder: roh.felder, empfehlung: roh.empfehlung, rueckfrage: { noetig: false, fragen: [] }, brief_patient: { absaetze: [] }, vorlage_patient: null,
      beanstandungen: roh.beanstandungen.map((b: Record<string, unknown>) => ({ ...b, stelle: 'Diesen Satz gibt es im Schreiben überhaupt nicht.' })),
      stellungnahme_praxis: { absaetze: [] },
    }
    const modell: Modell = { name: 'x', live: false, antworten: async () => JSON.stringify(antwort) }
    const { ergebnis } = await fallPruefen(f, modell, { w })
    expect(ergebnis.beanstandungen.every((b) => b.stelle === null)).toBe(true)
    expect(ergebnis.markierungen.some((m) => m.art === 'stelle_nicht_gefunden')).toBe(true)
  })
})

describe('Chat und „In Brief einfügen“', () => {
  it('ohne Live-Modell: nur Datenbank-Einträge, Fundstellen aus der Datenbank', async () => {
    const a = await chatAntworten('Faktor über 2,3 Begründung', { kostentraeger: 'PKV' }, null, w)
    expect(a.live).toBe(false)
    expect(a.absaetze.length).toBeGreaterThan(0)
    for (const p of a.absaetze) for (const id of p.beleg_ids) expect(w.nachId.get(id)?.sicherheit).not.toBe('unsicher')
  })

  it('Live-Antwort: Absatz mit selbst geschriebener Fundstelle wird gestrichen, fremde ids entfernt, neue Zahl markiert', async () => {
    const probe = await chatAntworten('Faktor über 2,3 Begründung', { kostentraeger: 'PKV' }, null, w)
    const id = probe.quellen[0].id
    const modell = festesModell({ absaetze: [
      { text: 'Laut BGH vom 12.3.2020 ist das so.', beleg_ids: [id] },
      { text: 'Die Begründung muss patientenbezogen sein.', beleg_ids: [id, 'X-ERFUNDEN'] },
      { text: 'Es geht um 987,65 Euro.', beleg_ids: [id] },
    ] })
    const a = await chatAntworten('Faktor über 2,3 Begründung', { kostentraeger: 'PKV' }, modell, w)
    expect(a.absaetze.map((p) => p.text).join(' ')).not.toContain('BGH')
    expect(a.absaetze[0].beleg_ids).toEqual([id])
    expect(a.absaetze[1].text).toContain('[Zahl prüfen]')
  })

  it('Einfügen: ohne Modell unverändert; Glättung, die Neues hinzufügt, wird verworfen', async () => {
    const id = 'T-GEGEN-FAKTOR-BEGRUENDUNG'
    const auswahl = 'Die Begründung ist auf den Patienten bezogen.'
    const ohne = await einfuegen(auswahl, [id, 'GIBT-ES-NICHT'], {}, null, w)
    expect(ohne.absatz.text).toBe(auswahl)
    expect(ohne.absatz.beleg_ids).toEqual(w.nachId.has(id) ? [id] : [])
    expect(ohne.geglaettet).toBe(false)
    const mitParagraph = await einfuegen(auswahl, [id], {}, festesModell({ text: 'Nach § 5 GOZ ist die Begründung auf den Patienten bezogen.' }), w)
    expect(mitParagraph.absatz.text).toBe(auswahl)
    const mitZahl = await einfuegen(auswahl, [id], {}, festesModell({ text: 'Die Begründung ist auf den Patienten bezogen, Faktor 3,5.' }), w)
    expect(mitZahl.absatz.text).toBe(auswahl)
    const gut = await einfuegen(auswahl, [id], {}, festesModell({ text: 'Unsere Begründung bezieht sich ausdrücklich auf den Patienten.' }), w)
    expect(gut.geglaettet).toBe(true)
  })
})

/** Mini-SMTP-Postfach nur für den Test (kein Netz nach außen). */
function testPostfach(): Promise<{ server: NetServer; port: number; mails: string[] }> {
  const mails: string[] = []
  const server = netServer((s) => {
    let daten = false
    let puffer = ''
    s.write('220 test ESMTP\r\n')
    s.on('data', (b) => {
      puffer += b.toString('utf8')
      while (true) {
        if (daten) {
          const ende = puffer.indexOf('\r\n.\r\n')
          if (ende < 0) return
          mails.push(puffer.slice(0, ende))
          puffer = puffer.slice(ende + 5)
          daten = false
          s.write('250 ok\r\n')
          continue
        }
        const i = puffer.indexOf('\r\n')
        if (i < 0) return
        const zeile = puffer.slice(0, i)
        puffer = puffer.slice(i + 2)
        const cmd = zeile.slice(0, 4).toUpperCase()
        if (cmd === 'EHLO') s.write('250-test\r\n250 AUTH PLAIN\r\n')
        else if (cmd === 'HELO') s.write('250 test\r\n')
        else if (cmd === 'AUTH') s.write('235 ok\r\n')
        else if (cmd === 'MAIL' || cmd === 'RCPT' || cmd === 'RSET') s.write('250 ok\r\n')
        else if (cmd === 'DATA') { daten = true; s.write('354 weiter\r\n') }
        else if (cmd === 'QUIT') { s.write('221 tschuess\r\n'); s.end() }
        else s.write('250 ok\r\n')
      }
    })
  })
  return new Promise((r) => server.listen(0, '127.0.0.1', () => r({ server, port: (server.address() as AddressInfo).port, mails })))
}

describe('Versand', () => {
  it('Adressen und Testriegel', () => {
    expect(adresseGueltig('a@b.de')).toBe(true)
    expect(adresseGueltig('a@b')).toBe(false)
    expect(adresseGueltig('a@b.de, c@d.de')).toBe(false)
    vi.stubEnv('REPLYR_TEST_EMPFAENGER', '')
    vi.stubEnv('REPLYR_VERSAND_FREI', '')
    expect(empfaengerErlaubt('x@y.de').ok).toBe(false)
    vi.stubEnv('REPLYR_TEST_EMPFAENGER', 'praxis@test.example')
    expect(empfaengerErlaubt('Praxis@Test.example').ok).toBe(true)
    expect(empfaengerErlaubt('patient@test.example').ok).toBe(false)
  })

  it('SMTP: geht an das Test-Postfach, mit PDF-Anhang; fremder Empfänger wird nicht versucht', async () => {
    const p = await testPostfach()
    vi.stubEnv('REPLYR_SMTP_HOST', '127.0.0.1')
    vi.stubEnv('REPLYR_SMTP_PORT', String(p.port))
    vi.stubEnv('REPLYR_SMTP_USER', 'praxis@test.example')
    vi.stubEnv('REPLYR_SMTP_PASS', 'geheim-123')
    vi.stubEnv('REPLYR_TEST_EMPFAENGER', 'praxis@test.example')
    vi.stubEnv('REPLYR_VERSAND_FREI', '')
    const pdf = { filename: 'brief.pdf', base64: Buffer.from('%PDF-1.4 test').toString('base64') }
    const r = await senden('praxis-a', { weg: 'smtp', an: 'praxis@test.example', betreff: 'Stellungnahme', text: 'Anbei.', pdf })
    expect(r.ok).toBe(true)
    expect(p.mails).toHaveLength(1)
    expect(p.mails[0]).toContain('Subject: Stellungnahme')
    expect(p.mails[0]).toContain('brief.pdf')
    expect(p.mails[0]).not.toContain('geheim-123')
    const nein = await senden('praxis-a', { weg: 'smtp', an: 'patient@test.example', betreff: 'x', text: 'y' })
    expect(nein.ok).toBe(false)
    expect(p.mails).toHaveLength(1)
    p.server.close()
  })

  it('Nadine ohne Freigabe: nur vorbereitete Übergabe als Datei', async () => {
    vi.stubEnv('REPLYR_TEST_EMPFAENGER', 'praxis@test.example')
    vi.stubEnv('REPLYR_VERSAND_FREI', '')
    vi.stubEnv('REPLYR_NADINE_URL', 'http://127.0.0.1:9')
    vi.stubEnv('REPLYR_NADINE_KEY', 'k')
    vi.stubEnv('REPLYR_NADINE_CLIENT', 'c')
    const r = await senden('praxis-a', { weg: 'nadine', an: 'praxis@test.example', betreff: 'Stellungnahme', text: 'Anbei.' })
    expect(r).toMatchObject({ ok: true, vorbereitet: true })
    const ordner = path.join(daten, 'praxis-a', 'an-nadine')
    expect(existsSync(ordner)).toBe(true)
    const datei = readdirSync(ordner)[0]
    expect(JSON.parse(readFileSync(path.join(ordner, datei), 'utf8'))).toMatchObject({ to: 'praxis@test.example', subject: 'Stellungnahme' })
  })
})

describe('Seite und Bibliotheken', () => {
  it('liefert Oberfläche mit Sicherheitskopf, Bibliotheken aus fester Liste, keine Pfadtricks', async () => {
    const r = await fetch(`${basis}/`)
    expect(r.status).toBe(200)
    expect(r.headers.get('content-security-policy')).toContain("default-src 'self'")
    expect(await r.text()).toContain('ReplyR')
    expect((await fetch(`${basis}/lib/pdf.min.mjs`)).status).toBe(200)
    expect((await fetch(`${basis}/lib/standard_fonts/..%2F..%2Fpackage.json`)).status).toBe(404)
    expect((await fetch(`${basis}/..%2Fpackage.json`)).status).toBe(404)
  })

  it('Bildgröße aus PNG-Kopf', () => {
    const png = Buffer.alloc(24)
    png.set([0x89, 0x50, 0x4e, 0x47], 0)
    png.writeUInt32BE(800, 16)
    png.writeUInt32BE(600, 20)
    expect(bildGroesse(png)).toEqual({ breite: 800, hoehe: 600 })
    expect(bildGroesse(Buffer.from('kein bild'))).toBeNull()
  })
})
