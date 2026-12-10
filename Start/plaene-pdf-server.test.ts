import { createServer, type Server } from 'node:http'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { MANDANT_AUS_CLIENT, sitzungHash } from './anmeldung'
import { planHandySignatur } from './planHandy'

// PDF eines Plans auf dem Server (Michael 08.12.2026): Fehlt das PDF oder ist es älter als der Plan, startet PlanR
// einen Browser ohne Fenster, der den Planer öffnet und das Blatt zurückgibt. Hier stellt ein kleines Programm den
// Browser nach: Es holt die PDF-Seite, liest mit seinem Auftrag wie der Planer und meldet ein Blatt. Geprüft wird,
// was PlanR damit tut – und was der Auftrag alles NICHT darf.
const CLIENT = 'zzzPdfServerTest'
const MANDANT = MANDANT_AUS_CLIENT(CLIENT)
const SITZUNG = 'p'.repeat(43)
const MODUL = 'privat-kv'
const NUMMER = 'KV-2026-A001'
const ANDERE = 'KV-2026-A002'
const ordner = mkdtempSync(join(tmpdir(), 'planr-pdfserver-'))
const protokoll = join(ordner, 'browser.jsonl')
const programm = join(ordner, 'browser.mjs')
const blatt = (text: string) => Buffer.from(`%PDF-1.4\n${text}\n${'x'.repeat(200)}`).toString('base64')

// Der nachgestellte Browser: letzte Angabe ist die Adresse der PDF-Seite (wie bei Chromium).
writeFileSync(programm, `
import { appendFileSync } from 'node:fs'
import { spawn } from 'node:child_process'
const url = process.argv.at(-1)
const art = process.env.PDF_PROBE_ART || 'gut'
// Wie Edge unter Windows: Der gestartete Prozess übergibt an einen zweiten und endet selbst ohne Fehler.
if (art === 'uebergabe' && !process.argv.includes('--zweiter')) {
  spawn(process.execPath, [process.argv[1], '--zweiter', ...process.argv.slice(2)], { stdio: 'ignore', windowsHide: true, detached: process.platform === 'win32' }).unref()
  process.exit(0)
}
const basis = new URL(url).origin
const seite = await fetch(url)
const cookie = (seite.headers.get('set-cookie') || '').split(';')[0]
const html = await seite.text()
const planer = new URL(JSON.parse(html.match(/rahmen\\.src = (".*")/)[1]), basis)
const nummer = planer.searchParams.get('plan')
const hol = (pfad, init = {}) => fetch(basis + pfad, { ...init, headers: { Cookie: cookie, 'Content-Type': 'application/json' } })
const inhalt = await hol('/api/plaene?nur=inhalt&modul=${MODUL}&nummer=' + nummer + '&pm=${MANDANT}')
const plan = inhalt.ok ? await inhalt.json() : {}
const status = {
  seite: seite.status, planer: planer.pathname + planer.search, inhalt: inhalt.status,
  falscherMandant: (await hol('/api/plaene?nur=abgleich&modul=${MODUL}&pm=standard')).status,
  abgleich: (await hol('/api/plaene?nur=abgleich&modul=${MODUL}&pm=${MANDANT}')).status,
  einst: (await hol('/api/planer-einstellungen?modul=${MODUL}&pm=${MANDANT}')).status,
  katalog: (await hol('/api/praxiskatalog?mandant=${MANDANT}')).status,
  andererPlan: (await hol('/api/plaene?nur=inhalt&modul=${MODUL}&nummer=${ANDERE}&pm=${MANDANT}')).status,
  liste: (await hol('/api/plaene')).status,
  melden: (await hol('/api/plaene?pm=${MANDANT}', { method: 'PUT', body: JSON.stringify({ modul: '${MODUL}', plaene: [] }) })).status,
  einstHoch: (await hol('/api/planer-einstellungen?pm=${MANDANT}', { method: 'PUT', body: JSON.stringify({ modul: '${MODUL}', basis: 0, einst: { faktor: 9 } }) })).status,
  praxis: (await hol('/api/einstellungen')).status,
  anmeldung: (await hol('/api/anmeldung')).status,
  versand: (await hol('/api/versand/pdf', { method: 'POST', body: JSON.stringify({ nummer, base64: 'x' }) })).status,
  seiteNochmal: (await fetch(url)).status,
}
// Erst aufschreiben, dann melden: Nach der Meldung beendet PlanR den Browser sofort.
appendFileSync(process.env.PDF_PROBE_PROTOKOLL, JSON.stringify({ ...status, cookie, pid: process.pid }) + '\\n')
if (art !== 'still') {
  await hol('/api/pdf-render/fertig', { method: 'POST', body: JSON.stringify({
    nummer: art === 'nummer' ? '${ANDERE}' : nummer,
    dateiname: 'Kostenvoranschlag ' + nummer + ' Meier.pdf',
    base64: Buffer.from('%PDF-1.4\\n' + (process.env.PDF_PROBE_TEXT || 'Blatt') + '\\n' + 'x'.repeat(200)).toString('base64'),
    betrag: art === 'summe' ? Number(plan.betrag) + 10 : plan.betrag,
    abgleich: art === 'abgleich' ? 'frage' : 'ruhig',
  }) })
}
// Ein echter Browser bleibt offen, bis PlanR ihn beendet.
if (art === 'uebergabe') await new Promise((r) => setTimeout(r, 60000))
`)

