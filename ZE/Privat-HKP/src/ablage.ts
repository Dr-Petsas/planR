import { useCallback, useEffect, useRef, useState } from 'react'
import { ZENTRALE_PRAXIS_KEY, merkeLauf, mitNeuAuftrag } from './stammdaten'
import { arztUebernehmen } from './arzt'
import { zentralAbgleich } from './zentral'
import { HANDY_SCHLUESSEL, KONTO_ID, MANDANT_ID, kontoWechsel } from './mandant'
import { PDF_RAHMEN, abgleichMelden } from './abgleichStand'

/**
 * Ablage gespeicherter Pläne mit Freigabe-Status (im Browser, localStorage).
 * Die Form der Einträge entspricht dem späteren MAS-Register, damit die Ablage
 * für die Clara-Anbindung umziehen kann, ohne dass sich die Oberfläche ändert.
 */
/** Lauf 1 ist A001, 934 ist A934, 1000 ist B001. Clara-Nummern wie C002 bleiben unverändert. */
export function planNummer(praefix: string, lauf: number, jahr = new Date().getFullYear()): string {
  const n = Math.max(1, Math.floor(lauf) || 1)
  const reihe = Math.floor((n - 1) / 999)
  const ziffer = String(((n - 1) % 999) + 1).padStart(3, '0')
  return `${praefix}-${jahr}-${String.fromCharCode(65 + (reihe % 26))}${ziffer}`
}

const NUMMER_REIHE = /^[A-Za-z]{2,8}-\d{4}-[A-Z]\d{3}$/
const NUMMER_ALT = /^([A-Za-z]{2,8})-(\d{4})-(\d{3})$/

/** IMPL-2026-001 wird IMPL-2026-A001. Eine Nummer mit Buchstabe bleibt. */
export function nummerMitReihe(nummer: string): string {
  if (NUMMER_REIHE.test(nummer)) return nummer
  const alt = String(nummer || '').match(NUMMER_ALT)
  return alt ? `${alt[1]}-${alt[2]}-A${alt[3]}` : nummer
}

const NUMMER_LAUF = /^[A-Za-z]{2,8}-(\d{4})-([A-Z])(\d{3})$/
/** Lauf einer Nummer des laufenden Jahres (A001 ist 1, B001 ist 1000), sonst 0 */
export function laufVonNummer(nummer: string, jahr = new Date().getFullYear()): number {
  const t = nummerMitReihe(String(nummer ?? '')).match(NUMMER_LAUF)
  return t && Number(t[1]) === jahr ? (t[2].charCodeAt(0) - 65) * 999 + Number(t[3]) : 0
}

const NUMMER_KOPF = /^([A-Za-z]{2,8})-\d{4}-[A-Z]\d{3}$/
/** Dieselbe Planart, anderer Lauf im laufenden Jahr: PKB-2026-A001 mit Lauf 4 wird PKB-2026-A004 */
export function nummerMitLauf(nummer: string, lauf: number, jahr = new Date().getFullYear()): string {
  const t = nummerMitReihe(String(nummer ?? '')).match(NUMMER_KOPF)
  return t && Number.isInteger(lauf) && lauf > 0 ? planNummer(t[1], lauf, jahr) : ''
}

/** Eigene Kennung für einen neuen Plan (siehe AblageEintrag.marke) */
export function neueMarke(): string {
  const c = typeof crypto === 'undefined' ? undefined : crypto
  if (typeof c?.randomUUID === 'function') return c.randomUUID()
  const stueck = () => Math.random().toString(36).slice(2, 10).padEnd(8, '0')
  return `${Date.now().toString(36)}-${stueck()}-${stueck()}`
}

/**
 * Der Startplan, mit dem ein Planer öffnet: kein Patient, noch nichts geändert, nie abgelegt. In einem Browser
 * ohne Planer-Daten trägt er die Startnummer (A001). Von selbst gespeichert, ersetzte er in der PlanR-Übersicht
 * den Plan der Praxis mit dieser Nummer. Er wird erst abgelegt, wenn jemand daran arbeitet. Der Betrag zählt
 * nicht: Manche Planer rechnen schon im leeren Plan Grundleistungen.
 */
