/** Ein Mandant = eine Praxis mit eigenen Einstellungen, Preisen und eigener Ablage. Kürzel = spätere MAS-Client-ID. */
export interface Mandant {
  id: string
  name: string
}

const LISTE_KEY = 'planr.mandanten.v1'
const AKTIV_KEY = 'planr.mandant.v1'
/** Der Standard-Mandant liest die alten Schlüssel ohne Zusatz – vorhandene Daten bleiben ihm erhalten. */
export const STANDARD_ID = 'standard'
const STANDARD: Mandant = { id: STANDARD_ID, name: 'Praxis' }

const speicher = (): Storage | null => (typeof localStorage === 'undefined' ? null : localStorage)

export function kennung(text: string): string {
  return text
    .toLowerCase()
    .replace(/ß/g, 'ss')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
}

/** Speicherschlüssel eines Mandanten */
export const schluessel = (key: string, mandantId: string) => (mandantId === STANDARD_ID ? key : `${key}@${mandantId}`)

function lesen(): Mandant[] {
  let liste: Mandant[] = []
  try {
    const roh = JSON.parse(speicher()?.getItem(LISTE_KEY) ?? '[]')
    if (Array.isArray(roh)) liste = roh.filter((m) => m && typeof m.id === 'string' && kennung(m.id) === m.id && m.id)
  } catch {
    liste = []
  }
  const standard = liste.find((m) => m.id === STANDARD_ID) ?? STANDARD
  return [standard, ...liste.filter((m) => m.id !== STANDARD_ID)].map((m) => ({ id: m.id, name: String(m.name || m.id) }))
}

const schreiben = (liste: Mandant[]) => speicher()?.setItem(LISTE_KEY, JSON.stringify(liste))

/** Aktiver Mandant beim Laden der Seite; ?mandant=kürzel wählt (und legt bei Bedarf an). */
function starten(): { liste: Mandant[]; aktiv: Mandant } {
  const liste = lesen()
  let id = speicher()?.getItem(AKTIV_KEY) ?? STANDARD_ID
  const aufruf = typeof location === 'undefined' ? null : new URLSearchParams(location.search).get('mandant')
  if (aufruf && kennung(aufruf)) {
    id = kennung(aufruf)
    if (!liste.some((m) => m.id === id)) {
      liste.push({ id, name: aufruf.trim() })
      schreiben(liste)
    }
    speicher()?.setItem(AKTIV_KEY, id)
  }
  return { liste, aktiv: liste.find((m) => m.id === id) ?? liste[0] }
}

let stand = starten()
/** Gilt für die ganze Sitzung; ein Wechsel lädt die Seite neu, damit alle Speicher den neuen Mandanten lesen. */
export const MANDANT_ID = stand.aktiv.id
export const mk = (key: string) => schluessel(key, MANDANT_ID)

/**
 * Praxis des angemeldeten PlanR-Kontos. Nur deren Ablage geht an die Übersicht; meldet sich an diesem Browser ein
 * anderes Konto an, bekommt es einen eigenen Speicher – Pläne und Einstellungen zweier Praxen mischen sich nie.
 */
const KONTO_KEY = 'planr.konto.v1'
export const KONTO_ID = (() => {
  try { return kennung(speicher()?.getItem(KONTO_KEY) ?? '') || STANDARD_ID } catch { return STANDARD_ID }
})()

/** Die Übersicht meldet ein anderes Konto als dieser Speicher: auf dessen Speicher umschalten (lädt neu). */
export function kontoWechsel(id: string): boolean {
  const s = speicher()
  if (!s || !id || kennung(id) !== id || (id === KONTO_ID && id === MANDANT_ID)) return false
  try {
    // Höchstens zweimal je Minute – nie in einer Schleife neu laden
    const jetzt = Date.now()
    const zuletzt = (JSON.parse(sessionStorage.getItem(KONTO_KEY) ?? '[]') as number[]).filter((t) => jetzt - t < 60_000)
    if (zuletzt.length >= 2) return false
    sessionStorage.setItem(KONTO_KEY, JSON.stringify([...zuletzt, jetzt]))
    s.setItem(KONTO_KEY, id)
    if (!stand.liste.some((m) => m.id === id)) schreiben([...stand.liste, { id, name: 'Praxis' }])
    wechseln(id)
    return true
  } catch { return false }
}

