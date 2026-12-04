/**
 * Eine Leitung vom Planfenster zur KI-Zeile. Der Plan antwortet, die Zeile schreibt nicht selbst.
 * Der zuletzt angemeldete Dienst gewinnt; ohne Anmeldung gilt die Regel-Antwort ohne Schreiben.
 */
import { arbeitVerstehen, type ArbeitErgebnis, type ArbeitStand } from './arbeitDialog'
import { hinweiseMitPruef, pruefLaeuft, type KiSchritt, type PlanKiDienst } from './planKi'

export const ARBEIT = 'planr-arbeit'

export type ArbeitAntwort = { art: 'fremd' | 'antwort' | 'vorschlag' | 'erledigt' | 'hinweis'; text: string; vorschlag?: string }

export type Anfrage =
  | { aktion: 'vorschlag'; text: string }
  | { aktion: 'anwenden'; id: string }
  | { aktion: 'verwerfen'; id: string }

type Dienst = (anfrage: Anfrage) => ArbeitAntwort

const LEER: ArbeitStand = {
  implantZaehne: [], systemName: '', goz9050: [], gesperrt9050: [], kannSystem: false, kann9050: false,
}

const PLANNAME: Record<string, string> = {
  hkp: 'diesem HKP',
  'privat-hkp': 'diesem privaten Zahnersatz',
  implantologie: 'dieser Implantatplanung',
  mkv: 'dieser Mehrkostenvereinbarung',
  kons: 'diesem Kostenvoranschlag Kons',
  par: 'dieser PAR-Strecke',
  'privat-par': 'dieser privaten PAR',
  kb: 'diesem Kieferbruchplan',
  'privat-kb': 'diesem privaten Kieferbruchplan',
  kfo: 'diesem KFO-Plan',
  'privat-kfo': 'diesem privaten KFO-Plan',
}

function planName(): string {
  const m = typeof location === 'undefined' ? '' : location.pathname.match(/\/planer\/([^/]+)/)?.[1] ?? ''
  return PLANNAME[m] ?? 'diesem Plan'
}

const gemerkt = new Map<string, { text: string }>()

const standardDienst: Dienst = (anfrage) => {
  if (anfrage.aktion === 'verwerfen') {
    gemerkt.delete(anfrage.id)
    return { art: 'hinweis', text: 'Alles klar, ich lasse den Plan so.' }
  }
  if (anfrage.aktion === 'anwenden') {
    const offen = gemerkt.get(anfrage.id)
    gemerkt.delete(anfrage.id)
    if (!offen) return { art: 'hinweis', text: 'Ich habe keine offene Anpassung mehr. Bitte sagen Sie sie noch einmal.' }
    return { art: 'hinweis', text: 'Das kann ich an diesem Plan nicht schreiben. Ich habe nichts geändert.' }
  }
  const stand: ArbeitStand = {
    ...LEER,
    leistungen: `An ${planName()} beantworte ich die Regel zu GOZ 9050. Andere Funktionen schreibe ich von hier noch nicht, und nichts ohne Ihre Bestätigung.`,
  }
  const r = arbeitVerstehen(anfrage.text, stand)
  return merken(r)
}

function merken(r: ArbeitErgebnis): ArbeitAntwort {
  if (r.art === 'fremd') return { art: 'fremd', text: '' }
  if (r.art === 'antwort') return r
  const id = `v${Math.random().toString(36).slice(2, 10)}`
  gemerkt.set(id, { text: r.text })
  return { art: 'vorschlag', text: r.text, vorschlag: id }
}

let custom: Dienst | null = null
let ki: PlanKiDienst | null = null
let lauscht = false

export type PlanPunkt = { id: string; text: string }

type Leiste = { punkte: PlanPunkt[]; aktiv: string; versand: boolean; wahl: (id: string) => void }
let leiste: Leiste | null = null

/** Die Punkte der Planseite stehen in der PlanR-Kopfzeile. `versand` schaltet das Mail-Icon. */
export function planrLeiste(punkte: PlanPunkt[], aktiv: string, wahl: (id: string) => void, versand = false): () => void {
  leiste = { punkte, aktiv, versand, wahl }
  if (typeof window !== 'undefined' && window.parent !== window) {
    window.parent.postMessage({ type: 'planr-leiste', punkte, aktiv, versand, speichern: true }, '*')
  }
  return () => { if (leiste?.wahl === wahl) leiste = null }
}

function empfangen(ev: MessageEvent) {
  // PlanR-Rahmen: Quelle ist das Elternfenster. Einzelner Planer: die KI-Zeile spricht mit sich selbst.
  const von = ev.source as Window | null
  if (von !== window.parent && von !== window) return
  const d = ev.data as { type?: string; id?: string; aktion?: string; text?: string; vorschlag?: string; schritte?: unknown } | null
  if (!d) return
  if (d.type === 'planr-reiter' && leiste && typeof d.id === 'string') {
    leiste.wahl(d.id)
    return
  }
  if (d.type === 'planr-speichern' || d.type === 'planr-freigeben') {
    window.dispatchEvent(new Event(d.type))
    return
  }
  if (d.type === 'planr-versand' || d.type === 'planr-pdf') {
    window.dispatchEvent(new Event(d.type))
    return
  }
  if (d.type !== ARBEIT || typeof d.id !== 'string') return
  const ziel = von || window.parent
  if (d.aktion === 'lesen' || d.aktion === 'aendern') {
    const zurueck = (mehr: Record<string, unknown>) => ziel.postMessage({ type: ARBEIT, id: d.id, text: '', vorschlag: '', ...mehr }, ev.origin || '*')
    if (!ki) return zurueck({ art: 'fremd' })
    try {
      if (d.aktion === 'lesen') {
        const blick = ki.lesen()
        return zurueck({ art: 'blick', blick: { ...blick, hinweise: hinweiseMitPruef(blick.hinweise), pruefLaeuft: pruefLaeuft() } })
      }
      return zurueck({ art: 'geaendert', ergebnis: ki.aendern(Array.isArray(d.schritte) ? d.schritte as KiSchritt[] : []) })
    } catch {
      return zurueck({ art: 'fremd' })
    }
  }
  const anfrage: Anfrage | null = d.aktion === 'vorschlag' && typeof d.text === 'string'
    ? { aktion: 'vorschlag', text: d.text }
    : (d.aktion === 'anwenden' || d.aktion === 'verwerfen')
      ? { aktion: d.aktion, id: typeof d.vorschlag === 'string' ? d.vorschlag : '' }
      : null
  if (!anfrage) return
  const antwort = (custom ?? standardDienst)(anfrage)
  ziel.postMessage({ type: ARBEIT, id: d.id, art: antwort.art, text: antwort.text, vorschlag: antwort.vorschlag ?? '' }, ev.origin || '*')
}