export const leerOhneAblage = (d: { patient: string }, eintrag: unknown, unberuehrt: boolean): boolean =>
  !eintrag && unberuehrt && !String(d.patient ?? '').trim()

export type AblageStatus = 'entwurf' | 'freigegeben'

export interface AblageEintrag<P> {
  nummer: string
  patient: string
  betrag: number
  geaendert: string
  status: AblageStatus
  freigegebenAm?: string
  plan: P
  /** Plan fürs Praxisprogramm (pvsplan.ts), beim Speichern aus dem Rechenergebnis */
  pvs?: unknown[]
  /**
   * Stand, den der Planer vor diesem Speichern kannte (leer beim ersten Speichern eines neuen Plans). PlanR erkennt
   * daran, ob die Meldung auf dem Plan der Übersicht aufbaut oder einen fremden Plan gleicher Nummer träfe.
   */
  basis?: string
  /**
   * Eigene Kennung des Plans, vergeben beim ersten Speichern in diesem Browser. Liegt unter der Nummer in der Praxis
   * schon ein Plan mit anderer Marke (oder einer aus älteren Planern ohne Marke), nimmt PlanR die Meldung nicht an
   * und nennt die Nummer als vergeben. Pläne, die schon vor den Marken in der Ablage lagen, bleiben ohne.
   */
  marke?: string
}

/** Umzug eines Plans auf eine andere Nummer */
export interface Umzug {
  von: string
  nach: string
}

/**
 * PlanR hat Pläne nicht angenommen, weil unter ihrer Nummer in der Praxis schon ein anderer Plan liegt: Sie bekommen
 * die nächsten freien Nummern, ab dem Lauf, den PlanR nennt. Was die Ablage selbst schon belegt, wird übersprungen.
 * Inhalt, Marke und Stand bleiben.
 */
export function umnummern<P>(liste: AblageEintrag<P>[], vergeben: string[], lauf: number, jahr = new Date().getFullYear()): { liste: AblageEintrag<P>[]; paare: Umzug[] } {
  const belegt = new Set(liste.map((e) => e.nummer))
  const paare: Umzug[] = []
  let frei = lauf
  for (const von of vergeben) {
    if (paare.some((p) => p.von === von) || !belegt.has(von)) continue
    let nach = nummerMitLauf(von, frei, jahr)
    while (nach && belegt.has(nach)) nach = nummerMitLauf(von, ++frei, jahr)
    if (!nach) continue
    belegt.add(nach)
    frei++
    paare.push({ von, nach })
  }
  if (!paare.length) return { liste, paare }
  const ziel = new Map(paare.map((p) => [p.von, p.nach]))
  return { liste: liste.map((e) => { const nach = ziel.get(e.nummer); return nach ? { ...e, nummer: nach, plan: planMitNummer(e.plan, nach) } : e }), paare }
}

/** Die Nummer steht auch im Plan selbst */
const planMitNummer = <P,>(plan: P, nummer: string): P => (plan && typeof plan === 'object' ? { ...plan, nummer } : plan)

/**
 * Unter welcher Nummer wird abgelegt? Trägt der offene Plan noch eine Nummer, die PlanR eben abgelehnt hat, liegt er
 * in der Ablage schon unter der neuen. Liegt unter der alten wieder ein Plan in der Ablage, gilt sie wieder.
 */
export function zielNummer(liste: { nummer: string }[], umzuege: Map<string, string> | undefined, nummer: string): string {
  return liste.some((e) => e.nummer === nummer) ? nummer : umzuege?.get(nummer) ?? nummer
}

export interface AblageDaten<P> {
  nummer: string
  patient: string
  betrag: number
  plan: P
  pvs?: unknown[]
}