const json = (res: import('node:http').ServerResponse, status: number, d: unknown) => {
  res.writeHead(status, { 'Content-Type': 'application/json' })
  res.end(JSON.stringify(d))
}
const mas = createServer((req, res) => {
  const u = new URL(req.url ?? '', 'http://mas')
  if (u.pathname === '/planr/berechtigung') return json(res, 200, { ok: true, erlaubt: true, planr: true, mas: true, clara: 'voll' })
  return json(res, 404, { ok: false })
})

let planr: Server
let basis = ''
/** Profile des Browsers ohne Fenster im Temp-Ordner: Was der Test anlegt, muss am Ende wieder weg sein. */
const profile = () => readdirSync(tmpdir()).filter((n) => n.startsWith('planr-pdf-'))
const profileVorher = new Set(profile())
const laeufe = () => (existsSync(protokoll) ? readFileSync(protokoll, 'utf8').trim().split('\n').filter(Boolean).map((z) => JSON.parse(z) as Record<string, number | string>) : [])
const intern = async (pfad: string, init: RequestInit = {}) => {
  const r = await fetch(`${basis}${pfad}`, { ...init, headers: { 'X-PlanR-Key': 'k', 'Content-Type': 'application/json' } })
  return { status: r.status, d: await r.json() as { ok: boolean; aktuell?: boolean; base64?: string; dateiname?: string; stand?: string; meldung?: string; laeuft?: boolean } }
}
const pdfHolen = (mehr = '') => intern(`/api/intern/plan/pdf?clientId=${CLIENT}&modul=${MODUL}&nummer=${NUMMER}${mehr}`)
const karteJetzt = () => (JSON.parse(readFileSync(join(ordner, 'mandanten', MANDANT, 'plaene.json'), 'utf8')) as { nummer: string; betrag: number; geaendert: string }[]).find((k) => k.nummer === NUMMER)!
const standJetzt = () => (JSON.parse(readFileSync(join(ordner, 'mandanten', MANDANT, 'inhalte.json'), 'utf8')) as Record<string, { geaendert: string }>)[`${MODUL}|${NUMMER}`].geaendert
/** Clara ändert den Plan (wie MAS nach plan_ki) */
const claraAendert = async (betrag: number) => {
  const r = await intern(`/api/intern/plan?clientId=${CLIENT}`, {
    method: 'POST', body: JSON.stringify({ modul: MODUL, nummer: NUMMER, basis: standJetzt(), betrag, plan: { nummer: NUMMER, patient: { name: 'Meier' }, faktor: betrag } }),
  })
  expect(r.status).toBe(200)
}