const abonnenten = new Set<() => void>()
const melden = (liste: Mandant[]) => {
  schreiben(liste)
  stand = { liste, aktiv: liste.find((m) => m.id === MANDANT_ID) ?? liste[0] }
  abonnenten.forEach((f) => f())
}
export const abo = (f: () => void) => {
  abonnenten.add(f)
  return () => abonnenten.delete(f)
}
export const mandantenStand = () => stand

export function wechseln(id: string) {
  speicher()?.setItem(AKTIV_KEY, id)
  const url = new URL(location.href)
  url.searchParams.delete('mandant')
  location.replace(url.toString())
}

export function anlegen(name: string) {
  const basis = kennung(name) || 'praxis'
  let id = basis
  for (let i = 2; stand.liste.some((m) => m.id === id); i++) id = `${basis}-${i}`
  schreiben([...stand.liste, { id, name: name.trim() }])
  wechseln(id)
}

export function umbenennen(id: string, name: string) {
  if (name.trim()) melden(stand.liste.map((m) => (m.id === id ? { ...m, name: name.trim() } : m)))
}

/** Löscht den Mandanten samt aller seiner Daten in diesem Planer */
export function loeschen(id: string) {
  const s = speicher()
  if (id === STANDARD_ID || !s) return
  for (let i = s.length - 1; i >= 0; i--) {
    const k = s.key(i)
    if (k?.endsWith(`@${id}`)) s.removeItem(k)
  }
  schreiben(stand.liste.filter((m) => m.id !== id))
  if (id === MANDANT_ID) wechseln(STANDARD_ID)
  else melden(stand.liste.filter((m) => m.id !== id))
}

/**
 * Privatplan mit Reglern in der Clara-App (Michael 10.12.2026): Der Link /plan-handy öffnet den Planer mit `?ph=`,
 * dem Schlüssel für genau diesen einen Plan. Im Rahmen der Clara-App behält der Browser kein Cookie, daher geht der
 * Schlüssel bei jeder Anfrage an die eigene API im Kopf X-PlanR-Handy mit; er bleibt für Neuladen in diesem Tab gemerkt.
 */
const HANDY_MERK = 'planr.handy'
export const HANDY_SCHLUESSEL: string = (() => {
  if (typeof location === 'undefined' || typeof window === 'undefined') return ''
  const neu = new URLSearchParams(location.search).get('ph') ?? ''
  const gut = (s: string) => (/^[A-Za-z0-9_-]{2,64}~[a-z0-9-]{1,40}~[A-Za-z0-9._-]{1,80}~\d{6,12}\.[A-Za-z0-9_-]{24}$/.test(s) ? s : '')
  try {
    if (gut(neu)) sessionStorage.setItem(HANDY_MERK, neu)
    return gut(neu) || gut(sessionStorage.getItem(HANDY_MERK) ?? '')
  } catch {
    return gut(neu)
  }
})()

if (HANDY_SCHLUESSEL && typeof window !== 'undefined' && typeof window.fetch === 'function') {
  const original = window.fetch.bind(window)
  window.fetch = (eingabe, init) => {
    const url = typeof eingabe === 'string' ? eingabe : eingabe instanceof URL ? eingabe.href : eingabe.url
    let eigen = false
    try { eigen = new URL(url, location.href).origin === location.origin } catch { eigen = false }
    if (!eigen || !url.includes('/api/')) return original(eingabe, init)
    const headers = new Headers(init?.headers ?? (eingabe instanceof Request ? eingabe.headers : undefined))
    headers.set('X-PlanR-Handy', encodeURIComponent(HANDY_SCHLUESSEL))
    if (eingabe instanceof Request) return original(new Request(eingabe, { ...init, headers }))
    return original(eingabe, { ...init, headers })
  }
}