export interface Ablage<P> {
  liste: AblageEintrag<P>[]
  eintrag: (nummer: string) => AblageEintrag<P> | undefined
  speichern: (daten: AblageDaten<P>) => void
  freigeben: (daten: AblageDaten<P>) => void
  zuruecknehmen: (nummer: string) => void
  loeschen: (nummer: string) => void
  /** In der PlanR-Übersicht angeklickter Plan (`?plan=`), sobald er in der Ablage liegt */
  zuOeffnen?: AblageEintrag<P>
  geoeffnet?: () => void
  /**
   * Nächster freier Lauf der Praxis laut PlanR, sobald der Abgleich da ist. Nur wenn der Planer von selbst geöffnet
   * hat: nicht, wenn ein Plan angefragt ist oder PlanR einen neuen Plan in Auftrag gegeben hat.
   */
  freierLauf?: number
  /** Pläne, die PlanR unter ihrer Nummer nicht angenommen hat und die in der Ablage eben umgezogen sind */
  umgezogen?: Umzug[]
}

const HOECHSTENS = 200

const HUB_MODUL: Record<string, { kuerzel: string; art: 'Kasse' | 'Privat' }> = {
  'kassen-par': { kuerzel: 'PAR', art: 'Kasse' },
  'privat-par': { kuerzel: 'PA', art: 'Privat' },
  'kassen-kb': { kuerzel: 'KB', art: 'Kasse' },
  'privat-kb': { kuerzel: 'KB', art: 'Privat' },
  'kons-mkv': { kuerzel: 'MKV', art: 'Kasse' },
  'privat-kons': { kuerzel: 'KONS', art: 'Privat' },
  'privat-kv': { kuerzel: 'ZE', art: 'Privat' },
  'privat-impl': { kuerzel: 'IMPL', art: 'Privat' },
  'kassen-kfo': { kuerzel: 'KFO', art: 'Kasse' },
  'privat-kfo': { kuerzel: 'KFO', art: 'Privat' },
}
/** In dieser Sitzung in der Ablage gelöschte Pläne – die Übersicht entfernt nur, was ausdrücklich gemeldet wird */
const entfernt = new Map<string, { nummer: string; geaendert: string }[]>()
function entfernenMerken(key: string, e: { nummer: string; geaendert: string }) {
  const bisher = (entfernt.get(key) ?? []).filter((x) => x.nummer !== e.nummer)
  entfernt.set(key, [...bisher, { nummer: e.nummer, geaendert: e.geaendert }])
}

/** Modul für die PlanR-Übersicht; nur der Speicher des angemeldeten Kontos geht dorthin (sonst mischen sich Praxen). */
const modulVon = (key: string) => (MANDANT_ID !== KONTO_ID ? '' : key.replace(/@.*$/, '').replace(/\.liste\.v\d+$/, ''))
/** Marke an jeder Anfrage: die Praxis, deren Daten dieser Browser-Speicher führt */
const PM = `pm=${encodeURIComponent(MANDANT_ID)}`
/** Die Übersicht gehört einem anderen Konto als dieser Speicher: nichts übernehmen, auf dessen Speicher wechseln. */
async function fremdesKonto(r: Response): Promise<boolean> {
  if (r.status !== 409) return false
  try {
    const d = (await r.clone().json()) as { falscherMandant?: unknown; mandant?: unknown }
    if (d.falscherMandant !== true || typeof d.mandant !== 'string') return false
    kontoWechsel(d.mandant)
    return true
  } catch { return false }
}
/** PlanR-Übersicht; die Sitzung (Cookie) gilt für denselben Host, daher nicht fest 127.0.0.1 */
const hubAdresse = () => (typeof location === 'undefined' ? 'http://127.0.0.1:5189/api/plaene'
  : location.pathname.startsWith('/planer/') ? `${location.origin}/api/plaene`
  : location.hostname.endsWith('.pickadoc-tunnel.com') ? 'https://planr.pickadoc-tunnel.com/api/plaene'
    : `http://${location.hostname}:5189/api/plaene`)