beforeAll(async () => {
  await new Promise<void>((r) => mas.listen(0, '127.0.0.1', r))
  process.env.PLANR_DATEN = ordner
  process.env.PLANR_MAS = `http://127.0.0.1:${(mas.address() as { port: number }).port}`
  process.env.PLANR_HKP_KEY = 'k'
  process.env.PLANR_PDF_WARTEN_MS = '20000'
  process.env.PDF_PROBE_PROTOKOLL = protokoll
  delete process.env.PLANR_PDF_BROWSER
  delete process.env.PLANR_PDF_ADRESSE
  const jetzt = Date.now()
  const stand = new Date(jetzt - 60_000).toISOString()
  writeFileSync(join(ordner, 'sitzungen.json'), JSON.stringify([{
    hash: sitzungHash(SITZUNG), erneuern: '', seit: new Date(jetzt).toISOString(), geprueft: jetzt, zuletzt: jetzt,
    konto: { uid: 'praxis@example.org', email: 'praxis@example.org', name: 'Test', clientId: CLIENT, role: 'admin', admin: true },
  }]))
  writeFileSync(join(ordner, 'zugaenge.json'), JSON.stringify({ mandanten: { [CLIENT]: { mandant: MANDANT } }, benutzer: {} }))
  mkdirSync(join(ordner, 'mandanten', MANDANT), { recursive: true })
  writeFileSync(join(ordner, 'mandanten', MANDANT, 'plaene.json'), JSON.stringify([
    { modul: MODUL, kuerzel: 'ZE', art: 'Privat', nummer: NUMMER, patient: 'Meier, Thomas', betrag: 1234.56, status: 'entwurf', geaendert: stand },
    { modul: MODUL, kuerzel: 'ZE', art: 'Privat', nummer: ANDERE, patient: 'Beispiel, Erika', betrag: 99, status: 'entwurf', geaendert: stand },
    { modul: 'kons-mkv', kuerzel: 'MKV', art: 'Kasse', nummer: 'FMKV-2026-A001', patient: 'Meier, Thomas', betrag: 80, status: 'entwurf', geaendert: stand },
  ]))
  writeFileSync(join(ordner, 'mandanten', MANDANT, 'inhalte.json'), JSON.stringify({
    [`${MODUL}|${NUMMER}`]: { geaendert: stand, plan: { nummer: NUMMER, patient: { name: 'Meier' } } },
    [`${MODUL}|${ANDERE}`]: { geaendert: stand, plan: { nummer: ANDERE, patient: { name: 'Beispiel' } } },
  }))
  writeFileSync(join(ordner, 'mandanten', MANDANT, 'einstellungen.json'), JSON.stringify({ [MODUL]: { faktor: 2.3 } }))
  const { plaeneMiddleware } = await import('./plaene-server')
  planr = createServer((req, res) => plaeneMiddleware(req, res, () => json(res, 404, { ok: false })))
  await new Promise<void>((r) => planr.listen(0, '127.0.0.1', r))
  basis = `http://127.0.0.1:${(planr.address() as { port: number }).port}`
})

