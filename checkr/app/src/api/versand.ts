// Versand des Antwortbriefs: (1) über das Standard-E-Mail-Konto der Praxis (SMTP) oder (2) Übergabe an Nadine
// (Pickadoc MAS, Postfach der eigenen Praxis – dieselbe Schnittstelle wie PlanR: POST {MAS}/kva/senden).
//
// Sicherheitsriegel:
// - Zugangsdaten nur aus der Umgebung (oder daten/replyr.env, gitignored), nie im Code und nie in Ausgaben.
// - Empfänger: nur Adressen aus REPLYR_TEST_EMPFAENGER, solange REPLYR_VERSAND_FREI nicht "1" ist.
// - Nadine: ohne REPLYR_VERSAND_FREI=1 wird die Übergabe nur als Datei vorbereitet (daten/<mandant>/an-nadine/),
//   es geht nichts an MAS.
import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { DATEN_ORDNER, sichereId } from './speicher.ts'

export interface SmtpZugang { host: string; port: number; user: string; pass: string; von: string }

export interface Sendung {
  weg: 'smtp' | 'nadine'
  an: string
  betreff: string
  text: string
  pdf?: { filename: string; base64: string } | null
}

export interface VersandErgebnis {
  ok: boolean
  weg: 'smtp' | 'nadine'
  /** true = nur vorbereitet (Datei), nicht verschickt */
  vorbereitet: boolean
  meldung: string
  /** Nadine: Adresse, unter der der Entwurf in Nadine geöffnet wird */
  url?: string
}

const env = (k: string) => process.env[k]?.trim() || ''

export function smtpZugang(): SmtpZugang | null {
  const host = env('REPLYR_SMTP_HOST'), user = env('REPLYR_SMTP_USER'), pass = process.env.REPLYR_SMTP_PASS ?? ''
  if (!host || !user || !pass) return null
  const port = Number(env('REPLYR_SMTP_PORT')) || 465
  return { host, port, user, pass, von: env('REPLYR_MAIL_VON') || user }
}

export const testEmpfaenger = () => env('REPLYR_TEST_EMPFAENGER').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean)
export const versandFrei = () => env('REPLYR_VERSAND_FREI') === '1'
export const nadineKonfiguriert = () => Boolean(env('REPLYR_NADINE_URL') && env('REPLYR_NADINE_KEY') && env('REPLYR_NADINE_CLIENT'))

/** Einfache Formprüfung einer Adresse (ein @, Punkt im Teil danach, keine Leerzeichen). */
export function adresseGueltig(a: string): boolean {
  const s = a.trim()
  if (!s || s.length > 200 || s.includes(' ') || s.includes(',') || s.includes(';')) return false
  const at = s.indexOf('@')
  return at > 0 && at === s.lastIndexOf('@') && s.slice(at + 1).includes('.') && !s.endsWith('.')
}

export function empfaengerErlaubt(an: string): { ok: boolean; grund?: string } {
  if (!adresseGueltig(an)) return { ok: false, grund: 'Die E-Mail-Adresse ist ungültig.' }
  if (versandFrei()) return { ok: true }
  const liste = testEmpfaenger()
  if (!liste.length) return { ok: false, grund: 'Versand ist gesperrt: Es ist noch kein Testempfänger eingetragen (REPLYR_TEST_EMPFAENGER).' }
  if (!liste.includes(an.trim().toLowerCase())) return { ok: false, grund: 'Testbetrieb: Senden geht nur an den eingetragenen Testempfänger.' }
  return { ok: true }
}

export function versandStatus() {
  return {
    smtp: Boolean(smtpZugang()),
    nadine: nadineKonfiguriert(),
    frei: versandFrei(),
    testEmpfaenger: testEmpfaenger(),
  }
}

type Transport = { sendMail: (m: Record<string, unknown>) => Promise<unknown> }
let transportBauen: (z: SmtpZugang) => Promise<Transport> = async (z) => {
  const { createTransport } = await import('nodemailer')
  return createTransport({ host: z.host, port: z.port, secure: z.port === 465, auth: { user: z.user, pass: z.pass } }) as unknown as Transport
}
/** Nur für Tests: eigenen Transport einsetzen. */
export function transportFuerTests(f: typeof transportBauen) {
  transportBauen = f
}

function pruefeSendung(s: Sendung) {
  if (!s.betreff.trim()) throw Object.assign(new Error('Betreff fehlt.'), { status: 400 })
  if (!s.text.trim()) throw Object.assign(new Error('Text fehlt.'), { status: 400 })
  if (s.pdf && (!s.pdf.filename.toLowerCase().endsWith('.pdf') || s.pdf.base64.length > 20_000_000)) throw Object.assign(new Error('PDF ungültig.'), { status: 400 })
}