/** Praxiskopf vom Server holen; beim ersten neuen Stand einmal neu laden, damit die Planer-Einstellungen ihn übernehmen. */
function praxisAbgleichen() {
  if (typeof fetch !== 'function' || typeof localStorage === 'undefined' || typeof location === 'undefined') return
  // Das PDF im unsichtbaren Rahmen wartet, bis Praxiskopf und Unterschrift da sind (abgleichStand.ts).
  abgleichMelden('praxis', 'offen')
  fetch(hubAdresse().replace(/\/plaene$/, '/praxisdaten'), { cache: 'no-store', credentials: 'include' })
    .then((r) => (r.ok ? r.json() : null))
    .then((d: { praxis?: Record<string, string>; arzt?: { name?: unknown; signatur?: unknown } } | null) => {
      const arzt = arztUebernehmen(d?.arzt).catch(() => undefined)
      const durch = () => void arzt.then(() => abgleichMelden('praxis', d ? 'fertig' : 'fehler'))
      if (!d?.praxis || !Object.keys(d.praxis).length) return durch()
      const neu = JSON.stringify(d.praxis)
      if (localStorage.getItem(ZENTRALE_PRAXIS_KEY) === neu) return durch()
      localStorage.setItem(ZENTRALE_PRAXIS_KEY, neu)
      if (sessionStorage.getItem(ZENTRALE_PRAXIS_KEY)) return durch()
      sessionStorage.setItem(ZENTRALE_PRAXIS_KEY, '1')
      // bleibt 'offen': die Seite lädt neu und gleicht dann noch einmal ab
      location.reload()
    })
    .catch(() => abgleichMelden('praxis', 'fehler'))
}
praxisAbgleichen()

/** In der PlanR-Übersicht gelöschte Pläne; ein später erneut gespeicherter Stand bleibt. */
export function ohneGeloeschte<E extends { nummer: string; geaendert: string }>(liste: E[], geloescht: { nummer: string; geaendert: string }[]): E[] {
  return liste.filter((e) => !geloescht.some((g) => g.nummer === e.nummer && (e.geaendert || '') <= g.geaendert))
}

/** In der PlanR-Übersicht importierter Plan, den die Ablage übernehmen soll */
export interface Import<P> {
  nummer: string
  patient: string
  betrag: number
  geaendert: string
  plan: P
}

/** Gelöschte entfernen, Importe übernehmen (als Entwurf, mit dem Stand des Imports). */
export function abgleichen<P>(liste: AblageEintrag<P>[], geloescht: { nummer: string; geaendert: string }[], eingang: Import<P>[]): AblageEintrag<P>[] {
  let neu = ohneGeloeschte(liste, geloescht)
  for (const e of eingang) {
    const da = neu.find((x) => x.nummer === e.nummer)
    if (da && (da.geaendert || '') >= e.geaendert) continue
    const eintrag: AblageEintrag<P> = { nummer: e.nummer, patient: e.patient, betrag: e.betrag, geaendert: e.geaendert, status: 'entwurf', plan: e.plan }
    neu = [eintrag, ...neu.filter((x) => x.nummer !== e.nummer)].slice(0, HOECHSTENS)
  }
  return neu
}

async function abgleichHolen<P>(modul: string): Promise<{ geloescht: { nummer: string; geaendert: string }[]; eingang: Import<P>[]; lauf: number }> {
  const leer = { geloescht: [], eingang: [], lauf: 0 }
  if (!HUB_MODUL[modul] || typeof fetch !== 'function') return leer
  try {
    const r = await fetch(`${hubAdresse()}?nur=abgleich&modul=${encodeURIComponent(modul)}&${PM}`, { cache: 'no-store', credentials: 'include' })
    if (!r.ok) { void fremdesKonto(r); return leer }
    const d = (await r.json()) as { geloescht?: { modul: string; nummer: string; geaendert: string }[]; eingang?: (Import<P> & { modul: string })[]; lauf?: unknown }
    merkeLauf(d.lauf)
    return {
      geloescht: (d.geloescht ?? []).filter((g) => g.modul === modul),
      eingang: (d.eingang ?? []).filter((e) => e.modul === modul && e.nummer && e.plan && typeof e.geaendert === 'string'),
      lauf: Number.isInteger(d.lauf) && (d.lauf as number) > 0 ? (d.lauf as number) : 0,
    }
  } catch {
    return leer
  }
}