function sicher() {
  if (lauscht || typeof window === 'undefined') return
  window.addEventListener('message', empfangen)
  if (window.parent !== window) {
    document.documentElement.classList.add('planr-eingebettet')
    if (!document.getElementById('planr-eingebettet')) {
      const stil = document.createElement('style')
      stil.id = 'planr-eingebettet'
      stil.textContent = [
        'html.planr-eingebettet .reiter,',
        'html.planr-eingebettet nav.reiter,',
        'html.planr-eingebettet .kopfleiste > nav,',
        'html.planr-eingebettet header.kopf > nav,',
        'html.planr-eingebettet .drucken,',
        'html.planr-eingebettet header .aktionen,',
        'html.planr-eingebettet .register-leiste .aktionen { display: none !important; }',
        'html.planr-eingebettet header.kopfleiste > .marke,',
        'html.planr-eingebettet header.kopf > div:first-child { display: none !important; }',
        'html.planr-eingebettet header.kopfleiste:not(:has(.kopf-summe)):not(:has(.kopf-rechts)) { display: none !important; }',
        'html.planr-eingebettet header.kopfleiste:has(.kopf-summe), html.planr-eingebettet header.kopf:has(.kopf-summe) { display: flex !important; align-items: center !important; justify-content: flex-start !important; background: #fff !important; color: #1f2a30 !important; border: 0 !important; border-bottom: 1px solid #e6e8eb !important; padding: 8px 20px !important; min-height: 0 !important; box-shadow: 0 6px 18px rgba(20, 20, 40, .10) !important; }',
        'html.planr-eingebettet header.kopfleiste:has(.kopf-summe) > :not(.kopf-summe), html.planr-eingebettet header.kopf:has(.kopf-summe) > :not(.kopf-rechts), html.planr-eingebettet header.kopf .kopf-rechts > :not(.kopf-summe) { display: none !important; }',
        'html.planr-eingebettet header.kopf .kopf-rechts { margin: 0 !important; display: flex !important; background: transparent !important; }',
        'html.planr-eingebettet .kopf-summe { margin: 0 !important; display: flex !important; flex-direction: column !important; align-items: flex-start !important; line-height: 1.15 !important; background: transparent !important; border-radius: 0 !important; padding: 0 !important; color: #1f2a30 !important; font-variant-numeric: tabular-nums; }',
        'html.planr-eingebettet .kopf-summe span { font-size: 11px !important; letter-spacing: .06em; text-transform: uppercase; color: #6b767d !important; font-weight: 500 !important; }',
        'html.planr-eingebettet .kopf-summe b, html.planr-eingebettet header.kopf .kopf-summe { font-size: 34px !important; font-weight: 800 !important; letter-spacing: -.01em; color: #1f2a30 !important; }',
        '@media (max-width: 840px) {',
        'html.planr-eingebettet, html.planr-eingebettet body { max-width: 100%; }',
        'html.planr-eingebettet .arbeitsflaeche { display: block !important; }',
        'html.planr-eingebettet main, html.planr-eingebettet .hauptspalte, html.planr-eingebettet .hkp-arbeitsbereich { max-width: 100% !important; min-width: 0 !important; padding-left: 12px !important; padding-right: 12px !important; }',
        'html.planr-eingebettet .zwei, html.planr-eingebettet .drei, html.planr-eingebettet .zwei-spalten, html.planr-eingebettet .formular-kopf, html.planr-eingebettet .es-kern { grid-template-columns: 1fr !important; }',
        'html.planr-eingebettet .kostenleiste { position: static !important; max-height: none !important; }',
        '}',
      ].join('')
      document.head.append(stil)
    }
    let pause = 0
    const blick = () => {
      if (pause) return
      pause = window.setTimeout(() => { pause = 0 }, 180)
      window.parent.postMessage({ type: 'planr-blick' }, '*')
    }
    document.addEventListener('pointerdown', blick, true)
    document.addEventListener('scroll', blick, true)
  }
  lauscht = true
}

/** Standard für jeden Plan. Ein eigener Dienst der Seite ersetzt ihn. */
export function arbeitStandard(): () => void {
  sicher()
  return () => {}
}

/** Eigener Dienst dieses Planers. Beim Abbau gilt wieder die Standard-Antwort. */
export function arbeitHoeren(dienst: Dienst): () => void {
  sicher()
  custom = dienst
  return () => { if (custom === dienst) custom = null }
}

/** Der Plan gibt der KI-Zeile seinen Stand zu lesen und nimmt Schritte zum ?ndern an. */
export function planKiHoeren(dienst: PlanKiDienst): () => void {
  sicher()
  ki = dienst
  return () => { if (ki === dienst) ki = null }
}
