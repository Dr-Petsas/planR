// Anmeldung mit dem Pickadoc-Konto (Michael 10.12.2026: "ReplyR anbinden", keine Passwortabfrage der Praxis mehr).
// Kopie aus PlanR (Start/anmeldung.ts: tokenPruefen, googleSchluessel, einloggen, erneuern) – PlanR bleibt unverändert.
// ReplyR prüft das Firebase-ID-Token selbst gegen Googles öffentliche Schlüssel; die Praxis (clientId) steht im Token.
// Eingebettet in Sophie reicht Pickadoc den Refresh-Token per postMessage herein (wie bei PlanR), eigenständig meldet
// man sich mit E-Mail und Passwort des Pickadoc-Kontos an. Der Refresh-Token wird nicht gespeichert.
import { createPublicKey, verify, type JsonWebKey, type webcrypto } from 'node:crypto'

export const FIREBASE = { apiKey: 'AIzaSyCG65EB0gojy6cIUO23eJ1gM2mMi7DjLLI', projekt: 'docgenda' }

export interface Konto { uid: string; email: string; name: string; clientId: string; role: string }

type Jwk = webcrypto.JsonWebKey & { kid?: string }
const b64json = (teil: string) => JSON.parse(Buffer.from(teil, 'base64url').toString('utf8')) as Record<string, unknown>
/** Patienten-Konten des Patientenportals öffnen ReplyR nie. */
const GESPERRT = new Set(['patient'])

export async function tokenPruefen(token: string, schluessel: () => Promise<Jwk[]>, jetzt = Date.now(), projekt = FIREBASE.projekt): Promise<Konto | null> {
  const teile = token.split('.')
  if (teile.length !== 3) return null
  let kopf: Record<string, unknown>, inhalt: Record<string, unknown>
  try {
    kopf = b64json(teile[0])
    inhalt = b64json(teile[1])
  } catch {
    return null
  }
  if (kopf.alg !== 'RS256' || typeof kopf.kid !== 'string') return null
  const jwk = (await schluessel()).find((k) => k.kid === kopf.kid)
  if (!jwk) return null
  try {
    if (!verify('RSA-SHA256', Buffer.from(`${teile[0]}.${teile[1]}`), createPublicKey({ key: jwk as unknown as JsonWebKey, format: 'jwk' }), Buffer.from(teile[2], 'base64url'))) return null
  } catch {
    return null
  }
  const sek = jetzt / 1000
  if (inhalt.aud !== projekt || inhalt.iss !== `https://securetoken.google.com/${projekt}`) return null
  if (typeof inhalt.exp !== 'number' || inhalt.exp < sek - 30) return null
  if (typeof inhalt.iat !== 'number' || inhalt.iat > sek + 300) return null
  if (typeof inhalt.sub !== 'string' || !inhalt.sub) return null
  const role = String(inhalt.role ?? '').toLowerCase()
  const clientId = String(inhalt.clientId ?? '').trim()
  if (GESPERRT.has(role) || !/^[A-Za-z0-9_-]{1,64}$/.test(clientId)) return null
  return { uid: inhalt.sub, email: String(inhalt.email ?? '').trim().toLowerCase(), name: String(inhalt.name ?? '').trim().slice(0, 80), clientId, role }
}

let zertifikate: { bis: number; keys: Jwk[] } | null = null

export async function googleSchluessel(): Promise<Jwk[]> {
  if (zertifikate && zertifikate.bis > Date.now()) return zertifikate.keys
  const r = await fetch('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com', { signal: AbortSignal.timeout(5000) })
  const keys = r.ok ? ((await r.json()) as { keys?: Jwk[] }).keys ?? [] : []
  const alter = Number(/max-age=(\d+)/.exec(r.headers.get('cache-control') ?? '')?.[1] ?? 0)
  zertifikate = { bis: Date.now() + (keys.length ? Math.min(Math.max(alter, 600), 6 * 3600) * 1000 : 30_000), keys }
  return keys
}

export type Ergebnis = { ok: true; konto: Konto } | { ok: false; status: number; meldung: string }