/** `?plan=<nummer>` aus der PlanR-Übersicht */
const angefragt = typeof location === 'undefined' ? '' : (new URLSearchParams(location.search).get('plan') ?? '').trim().slice(0, 80)
// Das PDF im unsichtbaren Rahmen wartet, bis der angefragte Plan aus der Übersicht offen ist: Ein Browser ohne
// Planer-Daten zeigt bis dahin den leeren Startplan, und der kann dieselbe Nummer tragen (A001).
if (angefragt) abgleichMelden('plan', 'offen')

/** Gespeicherter Stand eines Plans aus der PlanR-Übersicht (gemeldet aus einem anderen Browser) */
async function inhaltHolen<P>(modul: string, nummer: string): Promise<AblageEintrag<P> | null> {
  if (!HUB_MODUL[modul] || !nummer || typeof fetch !== 'function') return null
  try {
    const q = new URLSearchParams({ nur: 'inhalt', modul, nummer })
    const r = await fetch(`${hubAdresse()}?${q}&${PM}`, { cache: 'no-store', credentials: 'include' })
    if (!r.ok) return null
    const d = (await r.json()) as Partial<AblageEintrag<P>>
    if (!d.plan || typeof d.geaendert !== 'string') return null
    return {
      nummer, patient: String(d.patient ?? ''), betrag: Number(d.betrag) || 0, geaendert: d.geaendert,
      status: d.status === 'freigegeben' ? 'freigegeben' : 'entwurf', plan: d.plan,
      ...(typeof d.marke === 'string' && d.marke ? { marke: d.marke } : {}),
    }
  } catch {
    return null
  }
}

/** Der Stand aus der Übersicht ersetzt den des Browsers nur, wenn er neuer ist. */
export function angefragtUebernehmen<P>(liste: AblageEintrag<P>[], e: AblageEintrag<P> | null): AblageEintrag<P>[] {
  if (!e) return liste
  const da = liste.find((x) => x.nummer === e.nummer)
  if (da && (da.geaendert || '') >= e.geaendert) return liste
  return [e, ...liste.filter((x) => x.nummer !== e.nummer)].slice(0, HOECHSTENS)
}

function anfrageErledigt() {
  // Im unsichtbaren Rahmen fürs PDF bleibt `?plan=` stehen: Lädt ein Abgleich die Seite neu, öffnet sie denselben Plan wieder.
  // In der Clara-App (Handy-Schlüssel) ebenso: Übernimmt der Planer die Einstellungen der Praxis, lädt er neu.
  if (PDF_RAHMEN || HANDY_SCHLUESSEL) return
  const u = new URL(location.href)
  u.searchParams.delete('plan')
  history.replaceState(history.state, '', u.toString())
}

/** Zahnärztin/Zahnarzt aus dem Plan oder aus den Praxis-Einstellungen desselben Mandanten. */
function behandlerVon(key: string, plan: unknown): string {
  const aus = (x: unknown) => (typeof x === 'string' ? x.trim().slice(0, 80) : '')
  if (plan && typeof plan === 'object') {
    const p = plan as { praxis?: { zahnarzt?: unknown }; einstellungen?: { praxis?: { zahnarzt?: unknown } }; behandler?: unknown }
    const name = aus(p.praxis?.zahnarzt) || aus(p.einstellungen?.praxis?.zahnarzt) || aus(p.behandler)
    if (name) return name
  }
  if (typeof localStorage === 'undefined') return ''
  try {
    const roh = JSON.parse(localStorage.getItem(key.replace(/\.liste\.v\d+/, '.einstellungen.v1')) ?? 'null') as { praxis?: { zahnarzt?: unknown } } | null
    return aus(roh?.praxis?.zahnarzt)
  } catch {
    return ''
  }
}

