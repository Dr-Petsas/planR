/**
 * Privatplan mit Reglern auf dem Handy (Clara-App, Flip-Seite) – Michael 10.12.2026: "Privatpläne kriegen Regler jetzt".
 *
 * MAS signiert mit PLANR_HKP_KEY `plan-flip:<clientId>/<modul>/<nummer>:<exp>` (höchstens 12 Stunden). Der Link
 * /plan-handy prüft das und leitet in den Planer dieses Moduls weiter. Der Planer läuft in der Clara-App in einem Rahmen
 * einer anderen Domain, dort behält der Browser kein Cookie: Er schickt den Schlüssel bei jeder Anfrage im Kopf
 * X-PlanR-Handy mit (ablage.ts). Der Schlüssel gilt für genau diesen einen Plan: lesen, was der Planer zum Zeichnen
 * braucht, und diesen Plan speichern – sonst nichts.
 */
import { createHmac, timingSafeEqual } from 'node:crypto'

export interface PlanHandy { clientId: string; modul: string; nummer: string; exp: number }

const HOECHSTENS_MS = 12 * 3600_000
const CLIENT_RE = /^[A-Za-z0-9_-]{2,64}$/
const MODUL_RE = /^[a-z0-9-]{1,40}$/
const NUMMER_RE = /^[A-Za-z0-9._-]{1,80}$/

export function planHandySignatur(schluessel: string, a: Omit<PlanHandy, 'exp'>, exp: number): string {
  return createHmac('sha256', schluessel).update(`plan-flip:${a.clientId}/${a.modul}/${a.nummer}:${exp}`).digest('base64url').slice(0, 24)
}

/** Link-Teile (?c=&m=&plan=&t=exp.sig) prüfen. null = nicht gültig. */
export function planHandyPruefen(teile: { c?: string | null; m?: string | null; n?: string | null; t?: string | null }, schluessel: string, jetzt = Date.now()): PlanHandy | null {
  const clientId = teile.c ?? '', modul = teile.m ?? '', nummer = teile.n ?? ''
  const [expRoh, sig] = (teile.t ?? '').split('.')
  const exp = Number(expRoh)
  if (!schluessel || !sig || !CLIENT_RE.test(clientId) || !MODUL_RE.test(modul) || modul === 'hkp' || !NUMMER_RE.test(nummer)) return null
  if (!Number.isFinite(exp) || exp * 1000 < jetzt || exp * 1000 > jetzt + HOECHSTENS_MS + 60_000) return null
  const soll = Buffer.from(planHandySignatur(schluessel, { clientId, modul, nummer }, exp))
  const ist = Buffer.from(sig)
  return soll.length === ist.length && timingSafeEqual(soll, ist) ? { clientId, modul, nummer, exp } : null
}

/** Der Schlüssel im Kopf: c~m~n~exp.sig (URL-kodiert) */
export const planHandyKopfWert = (a: PlanHandy, sig: string) => encodeURIComponent([a.clientId, a.modul, a.nummer, `${a.exp}.${sig}`].join('~'))

export function planHandyAusKopf(kopf: string | string[] | undefined, schluessel: string, jetzt = Date.now()): PlanHandy | null {
  const roh = (Array.isArray(kopf) ? kopf[0] : kopf) ?? ''
  if (!roh || roh.length > 400) return null
  let text = ''
  try { text = decodeURIComponent(roh) } catch { return null }
  const [c, m, n, t, rest] = text.split('~')
  if (rest !== undefined) return null
  return planHandyPruefen({ c, m, n, t }, schluessel, jetzt)
}

/** Was der Planer mit dem Handy-Schlüssel darf: lesen zum Zeichnen dieses Plans und diesen Plan speichern. */
export function planHandyDarf(a: Pick<PlanHandy, 'modul' | 'nummer'>, method: string, url: string, q: URLSearchParams): boolean {
  if (method === 'PUT') return url === '/api/plaene'
  if (method !== 'GET') return false
  if (url === '/api/praxisdaten' || url === '/api/praxiskatalog') return true
  if (url === '/api/planer-einstellungen') return q.get('modul') === a.modul
  if (url !== '/api/plaene') return false
  if (q.get('nur') === 'abgleich') return q.get('modul') === a.modul
  return q.get('nur') === 'inhalt' && q.get('modul') === a.modul && q.get('nummer') === a.nummer
}

/**
 * Meldung des Planers beim Speichern: nur dieser eine Plan geht durch. Der Planer im Rahmen hat einen leeren
 * Browser-Speicher und kann einen leeren Startplan mitschicken; der und jedes Löschen fallen weg.
 */
export function planHandyMeldung(a: Pick<PlanHandy, 'modul' | 'nummer'>, body: unknown): { modul: string; plaene: unknown[]; entfernt: [] } | null {
  const b = body as { modul?: unknown; plaene?: unknown } | null
  if (!b || b.modul !== a.modul || !Array.isArray(b.plaene)) return null
  const plaene = b.plaene.filter((p) => (p as { modul?: unknown; nummer?: unknown } | null)?.modul === a.modul
    && (p as { nummer?: unknown }).nummer === a.nummer)
  return plaene.length ? { modul: a.modul, plaene, entfernt: [] } : null
}
