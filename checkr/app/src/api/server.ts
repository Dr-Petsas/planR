// ReplyR-Server: Oberfläche (web/) und HTTP-Schnittstelle, gedacht für den Betrieb auf dem Praxis-PC.
//   POST /api/fall           { fall } → { ok, id, ergebnis }   (Prüfstand/Altweg, legt Fall ab)
//   GET  /api/fall/:id
//   POST /api/erkennen       { fall } → { ok, ergebnis, modell }
//   POST /api/ocr            Bild (PNG/JPEG) → Zeilen mit Lage
//   POST /api/chat           { frage, fall?, verlauf? } → Antwort mit Belegen
//   POST /api/einfuegen      { auswahl, beleg_ids, davor?, danach?, empfaenger? }
//   POST /api/kontern        { fall, stelle }
//   GET  /api/akten[?ort=papierkorb] · GET/PUT /api/akten/:id · GET/PUT /api/akten/:id/original
//   POST /api/akten/:id/{papierkorb|wiederherstellen|loeschen|kopie}
//   POST /api/senden         { weg, an, betreff, text, pdf? }
//   GET  /api/status · GET /api/beispiel
// Anmeldung: Haken zugang(). Lokal (REPLYR_LOKAL=1): Zugriffe vom eigenen PC ohne Anmeldung, von anderen Geräten
// (Handy im Praxis-WLAN) nur mit PIN (REPLYR_PIN). Die gemeinsame Pickadoc-Anmeldung kommt mit dem Serverbetrieb.
import { createHash, timingSafeEqual } from 'node:crypto'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { beispieleLaden, eingabeAusBeispiel, eingabePruefen } from '../einlesen/fall.ts'
import { ChatModell, liveKonfiguriert, type Modell, type ModellAnfrage } from '../modell/adapter.ts'
import { BasisMock, SucheMock } from '../modell/mock.ts'
import { fallPruefen } from '../pipeline.ts'
import { claraFrei, eigeneAnfrage, waechterStarten } from '../pruefstand/claraFrei.ts'
import { wissenLaden } from '../wissen/laden.ts'
import {
  akteKopieren, akteLesen, aktenListe, akteSchreiben, endgueltigLoeschen, inPapierkorb, originalLesen, originalSchreiben, wiederherstellen,
} from './akten.ts'
import { planrWissenLaden } from '../wissen/planr.ts'
import { chatAntworten, einfuegen, kontern, planrQuelle, quelleAus, tonAnpassen, umschreiben } from './chat.ts'
import {
  besucherAdresse, devTokenPruefen, fehlversuch, gebremst, passwortPruefen, serverBereit, serverBetrieb, SITZUNG_COOKIE, sitzungAusstellen, sitzungLesen,
} from './anmeldung.ts'
import { einloggen, mandantZurPraxis, uebernehmen } from './pickadoc.ts'
import { briefkopfEntfernen, briefkopfLesen, briefkopfSchreiben, layoutLesen, layoutSchreiben } from './briefkopf.ts'
import { karteiGesamtText, karteiText, planrPvs, pvsEingerichtet } from './kontext.ts'
import { ocrSeite } from './ocr.ts'
import { patientErkennen } from './patient.ts'
import { DATEN_ORDNER, fallLaden, fallSpeichern, sichereId } from './speicher.ts'
import { senden, versandStatus } from './versand.ts'

const HIER = path.dirname(fileURLToPath(import.meta.url))
const WEB = path.resolve(HIER, '../../web')
const require = createRequire(import.meta.url)
const BEISPIEL_PDF = path.resolve(HIER, '../../../beispiele/pdf')

function beispielPdfListe(): { datei: string; titel: string; id: string; nr: number }[] {
  const index = path.join(BEISPIEL_PDF, 'index.json')
  if (!existsSync(index)) return []
  try {
    const liste = JSON.parse(readFileSync(index, 'utf8')) as { datei: string; titel: string; id: string; nr: number }[]
    return liste.filter((b) => /^[a-z0-9-]+\.pdf$/.test(b.datei) && existsSync(path.join(BEISPIEL_PDF, b.datei)))
  } catch {
    return []
  }
}

export interface Zugang {
  mandant: string
  /** Praxis (clientId) aus der Pickadoc-Anmeldung; nur damit gibt es Daten aus dem PVS. */
  praxis?: string
}