/** Einstellungen des Planers in diesem Browser: Speicherort und Inhalt */
function einstHier(key: string): { key: string; roh: string } | null {
  if (typeof localStorage === 'undefined') return null
  for (const v of ['v3', 'v2', 'v1']) {
    try {
      const k = key.replace(/\.liste\.v\d+/, `.einstellungen.${v}`)
      const roh = localStorage.getItem(k)
      if (!roh || roh.length > 200_000) continue
      const e = JSON.parse(roh) as unknown
      if (e && typeof e === 'object' && !Array.isArray(e)) return { key: k, roh }
    } catch { /* nächste Fassung */ }
  }
  return null
}

/**
 * Einstellungen (Preise, Faktoren, Eigenlabor) mit dem Stand der Praxis abgleichen: Sie gelten an jedem
 * Arbeitsplatz, und Clara rechnet mit denselben Werten wie der Planer.
 */
function einstAbgleichen(key: string, sofort = false) {
  const basis = modulVon(key)
  if (!HUB_MODUL[basis]) return
  zentralAbgleich(basis, hubAdresse().replace(/\/plaene$/, '/planer-einstellungen'), () => einstHier(key), sofort, MANDANT_ID)
}

/** Rückmeldung an die Knöpfe: Ist der Stand bei PlanR angekommen? Ohne Übersicht zählt die Ablage im Browser. */
export const ABLAGE_GEMELDET = 'planr-ablage-gemeldet'
function gemeldet(ok: boolean) {
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(ABLAGE_GEMELDET, { detail: { ok } }))
}

/**
 * Ablage an die PlanR-Übersicht melden (Kopf für die Liste, Inhalt für den Export). Die Übersicht führt
 * die Meldungen aller Browser zusammen; was hier fehlt, bleibt dort stehen, bis es gelöscht gemeldet wird.
 */
function hubMelden(key: string, liste: AblageEintrag<unknown>[], beiVergeben?: (nummern: string[], lauf: number) => boolean) {
  const basis = modulVon(key)
  const meta = HUB_MODUL[basis]
  if (!meta || typeof fetch !== 'function') return gemeldet(true)
  const weg = entfernt.get(key) ?? []
  if (!liste.length && !weg.length) return
  const hub = `${hubAdresse()}?${PM}`
  const plaene = liste.map((e) => ({
    modul: basis, kuerzel: meta.kuerzel, art: meta.art,
    nummer: e.nummer, patient: e.patient, betrag: e.betrag, status: e.status, geaendert: e.geaendert,
    behandler: behandlerVon(key, e.plan), plan: e.plan, ...(e.pvs ? { pvs: e.pvs } : {}),
    ...(typeof e.basis === 'string' ? { basis: e.basis } : {}),
    ...(e.marke ? { marke: e.marke } : {}),
  }))
  const body = JSON.stringify({ modul: basis, plaene, entfernt: weg })
  const init: RequestInit = { method: 'PUT', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body }
  if (body.length < 60_000) init.keepalive = true
  fetch(hub, init).then(async (r) => {
    const d = r.ok ? ((await r.clone().json().catch(() => null)) as { lauf?: unknown; vergeben?: unknown } | null) : null
    // PlanR nennt mit jeder Meldung den nächsten freien Lauf der Praxis: Der nächste neue Plan beginnt dort.
    merkeLauf(d?.lauf)
    void fremdesKonto(r)
    // Unter diesen Nummern liegt in der Praxis schon ein anderer Plan: PlanR hat nichts ersetzt. Die Pläne ziehen
    // auf freie Nummern um und werden neu gemeldet; erst dann heißt es „gespeichert“.
    const vergeben = Array.isArray(d?.vergeben) ? d.vergeben.filter((n): n is string => typeof n === 'string') : []
    const umgezogen = vergeben.length > 0 && typeof d?.lauf === 'number' && !!beiVergeben?.(vergeben, d.lauf)
    if (!umgezogen) gemeldet(r.ok)
    if (!r.ok || typeof window === 'undefined' || window.parent === window) return
    const angenommen = plaene.filter((e) => !vergeben.includes(e.nummer))
    if (!angenommen.length) return
    window.parent.postMessage({
      type: 'planr-gespeichert',
      plaene: angenommen.map((e) => ({ modul: basis, nummer: e.nummer, betrag: e.betrag })),
    }, '*')
  }).catch(() => gemeldet(false))
}

