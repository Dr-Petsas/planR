// Anmeldung im Serverbetrieb (REPLYR_SERVER=1, hinter Caddy auf dem Strato-Server).
// - Kein Durchlass für "lokale" Adressen: hinter dem Reverse-Proxy kommt jede Anfrage von 127.0.0.1.
// - Passwort nur als scrypt-Hash in der Umgebung (REPLYR_PASSWORT_HASH = "scrypt:<salz>:<hash>").
// - Sitzung als signiertes Cookie (HMAC mit REPLYR_SITZUNG_GEHEIM), 30 Tage; ein neues Passwort macht alte Sitzungen ungültig.
// - Bremse gegen Durchprobieren: je Adresse 5 Fehlversuche in 15 Minuten, insgesamt 30 je Stunde.
// Später ersetzt die gemeinsame Pickadoc-Anmeldung diesen Baustein.
import { createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto'
import type { IncomingMessage } from 'node:http'

export const serverBetrieb = () => process.env.REPLYR_SERVER === '1'

const DAUER_MS = 30 * 24 * 3600 * 1000
export const SITZUNG_COOKIE = 'replyr_sitzung'

export function passwortHash(passwort: string, salz = randomBytes(16).toString('hex')): string {
  return `scrypt:${salz}:${scryptSync(passwort, salz, 32).toString('hex')}`
}

export function passwortPruefen(passwort: string, gespeichert = process.env.REPLYR_PASSWORT_HASH?.trim() ?? ''): boolean {
  const [art, salz, hash] = gespeichert.split(':')
  if (art !== 'scrypt' || !salz || !hash || !passwort) return false
  const soll = Buffer.from(hash, 'hex')
  const ist = scryptSync(passwort.slice(0, 200), salz, soll.length)
  return soll.length === 32 && timingSafeEqual(ist, soll)
}

function signatur(bis: number, praxis = ''): string {
  const geheim = process.env.REPLYR_SITZUNG_GEHEIM?.trim() ?? ''
  const was = praxis ? `replyr-sitzung:${bis}:praxis:${praxis}` : `replyr-sitzung:${bis}:${process.env.REPLYR_PASSWORT_HASH?.trim() ?? ''}`
  return createHmac('sha256', geheim).update(was).digest('hex')
}

export function serverBereit(): string | null {
  if ((process.env.REPLYR_SITZUNG_GEHEIM?.trim() ?? '').length < 32) return 'REPLYR_SITZUNG_GEHEIM fehlt oder ist zu kurz'
  if (!(process.env.REPLYR_PASSWORT_HASH ?? '').startsWith('scrypt:')) return 'REPLYR_PASSWORT_HASH fehlt'
  return null
}

/**
 * Sitzung ausstellen. Mit `praxis` (clientId aus dem Pickadoc-Konto) gehört die Sitzung dieser Praxis: Ablage und
 * PVS-Abfragen laufen dann für sie (Michael 10.12.2026). Ohne: alte Passwort-Sitzung der fest eingerichteten Praxis.
 */
export function sitzungAusstellen(jetzt = Date.now(), tage = 30, praxis = ''): { wert: string; maxAlter: number } {
  const dauer = tage > 0 ? tage * 24 * 3600 * 1000 : DAUER_MS
  const bis = jetzt + dauer
  if (praxis && !/^[A-Za-z0-9_-]{1,64}$/.test(praxis)) throw new Error('ungültige Praxis')
  return { wert: praxis ? `${bis}.${praxis}.${signatur(bis, praxis)}` : `${bis}.${signatur(bis)}`, maxAlter: Math.floor(dauer / 1000) }
}

/** Gültige Sitzung: { praxis } (leer bei der alten Passwort-Sitzung), sonst null. */
export function sitzungLesen(wert: string, jetzt = Date.now()): { praxis: string } | null {
  if (serverBereit()) return null
  const teile = wert.split('.')
  if (teile.length !== 2 && teile.length !== 3) return null
  const bis = Number(teile[0])
  const praxis = teile.length === 3 ? teile[1] : ''
  const sig = teile[teile.length - 1]
  if (!Number.isFinite(bis) || bis < jetzt || !sig) return null
  if (teile.length === 3 && !/^[A-Za-z0-9_-]{1,64}$/.test(praxis)) return null
  const soll = Buffer.from(signatur(bis, praxis))
  const ist = Buffer.from(sig)
  return ist.length === soll.length && timingSafeEqual(ist, soll) ? { praxis } : null
}

/** Geräte-Link für die Entwicklungszeit (REPLYR_DEV_TOKEN, mindestens 32 Zeichen). Ohne Token gibt es keinen Link. */
export function devTokenPruefen(t: string): boolean {
  const soll = process.env.REPLYR_DEV_TOKEN?.trim() ?? ''
  if (soll.length < 32 || !t) return false
  const a = Buffer.from(t)
  const b = Buffer.from(soll)
  return a.length === b.length && timingSafeEqual(a, b)
}

export function sitzungGueltig(wert: string, jetzt = Date.now()): boolean {
  return sitzungLesen(wert, jetzt) !== null
}

/** Adresse des Besuchers: hinter Caddy der letzte Eintrag in X-Forwarded-For (den setzt Caddy selbst). */
export function besucherAdresse(req: IncomingMessage): string {
  const fern = req.socket.remoteAddress ?? ''
  const vonProxy = fern === '127.0.0.1' || fern === '::1' || fern === '::ffff:127.0.0.1'
  const xff = String(req.headers['x-forwarded-for'] ?? '').split(',').map((s) => s.trim()).filter(Boolean)
  return vonProxy && xff.length ? xff[xff.length - 1] : fern
}

const fehlversuche = new Map<string, number[]>()
let alleFehler: number[] = []

export function gebremst(adresse: string, jetzt = Date.now()): boolean {
  const eigene = (fehlversuche.get(adresse) ?? []).filter((t) => t > jetzt - 15 * 60_000)
  alleFehler = alleFehler.filter((t) => t > jetzt - 3600_000)
  return eigene.length >= 5 || alleFehler.length >= 30
}

export function fehlversuch(adresse: string, jetzt = Date.now()) {
  const eigene = (fehlversuche.get(adresse) ?? []).filter((t) => t > jetzt - 15 * 60_000)
  eigene.push(jetzt)
  fehlversuche.set(adresse, eigene)
  alleFehler.push(jetzt)
  if (fehlversuche.size > 5000) fehlversuche.clear()
}

export function bremseZuruecksetzen() {
  fehlversuche.clear()
  alleFehler = []
}

/** Hilfe zum Einrichten: `npx tsx src/api/anmeldung.ts hash` liest das Passwort von der Eingabe und gibt nur den Hash aus. */
const direkt = process.argv[1]?.endsWith('anmeldung.ts') && process.argv[2] === 'hash'
if (direkt) {
  let ein = ''
  process.stdin.on('data', (d) => (ein += d))
  process.stdin.on('end', () => console.log(passwortHash(ein.trim())))
}