const lokalAdresse = (a: string | undefined) => a === '127.0.0.1' || a === '::1' || a === '::ffff:127.0.0.1'
const pinWert = (pin: string) => createHash('sha256').update(`replyr-pin:${pin}`).digest('hex')

/** ReplyR darf in Pickadoc (Sophie) eingeblendet werden, sonst nirgends. */
const RAHMEN_ERLAUBT = "'self' https://docgenda.web.app https://docgenda.firebaseapp.com https://cal.pickadoc.de https://dens-one.pickadoc-tunnel.com http://localhost:3000 http://localhost:3057"

/**
 * Sitzungs-Cookie. Eingebettet (in Sophie) sperrt der Browser SameSite=Strict-Cookies; dort gilt ein
 * partitioniertes Cookie (CHIPS): es wird nur mitgeschickt, wenn die oberste Seite dieselbe ist wie beim Anmelden.
 */
function sitzungsCookie(wert: string, maxAlter: number, eingebettet: boolean): string {
  return eingebettet
    ? `${SITZUNG_COOKIE}=${wert}; Path=/; HttpOnly; Secure; SameSite=None; Partitioned; Max-Age=${maxAlter}`
    : `${SITZUNG_COOKIE}=${wert}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${maxAlter}`
}

function cookie(req: IncomingMessage, name: string): string {
  for (const teil of String(req.headers.cookie ?? '').split(';')) {
    const [k, ...v] = teil.trim().split('=')
    if (k === name) return decodeURIComponent(v.join('='))
  }
  return ''
}

/**
 * Anmelde-Haken. SPÄTER: Pickadoc-Sitzung prüfen, Abo "ReplyR" prüfen, Mandant aus dem Konto.
 * Jetzt: REPLYR_LOKAL=1 → eigener PC ohne Anmeldung, andere Geräte mit PIN-Cookie. Entwicklung/Tests:
 * REPLYR_DEV_ZUGANG=1 mit Kopfzeile x-replyr-mandant.
 */
export async function zugang(req: IncomingMessage): Promise<Zugang | null> {
  // Serverbetrieb: nur mit gültiger Sitzung; keine Ausnahme für 127.0.0.1 (dort steht Caddy davor), kein Entwicklerzugang.
  if (serverBetrieb()) {
    const mandant = process.env.REPLYR_MANDANT?.trim() || 'praxis'
    if (!sichereId(mandant)) return null
    // Pickadoc-Anmeldung (Michael 10.12.2026): die Praxis kommt aus dem Konto, Ablage und PVS gehören ihr.
    const s = sitzungLesen(cookie(req, SITZUNG_COOKIE))
    if (s?.praxis) {
      const eigene = mandantZurPraxis(s.praxis)
      return sichereId(eigene) ? { mandant: eigene, praxis: s.praxis } : null
    }
    if (s) return { mandant }
    // DEV-SCHALTER (Michael 01.12.2026: Passwortabfrage für die Entwicklungszeit weg). Vor echten Nutzern entfernen!
    if (process.env.REPLYR_DEV_OFFEN === '1') return { mandant }
    return null
  }
  if (process.env.REPLYR_DEV_ZUGANG === '1') {
    const m = req.headers['x-replyr-mandant']
    if (sichereId(m)) return { mandant: m }
  }
  if (process.env.REPLYR_LOKAL === '1') {
    const mandant = process.env.REPLYR_MANDANT?.trim() || 'praxis'
    if (!sichereId(mandant)) return null
    if (lokalAdresse(req.socket.remoteAddress)) return { mandant }
    const pin = process.env.REPLYR_PIN?.trim()
    if (!pin) return null
    const c = cookie(req, 'replyr_pin')
    const soll = Buffer.from(pinWert(pin))
    if (c.length === soll.length && timingSafeEqual(Buffer.from(c), soll)) return { mandant }
  }
  return null
}

/** Live-Modell nur mit Clara-Sperre: vor jeder Anfrage muss der Status 0 aktive Clara-Räume melden. */
class GesperrtesModell implements Modell {
  live = true
  name: string
  constructor(private innen: Modell) {
    this.name = innen.name
  }
  async antworten(a: ModellAnfrage): Promise<string> {
    const c = await claraFrei()
    // Clara hat Vorrang: kein Fehler für den Nutzer, sondern „bitte warten“ – die App wiederholt selbst
    if (!c.frei) throw Object.assign(new Error('Clara telefoniert gerade. ReplyR wartet und macht gleich weiter.'), { status: 503, warten: true, detail: c.detail })
    eigeneAnfrage(true)
    try {
      return await this.innen.antworten(a)
    } finally {
      eigeneAnfrage(false)
    }
  }
}