function lesen<P>(key: string): AblageEintrag<P>[] {
  try {
    const roh = localStorage.getItem(key)
    const liste = roh ? JSON.parse(roh) : []
    return Array.isArray(liste) ? liste.map((e) => {
      const eintrag = { status: 'entwurf' as const, geaendert: e.datum ?? '', ...e }
      const nummer = nummerMitReihe(String(eintrag.nummer ?? ''))
      const plan = eintrag.plan && typeof eintrag.plan === 'object'
        ? { ...eintrag.plan, nummer: nummerMitReihe(String((eintrag.plan as { nummer?: string }).nummer || nummer)) }
        : eintrag.plan
      return { ...eintrag, nummer, plan }
    }) : []
  } catch {
    return []
  }
}

/** Was beim Speichern bzw. Freigeben eines Plans mitgehen muss (z. B. der geänderte Befund ins Praxisprogramm) */
const beimAblegen = new Set<() => void>()
export function beimAblegenAbo(f: () => void): () => void {
  beimAblegen.add(f)
  return () => { beimAblegen.delete(f) }
}

/** In dieser Sitzung umgezogene Nummern je Ablage (alt nach neu), solange der offene Plan die alte noch trägt */
const umzuege = new Map<string, Map<string, string>>()

export function useAblage<P>(key: string): Ablage<P> {
  const [liste, setListe] = useState<AblageEintrag<P>[]>(() => lesen<P>(key))
  const listeRef = useRef(liste)
  listeRef.current = liste
  const [umgezogen, setUmgezogen] = useState<Umzug[]>([])
  const beiVergeben = useCallback((nummern: string[], lauf: number) => {
    const { liste: neu, paare } = umnummern(listeRef.current, nummern, lauf)
    if (!paare.length) return false
    const merk = umzuege.get(key) ?? new Map<string, string>()
    for (const p of paare) merk.set(p.von, p.nach)
    umzuege.set(key, merk)
    listeRef.current = neu
    try { localStorage.setItem(key, JSON.stringify(neu)) } catch { /* Der Browser lässt gerade nichts mehr ablegen. */ }
    setListe(neu)
    setUmgezogen(paare)
    return true
  }, [key])
  const [anfrage, setAnfrage] = useState<{ nummer: string; bereit: boolean } | null>(
    () => (angefragt && HUB_MODUL[modulVon(key)] ? { nummer: angefragt, bereit: false } : null))
  const [freierLauf, setFreierLauf] = useState(0)
  useEffect(() => {
    localStorage.setItem(key, JSON.stringify(liste))
    hubMelden(key, liste, beiVergeben)
  }, [key, liste, beiVergeben])
  useEffect(() => {
    einstAbgleichen(key, true)
    const uhr = setInterval(() => einstAbgleichen(key), 4000)
    const zurueck = () => { if (!document.hidden) einstAbgleichen(key, true) }
    document.addEventListener('visibilitychange', zurueck)
    return () => { clearInterval(uhr); document.removeEventListener('visibilitychange', zurueck) }
  }, [key])
  useEffect(() => {
    let vorbei = false
    const modul = modulVon(key)
    const nummer = anfrage && !anfrage.bereit ? anfrage.nummer : ''
    void Promise.all([abgleichHolen<P>(modul), nummer ? inhaltHolen<P>(modul, nummer) : null]).then(([{ geloescht, eingang, lauf }, gewuenscht]) => {
      if (vorbei) return
      if (lauf && !nummer && !mitNeuAuftrag()) setFreierLauf(lauf)
      if (geloescht.length || eingang.length || gewuenscht) {
        setListe((alt) => {
          const neu = angefragtUebernehmen(abgleichen(alt, geloescht, eingang), gewuenscht)
          return neu.length === alt.length && neu.every((e, i) => e === alt[i]) ? alt : neu
        })
      }
      if (nummer) setAnfrage({ nummer, bereit: true })
    })
    return () => { vorbei = true }
  }, [key])

  const ablegen = useCallback((roh: AblageDaten<P>, status?: AblageStatus) => {
    beimAblegen.forEach((f) => f())
    const alt = listeRef.current
    const nummer = zielNummer(alt, umzuege.get(key), roh.nummer)
    const d = nummer === roh.nummer ? roh : { ...roh, nummer, plan: planMitNummer(roh.plan, nummer) }
    const vorher = alt.find((e) => e.nummer === d.nummer)
    const neuStatus = status ?? vorher?.status ?? 'entwurf'
    const eintrag: AblageEintrag<P> = {
      ...d,
      geaendert: new Date().toISOString(),
      status: neuStatus,
      freigegebenAm: neuStatus === 'freigegeben' ? (status ? new Date().toISOString() : vorher?.freigegebenAm) : undefined,
      basis: vorher?.geaendert ?? '',
      // Nur ein Plan, der in diesem Browser neu ist, bekommt eine Marke; ein vorhandener behält, was er hat.
      marke: vorher ? vorher.marke : neueMarke(),
    }
    const neu = [eintrag, ...alt.filter((e) => e.nummer !== d.nummer)].slice(0, HOECHSTENS)
    listeRef.current = neu
    try { localStorage.setItem(key, JSON.stringify(neu)) } catch { /* Der Browser lässt gerade nichts mehr ablegen. */ }
    // Nur der eben abgelegte Plan: klein genug, um auch beim Verlassen des Planers (keepalive) noch anzukommen.
    // Die ganze Liste folgt mit dem Zeichnen; wird der Planer vorher geschlossen, bricht der Browser sie ab.
    hubMelden(key, [eintrag], beiVergeben)
    setListe(neu)
  }, [key, beiVergeben])

  const eintrag = useCallback((nummer: string) => liste.find((e) => e.nummer === nummer), [liste])
  const speichern = useCallback((d: AblageDaten<P>) => ablegen(d), [ablegen])
  const freigeben = useCallback((d: AblageDaten<P>) => ablegen(d, 'freigegeben'), [ablegen])
  const zuruecknehmen = useCallback((nummer: string) => {
    setListe((alt) => alt.map((e) => (e.nummer === nummer ? { ...e, status: 'entwurf', freigegebenAm: undefined, geaendert: new Date().toISOString(), basis: e.geaendert } : e)))
  }, [])
  const loeschen = useCallback((nummer: string) => setListe((alt) => {
    const weg = alt.find((e) => e.nummer === nummer)
    if (weg) entfernenMerken(key, weg)
    return alt.filter((e) => e.nummer !== nummer)
  }), [key])

  const zuOeffnen = anfrage?.bereit ? liste.find((e) => e.nummer === anfrage.nummer) : undefined
  const geoeffnet = useCallback(() => {
    setAnfrage(null)
    anfrageErledigt()
    abgleichMelden('plan', 'fertig')
  }, [])
  useEffect(() => {
    if (anfrage?.bereit && !liste.some((e) => e.nummer === anfrage.nummer)) {
      geoeffnet()
      // Den angefragten Plan gibt es in der Übersicht nicht (oder sie war nicht erreichbar).
      abgleichMelden('plan', 'fehler')
    }
  }, [anfrage, liste, geoeffnet])

  return { liste, eintrag, speichern, freigeben, zuruecknehmen, loeschen, zuOeffnen, geoeffnet, freierLauf: freierLauf || undefined, umgezogen: umgezogen.length ? umgezogen : undefined }
}

/** Unterscheidet sich der offene Plan vom abgelegten Stand? */
export function ungespeichert<P>(plan: P, eintrag: AblageEintrag<P> | undefined): boolean {
  return !eintrag || JSON.stringify(eintrag.plan) !== JSON.stringify(plan)
}

export const datumZeit = (iso?: string) =>
  iso ? new Date(iso).toLocaleString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—'