const MELDUNGEN: Record<string, [number, string]> = {
  INVALID_LOGIN_CREDENTIALS: [401, 'E-Mail-Adresse oder Passwort ist falsch.'],
  INVALID_PASSWORD: [401, 'E-Mail-Adresse oder Passwort ist falsch.'],
  EMAIL_NOT_FOUND: [401, 'E-Mail-Adresse oder Passwort ist falsch.'],
  INVALID_EMAIL: [400, 'Bitte eine gültige E-Mail-Adresse eingeben.'],
  USER_DISABLED: [403, 'Dieses Konto ist gesperrt. Bitte wenden Sie sich an Pickadoc.'],
  TOO_MANY_ATTEMPTS_TRY_LATER: [429, 'Zu viele Versuche. Bitte in ein paar Minuten erneut versuchen.'],
  TOKEN_EXPIRED: [401, 'Bitte erneut anmelden.'],
  USER_NOT_FOUND: [401, 'Bitte erneut anmelden.'],
  INVALID_REFRESH_TOKEN: [401, 'Bitte erneut anmelden.'],
}

type Holen = typeof fetch

async function firebase(url: string, body: Record<string, string | boolean>, form: boolean, holen: Holen): Promise<{ ok: boolean; daten: Record<string, unknown> }> {
  const r = await holen(`${url}?key=${FIREBASE.apiKey}`, {
    method: 'POST',
    headers: { 'Content-Type': form ? 'application/x-www-form-urlencoded' : 'application/json' },
    body: form ? new URLSearchParams(body as Record<string, string>).toString() : JSON.stringify(body),
    signal: AbortSignal.timeout(8000),
  })
  return { ok: r.ok, daten: await r.json().catch(() => ({})) as Record<string, unknown> }
}

function fehlerVon(daten: Record<string, unknown>): Ergebnis {
  const code = String((daten.error as { message?: unknown } | undefined)?.message ?? '').split(/[ :]/)[0]
  const [status, meldung] = MELDUNGEN[code] ?? [502, 'Die Anmeldung ist gerade nicht erreichbar. Bitte gleich nochmal versuchen.']
  return { ok: false, status, meldung }
}

const KEIN_PRAXISKONTO: Ergebnis = { ok: false, status: 403, meldung: 'Mit diesem Konto ist ReplyR nicht freigegeben (kein Praxis-Konto).' }

/** E-Mail und Passwort des Pickadoc-Kontos (eigenständiges ReplyR). */
export async function einloggen(email: string, passwort: string, schluessel = googleSchluessel, holen: Holen = fetch): Promise<Ergebnis> {
  const r = await firebase('https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword', { email, password: passwort, returnSecureToken: true }, false, holen)
  if (!r.ok) return fehlerVon(r.daten)
  const konto = await tokenPruefen(String(r.daten.idToken ?? ''), schluessel)
  return konto ? { ok: true, konto } : KEIN_PRAXISKONTO
}

/** Übergabe aus Pickadoc (Refresh-Token per postMessage, wie bei PlanR). */
export async function uebernehmen(refreshToken: string, schluessel = googleSchluessel, holen: Holen = fetch): Promise<Ergebnis> {
  const r = await firebase('https://securetoken.googleapis.com/v1/token', { grant_type: 'refresh_token', refresh_token: refreshToken }, true, holen)
  if (!r.ok) return fehlerVon(r.daten)
  const konto = await tokenPruefen(String(r.daten.id_token ?? ''), schluessel)
  return konto ? { ok: true, konto } : KEIN_PRAXISKONTO
}

/**
 * Ablage-Mandant zur Praxis. Die Praxis, für die ReplyR bisher fest eingerichtet war (REPLYR_PLANR_CLIENT), behält ihre
 * Ablage (REPLYR_MANDANT); jede andere Praxis bekommt einen eigenen Ordner.
 */
export function mandantZurPraxis(clientId: string, env: Record<string, string | undefined> = process.env): string {
  const fest = env.REPLYR_PLANR_CLIENT?.trim()
  if (fest && clientId === fest) return env.REPLYR_MANDANT?.trim() || 'praxis'
  return `p-${clientId.toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 38)}`
}