afterAll(async () => {
  // PlanR räumt den Browser nebenher ab (die Antwort wartet nicht darauf): hier abwarten, bis das durch ist.
  for (let i = 0; i < 80 && profile().some((n) => !profileVorher.has(n)); i++) await new Promise((r) => setTimeout(r, 250))
  expect(profile().filter((n) => !profileVorher.has(n))).toEqual([])
  planr?.closeAllConnections()
  planr?.close()
  mas.close()
  rmSync(ordner, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
})

const einschalten = (art = 'gut', text = 'Blatt') => {
  process.env.PLANR_PDF_BROWSER = process.execPath
  process.env.PLANR_PDF_ARGUMENTE = JSON.stringify([programm])
  process.env.PLANR_PDF_ADRESSE = basis
  process.env.PDF_PROBE_ART = art
  process.env.PDF_PROBE_TEXT = text
}

describe('PDF eines Plans vom Server', () => {
  it('ohne eingestellten Browser bleibt alles wie bisher: kein PDF, bitte in PlanR öffnen', async () => {
    const r = await pdfHolen()
    expect(r.status).toBe(409)
    expect(r.d.meldung).toBe('Von diesem Plan liegt noch kein PDF vor. Bitte den Plan einmal in PlanR öffnen.')
    expect(laeufe()).toEqual([])
  }, 30_000)

  it('die PDF-Seite gibt es nur mit einem Auftrag, eine Meldung ebenso', async () => {
    einschalten()
    expect((await fetch(`${basis}/api/pdf-render?t=erfunden`)).status).toBe(404)
    expect((await fetch(`${basis}/api/pdf-render`)).status).toBe(404)
    const r = await fetch(`${basis}/api/pdf-render/fertig`, { method: 'POST', headers: { Cookie: 'planr_pdf=erfunden', 'Content-Type': 'application/json' }, body: '{}' })
    expect(r.status).toBe(404)
    // Ein erfundenes Auftrags-Cookie ist keine Anmeldung.
    expect((await fetch(`${basis}/api/plaene?nur=inhalt&modul=${MODUL}&nummer=${NUMMER}`, { headers: { Cookie: 'planr_pdf=erfunden' } })).status).toBe(401)
  }, 30_000)

  it('fehlt das PDF, baut PlanR es selbst: Clara bekommt die Datei, der Stand passt zum Plan', async () => {
    einschalten('gut', 'erstes Blatt')
    const r = await pdfHolen()
    expect(r.status).toBe(200)
    expect(r.d).toMatchObject({ ok: true, aktuell: true, dateiname: `Kostenvoranschlag ${NUMMER} Meier.pdf`, stand: standJetzt() })
    expect(Buffer.from(r.d.base64 ?? '', 'base64').toString('latin1')).toContain('erstes Blatt')
    expect(laeufe()).toHaveLength(1)
  }, 30_000)

  it('der Browser ohne Fenster darf mit seinem Auftrag nur lesen, was der Planer für diesen Plan braucht', () => {
    const [l] = laeufe()
    expect(l.seite).toBe(200)
    expect(l.planer).toBe(`/?plan=${NUMMER}&pdf=1&server=1`)
    // lesen: der Plan, der Abgleich, die Einstellungen und Laborpreise der Praxis; die falsche Praxis-Marke wird wie im Browser gemeldet
    expect({ inhalt: l.inhalt, abgleich: l.abgleich, einst: l.einst, katalog: l.katalog, falscherMandant: l.falscherMandant }).toEqual({ inhalt: 200, abgleich: 200, einst: 200, katalog: 200, falscherMandant: 409 })
    // alles andere nicht: anderer Plan, Planliste, Praxis-Einstellungen, Anmeldung
    expect({ andererPlan: l.andererPlan, liste: l.liste, praxis: l.praxis, anmeldung: l.anmeldung }).toEqual({ andererPlan: 401, liste: 401, praxis: 401, anmeldung: 401 })
    // und nichts schreiben ausser der DS-Win-Fassung dieses Plans (PUT ohne Fassung: nichts): Einstellungen hochladen, ein PDF ueber den Weg des Planers ablegen
    expect({ melden: l.melden, einstHoch: l.einstHoch, versand: l.versand }).toEqual({ melden: 200, einstHoch: 401, versand: 401 })
    // die Seite gibt es je Auftrag nur einmal
    expect(l.seiteNochmal).toBe(404)
    // die Einstellungen der Praxis sind unverändert
    expect(JSON.parse(readFileSync(join(ordner, 'mandanten', MANDANT, 'einstellungen.json'), 'utf8'))).toEqual({ [MODUL]: { faktor: 2.3 } })
  })

  it('auch später gilt der verbrauchte Auftrag nicht mehr', async () => {
    const [l] = laeufe()
    const r = await fetch(`${basis}/api/plaene?nur=inhalt&modul=${MODUL}&nummer=${NUMMER}&pm=${MANDANT}`, { headers: { Cookie: String(l.cookie) } })
    expect(r.status).toBe(401)
  }, 30_000)

  it('liegt ein aktuelles PDF vor, startet kein Browser', async () => {
    expect((await pdfHolen('&nur=stand')).d).toMatchObject({ ok: true, aktuell: true })
    expect((await pdfHolen()).status).toBe(200)
    expect(laeufe()).toHaveLength(1)
  }, 30_000)

  it('ändert Clara den Plan, baut PlanR das PDF gleich neu – die nächste Frage trifft das neue Blatt', async () => {
    einschalten('gut', 'zweites Blatt')
    await claraAendert(1500)
    const r = await pdfHolen()
    expect(r.status).toBe(200)
    expect(r.d).toMatchObject({ ok: true, aktuell: true, stand: standJetzt() })
    expect(Buffer.from(r.d.base64 ?? '', 'base64').toString('latin1')).toContain('zweites Blatt')
    // ein Lauf für die Änderung, kein zweiter für die Frage
    expect(laeufe()).toHaveLength(2)
  }, 30_000)

  it('zeigt das Blatt eine andere Summe als der Plan, wird es nicht übernommen und Clara sagt, warum', async () => {
    einschalten('summe', 'falsche Summe')
    await claraAendert(1800)
    const r = await pdfHolen()
    expect(r.status).toBe(409)
    expect(r.d.meldung).toBe('Im PDF steht eine andere Summe als im Plan: 1.810,00 Euro statt 1.800,00 Euro. Bitte den Plan einmal in PlanR öffnen.')
    expect(karteJetzt().betrag).toBe(1800)
    // Das alte Blatt bleibt liegen, gilt aber nicht für den neuen Stand.
    einschalten('still')
    const pruefung = await pdfHolen('&nur=stand')
    expect(pruefung.status).toBe(409)
    expect(pruefung.d.meldung).toBe('Das PDF ließ sich nicht von selbst erstellen. Bitte den Plan einmal in PlanR öffnen.')
  }, 30_000)

  it('Blatt ohne die Zahlen der Praxis oder für einen anderen Plan: nicht übernommen', async () => {
    einschalten('abgleich')
    expect((await pdfHolen()).d.meldung).toBe('Das PDF ließ sich nicht von selbst erstellen. Bitte den Plan einmal in PlanR öffnen.')
    einschalten('nummer')
    expect((await pdfHolen()).d.meldung).toBe('Das PDF ließ sich nicht von selbst erstellen. Bitte den Plan einmal in PlanR öffnen.')
  }, 30_000)

  it('danach wieder ein gutes Blatt: es gilt für den aktuellen Stand', async () => {
    einschalten('gut', 'drittes Blatt')
    const r = await pdfHolen()
    expect(r.status).toBe(200)
    expect(Buffer.from(r.d.base64 ?? '', 'base64').toString('latin1')).toContain('drittes Blatt')
    expect(r.d.stand).toBe(standJetzt())
  }, 30_000)

  it('Variante A (Michael 09.12.2026): auf das Ja setzt Clara den Plan auf die Summe des Blatts, auch freigegeben; dann gibt es das PDF', async () => {
    einschalten('summe', 'heutige Preise')
    await claraAendert(1900)
    const r = await pdfHolen()
    expect(r.status).toBe(409)
    const summe = (r.d as { summe?: { pdf: number; plan: number; stand: string } }).summe
    expect(summe).toEqual({ pdf: 1910, plan: 1900, stand: standJetzt() })
    // freigegeben: ändern ist gesperrt, die heutigen Preise auf Ja gehen trotzdem
    const datei = join(ordner, 'mandanten', MANDANT, 'plaene.json')
    writeFileSync(datei, JSON.stringify((JSON.parse(readFileSync(datei, 'utf8')) as { nummer: string; status: string }[]).map((k) => (k.nummer === NUMMER ? { ...k, status: 'freigegeben' } : k))))
    const preise = (betrag: number, basisStand = standJetzt()) => intern(`/api/intern/plan/preise?clientId=${CLIENT}`, { method: 'POST', body: JSON.stringify({ modul: MODUL, nummer: NUMMER, basis: basisStand, betrag }) })
    // nur genau die Summe des Blatts, und nur auf dem Stand, für den es gebaut wurde
    expect((await preise(1500)).status).toBe(409)
    expect((await preise(1910, '2020-01-01T00:00:00.000Z')).d).toMatchObject({ ok: false, veraltet: true })
    expect(karteJetzt().betrag).toBe(1900)
    einschalten('gut', 'neues Blatt')
    const ok = await preise(1910)
    expect(ok.status).toBe(200)
    expect(ok.d).toMatchObject({ ok: true, betrag: 1910, vorher: 1900 })
    const k = karteJetzt() as unknown as { betrag: number; status: string }
    expect(k).toMatchObject({ betrag: 1910, status: 'freigegeben' })
    const pdf = await pdfHolen()
    expect(pdf.status).toBe(200)
    expect(pdf.d).toMatchObject({ ok: true, aktuell: true, stand: standJetzt() })
    expect(Buffer.from(pdf.d.base64 ?? '', 'base64').toString('latin1')).toContain('neues Blatt')
    // dieselbe Freigabe gilt kein zweites Mal
    expect((await preise(1910)).status).toBe(409)
    writeFileSync(datei, JSON.stringify((JSON.parse(readFileSync(datei, 'utf8')) as { nummer: string; status: string }[]).map((x) => (x.nummer === NUMMER ? { ...x, status: 'entwurf' } : x))))
  }, 60_000)

  it('Freigabe durch Clara (Michael 10.12.2026): nur auf dem vorgelesenen Stand, danach freigegeben; ein zweites Mal ok', async () => {
    const frei = (basisStand: string) => intern(`/api/intern/plan/freigeben?clientId=${CLIENT}`, { method: 'POST', body: JSON.stringify({ modul: MODUL, nummer: NUMMER, basis: basisStand }) })
    expect((karteJetzt() as unknown as { status: string }).status).toBe('entwurf')
    expect((await frei('2020-01-01T00:00:00.000Z')).d).toMatchObject({ ok: false, veraltet: true })
    expect((karteJetzt() as unknown as { status: string }).status).toBe('entwurf')
    const vorherLaeufe = laeufe().length
    const ok = await frei(standJetzt())
    expect(ok.status).toBe(200)
    expect((karteJetzt() as unknown as { status: string }).status).toBe('freigegeben')
    expect((await frei(standJetzt())).d).toMatchObject({ ok: true, schon: true })
    // Wie am PC laeuft der Planer nach der Freigabe einmal (DS-Win-Fassung, Blatt): auf diesen Lauf warten
    for (let i = 0; i < 100 && laeufe().length === vorherLaeufe; i++) await new Promise((r) => setTimeout(r, 100))
    expect(laeufe().length).toBe(vorherLaeufe + 1)
    await new Promise((r) => setTimeout(r, 500))
    const datei = join(ordner, 'mandanten', MANDANT, 'plaene.json')
    writeFileSync(datei, JSON.stringify((JSON.parse(readFileSync(datei, 'utf8')) as { nummer: string; status: string }[]).map((x) => (x.nummer === NUMMER ? { ...x, status: 'entwurf' } : x))))
  }, 30_000)

  it('übergibt der gestartete Browser an einen zweiten Prozess und endet selbst, wartet PlanR auf dessen Blatt – und beendet ihn danach', async () => {
    einschalten('uebergabe', 'Blatt vom zweiten Prozess')
    await claraAendert(1900)
    const r = await pdfHolen()
    expect(r.status).toBe(200)
    expect(Buffer.from(r.d.base64 ?? '', 'base64').toString('latin1')).toContain('Blatt vom zweiten Prozess')
    expect(r.d.stand).toBe(standJetzt())
    const pid = Number(laeufe().at(-1)?.pid)
    expect(pid).toBeGreaterThan(0)
    let lebt = true
    for (let i = 0; i < 100 && lebt; i++) {
      try { process.kill(pid, 0) } catch { lebt = false }
      if (lebt) await new Promise((r) => setTimeout(r, 250))
    }
    expect(lebt).toBe(false)
  }, 60_000)

  it('Kassenplan ohne „Versenden“: kein Browser, Antwort wie bisher', async () => {
    const vorher = laeufe().length
    const r = await intern(`/api/intern/plan/pdf?clientId=${CLIENT}&modul=kons-mkv&nummer=FMKV-2026-A001`)
    expect(r.status).toBe(409)
    expect(r.d.meldung).toBe('Von diesem Plan liegt noch kein PDF vor. Bitte den Plan einmal in PlanR öffnen.')
    expect(laeufe()).toHaveLength(vorher)
  }, 30_000)

  it('der Planer der Praxis legt sein PDF weiter selbst ab (Weg wie bisher)', async () => {
    delete process.env.PLANR_PDF_BROWSER
    const r = await fetch(`${basis}/api/versand/pdf`, {
      method: 'POST', headers: { Cookie: `planr_sitzung=${SITZUNG}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ nummer: ANDERE, dateiname: 'Kostenvoranschlag KV-2026-A002 Beispiel', base64: blatt('aus dem Planer') }),
    })
    expect(r.status).toBe(200)
    const geholt = await intern(`/api/intern/plan/pdf?clientId=${CLIENT}&modul=${MODUL}&nummer=${ANDERE}`)
    expect(geholt.d).toMatchObject({ ok: true, aktuell: true, dateiname: 'Kostenvoranschlag KV-2026-A002 Beispiel.pdf' })
    expect(Buffer.from(geholt.d.base64 ?? '', 'base64').toString('latin1')).toContain('aus dem Planer')
  }, 30_000)
})

describe('Privatplan mit Reglern in der Clara-App (Michael 10.12.2026)', () => {
  const sig = (nummer: string, exp: number) => planHandySignatur('k', { clientId: CLIENT, modul: MODUL, nummer }, exp)
  const exp = () => Math.floor(Date.now() / 1000) + 3600
  const kopf = (nummer: string) => { const e = exp(); return encodeURIComponent([CLIENT, MODUL, nummer, `${e}.${sig(nummer, e)}`].join('~')) }
  const mitKopf = (pfad: string, init: RequestInit = {}, nummer = ANDERE) =>
    fetch(`${basis}${pfad}`, { ...init, headers: { 'X-PlanR-Handy': kopf(nummer), 'Content-Type': 'application/json' } })
  const karten = () => JSON.parse(readFileSync(join(ordner, 'mandanten', MANDANT, 'plaene.json'), 'utf8')) as { nummer: string; betrag: number; status: string }[]

  it('der Link öffnet den Planer mit Plan, Praxis und Schlüssel; ein falscher Link nicht', async () => {
    const e = exp()
    const gut = await fetch(`${basis}/plan-handy?${new URLSearchParams({ c: CLIENT, m: MODUL, plan: ANDERE, t: `${e}.${sig(ANDERE, e)}` })}`, { redirect: 'manual' })
    expect(gut.status).toBe(302)
    const ziel = new URL(gut.headers.get('location') ?? '', basis)
    expect(ziel.pathname).toMatch(/^\/planer\/[^/]+\/$/)
    expect(ziel.searchParams.get('plan')).toBe(ANDERE)
    expect(ziel.searchParams.get('mandant')).toBe(MANDANT)
    expect(ziel.searchParams.get('ph')).toBe([CLIENT, MODUL, ANDERE, `${e}.${sig(ANDERE, e)}`].join('~'))
    const falsch = await fetch(`${basis}/plan-handy?${new URLSearchParams({ c: CLIENT, m: MODUL, plan: NUMMER, t: `${e}.${sig(ANDERE, e)}` })}`, { redirect: 'manual' })
    expect(falsch.status).toBe(404)
  })

  it('mit dem Schlüssel liest der Planer nur diesen Plan', async () => {
    expect((await mitKopf(`/api/plaene?nur=inhalt&modul=${MODUL}&nummer=${ANDERE}&pm=${MANDANT}`)).status).toBe(200)
    expect((await mitKopf(`/api/plaene?nur=abgleich&modul=${MODUL}&pm=${MANDANT}`)).status).toBe(200)
    expect((await mitKopf(`/api/plaene?nur=inhalt&modul=${MODUL}&nummer=${NUMMER}&pm=${MANDANT}`)).status).toBe(401)
    expect((await mitKopf('/api/plaene')).status).toBe(401)
    expect((await mitKopf('/api/einstellungen')).status).toBe(401)
    expect((await mitKopf('/api/plaene/loeschen', { method: 'POST', body: JSON.stringify({ modul: MODUL, nummer: ANDERE }) })).status).toBe(401)
    const r = await fetch(`${basis}/api/plaene?nur=inhalt&modul=${MODUL}&nummer=${ANDERE}`, { headers: { 'X-PlanR-Handy': 'erfunden' } })
    expect(r.status).toBe(401)
  })

  it('speichern geht nur für diesen Plan; ein mitgeschickter anderer Plan und Löschen fallen weg', async () => {
    const vorher = karten().find((k) => k.nummer === NUMMER)!
    const jetzt = new Date().toISOString()
    const r = await mitKopf(`/api/plaene?pm=${MANDANT}`, { method: 'PUT', body: JSON.stringify({
      modul: MODUL,
      plaene: [
        { modul: MODUL, kuerzel: 'ZE', art: 'Privat', nummer: ANDERE, patient: 'Beispiel, Erika', betrag: 150, status: 'entwurf', geaendert: jetzt, plan: { nummer: ANDERE, faktor: 3.5 } },
        { modul: MODUL, kuerzel: 'ZE', art: 'Privat', nummer: NUMMER, patient: 'Meier, Thomas', betrag: 1, status: 'entwurf', geaendert: jetzt, plan: { nummer: NUMMER } },
      ],
      entfernt: [{ nummer: NUMMER, geaendert: jetzt }],
    }) })
    expect(r.status).toBe(200)
    expect(karten().find((k) => k.nummer === ANDERE)?.betrag).toBe(150)
    expect(karten().find((k) => k.nummer === NUMMER)).toEqual(vorher)
    expect((await mitKopf(`/api/plaene?pm=${MANDANT}`, { method: 'PUT', body: JSON.stringify({ modul: MODUL, plaene: [], entfernt: [{ nummer: ANDERE }] }) })).status).toBe(403)
    expect(karten().some((k) => k.nummer === ANDERE)).toBe(true)
  })
})