/** Modell für die API: live nur, wenn konfiguriert (mit Clara-Sperre); Testmodell nur, wenn ausdrücklich verlangt. */
export function apiModell(): Modell | null {
  if (liveKonfiguriert()) return new GesperrtesModell(new ChatModell())
  if (process.env.REPLYR_MOCK === '1') return new BasisMock()
  if (process.env.REPLYR_MOCK === 'suche') return new SucheMock()
  return null
}

const json = (res: ServerResponse, status: number, daten: unknown) => {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
  res.end(JSON.stringify(daten))
}

async function roh(req: IncomingMessage, max: number): Promise<Buffer> {
  const teile: Buffer[] = []
  let laenge = 0
  for await (const c of req) {
    laenge += (c as Buffer).length
    if (laenge > max) throw Object.assign(new Error('zu groß'), { status: 413 })
    teile.push(c as Buffer)
  }
  return Buffer.concat(teile)
}

async function koerper(req: IncomingMessage, max = 2_000_000): Promise<Record<string, unknown>> {
  const b = await roh(req, max)
  try {
    const d = JSON.parse(b.toString('utf8'))
    return d && typeof d === 'object' ? d : {}
  } catch {
    throw Object.assign(new Error('kein JSON'), { status: 400 })
  }
}

// ---------- Oberfläche ----------

const TYPEN: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json',
  '.webmanifest': 'application/manifest+json', '.ico': 'image/x-icon', '.pfb': 'application/octet-stream', '.bcmap': 'application/octet-stream',
  '.ttf': 'font/ttf', '.wasm': 'application/wasm', '.icc': 'application/octet-stream', '.jpg': 'image/jpeg', '.webp': 'image/webp',
}

/** Fremdbibliotheken, die der Browser braucht – feste Liste, keine freien Pfade in node_modules. */
function bibliothek(pfad: string): string | null {
  const pdfjs = path.dirname(require.resolve('pdfjs-dist/package.json'))
  const jspdf = path.dirname(require.resolve('jspdf/package.json'))
  // Legacy-Build von pdf.js: der normale Build nutzt neueste Funktionen (Promise.try, Map.getOrInsertComputed …),
  // die Safari auf älteren iPhones nicht kennt ("undefined is not a function" beim Laden eines Beispiels).
  const fest: Record<string, string> = {
    '/lib/pdf.min.mjs': path.join(pdfjs, 'legacy/build/pdf.min.mjs'),
    '/lib/pdf.worker.min.mjs': path.join(pdfjs, 'legacy/build/pdf.worker.min.mjs'),
    '/lib/jspdf.umd.min.js': path.join(jspdf, 'dist/jspdf.umd.min.js'),
  }
  if (fest[pfad]) return fest[pfad]
  for (const [vor, ordner] of [['/lib/standard_fonts/', 'standard_fonts'], ['/lib/cmaps/', 'cmaps'], ['/lib/wasm/', 'wasm'], ['/lib/iccs/', 'iccs']] as const) {
    if (pfad.startsWith(vor)) {
      const name = pfad.slice(vor.length)
      if (!name || name.includes('/') || name.includes('\\') || name.includes('..')) return null
      return path.join(pdfjs, ordner, name)
    }
  }
  return null
}

function statisch(req: IncomingMessage, res: ServerResponse, pfad: string): boolean {
  if (req.method !== 'GET' && req.method !== 'HEAD') return false
  let datei = bibliothek(pfad)
  if (!datei) {
    const rel = pfad === '/' ? 'index.html' : decodeURIComponent(pfad.slice(1))
    if (rel.includes('..') || rel.includes('\\')) return false
    datei = path.join(WEB, rel)
    if (!datei.startsWith(WEB)) return false
  }
  if (!existsSync(datei) || !statSync(datei).isFile()) return false
  const typ = TYPEN[path.extname(datei).toLowerCase()] ?? 'application/octet-stream'
  res.writeHead(200, {
    'content-type': typ,
    'cache-control': datei.includes('node_modules') ? 'public, max-age=86400' : 'no-cache',
    'x-content-type-options': 'nosniff',
    ...(typ.startsWith('text/html') ? { 'content-security-policy': `default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; font-src 'self' data:; img-src 'self' blob: data:; style-src 'self' 'unsafe-inline'; worker-src 'self' blob:; connect-src 'self'; object-src 'none'; frame-ancestors ${RAHMEN_ERLAUBT}` } : {}),
  })
  res.end(req.method === 'HEAD' ? undefined : readFileSync(datei))
  return true
}