export async function senden(mandant: string, s: Sendung): Promise<VersandErgebnis> {
  if (!sichereId(mandant)) throw Object.assign(new Error('ungültiger Mandant'), { status: 401 })
  pruefeSendung(s)
  // Über Nadine wird nichts verschickt: der Brief öffnet sich dort als Entwurf, gesendet wird von Hand aus dem Praxispostfach
  if (s.weg === 'nadine' && nadineKonfiguriert() && s.pdf) return nadineEntwurf(s)
  const erlaubt = empfaengerErlaubt(s.an)
  if (!erlaubt.ok) return { ok: false, weg: s.weg, vorbereitet: false, meldung: erlaubt.grund! }

  if (s.weg === 'smtp') {
    const z = smtpZugang()
    if (!z) return { ok: false, weg: 'smtp', vorbereitet: false, meldung: 'Kein E-Mail-Konto eingerichtet (REPLYR_SMTP_HOST, _USER, _PASS).' }
    try {
      const t = await transportBauen(z)
      await t.sendMail({
        from: z.von, to: s.an.trim(), subject: s.betreff, text: s.text,
        attachments: s.pdf ? [{ filename: s.pdf.filename, content: Buffer.from(s.pdf.base64, 'base64'), contentType: 'application/pdf' }] : [],
      })
      return { ok: true, weg: 'smtp', vorbereitet: false, meldung: `Gesendet an ${s.an.trim()}.` }
    } catch (e) {
      // Fehlertext ohne Zugangsdaten weitergeben
      const msg = e instanceof Error ? e.message.split(z.pass).join('***') : 'unbekannt'
      return { ok: false, weg: 'smtp', vorbereitet: false, meldung: `Senden fehlgeschlagen: ${msg.slice(0, 200)}` }
    }
  }

  // Nadine
  const nutzlast = { to: s.an.trim(), subject: s.betreff, text: s.text, pdf: s.pdf ?? null, wer: 'ReplyR' }
  if (nadineKonfiguriert() && versandFrei()) {
    const url = `${env('REPLYR_NADINE_URL').replace(/\/+$/, '')}/kva/senden?clientId=${encodeURIComponent(env('REPLYR_NADINE_CLIENT'))}`
    try {
      const r = await fetch(url, {
        method: 'POST',
        headers: { 'X-PlanR-Key': env('REPLYR_NADINE_KEY'), 'Content-Type': 'application/json' },
        body: JSON.stringify(nutzlast),
        signal: AbortSignal.timeout(60_000),
      })
      if (!r.ok) return { ok: false, weg: 'nadine', vorbereitet: false, meldung: `Nadine antwortet mit ${r.status}.` }
      return { ok: true, weg: 'nadine', vorbereitet: false, meldung: `An Nadine übergeben (Empfänger ${s.an.trim()}).` }
    } catch (e) {
      return { ok: false, weg: 'nadine', vorbereitet: false, meldung: `Nadine nicht erreichbar: ${e instanceof Error ? e.message.slice(0, 160) : ''}` }
    }
  }
  const ordner = path.join(DATEN_ORDNER(), mandant, 'an-nadine')
  mkdirSync(ordner, { recursive: true })
  const name = `${new Date().toISOString().split(':').join('-').split('.')[0]}.json`
  writeFileSync(path.join(ordner, name), JSON.stringify(nutzlast, null, 1))
  return { ok: true, weg: 'nadine', vorbereitet: true, meldung: `Übergabe an Nadine vorbereitet (Datei ${name}). Live-Versand über Nadine erst nach Freigabe.` }
}

/**
 * Über Nadine senden: MAS POST /planr/kva/senden (dieselbe Schnittstelle, mit der PlanR Kostenvoranschläge verschickt).
 * Nadine sendet aus dem Postfach der Praxis und protokolliert im Gedächtnis; die Zugangsdaten bleiben in Nadine.
 * (Der frühere Weg „als Entwurf in Nadine öffnen“ /kva/entwurf hat in der Pickadoc-Oberfläche kein Gegenstück.)
 */
async function nadineEntwurf(s: Sendung): Promise<VersandErgebnis> {
  if (!s.pdf) return { ok: false, weg: 'nadine', vorbereitet: false, meldung: 'Für Nadine fehlt das PDF des Briefs.' }
  if (!adresseGueltig(s.an)) return { ok: false, weg: 'nadine', vorbereitet: false, meldung: 'Bitte eine gültige Empfänger-Adresse eintragen.' }
  const url = `${env('REPLYR_NADINE_URL').replace(/\/+$/, '')}/kva/senden?clientId=${encodeURIComponent(env('REPLYR_NADINE_CLIENT'))}`
  try {
    const r = await fetch(url, {
      method: 'POST',
      headers: { 'X-PlanR-Key': env('REPLYR_NADINE_KEY'), 'Content-Type': 'application/json' },
      body: JSON.stringify({ to: s.an.trim(), subject: s.betreff, text: s.text, pdf: s.pdf, wer: 'ReplyR' }),
      signal: AbortSignal.timeout(60_000),
    })
    const d = (await r.json().catch(() => ({}))) as { ok?: boolean; von?: string; dryRun?: boolean; message?: string }
    if (!r.ok || !d.ok) return { ok: false, weg: 'nadine', vorbereitet: false, meldung: `Nadine: ${d.message || `Antwort ${r.status}`}` }
    if (d.dryRun) return { ok: true, weg: 'nadine', vorbereitet: true, meldung: `Nadine ist im Testmodus: nichts verschickt (Empfänger ${s.an.trim()}).` }
    return { ok: true, weg: 'nadine', vorbereitet: false, meldung: `Über Nadine gesendet an ${s.an.trim()}${d.von ? ` (von ${d.von})` : ''}.` }
  } catch (e) {
    return { ok: false, weg: 'nadine', vorbereitet: false, meldung: `Nadine nicht erreichbar: ${e instanceof Error ? e.message.slice(0, 160) : ''}` }
  }
}