// ---------- Server ----------

export function serverBauen(opt: { modell?: () => Modell | null } = {}): Server {
  const modellHolen = opt.modell ?? apiModell
  return createServer(async (req, res) => {
    try {
      const url = new URL(req.url ?? '/', 'http://x')
      const p = url.pathname
      // Suchmaschinen aussperren (zusätzlich robots.txt)
      res.setHeader('x-robots-tag', 'noindex, nofollow, noarchive')
      if (p === '/api/gesund') return json(res, 200, { ok: true })
      if (p === '/robots.txt') {
        res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8' })
        return res.end('User-agent: *\nDisallow: /\n')
      }
      if (!p.startsWith('/api/')) {
        if (statisch(req, res, p)) return
        return json(res, 404, { ok: false })
      }

      if (p === '/api/pin' && req.method === 'POST' && serverBetrieb()) {
        const wer = besucherAdresse(req)
        if (gebremst(wer)) return json(res, 429, { ok: false, message: 'Zu viele Versuche. Bitte in 15 Minuten erneut versuchen.' })
        const b = await koerper(req, 2000)
        if (!passwortPruefen(String(b.pin ?? ''))) {
          fehlversuch(wer)
          return json(res, 401, { ok: false, message: 'Passwort falsch.' })
        }
        const s = sitzungAusstellen()
        res.setHeader('set-cookie', sitzungsCookie(s.wert, s.maxAlter, b.eingebettet === true))
        return json(res, 200, { ok: true })
      }
      // Entwicklungszeit: einmaliger Geräte-Link meldet dieses Gerät für ein Jahr an, ohne Passwortabfrage.
      if (p === '/api/dev-zugang' && req.method === 'GET' && serverBetrieb()) {
        const wer = besucherAdresse(req)
        if (gebremst(wer)) return json(res, 429, { ok: false })
        if (!devTokenPruefen(url.searchParams.get('t') ?? '')) {
          fehlversuch(wer)
          return json(res, 401, { ok: false })
        }
        const s = sitzungAusstellen(Date.now(), 365)
        res.writeHead(303, {
          'set-cookie': `${SITZUNG_COOKIE}=${s.wert}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${s.maxAlter}`,
          location: process.env.REPLYR_BASIS?.trim() || '/',
          'cache-control': 'no-store',
        })
        return res.end()
      }
      // Anmeldung mit dem Pickadoc-Konto: aus Sophie per Übergabe (Refresh-Token), eigenständig mit E-Mail und Passwort.
      if (p === '/api/anmelden' && req.method === 'POST' && serverBetrieb()) {
        const wer = besucherAdresse(req)
        if (gebremst(wer)) return json(res, 429, { ok: false, message: 'Zu viele Versuche. Bitte in 15 Minuten erneut versuchen.' })
        const b = await koerper(req, 10_000)
        const uebergabe = typeof b.uebergabe === 'string' && /^[A-Za-z0-9_-]{20,4000}$/.test(b.uebergabe) ? b.uebergabe : ''
        const email = String(b.email ?? '').trim().slice(0, 200)
        const passwort = String(b.passwort ?? '').slice(0, 200)
        if (!uebergabe && (!email || !passwort)) return json(res, 400, { ok: false, message: 'Bitte E-Mail-Adresse und Passwort des Pickadoc-Kontos eingeben.' })
        const r = uebergabe ? await uebernehmen(uebergabe) : await einloggen(email, passwort)
        if (!r.ok) {
          if (!uebergabe) fehlversuch(wer)
          return json(res, r.status, { ok: false, message: uebergabe ? 'Die Anmeldung aus Pickadoc ließ sich nicht übernehmen.' : r.meldung })
        }
        const s = sitzungAusstellen(Date.now(), 30, r.konto.clientId)
        res.setHeader('set-cookie', sitzungsCookie(s.wert, s.maxAlter, b.eingebettet === true))
        return json(res, 200, { ok: true, name: r.konto.name, email: r.konto.email })
      }
      if (p === '/api/abmelden' && req.method === 'POST') {
        res.setHeader('set-cookie', [`${SITZUNG_COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=0`, `${SITZUNG_COOKIE}=; Path=/; HttpOnly; Secure; SameSite=None; Partitioned; Max-Age=0`, 'replyr_pin=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0'])
        return json(res, 200, { ok: true })
      }
      if (p === '/api/pin' && req.method === 'POST') {
        const pin = process.env.REPLYR_PIN?.trim()
        const b = await koerper(req, 2000)
        if (!pin || String(b.pin ?? '') !== pin) return json(res, 401, { ok: false, message: 'PIN falsch.' })
        res.setHeader('set-cookie', `replyr_pin=${pinWert(pin)}; Path=/; HttpOnly; SameSite=Strict; Max-Age=2592000`)
        return json(res, 200, { ok: true })
      }

      const z = await zugang(req)
      if (!z) return json(res, 401, { ok: false, message: 'Nicht angemeldet.', anmelden: serverBetrieb(), pin: !serverBetrieb() && Boolean(process.env.REPLYR_PIN?.trim()) })
      // Schreibende Aufrufe nur von der eigenen Seite (Schutz gegen fremde Webseiten im selben Browser)
      if (req.method !== 'GET' && req.headers['sec-fetch-site'] && req.headers['sec-fetch-site'] !== 'same-origin' && req.headers['sec-fetch-site'] !== 'none') {
        return json(res, 403, { ok: false })
      }

      if (p === '/api/status' && req.method === 'GET') {
        const m = modellHolen()
        const pw = planrWissenLaden()
        return json(res, 200, {
          ok: true, mandant: z.mandant, angemeldet: Boolean(z.praxis), modell: m?.name ?? null, live: Boolean(m?.live), versand: versandStatus(), server: serverBetrieb(),
          wissen: { replyr: wissenLaden().eintraege.length, planr: pw ? pw.eintraege.length : 0, planr_stand: pw?.stand ?? null },
        })
      }

      if (p === '/api/beispiel' && req.method === 'GET') {
        const { faelle } = beispieleLaden()
        if (!faelle.length) return json(res, 404, { ok: false })
        const nr = Number(url.searchParams.get('nr'))
        const f = faelle[Number.isInteger(nr) && nr >= 0 ? nr % faelle.length : Math.floor(Math.random() * faelle.length)]
        return json(res, 200, { ok: true, id: f.id, fall: eingabeAusBeispiel(f) })
      }

      // Nachgestellte Beispielschreiben als PDF (tools/beispiel-pdfs.ts), nur Dateien aus index.json
      if (p === '/api/beispiele' && req.method === 'GET') return json(res, 200, { ok: true, beispiele: beispielPdfListe() })
      if (p.startsWith('/api/beispiele/') && req.method === 'GET') {
        const name = decodeURIComponent(p.slice('/api/beispiele/'.length))
        const eintrag = beispielPdfListe().find((b) => b.datei === name)
        if (!eintrag) return json(res, 404, { ok: false })
        res.writeHead(200, { 'content-type': 'application/pdf', 'cache-control': 'no-cache', 'x-content-type-options': 'nosniff', 'content-disposition': `inline; filename="${eintrag.datei}"` })
        return res.end(readFileSync(path.join(BEISPIEL_PDF, eintrag.datei)))
      }

      if (p.startsWith('/api/beleg/') && req.method === 'GET') {
        const id = decodeURIComponent(p.slice('/api/beleg/'.length))
        const e = wissenLaden().nachId.get(id)
        if (e) return json(res, 200, { ok: true, quelle: quelleAus(e) })
        const pe = planrWissenLaden()?.nachId.get(id)
        return pe ? json(res, 200, { ok: true, quelle: planrQuelle(pe) }) : json(res, 404, { ok: false })
      }

      if (p === '/api/ocr' && req.method === 'POST') {
        const bild = await roh(req, 15_000_000)
        return json(res, 200, { ok: true, ...(await ocrSeite(bild)) })
      }

      if ((p === '/api/fall' || p === '/api/erkennen') && req.method === 'POST') {
        const modell = modellHolen()
        if (!modell) return json(res, 503, { ok: false, message: 'Kein Modell eingerichtet.' })
        const b = await koerper(req)
        let eingabe
        try {
          eingabe = eingabePruefen(b.fall)
        } catch (e) {
          return json(res, 400, { ok: false, message: (e as Error).message })
        }
        const lauf = await fallPruefen(eingabe, modell)
        if (p === '/api/erkennen') return json(res, 200, { ok: true, ergebnis: lauf.ergebnis, modell: modell.name, live: modell.live })
        const fall = fallSpeichern(z.mandant, eingabe, lauf.ergebnis, modell.name)
        return json(res, 201, { ok: true, id: fall.id, ergebnis: fall.ergebnis })
      }
      if (p.startsWith('/api/fall/') && req.method === 'GET') {
        const fall = fallLaden(z.mandant, p.split('/')[3] ?? '')
        return fall ? json(res, 200, { ok: true, fall }) : json(res, 404, { ok: false })
      }

      if (p === '/api/chat' && req.method === 'POST') {
        const b = await koerper(req, 200_000)
        const frage = String(b.frage ?? '').trim().slice(0, 2000)
        if (!frage) return json(res, 400, { ok: false, message: 'Frage fehlt.' })
        const f = (b.fall ?? null) as Record<string, unknown> | null
        const fall = f && typeof f.schreiben === 'string' ? eingabePruefen(f) : null
        const verlauf = Array.isArray(b.verlauf) ? (b.verlauf as { rolle: 'ich' | 'replyr'; text: string }[]).filter((v) => v && typeof v.text === 'string').slice(-6) : []
        return json(res, 200, { ok: true, ...(await chatAntworten(frage, fall, modellHolen(), wissenLaden(), verlauf)) })
      }

      // ---- Briefkopf (wie Nadine): Briefpapier als PDF/Bild, Felder in mm ----
      if (p === '/api/briefkopf' && req.method === 'GET') {
        const k = briefkopfLesen(z.mandant)
        if (!k) return json(res, 404, { ok: false })
        res.writeHead(200, { 'content-type': k.typ, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' })
        return res.end(k.bytes)
      }
      if (p === '/api/briefkopf' && req.method === 'PUT') {
        briefkopfSchreiben(z.mandant, String(req.headers['content-type'] ?? '').split(';')[0].trim(), await roh(req, 15_000_000))
        return json(res, 200, { ok: true })
      }
      if (p === '/api/briefkopf' && req.method === 'DELETE') {
        briefkopfEntfernen(z.mandant)
        return json(res, 200, { ok: true })
      }
      if (p === '/api/briefkopf/layout' && req.method === 'GET') return json(res, 200, { ok: true, layout: layoutLesen(z.mandant), vorhanden: Boolean(briefkopfLesen(z.mandant)) })
      if (p === '/api/briefkopf/layout' && req.method === 'PUT') {
        const b = await koerper(req, 20_000)
        return json(res, 200, { ok: true, layout: layoutSchreiben(z.mandant, b.layout) })
      }

      if (p === '/api/patient' && req.method === 'POST') {
        const b = await koerper(req, 400_000)
        const doks = (Array.isArray(b.dokumente) ? b.dokumente : []).slice(0, 8)
          .map((d) => ({ name: String((d as { name?: unknown })?.name ?? '').slice(0, 160), text: String((d as { text?: unknown })?.text ?? '').slice(0, 20000) }))
        return json(res, 200, { ok: true, ...(await patientErkennen(String(b.schreiben ?? '').slice(0, 12000), doks, modellHolen())) })
      }

      // ---- Kontext aus PVS (Karteikarte) und Pickadoc/SignR (Dokumente): Schnittstelle vorbereitet, Bridge noch nicht angebunden ----
      if (p === '/api/kontext/quellen' && req.method === 'GET') {
        return json(res, 200, { ok: true, pvs: pvsEingerichtet(), angemeldet: Boolean(z.praxis) || !serverBetrieb(), signr: false, fotos: false })
      }
      if (p.startsWith('/api/kontext/pvs/') && req.method === 'GET') {
        // Echte Patientendaten nur mit Pickadoc-Anmeldung: dann die Praxis aus dem Konto (nie eine fest eingetragene).
        if (serverBetrieb() && !z.praxis) {
          return json(res, 401, { ok: false, anmelden: true, message: 'Für Daten aus dem PVS bitte mit dem Pickadoc-Konto anmelden.' })
        }
        // Nur lesende PVS-Abfragen über PlanR: patienten?q= · patient?patient= · hkps?patient= · leistungen?nummer=&name=&vorname=&geburt=
        const art = p.slice('/api/kontext/pvs/'.length)
        const params: Record<string, string> = {}
        for (const k of ['q', 'patient', 'nummer', 'name', 'vorname', 'geburt', 'nr']) {
          const v = url.searchParams.get(k)
          if (v) params[k] = v.slice(0, 120)
        }
        const r = await planrPvs(art, params, fetch, z.praxis)
        if (art === 'kartei' && r.status === 200) {
          r.daten.text = karteiGesamtText((r.daten.notizen ?? []) as never, (r.daten.leistungen ?? []) as never, url.searchParams.get('von') ?? '', url.searchParams.get('bis') ?? '')
        }
        if (art === 'leistungen' && r.status === 200 && Array.isArray(r.daten.leistungen)) {
          const von = url.searchParams.get('von') ?? ''
          const bis = url.searchParams.get('bis') ?? ''
          r.daten.text = karteiText(r.daten.leistungen as never, von, bis)
        }
        return json(res, r.status, r.daten)
      }
      if (p.startsWith('/api/kontext/') && req.method === 'GET') {
        return json(res, 501, { ok: false, message: 'Noch keine Verbindung zum PVS bzw. zu Pickadoc (SignR). Bitte die Unterlagen als Datei hochladen.' })
      }

      if (p === '/api/tonlage' && req.method === 'POST') {
        const b = await koerper(req, 200_000)
        const absaetze = (Array.isArray(b.absaetze) ? b.absaetze : []).map((x) => String(x ?? ''))
        return json(res, 200, { ok: true, ...(await tonAnpassen(absaetze, Number(b.ton), String(b.empfaenger ?? ''), modellHolen())) })
      }

      if (p === '/api/umschreiben' && req.method === 'POST') {
        const b = await koerper(req, 100_000)
        return json(res, 200, { ok: true, ...(await umschreiben(String(b.auswahl ?? ''), String(b.absatz ?? ''), String(b.anweisung ?? ''), { ton: Number(b.ton), empfaenger: String(b.empfaenger ?? '') }, modellHolen())) })
      }

      if (p === '/api/einfuegen' && req.method === 'POST') {
        const b = await koerper(req, 100_000)
        const ids = Array.isArray(b.beleg_ids) ? b.beleg_ids.filter((x): x is string => typeof x === 'string').slice(0, 20) : []
        const r = await einfuegen(String(b.auswahl ?? ''), ids, { davor: String(b.davor ?? ''), danach: String(b.danach ?? ''), empfaenger: String(b.empfaenger ?? '') }, modellHolen(), wissenLaden())
        return json(res, 200, { ok: true, ...r })
      }

      if (p === '/api/kontern' && req.method === 'POST') {
        const modell = modellHolen()
        if (!modell) return json(res, 503, { ok: false, message: 'Kein Modell eingerichtet.' })
        const b = await koerper(req)
        const fall = eingabePruefen(b.fall)
        return json(res, 200, { ok: true, ...(await kontern(fall, String(b.stelle ?? ''), modell, wissenLaden())) })
      }

      if (p === '/api/senden' && req.method === 'POST') {
        const b = await koerper(req, 25_000_000)
        const pdf = b.pdf && typeof b.pdf === 'object' ? (b.pdf as { filename?: unknown; base64?: unknown }) : null
        const r = await senden(z.mandant, {
          weg: b.weg === 'nadine' ? 'nadine' : 'smtp',
          an: String(b.an ?? ''),
          betreff: String(b.betreff ?? '').slice(0, 300),
          text: String(b.text ?? '').slice(0, 100_000),
          pdf: pdf && typeof pdf.filename === 'string' && typeof pdf.base64 === 'string' ? { filename: pdf.filename.slice(0, 120), base64: pdf.base64 } : null,
        })
        return json(res, r.ok ? 200 : 409, r)
      }

      // ---- Akten (Dateibrowser) ----
      if (p === '/api/akten' && req.method === 'GET') {
        const ort = url.searchParams.get('ort') === 'papierkorb' ? 'papierkorb' : 'akten'
        return json(res, 200, { ok: true, akten: aktenListe(z.mandant, ort) })
      }
      if (p.startsWith('/api/akten/')) {
        const [, , , id, was] = p.split('/')
        if (!sichereId(id)) return json(res, 400, { ok: false })
        if (!was && req.method === 'GET') {
          const ort = url.searchParams.get('ort') === 'papierkorb' ? 'papierkorb' : 'akten'
          const akte = akteLesen(z.mandant, id, ort)
          return akte ? json(res, 200, { ok: true, akte }) : json(res, 404, { ok: false })
        }
        if (!was && req.method === 'PUT') {
          const b = await koerper(req, 9_000_000)
          return json(res, 200, { ok: true, kopf: akteSchreiben(z.mandant, id, b.akte as Record<string, unknown>) })
        }
        if (was === 'original' && req.method === 'PUT') {
          const typ = String(req.headers['content-type'] ?? '').split(';')[0].trim()
          originalSchreiben(z.mandant, id, typ, await roh(req, 26_000_000))
          return json(res, 200, { ok: true })
        }
        if (was === 'original' && req.method === 'GET') {
          const o = originalLesen(z.mandant, id, url.searchParams.get('ort') === 'papierkorb' ? 'papierkorb' : 'akten')
          if (!o) return json(res, 404, { ok: false })
          res.writeHead(200, { 'content-type': o.typ, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'content-disposition': 'inline' })
          return res.end(o.bytes)
        }
        if (req.method === 'POST' && was === 'papierkorb') return json(res, inPapierkorb(z.mandant, id) ? 200 : 404, { ok: true })
        if (req.method === 'POST' && was === 'wiederherstellen') return json(res, wiederherstellen(z.mandant, id) ? 200 : 404, { ok: true })
        if (req.method === 'POST' && was === 'loeschen') return json(res, endgueltigLoeschen(z.mandant, id) ? 200 : 404, { ok: true })
        if (req.method === 'POST' && was === 'kopie') {
          const b = await koerper(req, 5000)
          const kopf = akteKopieren(z.mandant, id, String(b.titel ?? 'Kopie').slice(0, 200))
          return kopf ? json(res, 200, { ok: true, kopf }) : json(res, 404, { ok: false })
        }
      }
      return json(res, 405, { ok: false })
    } catch (e) {
      const status = (e as { status?: number }).status ?? 500
      if (status === 500) console.error('[replyr]', e)
      if ((e as { warten?: boolean }).warten) console.log('[replyr] Qwen belegt:', (e as { detail?: string }).detail)
      return json(res, status, { ok: false, message: status === 500 ? 'Interner Fehler.' : (e as Error).message, ...((e as { warten?: boolean }).warten ? { warten: true } : {}) })
    }
  })
}

/** Lokale Einstellungen aus daten/replyr.env (gitignored). Umgebung geht vor. Werte werden nie ausgegeben. */
export function envDateiLaden(datei = path.join(DATEN_ORDNER(), 'replyr.env')) {
  if (!existsSync(datei)) return 0
  let n = 0
  for (const zeile of readFileSync(datei, 'utf8').split('\n')) {
    const t = zeile.trim()
    if (!t || t.startsWith('#') || !t.includes('=')) continue
    const k = t.slice(0, t.indexOf('=')).trim()
    const v = t.slice(t.indexOf('=') + 1).trim()
    if (k.startsWith('REPLYR_') && process.env[k] === undefined) {
      process.env[k] = v
      n++
    }
  }
  return n
}

export function starten() {
  envDateiLaden()
  const port = Number(process.env.REPLYR_PORT || 8231)
  const host = process.env.REPLYR_HOST?.trim() || '127.0.0.1'
  if (serverBetrieb()) {
    // Ohne Passwort und Sitzungsschlüssel startet der Serverbetrieb nicht; erreichbar nur über Caddy.
    const fehlt = serverBereit()
    if (fehlt) throw new Error(`ReplyR-Serverbetrieb: ${fehlt}`)
    if (host !== '127.0.0.1') throw new Error('ReplyR-Serverbetrieb lauscht nur auf 127.0.0.1')
    delete process.env.REPLYR_DEV_ZUGANG
    delete process.env.REPLYR_LOKAL
  }
  const m = apiModell()
  // Clara-Wächter: Kennzahlen laufend beobachten, damit nicht jede Anfrage 15 s warten muss
  const metriken = process.env.REPLYR_CLARA_VLLM_METRICS?.trim()
  if (m?.live && metriken && !process.env.REPLYR_CLARA_RAEUME_URL?.trim()) waechterStarten(metriken)
  const server = serverBauen()
  server.listen(port, host, () => {
    console.log(`ReplyR läuft: http://127.0.0.1:${port}  (Modell: ${m ? `${m.name}${m.live ? ', live' : ', Testmodell'}` : 'keins'})`)
    if (host !== '127.0.0.1') console.log(`Andere Geräte im Netz: ${process.env.REPLYR_PIN ? 'mit PIN' : 'gesperrt (kein REPLYR_PIN gesetzt)'}`)
  })
  return server
}

const direkt = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (direkt) starten()
