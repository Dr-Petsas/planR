import { ortStarten, ortVergessen } from './ort'
import './style.css'
import './thema'
import { ampelStand, ausDswin, betraegeUebernehmen, entwurfStatus, ersetzbar, faelleZusammen, freigabeText, genehmigungText, hkpOffenKarten, kassenAusschnitt, KASSE_ZEILEN_SCHRITT, loeschbar, nummerMitReihe, planDateiLesen, planFiltern, planSortieren, istPlanZeile, spaltenFilterAlsText, spaltenFilterAn, spaltenFilterAusText, spaltenFilterLesen, spaltenFiltern, spaltenFilterWorte, tagVon, uebersichtPruefen, uebersichtZaehlen, type Ampel, type PatientKennung, type PlanDatei, type PlanKarte, type PlanSpalte, type Spalte, type SpaltenFilter } from './plaene'
import { BEREICHE, adresse, modulVonPlaner, planerZuModul } from './planer'
import { LEER, PVS_LISTE, pvsVon, type Einstellungen } from './einstellungen'
import { PVS_BEFUND, PVS_CONNECTOR, PVS_PLANER, PVS_SUCHE, bridgeFolgtEinstellung, planInsPvsMoeglich } from './pvs'
import { patientensucheOeffnen, type PlanTreffer, type Stammdaten } from './patientensuche'
import { befundZeigen } from './befund'
import { apiJson } from './api'
import { nummerAusSuche } from '../pvsPatient'
import { verbundBlock, verbundLaden, verbundVerdrahten } from './verbund'
import { logo } from './logo'
import { aboText, fotoZuschneiden, kontoMenu, persoenlichKarte } from './konto'
import { abmelden, anmeldePopup, anmeldePopupEntfernen, anmeldungUebersprungen, ausPickadoc, rahmenSitzungVergessen, benutzerBlock, benutzerLaden, benutzerZuordnen, ichLaden, sitzungBewachen, sitzungHinweis, sitzungHinweisLoeschen, type BenutzerZeile, type Ich, type PraxisZeile } from './anmeldung'
import { planArbeit, planGespraechVergessen, planKiZug, planNameGesucht } from './arbeitClient'
import { zuordnungOeffnen } from './zuordnungSeite'
import { kastenSatz, OK, schemaVon, UK, type Kasten, type KastenGruppe } from './kasten'
import { claraDa, dauerStufen, dauerText, geschlecht, kalenderErlaubt, motivFuerPlan, motivPasst, slotBadge, terminKurz, uhrZeiger, type TerminGrund, type TerminMotiv } from './termin'
import { trainingOeffnen } from './training'
import { schritteOeffnen } from './schritteSeite'
import { merkAus, sicherungFaellig, sicherungOrt } from './sicherung'
import { PAKETE, PRO_PLAN } from './paket'

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)
const STATUS: Record<string, string> = {
  entwurf: 'Entwurf',
  freigegeben: 'freigegeben',
  wartet_auf_freigabe: 'wartet auf Freigabe',
  eingereicht: 'eingereicht',
  genehmigt: 'genehmigt',
  abgelehnt: 'abgelehnt',
  abgerechnet: 'abgerechnet',
  befund: 'Befund · noch nichts geplant',
  in_planung: 'in Planung',
}
const euro = (n: number) => n.toLocaleString('de-DE', { style: 'currency', currency: 'EUR' })
const zeit = (iso: string) => new Date(iso).toLocaleString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
const MONATE = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember']
const WOCHEN = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So']

let plaene: PlanKarte[] = []
let name = ''
let tag = ''
/** Bei der Kasse: DS-Win mit Antrags- oder Zuschussdatum, DENSoffice nur mit Bewilligungsdatum. Abrechnung leer. */
let planSicht = ''
/** Filter nach Freigabe, Übertragung, Genehmigung und Art. Ihn setzt die KI-Zeile, entfernen kann man ihn in der Leiste über der Liste. */
let spaltenFilter: SpaltenFilter = {}
let sortSpalte: PlanSpalte | '' = ''
let sortRichtung: 'auf' | 'ab' = 'auf'
let offenKarten: PlanKarte[] = []
/** So viele Zeilen von „Bei der Kasse“ sind gezeichnet. Geladen sind immer alle; gezeichnet wird in Portionen, damit die Seite schnell bleibt. */
let offenGrenze = KASSE_ZEILEN_SCHRITT
/** Das Praxisprogramm hat mehr Pläne, als in einer Antwort ankamen: Die ältesten fehlen. */
let offenGekuerzt = false
let offenFehler = ''
let offenLaeuft = false
let offenLauf = 0
let auswahl = false
/** Patient, für den die Planauswahl gerade einen neuen Plan anlegt – ohne Patienten gibt es keinen Plan */
let neuFuer: Stammdaten | null = null
let einstellungAuf = false
let persoenlichAuf = false
/** Popup: Testabo ist voll, reguläres Abo abschließen */
let aboAuf = false
let aboSendet = false
let aboFehler = ''
let aboGezeigt = false
const aboFeld: Record<string, string | boolean> = {}
/** Cache-Bruch fürs Profilfoto nach Hochladen oder Entfernen */
let fotoStand = 0
let einstellungen: Einstellungen = LEER
/** Praxisprogramm steht fest (Bridge eingerichtet, kein Entwicklerkonto): Anzeige statt Auswahl */
let pvsFest = false
/** Entwicklerkonto: alle Praxisprogramme bleiben wählbar, auch ohne Praxis-Admin. */
let pvsWahl = false
/** Bearbeitungsstand im offenen Dialog */
let entwurf: Einstellungen = LEER
/** PlanR-Bridge auf dem Praxisserver (null = für diesen Mandanten keine eingerichtet) */
let agent: { verbunden: boolean; pvs?: string; version?: string; lokal?: boolean } | null = null
interface KatalogInfo {
  pvs: string; stand: string; listeName: string; belListeName: string
  wahl: { liste: number; spalte: number; faktoren: boolean; belListe?: number; belSpalte?: number }
  listen: { nr: number; name: string; mitPreis: number[]; art?: 'BEL' | 'BEB' }[]
  vorschlag: { liste: number; spalte: number } | null
  vorschlagKasse: { liste: number; spalte: number } | null
  aenderungen: Record<string, { neu: number; geaendert: number; entfallen: number }> | null
  anzahl: { bel: number; eigenlabor: number; material: number; goz: number; kuerzel: number; faktoren: number; komplexe: number }
}
/** Aus dem PVS übernommene Preise & Positionen (null = noch nie abgeglichen) */
let katalog: KatalogInfo | null = null
let katalogLaeuft = false
let ich: Ich
let assistentin = 'Clara'
let planBlick: { url: string; titel: string; nummer: string; modul: string } | null = null
let importStandTimer = 0
let planPunkte: { id: string; text: string }[] = []
let planAktiv = ''
let planVersand = false
let planSpeichern = false
let planBezeichnung = ''
let claraLaeuft = false
/** Nach einem gespeicherten Plan den offenen Planer neu laden, damit die Änderung sichtbar ist. */
let planFrischen = false
/** Benutzer und Praxen für den Praxis-Admin (null = nicht geladen / kein Admin) */
let benutzer: { praxen: PraxisZeile[]; benutzer: BenutzerZeile[] } | null = null
const heute = new Date()
let jahr = heute.getFullYear()
let monat = heute.getMonth()
/** Kalender auf dem Handy zugeklappt, bis er gebraucht wird. */
let datumAuf = false

function ausUrl() {
  const q = new URLSearchParams(location.search)
  name = q.get('name') || ''
  tag = q.get('tag') || ''
  const sicht = q.get('sicht') || ''
  planSicht = sicht === 'offen' || ['genehmigt', 'nicht-genehmigt', 'abgerechnet', 'nicht-abgerechnet'].includes(sicht) ? 'offen' : ''
  spaltenFilter = spaltenFilterAusText(q.get('spalten') || '')
  auswahl = q.get('neu') === '1' && !!neuFuer
  const warAuf = einstellungAuf
  einstellungAuf = q.get('einstellungen') === '1' && !auswahl
  if (einstellungAuf && !warAuf) entwurf = einstellungen
  if (/^\d{4}-\d{2}-\d{2}$/.test(tag)) {
    jahr = Number(tag.slice(0, 4))
    monat = Number(tag.slice(5, 7)) - 1
  }
}

/** Eigene Schritte, damit Zurück nicht aus PlanR herausführt und Vor nur bis zum letzten Plan geht. */
let verlaufJetzt = 0
let verlaufMax = 0

/** Filter ersetzen den aktuellen Eintrag. Die Planauswahl kommt als eigener Schritt dazu, damit Zurück sie schließt. */
function urlSetzen(art: 'push' | 'replace') {
  const u = new URL(location.href)
  if (name) u.searchParams.set('name', name)
  else u.searchParams.delete('name')
  if (tag) u.searchParams.set('tag', tag)
  else u.searchParams.delete('tag')
  u.searchParams.delete('plan')
  u.searchParams.delete('behandler')
  if (planSicht) u.searchParams.set('sicht', planSicht)
  else u.searchParams.delete('sicht')
  const spalten = spaltenFilterAlsText(spaltenFilter)
  if (spalten) u.searchParams.set('spalten', spalten)
  else u.searchParams.delete('spalten')
  if (auswahl) u.searchParams.set('neu', '1')
  else u.searchParams.delete('neu')
  if (einstellungAuf) u.searchParams.set('einstellungen', '1')
  else u.searchParams.delete('einstellungen')
  const offen = planBlick?.modul && planBlick.nummer ? `${planBlick.modul}~${planBlick.nummer}` : ''
  if (offen) u.searchParams.set('offen', offen)
  else u.searchParams.delete('offen')
  const next = u.pathname + u.search + u.hash
  if (next === location.pathname + location.search + location.hash) return
  if (art === 'push') {
    verlaufJetzt += 1
    verlaufMax = verlaufJetzt
  }
  const state = { planr: 1, neu: auswahl || einstellungAuf ? 1 : 0, n: verlaufJetzt }
  if (art === 'push') history.pushState(state, '', next)
  else history.replaceState(state, '', next)
}

function planNav(richtung: 'zurueck' | 'vor') {
  if (richtung === 'zurueck') {
    if (verlaufJetzt <= 0) return
    verlaufJetzt -= 1
    history.back()
    return
  }
  if (verlaufJetzt >= verlaufMax) return
  verlaufJetzt += 1
  history.forward()
}

/** Zurück und Vor lesen den offenen Plan aus der Adresse. Der Planer selbst legt keinen Verlaufseintrag an. */
function planAusAdresse(neuBehalten = false) {
  const offen = new URLSearchParams(location.search).get('offen') || ''
  // Ein neuer Plan hat noch keine Nummer und steht deshalb nicht in der Adresse. Neuladen der Liste schließt ihn nicht.
  if (!offen && neuBehalten && planBlick && !planBlick.nummer) return
  if (!offen) { planBlick = null; planLeisteLeeren(); planGespraechVergessen(); return }
  const trenn = offen.indexOf('~')
  const modul = trenn > 0 ? offen.slice(0, trenn) : ''
  const nummer = trenn > 0 ? offen.slice(trenn + 1) : ''
  if (planBlick && planBlick.modul === modul && planBlick.nummer === nummer && planBlick.url) return
  const p = plaene.find((x) => x.modul === modul && x.nummer === nummer)
  if (!p) {
    if (plaene.length) { planBlick = null; planGespraechVergessen() }
    return
  }
  const url = planUrl(p)
  if (!url) { planBlick = null; planGespraechVergessen(); return }
  const key = `${modul}~${nummer}`
  const alt = planBlick ? `${planBlick.modul}~${planBlick.nummer}` : ''
  planBlick = { url, titel: p.patient, nummer: p.nummer, modul: p.modul }
  if (key !== alt) { planGespraechVergessen(); planLeisteLeeren() }
  planBezeichnung = p.bezeichnung || ''
}

function planLeisteLeeren() {
  planPunkte = []
  planAktiv = ''
  planVersand = false
  planSpeichern = false
  planBezeichnung = ''
}

/** Liste neu holen, sobald ein Plan zu ist. Ein zweites Mal, falls das Speichern noch unterwegs war. */
function listeNachholen() {
  void laden().catch(() => {})
  window.setTimeout(() => { if (!planBlick) void laden().catch(() => {}) }, 1500)
}

function planSchliessen() {
  planGespraechVergessen()
  planBlick = null
  planLeisteLeeren()
  urlSetzen('replace')
  zeichnen()
  listeNachholen()
}

/** Filter gehören zur Übersicht. Ein offener Plan gibt die Liste frei, sonst sieht man die Auswahl nicht. */
function filterSetzen() {
  if (planBlick) planSchliessen()
  else {
    urlSetzen('replace')
    zeichnen()
  }
}

/** Spaltenfilter der Liste neu setzen. Name, Tag und Sortierung bleiben, wie sie sind. */
function spaltenFilterSetzen(filter: SpaltenFilter) {
  spaltenFilter = filter
  urlSetzen('replace')
  zeichnen()
}

function auswahlSchliessen() {
  if (history.state && (history.state as { neu?: number }).neu) history.back()
  else {
    auswahl = false
    neuFuer = null
    einstellungAuf = false
    urlSetzen('replace')
    zeichnen()
  }
}

/** Wechseln, wenn die Planer neu gebaut wurden, damit der Browser nicht die alte Seite behält. */
const PLANER_STAND = '20261208a'

function planUrl(p: Pick<PlanKarte, 'modul' | 'nummer' | 'oeffnen'>): string | null {
  const planer = planerZuModul(p.modul)
  if (!planer) return null
  const basis = adresse(planer, location)
  if (!basis) return null
  const url = new URL(basis, location.href)
  url.searchParams.set('v', PLANER_STAND)
  if (p.oeffnen) new URLSearchParams(p.oeffnen).forEach((v, k) => url.searchParams.set(k, v))
  else if (p.modul !== 'hkp' && p.nummer) url.searchParams.set('plan', p.nummer)
  return url.toString()
}

const TONNE = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" d="M4 7h16M10 11v6M14 11v6M5 7l1 12a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2l1-12M9 7V4h6v3"/></svg>'

const PFEIL = (d: string) => `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" d="${d}"/></svg>`
const EXPORT = PFEIL('M12 4v11M7 10l5 5 5-5M5 20h14')
const IMPORT = PFEIL('M12 15V4M7 9l5-5 5 5M5 20h14')
const BRIEF = PFEIL('M3 6h18v12H3zM3 7l9 6 9-6')
const BRIEF_GESENDET = PFEIL('M13 18H3V6h18v6M3 7l9 6 9-6M15 18l2.5 2.5L22 16')
/** Kostenvoranschlag als PDF-Datei speichern (der Planer im Rahmen baut und lädt die Datei) */
const PDF_KNOPF = `<button type="button" class="aktion versand plan-pdf" data-pdf title="Kostenvoranschlag als PDF speichern" aria-label="Kostenvoranschlag als PDF speichern">PDF</button>`
/** Planer mit „Versenden“ (Kostenvoranschlag per E-Mail) */
const MIT_VERSAND = new Set(['privat-kb', 'privat-kv', 'privat-impl', 'privat-kons', 'privat-par', 'privat-kfo', 'hkp'])
const versandUrl = (url: string) => {
  const u = new URL(url, location.href)
  u.searchParams.set('versand', '1')
  return u.toString()
}
const LUPE = PFEIL('M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13ZM15.5 15.5 20 20')
const DELFIN = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M2 13.2C3.2 12.4 4 11.6 5 10.6 7.6 7.8 11.4 6.2 15 6.8L15.6 4.6 17.2 7.4C19.4 8.4 20.6 10.4 21 12.4L23 11.2 22 14.2 22.6 16.6 20.2 14.8C19.2 13.2 17.4 12 15 11.7 12 11.4 9 12.4 7 14.4L6 17 5.2 14.5C4 14.5 2.8 14.1 2 13.2Z"/><circle cx="6.4" cy="11.7" r=".65" fill="#fff"/></svg>'
const ZAHN = PFEIL('M7.5 3C5 3 3.5 5 3.5 7.6c0 2.3 1 3.9 1.5 6.3.5 2.4.8 7.1 2.5 7.1 1.6 0 1.7-4.5 2.7-6.4.4-.8.9-1.1 1.8-1.1s1.4.3 1.8 1.1c1 1.9 1.1 6.4 2.7 6.4 1.7 0 2-4.7 2.5-7.1.5-2.4 1.5-4 1.5-6.3C20.5 5 19 3 16.5 3 14.6 3 13.6 4 12 4s-2.6-1-4.5-1Z')

/** PVS, dessen 01 PlanR lesen und schreiben kann – nur mit eingeschalteter Bridge */
function befundPvs(): string {
  const p = pvsVon(einstellungen.pvs)
  return p && einstellungen.bridge && PVS_BEFUND.has(p.id) ? p.name : ''
}

/** Befund-Knopf einer Zeile: öffnet den 01 des Patienten zum Ansehen und Ändern */
function befundKnopf(p: PlanKarte, i: number): string {
  const pvs = befundPvs()
  if (!pvs) return ''
  const name = esc(p.patient || 'Ohne Namen')
  return p.kennung
    ? `<button type="button" class="aktion befund-knopf" data-befund="${i}" title="Befund (01) aus ${esc(pvs)} ansehen und ändern" aria-label="Befund von ${name}">${ZAHN}</button>`
    : `<span class="aktion aus" title="Ohne Geburtsdatum findet PlanR den Patienten in ${esc(pvs)} nicht sicher – Befund über die Patientensuche öffnen">${ZAHN}</span>`
}

/** Laufender Vorgang: Befund steht (noch nichts geplant) bzw. Plan entsteht gerade */
function planSchein(p: Pick<PlanKarte, 'nummer' | 'schein'>): string {
  return p.schein || nummerMitReihe(p.nummer)
}

function vorgangZeile(p: PlanKarte, i: number): string {
  const v = p.vorgang!
  const name = esc(p.patient)
  const art = v.modul ? `${p.kuerzel}${p.art === 'Privat' ? ' privat' : ''}` : ''
  const status = v.phase === 'befund' ? STATUS.befund : `${STATUS.in_planung}${art ? ` · ${art}` : ''}`
  const hinweis = v.meldung || (v.offen ? `${v.offen} ${v.offen === 1 ? 'Zahn' : 'Zähne'} noch nicht in ${v.pvs}` : '')
  return `<div class="zeile vorgang mit-link" role="row">
    <span class="sp-art"><span class="kuerzel befund-icon" title="Befund (01)">${ZAHN}</span>${v.modul ? `<span class="kuerzel">${esc(p.kuerzel)}</span>` : ''}</span>
    <button type="button" class="sp-patient link-zeile" data-befund="${i}" title="Befund ansehen und ändern">${name}</button>
    <span class="sp-zeit">${esc(zeit(p.geaendert))}</span>
    <span class="sp-nr">Pat.-Nr. ${esc(v.patient)}</span>
    <span class="sp-status">${esc(status)}${v.auftrag ? `<small>${esc(v.auftrag)}</small>` : ''}${hinweis ? `<small class="vorgang-hinweis">${esc(hinweis)}</small>` : ''}</span>
    <span class="sp-uebertragen"></span>
    <span class="sp-genehmigung"></span>
    <span class="sp-betrag"></span>
    <span class="sp-termin"></span>
    <span class="sp-aktionen">${befundKnopf(p, i)}<button type="button" class="aktion tonne" data-vorgang-ende="${i}" title="Aus der Liste nehmen – der Befund bleibt" aria-label="Vorgang aus der Liste nehmen: ${name}">${TONNE}</button></span>
  </div>`
}

interface TerminBehandler { id: string; name: string; locationId: string }
interface TerminBlick {
  modul: string
  nummer: string
  name: string
  laden: boolean
  kalender: boolean
  telefon: string
  email: string
  vorname: string
  nachname: string
  anrede: string
  behandler: TerminBehandler[]
  motive: TerminMotiv[]
  grund: TerminGrund
  dauer: number
  calendarId: string
  motivId: string
  slots: string[]
  minuten: number
  slotsLaden: boolean
  fehler: string
  buchen: { tag: string; uhrzeit: string; laenge: string; motiv: string; arzt: string } | null
}
let terminBlick: TerminBlick | null = null
let stammLauf = 0
let slotLauf = 0

function terminZelle(p: PlanKarte): string {
  const taste = (klasse: string, text: string) =>
    `<button type="button" class="${klasse}" data-termin="${esc(p.modul)}" data-nummer="${esc(p.nummer)}">${text}</button>`
  if (p.termin && terminKurz(p.termin)) return taste('termin-datum', esc(terminKurz(p.termin)))
  return taste(kalenderErlaubt(ich.abo, ich.claraEigen ?? ich.clara) ? 'termin-maske' : 'termin-aus', 'Termin')
}

function gewaehltesMotiv(b: TerminBlick): TerminMotiv | undefined {
  const ort = b.behandler.find((k) => k.id === b.calendarId)?.locationId ?? ''
  return b.motive.find((m) => m.id === b.motivId && motivPasst(m, b.grund, b.dauer, ort, b.calendarId))
    ?? b.motive.find((m) => motivPasst(m, b.grund, b.dauer, ort, b.calendarId))
}

function terminPopup(): string {
  const b = terminBlick
  if (!b) return ''
  const feld = (label: string, wert: string) => `<label><span>${label}</span><b>${esc(wert || '—')}</b></label>`
  const motiv = gewaehltesMotiv(b)
  const treffer = b.motive.filter((m) => motivPasst(m, b.grund, b.dauer, b.behandler.find((k) => k.id === b.calendarId)?.locationId ?? '', b.calendarId))
  const badges = b.slots.map((iso) => {
    const badge = slotBadge(iso, b.minuten)
    return badge ? `<button type="button" class="slot-badge" data-slot="${esc(iso)}"><b>${esc(badge.tag)}</b><span>${esc(badge.uhrzeit)}</span><small>${esc(badge.laenge)}</small></button>` : ''
  }).join('')
  const hinweis = !b.kalender
    ? ''
    : b.slotsLaden
      ? '<p class="termin-hinweis">Freie Slots werden gelesen …</p>'
      : !motiv
        ? '<p class="termin-hinweis">Für diese Länge gibt es keinen passenden Besuchsgrund im Kalender.</p>'
        : b.slots.length
          ? ''
          : '<p class="termin-hinweis">Keine freien Slots in den nächsten Wochen.</p>'
  const zeiger = b.buchen ? uhrZeiger(b.buchen.uhrzeit) : null
  const uhr = b.buchen ? `<div class="termin-buchen" role="status" aria-live="polite">
      <div class="uhr"${zeiger ? ` style="--h:${zeiger.stunde}deg;--m:${zeiger.minute}deg"` : ''} aria-hidden="true">
        <span class="uhr-stunde"></span><span class="uhr-minute"></span><span class="uhr-sekunde"></span><i class="uhr-nabe"></i>
      </div>
      <p class="uhr-zeit">${esc(b.buchen.uhrzeit)}</p>
      <p class="uhr-meta">${esc([b.buchen.tag, b.buchen.laenge, b.buchen.motiv, b.buchen.arzt].filter(Boolean).join(' · '))}</p>
      <p class="uhr-status">Wird eingetragen</p>
    </div>` : ''
  return `<div class="termin-popup" role="dialog" aria-modal="true" aria-label="Termin">
    <button type="button" class="termin-hg" data-termin-zu aria-label="Schließen"></button>
    <div class="termin-karte${b.kalender ? '' : ' gesperrt'}${b.buchen ? ' bucht' : ''}">
      <header><h2>${b.buchen ? 'Termin wird eingetragen' : 'Termin'}</h2><button type="button" data-termin-zu aria-label="Schließen"${b.buchen ? ' disabled' : ''}>×</button></header>
      ${uhr}
      <div class="termin-stamm">
        ${feld('Name', b.name)}
        ${feld('Telefon', b.telefon)}
        ${feld('E-Mail', b.email)}
      </div>
      <div class="termin-wahl">
        <span>Behandlungsgrund</span>
        <button type="button" data-grund="besprechung" class="${b.grund === 'besprechung' ? 'an' : ''}">Besprechung</button>
        <button type="button" data-grund="start" class="${b.grund === 'start' ? 'an' : ''}">Behandlungsstart</button>
      </div>
      <label class="termin-behandler">Behandler
        <select data-behandler>${b.behandler.map((k) => `<option value="${esc(k.id)}"${k.id === b.calendarId ? ' selected' : ''}>${esc(k.name)}</option>`).join('') || '<option value="">Kein Kalender</option>'}</select>
      </label>
      <div class="termin-dauer" role="group" aria-label="Slotlänge">
        ${dauerStufen(b.motive, b.grund).map((n) => `<button type="button" data-dauer="${n}" class="${n === b.dauer ? 'an' : ''}">${esc(dauerText(n))}</button>`).join('')}
      </div>
      ${treffer.length > 1 ? `<label class="termin-behandler">Besuchsgrund<select data-motiv>${treffer.map((m) => `<option value="${esc(m.id)}"${m.id === motiv?.id ? ' selected' : ''}>${esc(m.name)}</option>`).join('')}</select></label>` : motiv ? `<p class="termin-motiv">${esc(motiv.name)}</p>` : ''}
      ${b.buchen ? '' : `<div class="termin-slots">${badges}</div>`}
      ${hinweis}
      ${b.fehler ? `<p class="termin-fehler">${esc(b.fehler)}</p>` : ''}
      ${b.laden ? '<p class="termin-hinweis">Stammdaten werden gelesen …</p>' : ''}
      ${b.kalender ? '' : '<a class="termin-kaufen" href="https://pickadoc.ai" target="_blank" rel="noopener">CalendR kaufen</a>'}
    </div>
  </div>`
}

function zeile(p: PlanKarte, i: number, imFall = false): string {
  if (p.vorgang) return vorgangZeile(p, i)
  const url = planUrl(p)
  const name = esc(p.patient || 'Ohne Namen')
  const dreh = pvsLaeuft === `${p.modul}|${p.nummer}` ? '<span class="pvs-dreh" role="status" aria-label="Wird ins Praxisprogramm übertragen"></span>' : ''
  const dswin = ausDswin(p)
  const hkp = p.modul === 'hkp'
  const tonne = loeschbar(p)
    ? `<button type="button" class="aktion tonne" data-loeschen="${i}" title="${hkp ? 'HKP verwerfen' : 'Plan löschen'}" aria-label="${hkp ? 'HKP verwerfen' : 'Plan löschen'}: ${name}">${TONNE}</button>`
    : `<span class="aktion tonne aus" title="Liegt bei der Kasse – nur in PlanR änderbar">${TONNE}</span>`
  const ziel = exportZiel(p)
  const export_ = ziel
    ? entwurfStatus(p.status)
      ? `<span class="aktion pvs-knopf aus" title="Erst freigeben, dann ins Praxisprogramm übertragen" aria-disabled="true">${ziel === 'DENSoffice' ? DELFIN : EXPORT}<span>${esc(ziel)}</span></span>`
      : `<button type="button" class="aktion pvs-knopf${p.imPvs ? ' im-pvs' : ''}" data-export="${i}" title="${esc(`In ${ziel} exportieren${p.imPvs ? ` · ${p.imPvs}` : ''}`)}" aria-label="In ${esc(ziel)} exportieren: ${name}">${ziel === 'DENSoffice' ? DELFIN : EXPORT}<span>${esc(ziel)}</span></button>`
    : hkp
      ? `<span class="aktion aus" title="Kein Praxisprogramm mit Bridge eingestellt (Einstellungen)">${EXPORT}</span>`
      : `<button type="button" class="aktion" data-export="${i}" title="Als JSON exportieren" aria-label="Exportieren: ${name}">${EXPORT}</button>`
  const versand = url && MIT_VERSAND.has(p.modul)
    ? `<a class="aktion versand${p.versendet ? ' versendet' : ''}" href="${esc(versandUrl(url))}" data-versand-zeile data-nummer="${esc(p.nummer)}" data-modul="${esc(p.modul)}" data-titel="${name}" title="${esc(p.versendet ? `${p.versendet} – erneut senden` : 'Kostenvoranschlag per E-Mail an den Patienten')}" aria-label="Per E-Mail versenden: ${name}">${p.versendet ? BRIEF_GESENDET : BRIEF}</a>`
    : ''
  const pdf = url && MIT_VERSAND.has(p.modul)
    ? `<button type="button" class="aktion zeile-pdf" data-pdf-zeile="${i}" title="Kostenvoranschlag als PDF speichern" aria-label="Als PDF speichern: ${name}">PDF</button>`
    : ''
  const import_ = ersetzbar(p)
    ? `<button type="button" class="aktion" data-import="${i}" title="Plan aus JSON-Datei ersetzen" aria-label="Importieren: ${name}">${IMPORT}</button>`
    : `<span class="aktion aus" title="Wartet nicht mehr auf Freigabe – nur in PlanR änderbar">${IMPORT}</span>`
  const schritte = p.schritte
    ? `<button type="button" class="aktion schritte-knopf" data-schritte="${i}" title="Behandlungsschritte: was der Reihe nach zu tun ist" aria-label="Behandlungsschritte: ${name}"><span>Schritte</span><b>${p.schritte}</b></button>`
    : ''
  const wann = dswin
    ? new Date(p.geaendert).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' })
    : zeit(p.geaendert)
  return `<div class="zeile${imFall ? ' im-fall' : ''}${url ? ' mit-link' : ''}" role="row">
    <span class="sp-art"><span class="kuerzel${p.art === 'Privat' ? ' privat' : ''}"${p.art === 'Privat' ? ' title="Privatplan"' : ''}>${esc(p.kuerzel)}</span></span>
    ${url ? `<a class="sp-patient" href="${esc(url)}" data-nummer="${esc(p.nummer)}" data-modul="${esc(p.modul)}">${name}${dreh}</a>` : `<span class="sp-patient">${name}${dreh}</span>`}
    <span class="sp-zeit">${esc(wann)}</span>
    <span class="sp-nr">${esc(planSchein(p))}</span>
    ${statusZelle(p)}
    <span class="sp-betrag">${p.betrag ? esc(euro(p.betrag)) : ''}</span>
    <span class="sp-termin">${dswin ? '' : terminZelle(p)}</span>
    <span class="sp-aktionen">${dswin ? befundKnopf(p, i) : `${schritte}${befundKnopf(p, i)}${pdf}${versand}${export_}${import_}${tonne}`}</span>
  </div>`
}

let meldung: { text: string; zurueck?: PlanKarte; erfolg?: boolean } | null = null
let meldungTimer = 0

function melden(text: string, zurueck?: PlanKarte, erfolg = false) {
  meldung = { text, zurueck, erfolg }
  clearTimeout(meldungTimer)
  if (!erfolg) meldungTimer = window.setTimeout(() => { meldung = null; zeichnen() }, zurueck ? 10000 : 6000)
  zeichnen()
}

interface Antwort { ok: boolean; meldung?: string; datei?: PlanDatei; nummer?: string; testaboVoll?: boolean }

function testaboVollOeffnen() {
  if (!ich) return
  ich.testabo = { ...ich.testabo, erstellt: ich.testabo?.erstellt ?? ich.testabo?.max ?? 5, max: ich.testabo?.max ?? 5, bis: ich.testabo?.bis ?? '', voll: true }
  aboAuf = true
  aboGezeigt = true
  zeichnen()
}

async function senden(pfad: 'loeschen' | 'zurueck' | 'export' | 'import', daten: unknown): Promise<Antwort> {
  try {
    const r = await fetch(`/api/plaene/${pfad}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(daten),
    })
    return await r.json()
  } catch {
    return { ok: false, meldung: 'Keine Verbindung.' }
  }
}

const kennung = (p: PlanKarte) => ({ modul: p.modul, nummer: p.nummer })

/** Name des PVS, in das HKPs direkt gehen – nur mit aktiver Bridge und fertigem Connector */
function pvsZiel(): string {
  const p = pvsVon(einstellungen.pvs)
  return p && einstellungen.bridge && PVS_CONNECTOR[p.id] ? p.name : ''
}

/** Wohin der Exportknopf einer Zeile schreibt: HKPs in jedes angebundene PVS, die Privat-/MKV-Pläne bisher nur nach DS-Win */
function exportZiel(p: PlanKarte): string {
  if (p.modul === 'hkp') return pvsZiel()
  return planInsPvsMoeglich(einstellungen.pvs, p.modul) ? pvsZiel() : ''
}

/** Name des gewählten Praxisprogramms für Meldungen */
function pvsName(): string {
  return pvsVon(einstellungen.pvs)?.name || 'Praxisprogramm'
}

/** Name des PVS, in dem die Patientensuche sucht */
function pvsQuelle(): string {
  const p = pvsVon(einstellungen.pvs)
  return p && einstellungen.bridge && PVS_SUCHE[p.id] ? p.name : ''
}

/** Plan, der gerade ins Praxisprogramm übertragen wird (modul|nummer) */
let pvsLaeuft = ''

async function insPvs(p: PlanKarte, ziel: string) {
  if (pvsLaeuft || entwurfStatus(p.status)) return
  const wer = p.patient || p.nummer
  const art = p.modul === 'hkp' ? 'HKP' : PVS_PLANER[p.modul] ?? 'Plan'
  const frage = p.imPvs
    ? `${p.imPvs}.\n\nTrotzdem noch einmal als neuen Plan in ${ziel} anlegen?`
    : `${art} von ${wer} in ${ziel} beim gleichnamigen Patienten anlegen?`
  if (!confirm(frage)) return
  pvsLaeuft = `${p.modul}|${p.nummer}`
  melden(`${art} von ${wer} geht an ${ziel} …`)
  try {
    const r = await apiJson<Antwort>('/api/plaene/pvs', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(kennung(p)),
    })
    if (r.ok) await laden()
    const text = r.meldung || (r.ok ? `${art} in ${ziel} angelegt.` : `Export nach ${ziel} hat nicht geklappt.`)
    melden(text, undefined, r.ok)
  } finally {
    pvsLaeuft = ''
    zeichnen()
  }
}

const klein = (s: string) => s.toLocaleLowerCase('de').normalize('NFC')

/** PlanR-Pläne eines Patienten (Nachname und – falls bekannt – Vorname im Namen des Plans) */
function planrPlaene(vorname: string, nachname: string): PlanTreffer[] {
  const n = klein(nachname.trim())
  const v = klein(vorname.trim().split(' ')[0] ?? '')
  if (!n) return []
  return plaene
    .filter((p) => p.status !== 'verworfen')
    .filter((p) => { const t = klein(p.patient); return t.includes(n) && (!v || t.includes(v)) })
    .slice(0, 8)
    .map((p) => ({
      titel: `${p.kuerzel} ${p.art}`,
      unter: [STATUS[p.status] ?? p.status, p.betrag ? euro(p.betrag) : '', p.geaendert ? zeit(p.geaendert) : ''].filter(Boolean).join(' · '),
      url: planUrl(p),
      nummer: p.nummer,
      modul: p.modul,
      patient: p.patient,
    }))
}

/** Neuer Plan im Planer: Anmeldedaten im Fragment (geht nie an einen Server), der Planer liest und löscht es. */
function neuUrl(basis: string, p: Stammdaten): string {
  const url = new URL(basis, location.href)
  url.searchParams.set('neu', '1')
  const json = new TextEncoder().encode(JSON.stringify(p))
  url.hash = `patient=${btoa(String.fromCharCode(...json)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}`
  return url.toString()
}

/**
 * Hängt den nächsten freien Lauf der Praxis an (?ab=). Der Zähler eines Planers liegt im Browser; ohne Planer-Daten
 * (neuer Arbeitsplatz, geleerter Browser) träfe der neue Plan sonst die Nummer eines vorhandenen und ersetzte ihn.
 * Ohne Antwort des Servers (auch nach vier Sekunden Warten) zählt der Planer wie bisher selbst.
 */
async function mitFreierNummer(adresse: string, modul: string): Promise<string> {
  if (modul === 'hkp') return adresse
  try {
    const r = await fetch('/api/plaene/nummer', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ modul }),
      signal: AbortSignal.timeout(4000),
    })
    const lauf = r.ok ? Number((await r.json() as { lauf?: unknown }).lauf) : 0
    if (!Number.isInteger(lauf) || lauf < 1) return adresse
    const u = new URL(adresse, location.href)
    u.searchParams.set('ab', String(lauf))
    return u.toString()
  } catch {
    return adresse
  }
}

/** Neuer Plan für einen Patienten: erst die Planart wählen */
/** Probe-Zugang: Was zum Abo gehört, öffnet statt der Funktion das Abo. */
function probeStoppt(was: string): boolean {
  if (!ich?.testabo?.probe) return false
  aboWegen = was
  aboAuf = true
  auswahl = false
  neuFuer = null
  zeichnen()
  return true
}
let aboWegen = ''

function testaboStoppt(): boolean {
  if (!ich?.testabo?.voll) return false
  aboWegen = ''
  aboAuf = true
  auswahl = false
  neuFuer = null
  zeichnen()
  return true
}

function neuerPlanFuer(p: Stammdaten) {
  if (testaboStoppt()) return
  neuFuer = p
  auswahl = true
  einstellungAuf = false
  urlSetzen('push')
  zeichnen()
}

/** Befund (01) eines Patienten: ansehen, ändern, ins PVS speichern, neuen Plan anfangen */
function befundOeffnen(kennung: PatientKennung, titel: string) {
  befundZeigen(kennung, titel, { neuerPlan: neuerPlanFuer, geaendert: () => void laden(), assistentin })
}

/**
 * Plan im Rahmen der Übersicht öffnen. Nur dort hat er Kopfzeile, Reiter und Speichern: Als ganze Seite
 * hält sich der Planer in einem fremden Rahmen (PlanR bei Sophie) für eingebettet und blendet seinen Kopf aus.
 */
function planImRahmen(blick: { url: string; titel: string; nummer: string; modul: string }, verlauf: 'push' | 'replace' = 'push') {
  auswahl = false
  neuFuer = null
  planGespraechVergessen()
  planLeisteLeeren()
  planBlick = blick
  planBezeichnung = plaene.find((p) => p.modul === blick.modul && p.nummer === blick.nummer)?.bezeichnung || ''
  urlSetzen(verlauf)
  zeichnen()
}

/**
 * Ein Auftrag in der Adresse (neu, versand) gilt nur für dieses eine Öffnen: Lädt die Übersicht den Rahmen
 * später neu, legt der Planer nicht noch einen Plan an und sendet nicht noch einmal.
 */
function auftragVerbraucht(...weg: string[]) {
  const rahmen = document.querySelector<HTMLIFrameElement>('.plan-rahmen')
  if (!planBlick || !rahmen || rahmen.dataset.url !== planBlick.url) return
  const u = new URL(planBlick.url, location.href)
  weg.forEach((k) => u.searchParams.delete(k))
  u.hash = ''
  planBlick = { ...planBlick, url: u.toString() }
  rahmen.dataset.url = planBlick.url
}

/** Aus dem PVS übernommener HKP: Liste neu laden, dann den Planer mit dem Plan öffnen */
async function ausPvsOeffnen(nummer: string, hinweise: string[]) {
  await laden()
  const k = plaene.find((p) => p.modul === 'hkp' && p.nummer === nummer)
  const url = k && planUrl(k)
  if (hinweise.length) alert(`Übernommen mit Hinweisen:\n\n${hinweise.join('\n')}`)
  if (k && url) planImRahmen({ url, titel: k.patient, nummer: k.nummer, modul: k.modul })
  else melden('HKP übernommen – er steht jetzt in der Liste.')
}

async function exportieren(p: PlanKarte) {
  const ziel = exportZiel(p)
  if (ziel) return insPvs(p, ziel)
  if (p.modul === 'hkp') return
  const r = await senden('export', kennung(p))
  if (!r.ok || !r.datei) return melden(r.meldung || 'Export hat nicht geklappt.')
  const teil = (s: string) => s.trim().replace(/[^\p{L}\p{N}-]+/gu, '_').replace(/^_+|_+$/g, '')
  const name = [p.kuerzel, p.art, p.nummer.slice(0, 12), p.patient].map(teil).filter(Boolean).join('-')
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([JSON.stringify(r.datei, null, 1)], { type: 'application/json' }))
  a.download = `${name || 'plan'}.json`
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  melden(`Plan von ${p.patient || p.nummer} exportiert.`)
}

/**
 * PDF aus der Übersicht, ohne den Plan zu öffnen: Der Planer läuft unsichtbar mit `?pdf=1`, baut den
 * Kostenvoranschlag als PDF (components/Versenden.tsx) und gibt die Datei zurück; hier wird sie heruntergeladen.
 */
async function pdfAusUebersicht(p: PlanKarte, knopf: HTMLButtonElement) {
  const url = planUrl(p)
  if (!url || knopf.disabled) return
  const u = new URL(url, location.href)
  u.searchParams.set('pdf', '1')
  knopf.disabled = true
  knopf.classList.add('laeuft')
  melden(`PDF für ${p.patient || p.nummer} wird erstellt …`)
  const rahmen = document.createElement('iframe')
  rahmen.setAttribute('aria-hidden', 'true')
  rahmen.tabIndex = -1
  Object.assign(rahmen.style, { position: 'fixed', left: '-20000px', top: '0', width: '1400px', height: '1000px', border: '0' })
  try {
    const ergebnis = await new Promise<{ name?: string; blob?: Blob; fehler?: string }>((fertig) => {
      const frist = window.setTimeout(() => { removeEventListener('message', an); fertig({ fehler: 'Das PDF hat zu lange gedauert.' }) }, 60_000)
      function an(ev: MessageEvent) {
        if (ev.source !== rahmen.contentWindow) return
        const d = ev.data as { type?: string; name?: string; blob?: Blob; fehler?: string } | null
        if (d?.type !== 'planr-pdf-datei') return
        window.clearTimeout(frist)
        removeEventListener('message', an)
        fertig(d)
      }
      addEventListener('message', an)
      rahmen.src = u.toString()
      document.body.append(rahmen)
    })
    if (!ergebnis.blob) return melden(ergebnis.fehler || 'Das PDF ließ sich nicht erstellen.')
    const a = document.createElement('a')
    a.href = URL.createObjectURL(ergebnis.blob)
    a.download = ergebnis.name || 'Kostenvoranschlag.pdf'
    document.body.append(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(a.href), 30_000)
    melden(`PDF gespeichert: ${a.download}`, undefined, true)
  } finally {
    rahmen.remove()
    knopf.disabled = false
    knopf.classList.remove('laeuft')
  }
}

/** Ziel des laufenden Imports: eine Zeile (ersetzen) oder null (neuer Plan) */
let importZiel: PlanKarte | null = null
const dateiFeld = Object.assign(document.createElement('input'), { type: 'file', accept: '.json,application/json', hidden: true })
document.body.append(dateiFeld)

function importWaehlen(ziel: PlanKarte | null) {
  importZiel = ziel
  dateiFeld.value = ''
  dateiFeld.click()
}

dateiFeld.addEventListener('change', async () => {
  const f = dateiFeld.files?.[0]
  if (!f) return
  const ziel = importZiel
  let roh: unknown
  try {
    roh = JSON.parse(await f.text())
  } catch {
    return melden('Die Datei ist kein gültiges JSON.')
  }
  const { datei, fehler } = planDateiLesen(roh)
  if (!datei) return melden(fehler || 'Die Datei ist kein PlanR-Plan.')
  const aus = `${datei.kuerzel} ${datei.art}${datei.patient ? `, ${datei.patient}` : ''}`
  if (ziel) {
    if (ziel.modul !== datei.modul) return melden(`Die Datei (${aus}) passt nicht zu dieser Zeile (${ziel.kuerzel} ${ziel.art}).`)
    if (!confirm(`Plan von ${ziel.patient || 'Ohne Namen'} (${ziel.kuerzel} ${planSchein(ziel)}) durch die Datei ersetzen?\n\nDatei: ${aus}`)) return
  } else if (datei.nummer && plaene.some((p) => p.modul === datei.modul && p.nummer === datei.nummer)) {
    if (!confirm(`Den Plan ${datei.kuerzel} ${nummerMitReihe(datei.nummer)} gibt es schon. Mit der Datei überschreiben?\n\nDatei: ${aus}`)) return
  }
  const r = await senden('import', { datei: roh, ziel: ziel ? kennung(ziel) : undefined })
  if (!r.ok) {
    if (r.testaboVoll) testaboVollOeffnen()
    return melden(r.meldung || 'Import hat nicht geklappt.')
  }
  await laden()
  melden(datei.modul === 'hkp'
    ? (ziel ? 'HKP ersetzt.' : 'HKP im Register angelegt – er wartet auf Freigabe.')
    : `Plan ${datei.kuerzel} ${r.nummer ?? ''} importiert – der Planer übernimmt ihn beim nächsten Öffnen.`)
})

/** Was das Fenster „Sicherung der Pläne“ (sicherungSeite.ts) von der Übersicht braucht */
const sicherungUmfeld = (): import('./sicherungSeite').SicherungUmfeld => ({
  mandant: ich.mandant, plaene: () => plaene, laden, melden: (text) => melden(text), testaboVoll: testaboVollOeffnen,
})

/** Einmal am Tag von selbst sichern, wenn es an diesem PC eingeschaltet ist. Sonst wird das Fenster gar nicht erst geladen. */
function sicherungPruefen() {
  let faellig = false
  try { faellig = sicherungFaellig(merkAus(localStorage.getItem(sicherungOrt(ich.mandant)))) } catch { /* Browser ohne Speicher */ }
  if (faellig) void import('./sicherungSeite').then((s) => s.sicherungVonSelbst(sicherungUmfeld()))
}

async function loeschenFragen(p: PlanKarte) {
  const wer = `${p.patient || 'Ohne Namen'} (${p.kuerzel} ${planSchein(p)})`
  const frage = p.modul === 'hkp'
    ? `HKP von ${wer} verwerfen?\n\nEr bleibt im Register als „verworfen“ erhalten.`
    : `Plan von ${wer} löschen?\n\nDer Planer entfernt ihn beim nächsten Öffnen auch aus seiner Ablage.`
  if (!confirm(frage)) return
  const r = await senden('loeschen', kennung(p))
  if (!r.ok) return melden(r.meldung || 'Löschen hat nicht geklappt.')
  plaene = plaene.filter((x) => x !== p)
  melden(p.modul === 'hkp' ? `HKP von ${p.patient || p.nummer} verworfen.` : `Plan von ${p.patient || p.nummer} gelöscht.`, p)
}

async function zurueckholen(p: PlanKarte) {
  const r = await senden('zurueck', kennung(p))
  if (!r.ok) return melden(r.meldung || 'Zurückholen hat nicht geklappt.')
  plaene = [p, ...plaene].sort((a, b) => b.geaendert.localeCompare(a.geaendert))
  melden(`${p.patient || p.nummer} ist wieder da.`)
}

function kalender(): string {
  const erster = new Date(jahr, monat, 1)
  const versatz = (erster.getDay() + 6) % 7
  const anzahl = new Date(jahr, monat + 1, 0).getDate()
  const namen = planFiltern(plaene, name, '')
  const tage = new Set(namen.map((p) => tagVon(p.geaendert)))
  const zellen: string[] = WOCHEN.map((w) => `<span class="wt">${w}</span>`)
  for (let i = 0; i < versatz; i++) zellen.push('<span></span>')
  for (let t = 1; t <= anzahl; t++) {
    const iso = `${jahr}-${String(monat + 1).padStart(2, '0')}-${String(t).padStart(2, '0')}`
    const klassen = ['tag']
    if (tage.has(iso)) klassen.push('hat')
    if (iso === tag) klassen.push('gewahlt')
    if (iso === tagVon(heute.toISOString())) klassen.push('heute')
    zellen.push(`<button type="button" class="${klassen.join(' ')}" data-tag="${iso}">${t}</button>`)
  }
  return zellen.join('')
}

const PLAN_SICHT = [
  { id: 'offen', text: 'Bei der Kasse', kurz: 'Kasse' },
] as const

const AMPEL_TITEL: Record<Ampel, string> = {
  aus: 'Noch nicht übertragen',
  gelb: 'Ins Praxisprogramm übertragen',
  gruen: 'Genehmigt',
  rot: 'Nicht genehmigt',
}

/** Status, Übertragung und Ampel. Privat und freigegeben: grün, daneben „privat“. */
function statusZelle(p: PlanKarte): string {
  const ueber = p.imPvs
    ? `<span class="sp-uebertragen" title="${esc(p.imPvs)}">übertragen</span>`
    : '<span class="sp-uebertragen"></span>'
  const stand = ampelStand(p)
  const privat = p.art === 'Privat' && stand === 'gruen'
  const wort = privat ? 'privat' : genehmigungText(p.status)
  const titel = privat ? 'Privatplan'
    : p.hinweis ? p.hinweis
    : p.status === 'eingereicht' ? 'An die Kasse gesendet'
    : p.status === 'unklar' ? 'Stand bei der Kasse unklar'
    : AMPEL_TITEL[stand]
  const lichter = (['rot', 'gelb', 'gruen'] as const).map((farbe) => `<i class="${farbe}"></i>`).join('')
  return `<span class="sp-status">${esc(freigabeText(p.status))}</span>${ueber}<span class="sp-genehmigung"><span class="ampel" data-stand="${stand}" title="${esc(titel)}" aria-label="${esc(wort || titel)}">${lichter}</span><span>${esc(wort)}</span></span>`
}

/** Gesetzte Spaltenfilter als Knöpfe: ein Klick nimmt den Filter dieser Spalte wieder weg. In „Bei der Kasse“ gelten sie nicht. */
function spaltenFilterKnoepfe(): string {
  if (planSicht === 'offen') return ''
  return spaltenFilterWorte(spaltenFilter).map(({ spalte, text }) =>
    `<button type="button" class="chip an spalte" data-spalte-weg="${spalte}" title="Filter entfernen" aria-label="Filter ${esc(text)} entfernen">${esc(text)} <span aria-hidden="true">×</span></button>`).join('')
}

function planSichtLeiste(zahl: string): string {
  const knopf = (id: string, text: string, kurz: string) =>
    `<button type="button" class="chip${planSicht === id ? ' an' : ''}" data-sicht="${id}"><span class="chip-lang">${esc(text)}</span><span class="chip-kurz">${esc(kurz)}</span></button>`
  return `<div class="listen-leiste plan-sicht" role="group" aria-label="Pläne" title="Kassenpläne: übertragen gelb, gesendet gelb, genehmigt grün, nicht genehmigt rot. Steht ein Plan im Praxisprogramm auf „wird nicht abgerechnet“ und der Grund ist offen, bleibt die Ampel aus und daneben steht unklar. Privatpläne leuchten grün, daneben steht privat. Entwürfe bleiben aus. Aus ${esc(pvsName())}.">${PLAN_SICHT.map((e) => knopf(e.id, e.text, e.kurz)).join('')}${spaltenFilterKnoepfe()}<span class="listen-zahl">${zahl}</span></div>`
}

async function offenLaden() {
  const lauf = ++offenLauf
  offenLaeuft = true
  offenFehler = ''
  zeichnen()
  try {
    const r = await fetch('/api/pvs/hkps-offen', { cache: 'no-store' })
    const d = await r.json() as { ok?: boolean; meldung?: string; plaene?: Parameters<typeof hkpOffenKarten>[0]; gekuerzt?: boolean }
    if (lauf !== offenLauf) return
    if (planSicht !== 'offen') { offenLaeuft = false; return }
    offenGrenze = KASSE_ZEILEN_SCHRITT
    if (!r.ok || !d.ok) {
      offenKarten = []
      offenGekuerzt = false
      offenFehler = d.meldung || `${pvsName()} ist gerade nicht erreichbar.`
    } else {
      offenKarten = hkpOffenKarten(d.plaene ?? [])
      offenGekuerzt = d.gekuerzt === true
      offenFehler = ''
    }
  } catch {
    if (lauf !== offenLauf) return
    if (planSicht !== 'offen') { offenLaeuft = false; return }
    offenKarten = []
    offenGekuerzt = false
    offenFehler = `${pvsName()} ist gerade nicht erreichbar.`
  }
  if (lauf !== offenLauf) return
  offenLaeuft = false
  if (planSicht === 'offen') zeichnen()
}

function aboKarte(): string {
  const t = ich.testabo!
  const bis = t.bis ? ` Das Testabo läuft sonst bis ${esc(new Date(t.bis).toLocaleDateString('de-DE', { timeZone: 'Europe/Berlin' }))}.` : ''
  const feld = (name: string, label: string, extra = '') => {
    const f = aboFehlerFelder[name]
    return `<label class="feld">${label}<input name="${name}" value="${esc(String(aboFeld[name] ?? ''))}" ${extra}>${f ? `<small class="abo-fehler">${esc(f)}</small>` : ''}</label>`
  }
  const haken = (name: string, text: string) => {
    const f = aboFehlerFelder[name]
    return `<label class="abo-haken"><input type="checkbox" name="${name}"${aboFeld[name] === true ? ' checked' : ''}><span>${text}${f ? `<small class="abo-fehler">${esc(f)}</small>` : ''}</span></label>`
  }
  return `
    <div class="wahl mitte" role="dialog" aria-modal="true" aria-label="Reguläres Abo abschließen">
      <button type="button" class="wahl-grund" data-abo-zu aria-label="Schließen"></button>
      <form class="wahl-karte einstellungen" data-abo>
        <div class="wahl-kopf">
          <h2>${aboWegen ? `${esc(aboWegen)} gehört zum Abo` : 'Testabo ist voll'}</h2>
          <button type="button" data-abo-zu aria-label="Schließen">✕</button>
        </div>
        <p class="abo-text">${aboWegen
          ? `Im Probe-Zugang importieren Sie Pläne und sehen sie im Planer. Einrichtung, Zuordnung, KI-Training und Patientensuche gibt es mit dem Abo: ${PAKETE.planr_clara.monat} € PlanR im Monat, ${PRO_PLAN.toLocaleString('de-DE', { minimumFractionDigits: 2 })} € je Plan. Ihre importierten Pläne bleiben.`
          : `${t.erstellt} von ${t.max} Plänen sind angelegt. Weitere Pläne gibt es mit dem regulären Abo: ${PAKETE.planr_clara.monat} € PlanR im Monat, ${PRO_PLAN.toLocaleString('de-DE', { minimumFractionDigits: 2 })} € je Plan. Die Praxisdaten aus dem Testabo bleiben.${bis}`}</p>
        ${feld('sepa.inhaber', 'Kontoinhaber', 'autocomplete="cc-name"')}
        ${feld('sepa.iban', 'IBAN', 'spellcheck="false" autocomplete="off" placeholder="DE00 0000 0000 0000 0000 00"')}
        ${feld('sepa.bic', 'BIC (optional)', 'autocomplete="off"')}
        ${feld('sepa.unterschrift', 'Zur Bestätigung Vor- und Nachname', 'autocomplete="name"')}
        ${haken('sepa.mandat', 'Ich erteile der Pickadoc GmbH das <b>SEPA-Lastschriftmandat</b>.')}
        ${haken('zustimmung.agb', 'Ich habe die <a href="https://pickadoc.ai/agb.html" target="_blank" rel="noopener">AGB</a> gelesen und stimme zu.')}
        ${haken('zustimmung.datenschutz', 'Ich habe die <a href="https://pickadoc.ai/datenschutz.html" target="_blank" rel="noopener">Datenschutzhinweise</a> zur Kenntnis genommen.')}
        ${haken('zustimmung.avv', 'Ich beauftrage die Pickadoc GmbH mit der <b>Verarbeitung von Patientendaten im Auftrag</b> (Art. 28 DSGVO).')}
        ${aboFehler ? `<p class="abo-fehler" role="alert">${esc(aboFehler)}</p>` : ''}
        <button type="submit" class="neu-knopf"${aboSendet ? ' disabled' : ''}>${aboSendet ? 'Wird abgeschlossen …' : 'Reguläres Abo abschließen'}</button>
      </form>
    </div>`
}

let aboFehlerFelder: Record<string, string> = {}

function auswahlKarte(patient: Stammdaten): string {
  const wer = [patient.vorname, patient.name].filter(Boolean).join(' ')
  const eintrag = (p: (typeof BEREICHE)[number]['planer'][number] | undefined, bald: boolean) => {
    if (!p) return '<span class="wahl-leer"></span>'
    const basis = adresse(p, location)
    const url = !bald && basis && neuUrl(basis, patient)
    const badge = bald ? '<i class="coming-soon">Coming soon</i>' : ''
    const inhalt = `<span class="kuerzel">${esc(p.kuerzel)}</span><span><b>${esc(p.titel)}${badge}</b><small>${esc(p.zweck)}</small></span>`
    return url ? `<a href="${esc(url)}" data-neu-plan data-modul="${esc(modulVonPlaner(p))}" data-titel="${esc(wer)}">${inhalt}</a>` : `<div class="${bald ? 'wahl-bald' : ''}"${bald ? ' aria-disabled="true"' : ''}>${inhalt}</div>`
  }
  const bloecke = `
    <div class="wahl-spalten"><span>Kasse</span><span>Privat</span></div>
    ${BEREICHE.map((b) => {
      const kasse = b.planer.find((p) => p.art === 'Kasse')
      const privat = b.planer.find((p) => p.art === 'Privat')
      return `
      <p class="bereich-name">${esc(b.name)}</p>
      <div class="wahl-liste">${eintrag(kasse, !!b.bald || !!kasse?.bald)}${eintrag(privat, !!b.bald || !!privat?.bald)}</div>`
    }).join('')}`
  return `
    <div class="wahl" role="dialog" aria-modal="true" aria-label="Welchen Plan erstellen">
      <button type="button" class="wahl-grund" data-wahl-zu aria-label="Auswahl schließen"></button>
      <div class="wahl-karte">
        <div class="wahl-kopf">
          <h2>Welcher Plan für ${esc(wer)}?${patient.geburtsdatum ? `<small>geb. ${esc(patient.geburtsdatum.split('-').reverse().join('.'))}</small>` : ''}</h2>
          <button type="button" data-wahl-zu aria-label="Schließen">✕</button>
        </div>
        ${bloecke}
        <p class="bereich-name">Vorhandenen Plan übernehmen</p>
        <div class="wahl-liste wahl-import"><a href="#probe"><span class="kuerzel">IMP</span><span><b>Plan importieren</b><small>HKP, GOZ-KVA oder Labor-KVA als PDF oder Foto hochladen. PlanR liest ihn ein und legt ihn unter „Importe“ ab.</small></span></a></div>
      </div>
    </div>`
}

/** Importe der Praxis: je Plan das hochgeladene Original und das Ergebnis aus PlanR. */
async function importeOeffnen() {
  const { planVergleich, popup } = await import('./planVergleich')
  const r = await fetch('/api/importe', { cache: 'no-store' }).catch(() => null)
  const d = await r?.json().catch(() => null) as { ok?: boolean; importe?: import('./planVergleich').VergleichPlan[]; faelle?: { token: string; zeit: string; dateien: string[] }[] } | null
  const liste = d?.ok && Array.isArray(d.importe) ? d.importe : null
  const faelle = d?.ok && Array.isArray(d.faelle) ? d.faelle : []
  const inhalt = !liste
    ? '<p class="sb-fehl">Die Importe sind gerade nicht erreichbar.</p>'
    : liste.length
      ? liste.map((p) => planVergleich(p, '/api/importe/')).join('')
      : '<p class="sb-fehl">Noch kein Plan importiert.</p>'
  const fenster = popup('Importe', `<div class="sb-leiste"><a class="sb-knopf voll" href="#probe">Plan importieren</a>${liste?.length && !faelle.length ? '<button type="button" class="sb-knopf" data-im-planer>Im Planer öffnen</button>' : ''}<span class="sb-fehl" data-importe-hinweis>Pläne, die Sie hochgeladen haben: links das Original, rechts das Ergebnis aus PlanR.</span></div>${faelle.length ? `<div class="sb-leiste importe-faelle"><b>Im Planer öffnen, Regler bleiben gespeichert:</b>${faelle.map((f) => `<a class="sb-knopf" href="/#fall/${esc(f.token)}" data-fall-link>${esc(new Date(f.zeit).toLocaleDateString('de-DE', { timeZone: 'Europe/Berlin' }))} · ${esc(f.dateien.filter(Boolean).join(', ') || 'Plan')}</a>`).join('')}</div>` : ''}${inhalt}`)
  fenster.querySelectorAll<HTMLAnchorElement>('[data-fall-link]').forEach((a) => a.addEventListener('click', (ev) => { ev.preventDefault(); location.href = a.href; location.reload() }))
  fenster.querySelector('a[href="#probe"]')?.addEventListener('click', () => document.querySelector('.sb-popup')?.remove())
  // Alle Importe als ein Fall im Planer: Reiter je Plan, mit den Reglern.
  fenster.querySelector<HTMLButtonElement>('[data-im-planer]')?.addEventListener('click', async (ev) => {
    const knopf = ev.currentTarget as HTMLButtonElement
    knopf.disabled = true
    const f = await fetch('/api/importe/fall', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' }).then((x) => x.json()).catch(() => null) as { ok?: boolean; token?: string } | null
    if (f?.ok && f.token) { location.href = `/#fall/${f.token}`; location.reload(); return }
    knopf.disabled = false
    const hinweis = fenster.querySelector<HTMLElement>('[data-importe-hinweis]')
    if (hinweis) hinweis.textContent = 'Der Planer ließ sich gerade nicht öffnen.'
  })
}

function bridgeStand(a: NonNullable<typeof agent>, gewaehlt: string): string {
  const laufend = pvsVon(a.pvs ?? '')?.name || a.pvs || ''
  const version = a.version ?? '?'
  if (a.pvs && gewaehlt && a.pvs !== gewaehlt && bridgeFolgtEinstellung(a.version)) {
    return `${laufend}, Version ${version} – übernimmt ${pvsVon(gewaehlt)?.name || gewaehlt}`
  }
  return `${laufend}, Version ${version}`
}

function einstellungKarte(): string {
  const e = entwurf
  const p = pvsVon(e.pvs)
  const optionen = PVS_LISTE.map((x) => `<option value="${x.id}"${x.id === e.pvs ? ' selected' : ''}>${esc(x.name)} · ${esc(x.hersteller)}</option>`).join('')
  const geaendert = JSON.stringify(e) !== JSON.stringify(einstellungen)
  return `
    <div class="wahl" role="dialog" aria-modal="true" aria-label="Einstellungen">
      <button type="button" class="wahl-grund" data-wahl-zu aria-label="Einstellungen schließen"></button>
      <form class="wahl-karte einstellungen" data-einst>
        <div class="wahl-kopf">
          <h2>Einstellungen${ich.konto.admin || pvsWahl ? '' : ' <small>nur lesen – ändern darf der Praxis-Admin</small>'}</h2>
          <button type="button" data-wahl-zu aria-label="Schließen">✕</button>
        </div>
        ${pvsFest && p
    ? `<p class="feld">Praxisverwaltungssystem (PVS)<br><b>${esc(p.name)}</b> · ${esc(p.hersteller)}</p>`
    : `<label class="feld">Praxisverwaltungssystem (PVS)
          <select data-pvs>
            <option value=""${e.pvs ? '' : ' selected'}>– bitte wählen –</option>
            ${optionen}
          </select>
        </label>`}
        ${p ? `<p class="pvs-info">Übergabe: ${esc(p.weg)}<span class="marke-bridge ${p.bereit ? 'bereit' : 'bald'}">${p.bereit ? 'Anbindung verfügbar' : 'Anbindung in Vorbereitung'}</span></p>` : ''}
        <label class="schalter${p ? '' : ' aus'}">
          <input type="checkbox" data-bridge${e.bridge ? ' checked' : ''}${p ? '' : ' disabled'}>
          <span><b>Mit ${p ? esc(p.name) : 'dem PVS'} verbinden</b><small>${p ? `Patienten suchen, HKPs übernehmen und Pläne an ${esc(p.name)} übergeben.` : 'Zuerst das PVS wählen.'}</small></span>
        </label>
        ${p?.ordner && e.bridge ? `<label class="feld">Übergabeordner
          <input type="text" data-ordner value="${esc(e.ordner)}" placeholder="z. B. C:\\DENS\\Import" autocomplete="off" spellcheck="false">
        </label>` : ''}
        ${p && e.bridge && !p.bereit ? '<p class="pvs-hinweis">Die Anbindung an dieses PVS ist noch nicht fertig. Die Einstellung wird gespeichert, übertragen wird erst, wenn sie bereitsteht.</p>' : ''}
        ${p && e.bridge ? `<p class="pvs-info">PlanR-Bridge ${agent?.lokal ? 'auf diesem PC' : 'auf dem Praxisserver'}: ${agent ? (agent.verbunden ? `verbunden (${esc(bridgeStand(agent, einstellungen.pvs))})` : 'eingerichtet, gerade nicht verbunden') : 'nicht eingerichtet'}
          · <button type="button" class="link-knopf" data-bridge-laden oncontextmenu="event.preventDefault()">Bridge herunterladen</button></p>` : ''}
        ${agent?.lokal ? '<p class="pvs-info">Dieser Browser arbeitet mit der Bridge auf diesem PC; die Wahl oben gilt nur hier. <button type="button" class="link-knopf" data-ort-vergessen>Stattdessen den Praxisserver verwenden</button></p>'
          : ich.konto.admin ? '<p class="pvs-info">Demo-PC oder Einzelplatz: <button type="button" class="link-knopf" data-bridge-pc>Bridge für einen einzelnen PC herunterladen</button> – Browser auf diesem PC arbeiten dann mit dem Praxisprogramm dort.</p>' : ''}
        ${katalogBlock()}
        ${benutzerBlock(benutzer)}
        ${ich.konto.admin ? verbundBlock() : ''}
        <div class="einst-fuss">
          <span>${einstellungen.geaendert ? `Gespeichert ${esc(zeit(einstellungen.geaendert))}` : 'Noch nicht gespeichert'}</span>
          <button type="button" class="import-knopf" data-wahl-zu>Abbrechen</button>
          <button type="submit" class="neu-knopf"${geaendert && (ich.konto.admin || pvsWahl) ? '' : ' disabled'}>Speichern</button>
    </div>
      </form>
    </div>`
}

const mal = (n: number, eins: string, viele: string) => `${n} ${n === 1 ? eins : viele}`

function katalogBlock(): string {
  const p = pvsZiel()
  if (!p) return ''
  const k = katalog
  const a = k?.aenderungen
  const summe = a ? Object.values(a).reduce((s, x) => ({ neu: s.neu + x.neu, geaendert: s.geaendert + x.geaendert, entfallen: s.entfallen + x.entfallen }), { neu: 0, geaendert: 0, entfallen: 0 }) : null
  const listenVon = (art: 'BEL' | 'BEB', gewaehlt: number | undefined, genutzt: number | undefined) => k?.listen
    .filter((l) => (l.art ?? 'BEB') === art)
    .map((l) => `<option value="${l.nr}"${l.nr === gewaehlt ? ' selected' : ''}>${esc(l.name)}${genutzt === l.nr ? ' (in den HKPs genutzt)' : ''}</option>`).join('') ?? ''
  const spaltenVon = (liste: number | undefined, gewaehlt: number | undefined) => {
    const aktiv = k?.listen.find((l) => l.nr === liste)
    return [1, 2, 3, 4].map((s) => `<option value="${s}"${s === gewaehlt ? ' selected' : ''}>${s}${s === 1 ? ' Eigenlabor' : s === 2 ? ' Fremdlabor' : ''} · ${aktiv?.mitPreis[s - 1] ?? 0} Preise</option>`).join('')
  }
  const listen = listenVon('BEB', k?.wahl.liste, k?.vorschlag?.liste)
  const spalten = spaltenVon(k?.wahl.liste, k?.wahl.spalte)
  const belListen = listenVon('BEL', k?.wahl.belListe, k?.vorschlagKasse?.liste)
  return `
        <fieldset class="katalog">
          <legend>Preise &amp; Positionen aus ${esc(p)}</legend>
          <p class="pvs-info">${k
            ? `Stand ${esc(zeit(k.stand))}: ${mal(k.anzahl.bel ?? 0, 'BEL-Preis', 'BEL-Preise')}${k.anzahl.bel ? ` (${esc(k.belListeName)})` : ''}, ${mal(k.anzahl.eigenlabor, 'Eigenlabor-Preis', 'Eigenlabor-Preise')} (${esc(k.listeName)}), ${mal(k.anzahl.material, 'Material', 'Materialien')}, ${mal(k.anzahl.goz, 'eigene GOZ-/Analogposition', 'eigene GOZ-/Analogpositionen')}, ${mal(k.anzahl.kuerzel, 'Kürzel', 'Kürzel')}, ${mal(k.anzahl.komplexe, 'Komplex', 'Komplexe')}.`
            : `Noch nicht übernommen. PlanR liest Eigenlabor-Preise (BEL und BEB), Materialkürzel, eigene GOZ-/Analogpositionen mit Faktor und die privaten Kürzel/Komplexe aus ${esc(p)} und legt sie hier an.`}</p>
          ${summe && (summe.neu || summe.geaendert || summe.entfallen) ? `<p class="pvs-info">Letzte Änderung: ${summe.neu} neu, ${summe.geaendert} geändert, ${summe.entfallen} entfallen.</p>` : ''}
          ${k && k.listen.length ? `${belListen ? `<div class="katalog-wahl">
            <label class="feld">Kasse · BEL-Preisliste<select data-kat-belliste>${belListen}</select></label>
            <label class="feld">Preisspalte<select data-kat-belspalte>${spaltenVon(k.wahl.belListe, k.wahl.belSpalte)}</select></label>
          </div>` : ''}
          <div class="katalog-wahl">
            <label class="feld">Privat · BEB-Preisliste<select data-kat-liste>${listen}</select></label>
            <label class="feld">Preisspalte<select data-kat-spalte>${spalten}</select></label>
          </div>
          <label class="schalter">
            <input type="checkbox" data-kat-faktoren${k.wahl.faktoren ? ' checked' : ''}>
            <span><b>GOZ-Faktoren der Praxis</b><small>${mal(k.anzahl.faktoren, 'voreingestellter Faktor', 'voreingestellte Faktoren')} aus ${esc(p)} übernehmen.</small></span>
          </label>` : ''}
          <div class="katalog-fuss">
            <small>Läuft automatisch, sobald ein HKP aus ${esc(p)} Positionen enthält, die PlanR nicht kennt.</small>
            <button type="button" class="import-knopf" data-kat-abgleich${katalogLaeuft ? ' disabled' : ''}>${katalogLaeuft ? 'Wird übernommen …' : k ? 'Erneut abgleichen' : 'Preise &amp; Positionen übernehmen'}</button>
          </div>
        </fieldset>`
}

async function katalogSenden(body: Record<string, unknown>) {
  katalogLaeuft = true
  zeichnen()
  const d = await apiJson<{ info?: KatalogInfo }>('/api/praxiskatalog', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  })
  katalogLaeuft = false
  if (d.ok && d.info) {
    katalog = d.info
    melden(body.abgleich ? `Preise & Positionen aus ${d.info.pvs} übernommen.` : 'Auswahl übernommen.')
  } else melden(d.meldung || 'Das hat gerade nicht geklappt.')
  zeichnen()
}

/** `offen`: Maske bleibt stehen – die PVS-Wahl gilt sofort, ohne eigenen Speichern-Klick. */
async function einstellungenSpeichern(offen = false) {
  try {
    const r = await fetch('/api/einstellungen', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(entwurf),
    })
    const d = await r.json() as { ok: boolean; einstellungen?: Einstellungen; meldung?: string }
    if (!d.ok || !d.einstellungen) {
      if (offen) { entwurf = einstellungen; zeichnen() }
      return melden(d.meldung || 'Speichern hat nicht geklappt.')
    }
    einstellungen = entwurf = d.einstellungen
    const p = pvsVon(einstellungen.pvs)
    if (offen) {
      await katalogLaden()
      zeichnen()
      return melden(p ? `Praxisprogramm umgestellt: ${p.name}. Alles in PlanR arbeitet jetzt damit.` : 'Kein Praxisprogramm gewählt.')
    }
    auswahlSchliessen()
    melden(p ? `Gespeichert: ${p.name}, Verbindung ${einstellungen.bridge ? 'an' : 'aus'}.` : 'Gespeichert: kein PVS gewählt.')
  } catch {
    melden('Keine Verbindung.')
  }
}

const CLARA_WERKZEUG: Record<string, string> = {
  search_patient: 'Patient suchen',
  hkp_befund: 'Befund',
  hkp_plan_rechnen: 'Plan rechnen',
  hkp_fall_rechnen: 'Rechnung rechnen',
  hkp_plan_ablegen: 'Plan ablegen',
  hkp_overview: 'Pläne lesen',
  plan_uebersicht: 'Übersicht',
  hkp_details: 'Plan lesen',
  hkp_position_check: 'Position prüfen',
  hkp_position_change: 'Position ändern',
  hkp_ausfuehrung_aendern: 'Ausführung ändern',
  undo_last_action: 'Rückgängig',
  abrechnung_frage: 'Abrechnung',
  welt_wissen: 'Recherche',
}
const CLARA_NEU_LADEN = new Set(['hkp_befund', 'hkp_plan_ablegen', 'hkp_ausfuehrung_aendern', 'hkp_position_change', 'undo_last_action'])

function claraSitzung(): string {
  const key = 'planr-clara-sitzung'
  let id = sessionStorage.getItem(key) || ''
  if (!/^[A-Za-z0-9_-]{6,40}$/.test(id)) {
    id = `c${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36)}`.slice(0, 40)
    sessionStorage.setItem(key, id)
  }
  return id
}

function claraSpalte(): HTMLElement {
  let el = document.getElementById('clara-spalte')
  if (!el) {
    el = document.createElement('div')
    el.id = 'clara-spalte'
    const verlauf = document.createElement('div')
    verlauf.id = 'clara-verlauf'
    const agenten = document.createElement('div')
    agenten.id = 'clara-agenten'
    const ruhe = document.createElement('article')
    ruhe.id = 'clara-ruhe'
    ruhe.className = 'agent fertig'
    const kopf = document.createElement('div')
    kopf.className = 'agent-kopf'
    const led = document.createElement('i')
    led.className = 'led'
    const nameEl = document.createElement('strong')
    nameEl.textContent = 'Clara'
    kopf.append(led, nameEl)
    ruhe.append(kopf)
    const zu = document.createElement('button')
    zu.type = 'button'
    zu.className = 'clara-zu'
    zu.dataset.claraZu = '1'
    zu.setAttribute('aria-label', 'Antworten schließen')
    zu.textContent = '×'
    el.append(zu, verlauf, agenten, ruhe)
  }
  return el
}

let kastenNr = 0

/** Dieselbe Zahnkarte wie der Zahn-Knopf in der Liste, nicht der aus dem Satz nachgebaute Befund. */
async function befundDerListe(patient: string, ersatz: Record<string, string>) {
  const r = await apiJson<{ befund?: { zaehne?: Record<string, string> } }>(`/api/befund?patient=${encodeURIComponent(patient)}`)
  const zaehne = r.befund?.zaehne
  befundImChat(zaehne && Object.keys(zaehne).length ? zaehne : ersatz)
}

/** Befund im Chat: dieselbe Karte wie in der Liste, nur zum Ansehen. */
function befundImChat(schema: Record<string, string>) {
  document.querySelector('.befund-blick')?.remove()
  const dlg = document.createElement('div')
  dlg.className = 'wahl befund-blick'
  dlg.setAttribute('role', 'dialog')
  dlg.setAttribute('aria-modal', 'true')
  dlg.setAttribute('aria-label', 'Befund')
  const zelle = (z: string) => {
    const c = schema[z] || ''
    const klasse = c === 'f' ? 'bz-zahn fehlt' : 'bz-zahn'
    return `<div class="${klasse}"><b>${esc(c) || '&nbsp;'}</b></div>`
  }
  const nummern = (zs: string[]) => zs.map((z) => `<span class="bz-nr">${z}</span>`).join('')
  dlg.innerHTML = `
    <button type="button" class="wahl-grund" data-zu aria-label="Schließen"></button>
    <div class="wahl-karte befund-karte">
      <div class="wahl-kopf">
        <h2>Befund (01)</h2>
        <button type="button" data-zu aria-label="Schließen">✕</button>
      </div>
      <div class="bz-schema">
        <div class="bz-reihe">${OK.map(zelle).join('')}</div>
        <div class="bz-reihe nr">${nummern(OK)}</div>
        <div class="bz-mitte"></div>
        <div class="bz-reihe nr">${nummern(UK)}</div>
        <div class="bz-reihe">${UK.map(zelle).join('')}</div>
      </div>
    </div>`
  const zu = () => {
    dlg.remove()
    document.removeEventListener('keydown', taste)
  }
  const taste = (ev: KeyboardEvent) => { if (ev.key === 'Escape') zu() }
  document.addEventListener('keydown', taste)
  dlg.querySelectorAll('[data-zu]').forEach((k) => k.addEventListener('click', zu))
  document.body.append(dlg)
}

function claraKasten(roh: { art?: string; titel?: string; hinweis?: string; text?: string; gruppen?: { frage?: string; punkte?: unknown; mehrere?: boolean }[]; patient?: string }) {
  const verlauf = document.getElementById('clara-verlauf')
  if (!verlauf) return
  const art = roh.art === 'befund' || roh.art === 'wahl' ? roh.art : ''
  if (!art) return
  const gruppen: KastenGruppe[] = []
  for (const g of roh.gruppen || []) {
    const punkte = Array.isArray(g?.punkte)
      ? g.punkte.filter((p): p is string => typeof p === 'string' && !!p.trim()).slice(0, 8)
      : []
    if (!punkte.length) continue
    gruppen.push({ frage: String(g?.frage || '').slice(0, 180), punkte, mehrere: !!g?.mehrere })
  }
  const text = typeof roh.text === 'string' ? roh.text.slice(0, 1200) : ''
  if (art === 'befund' && !text) return
  if (art === 'wahl' && !gruppen.length) return
  const kasten: Kasten = {
    art,
    titel: String(roh.titel || (art === 'befund' ? 'Befund' : 'Frage')).slice(0, 40),
    hinweis: String(roh.hinweis || '').slice(0, 180),
    text,
    gruppen,
  }
  const schema = kasten.art === 'befund' ? schemaVon(kasten.text || '') : {}
  const patient = typeof roh.patient === 'string' && /^\d{1,9}$/.test(roh.patient) ? roh.patient : ''
  if (Object.keys(schema).length > 0 || patient) {
    if (patient) void befundDerListe(patient, schema)
    else befundImChat(schema)
    return
  }
  const n = ++kastenNr
  const el = document.createElement('form')
  el.className = 'kasten'
  const kopf = document.createElement('h3')
  kopf.textContent = kasten.titel
  el.append(kopf)
  if (kasten.hinweis) {
    const hinweis = document.createElement('p')
    hinweis.textContent = kasten.hinweis
    el.append(hinweis)
  }
  let feld: HTMLTextAreaElement | null = null
  if (kasten.art === 'befund') {
    feld = document.createElement('textarea')
    feld.value = kasten.text || ''
    feld.rows = 4
    el.append(feld)
  }
  const wahlen: HTMLInputElement[][] = []
  for (const [i, g] of (kasten.gruppen || []).entries()) {
    const satz = document.createElement('fieldset')
    const legende = document.createElement('legend')
    legende.textContent = g.frage
    satz.append(legende)
    const inputs: HTMLInputElement[] = []
    for (const punkt of g.punkte) {
      const label = document.createElement('label')
      const input = document.createElement('input')
      input.type = g.mehrere ? 'checkbox' : 'radio'
      input.name = `kasten-${n}-${i}`
      input.value = punkt
      const span = document.createElement('span')
      span.textContent = punkt
      label.append(input, span)
      satz.append(label)
      inputs.push(input)
    }
    wahlen.push(inputs)
    el.append(satz)
  }
  const fehler = document.createElement('p')
  fehler.className = 'kasten-fehler'
  fehler.hidden = true
  const knopf = document.createElement('button')
  knopf.type = 'submit'
  knopf.textContent = 'Übernehmen'
  el.append(fehler, knopf)
  el.addEventListener('submit', (ev) => {
    ev.preventDefault()
    if (claraLaeuft || el.classList.contains('erledigt')) return
    const gewaehlt = wahlen.map((inputs) => inputs.filter((input) => input.checked).map((input) => input.value))
    const satz = kastenSatz(kasten, feld?.value || '', gewaehlt)
    if (!satz) {
      fehler.hidden = false
      fehler.textContent = kasten.art === 'befund' && !(feld?.value || '').trim()
        ? 'Der Befund ist leer.'
        : 'Bitte eine Möglichkeit anklicken.'
      return
    }
    el.classList.add('erledigt')
    feld?.setAttribute('readonly', 'true')
    el.querySelectorAll<HTMLButtonElement>('.bz-zahn, .bz-wahl button').forEach((knopfZahn) => { knopfZahn.disabled = true })
    for (const inputs of wahlen) for (const input of inputs) input.disabled = true
    knopf.disabled = true
    void claraSenden(satz)
  })
  verlauf.append(el)
  verlauf.scrollTop = verlauf.scrollHeight
  if (planBlick) {
    agentFenster(true)
    claraAufklappen()
  }
}

type RechnungZeile = { text?: string; summe?: boolean }

// Zeilen kommen aus der MAS-Karte als "Teil · Position · Anzahl · Betrag" bzw. "Teil · Gesamt 113,43 €".
function claraRechnung(roh: { tag?: string; titel?: string; untertitel?: string; zeilen?: unknown; fuss?: string }) {
  const verlauf = document.getElementById('clara-verlauf')
  if (!verlauf) return
  const zeilen = Array.isArray(roh.zeilen)
    ? roh.zeilen.filter((z): z is RechnungZeile => !!z && typeof (z as RechnungZeile).text === 'string').slice(0, 30)
    : []
  if (!zeilen.length) return
  const el = document.createElement('article')
  el.className = 'kasten rechnung'
  const kopf = document.createElement('h3')
  kopf.textContent = String(roh.titel || 'Rechnung').slice(0, 80)
  if (roh.tag) {
    const tag = document.createElement('span')
    tag.className = 'rechnung-tag'
    tag.textContent = String(roh.tag).slice(0, 40)
    kopf.append(tag)
  }
  el.append(kopf)
  if (roh.untertitel) {
    const unter = document.createElement('p')
    unter.textContent = String(roh.untertitel).slice(0, 160)
    el.append(unter)
  }
  const liste = document.createElement('div')
  liste.className = 'rechnung-zeilen'
  let teil = ''
  for (const z of zeilen) {
    const stuecke = String(z.text).split(' · ')
    const name = stuecke.length > 1 ? stuecke[0] : ''
    if (name && name !== teil) {
      teil = name
      const h = document.createElement('div')
      h.className = 'rechnung-teil'
      h.textContent = name
      liste.append(h)
    }
    const rest = name ? stuecke.slice(1) : stuecke
    let links = rest.join(' · ')
    let betrag = ''
    if (z.summe) {
      const m = links.match(/^(.*\S)\s+(-?[\d.]+,\d{2}\s€)$/)
      if (m) { links = m[1]; betrag = m[2] }
    } else if (rest.length > 1 && rest[rest.length - 1].endsWith('€')) {
      betrag = rest[rest.length - 1]
      links = rest.slice(0, -1).join(' · ')
    }
    const zeile = document.createElement('div')
    zeile.className = z.summe ? 'rechnung-zeile summe' : 'rechnung-zeile'
    const text = document.createElement('span')
    text.textContent = links
    const geld = document.createElement('b')
    geld.textContent = betrag
    zeile.append(text, geld)
    liste.append(zeile)
  }
  el.append(liste)
  if (roh.fuss) {
    const fuss = document.createElement('p')
    fuss.className = 'rechnung-fuss'
    fuss.textContent = String(roh.fuss).slice(0, 160)
    el.append(fuss)
  }
  verlauf.append(el)
  verlauf.scrollTop = verlauf.scrollHeight
  if (planBlick) {
    agentFenster(true)
    claraAufklappen()
  }
}

function claraBlase(rolle: 'ich' | 'clara', text: string, ersetzen = false) {
  const verlauf = document.getElementById('clara-verlauf')
  if (!verlauf) return
  let el = ersetzen ? verlauf.querySelector<HTMLElement>(':scope > .blase.clara.aktuell') : null
  if (!el) {
    el = document.createElement('p')
    el.className = `blase ${rolle}${ersetzen ? ' aktuell' : ''}`
    verlauf.append(el)
  }
  el.textContent = text
  verlauf.scrollTop = verlauf.scrollHeight
}

function claraAgentWeg() {
  document.getElementById('clara-agenten')?.replaceChildren()
}

function claraAgent(stand: 'wartet' | 'fertig', titel: string, zeile: string) {
  const box = document.getElementById('clara-agenten')
  if (!box) return
  box.replaceChildren()
  const karte = document.createElement('article')
  karte.className = `agent ${stand}`
  const kopf = document.createElement('div')
  kopf.className = 'agent-kopf'
  const led = document.createElement('i')
  led.className = 'led'
  const nameEl = document.createElement('strong')
  nameEl.textContent = titel
  const meta = document.createElement('span')
  meta.textContent = zeile
  kopf.append(led, nameEl, meta)
  karte.append(kopf)
  if (stand === 'wartet') {
    const balken = document.createElement('div')
    balken.className = 'balken'
    balken.append(document.createElement('i'))
    karte.append(balken)
  }
  box.append(karte)
}

function agentZiehen(spalte: HTMLElement) {
  if (spalte.dataset.zieh) return
  spalte.dataset.zieh = '1'
  let zug: { dx: number; dy: number } | null = null
  spalte.addEventListener('mousedown', (ev) => {
    if (!document.body.classList.contains('plan-offen') || !spalte.classList.contains('clara-auf') || ev.button !== 0) return
    const ziel = ev.target as HTMLElement
    if (ziel.closest('button, a, input, textarea, .blase, .kasten')) return
    const r = spalte.getBoundingClientRect()
    zug = { dx: ev.clientX - r.left, dy: ev.clientY - r.top }
    spalte.classList.add('zieht')
    ev.preventDefault()
  })
  window.addEventListener('mousemove', (ev) => {
    if (!zug) return
    const x = Math.max(8, Math.min(ev.clientX - zug.dx, window.innerWidth - spalte.offsetWidth - 8))
    const y = Math.max(8, Math.min(ev.clientY - zug.dy, window.innerHeight - spalte.offsetHeight - 8))
    spalte.style.left = `${x}px`
    spalte.style.top = `${y}px`
    spalte.style.bottom = 'auto'
    spalte.style.right = 'auto'
  })
  window.addEventListener('mouseup', () => {
    zug = null
    spalte.classList.remove('zieht')
  })
}

function agentFenster(zeigen: boolean) {
  const spalte = claraSpalte()
  spalte.classList.toggle('agent-weg', !zeigen)
  if (zeigen) sessionStorage.removeItem('planr-agent-weg')
  else sessionStorage.setItem('planr-agent-weg', '1')
  if (zeigen) claraBuendig()
}

function claraZeile(): HTMLFormElement {
  let form = document.getElementById('clara-zeile') as HTMLFormElement | null
  if (!form) {
    form = document.createElement('form')
    form.id = 'clara-zeile'
    form.hidden = true
    form.method = 'dialog'
    const liste = document.createElement('button')
    liste.type = 'button'
    liste.dataset.liste = ''
    liste.hidden = true
    liste.textContent = 'Zur Liste'
    const feld = document.createElement('input')
    feld.type = 'text'
    feld.placeholder = 'KVA in Prosa, Frage oder Änderung …'
    feld.autocomplete = 'off'
    feld.enterKeyHint = 'send'
    const senden = document.createElement('button')
    senden.type = 'submit'
    senden.textContent = 'Senden'
    form.append(liste, feld, senden)
  }
  return form
}

/** Einzeilige Clara sitzt auf derselben Kante wie die KI-Zeile. Aufgeklappt wächst sie nach oben. */
function claraBuendig() {
  const spalte = document.getElementById('clara-spalte')
  const zeile = document.getElementById('clara-zeile')
  if (!spalte || !zeile || !document.body.classList.contains('plan-offen') || spalte.classList.contains('agent-weg')) return
  const r = zeile.getBoundingClientRect()
  if (r.height < 10 || r.width < 10) return
  if (claraMobil()) {
    const rand = 10
    spalte.style.left = `${rand}px`
    spalte.style.right = `${rand}px`
    spalte.style.top = 'auto'
    spalte.style.width = 'auto'
    spalte.style.bottom = `${Math.max(8, window.innerHeight - r.top + 8)}px`
    if (spalte.classList.contains('clara-auf')) {
      spalte.style.height = 'auto'
      spalte.style.maxHeight = `${Math.max(180, r.top - 12)}px`
    } else {
      spalte.style.height = '0'
      spalte.style.maxHeight = '0'
    }
    return
  }
  const links = 16
  spalte.style.left = `${links}px`
  spalte.style.top = 'auto'
  spalte.style.right = 'auto'
  spalte.style.bottom = `${Math.max(0, window.innerHeight - r.bottom)}px`
  spalte.style.width = `${Math.max(160, r.left - links - 8)}px`
  if (spalte.classList.contains('clara-auf')) {
    spalte.style.height = 'auto'
    spalte.style.maxHeight = `${Math.max(r.height, r.top - 12)}px`
  } else {
    spalte.style.height = `${r.height}px`
    spalte.style.maxHeight = ''
  }
}

function claraMobil(): boolean {
  return window.matchMedia('(max-width: 840px)').matches
}

/** Handy: Antworten als Karte über der Chatzeile. Tippen auf die Zeile zeigt sie, Tippen daneben blendet sie aus. */
function claraLesen(an: boolean) {
  if (!claraMobil()) {
    document.body.classList.remove('clara-lesen')
    return
  }
  document.body.classList.toggle('clara-lesen', an)
  if (!an) return
  const verlauf = document.getElementById('clara-verlauf')
  if (verlauf) verlauf.scrollTop = verlauf.scrollHeight
}

function claraOverlay() {
  if (document.body.dataset.claraOverlay) return
  document.body.dataset.claraOverlay = '1'
  document.addEventListener('pointerdown', (ev) => {
    if (!claraMobil()) return
    const ziel = ev.target instanceof Node ? ev.target : null
    const zeile = document.getElementById('clara-zeile')
    const spalte = document.getElementById('clara-spalte')
    const getroffen = ziel instanceof Element ? ziel : ziel?.parentElement ?? null
    if (getroffen?.closest('[data-clara-zu]')) {
      claraLesen(false)
      return
    }
    if (ziel && ((zeile && zeile.contains(ziel)) || (spalte && spalte.contains(ziel)))) {
      claraLesen(true)
      return
    }
    claraLesen(false)
  }, true)
  window.addEventListener('resize', () => {
    if (!claraMobil()) document.body.classList.remove('clara-lesen')
    const spalte = document.getElementById('clara-spalte')
    if (!spalte || document.body.classList.contains('plan-offen')) return
    if (claraMobil()) document.body.append(spalte)
    else document.querySelector('.filter')?.append(spalte)
  })
}

function claraAufklappen() {
  if (!planBlick) return
  const spalte = claraSpalte()
  if (spalte.classList.contains('agent-weg')) return
  spalte.classList.add('clara-auf')
  claraBuendig()
}

function claraEinklappen() {
  const spalte = document.getElementById('clara-spalte')
  if (spalte?.classList.contains('clara-auf')) {
    spalte.classList.remove('clara-auf')
    claraBuendig()
  }
  claraLesen(false)
}

function planRahmenLauschen(frame: HTMLIFrameElement) {
  const an = () => {
    try {
      const win = frame.contentWindow as (Window & { __planrBlick?: boolean }) | null
      if (!win || win.__planrBlick) return
      win.__planrBlick = true
      win.addEventListener('pointerdown', claraEinklappen, true)
      win.addEventListener('scroll', claraEinklappen, true)
    } catch {
      /* andere Herkunft: der Plan meldet Klick und Scroll selbst */
    }
  }
  if (!frame.dataset.blick) {
    frame.dataset.blick = '1'
    frame.addEventListener('load', an)
  }
  an()
}

let claraPlan = ''

function claraLeiste() {
  document.documentElement.classList.remove('hp-html')
  document.body.classList.remove('hp-body')
  document.body.classList.add('planr-app')
  document.body.classList.toggle('plan-offen', !!planBlick)
  const spalte = claraSpalte()
  if (planBlick || claraMobil()) document.body.append(spalte)
  else document.querySelector('.filter')?.append(spalte)
  if (planBlick && sessionStorage.getItem('planr-agent-weg') === '1') spalte.classList.add('agent-weg')
  else spalte.classList.remove('agent-weg')
  agentZiehen(spalte)
  const planKey = planBlick ? `${planBlick.modul}~${planBlick.nummer}` : ''
  if (planKey !== claraPlan) {
    claraPlan = planKey
    spalte.classList.remove('clara-auf')
  }
  if (!planBlick) {
    spalte.style.left = ''
    spalte.style.top = ''
    spalte.style.right = ''
    spalte.style.bottom = ''
    spalte.style.width = ''
    spalte.style.height = ''
    spalte.style.maxHeight = ''
  }
  const form = claraZeile()
  const slot = document.getElementById('clara-slot')
  if (!slot) return
  slot.append(form)
  form.hidden = false
  const zurueck = form.querySelector<HTMLButtonElement>('[data-liste]')
  if (zurueck) zurueck.hidden = !planBlick
  if (planBlick) {
    claraBuendig()
    requestAnimationFrame(claraBuendig)
  }
  claraOverlay()
  if (form.dataset.an) return
  form.dataset.an = '1'
  const feld = form.querySelector('input')
  const historie: string[] = []
  let zeiger = -1
  let entwurf = ''
  feld?.addEventListener('focus', () => {
    claraAufklappen()
    claraLesen(true)
  })
  feld?.addEventListener('input', () => {
    if (zeiger < 0) entwurf = feld.value
    claraAufklappen()
  })
  feld?.addEventListener('keydown', (ev) => {
    if (ev.key !== 'ArrowUp' && ev.key !== 'ArrowDown') return
    if (ev.altKey || ev.ctrlKey || ev.metaKey || !feld) return
    if (ev.key === 'ArrowUp') {
      if (!historie.length) return
      ev.preventDefault()
      if (zeiger < 0) entwurf = feld.value
      const naechster = zeiger < 0 ? historie.length - 1 : Math.max(0, zeiger - 1)
      zeiger = naechster
      feld.value = historie[zeiger]
    } else {
      if (zeiger < 0) return
      ev.preventDefault()
      zeiger += 1
      if (zeiger >= historie.length) {
        zeiger = -1
        feld.value = entwurf
      } else feld.value = historie[zeiger]
    }
    const ende = feld.value.length
    feld.setSelectionRange(ende, ende)
  })
  form.addEventListener('submit', (ev) => {
    ev.preventDefault()
    const feld = form.querySelector('input')
    const text = feld?.value.trim() || ''
    if (!text || claraLaeuft) return
    if (historie[historie.length - 1] !== text) historie.push(text)
    zeiger = -1
    entwurf = ''
    if (feld) feld.value = ''
    void claraSenden(text)
  })
  zurueck?.addEventListener('click', planSchliessen)
}

/** „öffne den Plan Zaharia“ öffnet die Kachel. null = kein Öffnen-Satz. */
async function planPerNamenOeffnen(text: string): Promise<string | null> {
  const nadel = planNameGesucht(text)
  if (!nadel) return null
  const finden = (worte: string[]) => plaene.filter((p) => {
    const hay = `${p.patient} ${planSchein(p)} ${p.nummer}`.toLowerCase()
    return worte.every((w) => hay.includes(w))
  })
  let treffer = finden(nadel.toLowerCase().split(/\s+/).filter(Boolean))
  const patientNr = treffer.length ? '' : nummerAusSuche(nadel)
  if (patientNr) {
    // Patientennummer aus dem Praxisprogramm: die Pläne tragen den Namen, nicht die Nummer.
    const r = await apiJson<{ patienten?: { vorname: string; name: string }[] }>(`/api/pvs/patienten?q=${encodeURIComponent(patientNr)}`).catch(() => null)
    if (!r?.ok) return `Ich finde keinen Plan zu „${nadel}“.`
    const wer = r.patienten?.length === 1 ? r.patienten[0] : null
    if (!wer) return `Zur Patientennummer ${patientNr} finde ich im Praxisprogramm keinen Patienten.`
    treffer = finden(`${wer.vorname} ${wer.name}`.toLowerCase().split(/\s+/).filter(Boolean))
    if (!treffer.length) return `Für ${wer.vorname} ${wer.name} (Nr. ${patientNr}) gibt es noch keinen Plan.`
  }
  if (!treffer.length) return `Ich finde keinen Plan zu „${nadel}“.`
  if (treffer.length > 1) {
    const liste = treffer.slice(0, 4).map((p) => `${p.patient}, ${planSchein(p)}, ${STATUS[p.status] || p.status}`).join('; ')
    return `Dazu gibt es mehrere Pläne: ${liste}. Welchen soll ich öffnen?`
  }
  const p = treffer[0]
  const url = planUrl(p)
  if (!url) return `Den Plan von ${p.patient} kann ich von hier nicht öffnen.`
  const status = STATUS[p.status] || p.status
  if (planBlick?.modul === p.modul && planBlick.nummer === p.nummer) return `Der Plan von ${p.patient} ist schon offen (${status}).`
  planGespraechVergessen()
  planLeisteLeeren()
  planBlick = { url, titel: p.patient, nummer: p.nummer, modul: p.modul }
  planBezeichnung = p.bezeichnung || ''
  urlSetzen('push')
  zeichnen()
  return `Ich öffne den Plan von ${p.patient} (${status}).`
}

async function claraSenden(text: string) {
  claraLaeuft = true
  if (planBlick) {
    agentFenster(true)
    claraAufklappen()
  }
  document.querySelectorAll('.blase.clara.aktuell').forEach((el) => el.classList.remove('aktuell'))
  claraBlase('ich', text)
  claraAgent('wartet', 'Clara', 'wartet')
  const plan = planBlick ? { patient: planBlick.titel, nummer: planBlick.nummer, modul: planBlick.modul } : undefined
  let gesagt = ''
  let neuLaden = false
  try {
    const geoeffnet = await planPerNamenOeffnen(text)
    if (geoeffnet) {
      claraBlase('clara', geoeffnet, true)
      claraAgent('fertig', 'Plan', 'offen')
      return
    }
    const fenster = planBlick ? document.querySelector<HTMLIFrameElement>('.plan-rahmen')?.contentWindow : null
    if (fenster && planBlick) {
      const planKey = `${planBlick.modul}~${planBlick.nummer}`
      claraAgent('wartet', 'Plan', 'liest den Plan')
      const ki = await planKiZug(fenster, text, planKey)
      if (ki) {
        claraBlase('clara', ki.text, true)
        claraAgent('fertig', 'Plan', ki.geaendert ? 'geändert' : 'fertig')
        return
      }
      const antwort = await planArbeit(fenster, text, planKey)
      if (antwort) {
        claraBlase('clara', antwort.text, true)
        claraAgent('fertig', 'Plan', 'fertig')
        return
      }
    }
    // Nur auf der Übersicht: Zahlen je Spaltenkombination, damit Clara Fragen zur Liste beantworten und sie filtern kann.
    const aufUebersicht = !planBlick && planSicht !== 'offen'
    const uebersicht = aufUebersicht ? uebersichtPruefen(uebersichtZaehlen(plaene, !!(name.trim() || tag))) : null
    const r = await fetch('/api/clara/text', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, sitzung: claraSitzung(), plan, ...(uebersicht ? { uebersicht } : {}) }),
    })
    if (!r.ok || !r.body) throw new Error('weg')
    const reader = r.body.getReader()
    const dec = new TextDecoder()
    let rest = ''
    const zug = (z: string) => {
      if (!z.trim()) return
      const ev = JSON.parse(z) as {
        type?: string; werkzeug?: string; stand?: string; text?: string
        art?: string; titel?: string; hinweis?: string
        gruppen?: { frage?: string; punkte?: unknown; mehrere?: boolean }[]
        tag?: string; untertitel?: string; zeilen?: unknown; fuss?: string
        filter?: unknown
      }
      const titel = CLARA_WERKZEUG[ev.werkzeug || ''] || ev.werkzeug || 'Clara'
      if (ev.type === 'agent' && ev.stand === 'wartet') claraAgent('wartet', titel, 'wartet')
      else if (ev.type === 'agent' && ev.stand === 'fertig') {
        claraAgent('fertig', titel, 'fertig')
        if (CLARA_NEU_LADEN.has(ev.werkzeug || '')) neuLaden = true
      } else if (ev.type === 'box') {
        claraKasten(ev)
      } else if (ev.type === 'rechnung') {
        claraRechnung(ev)
      } else if (ev.type === 'uebersicht') {
        // Gilt nur für die Liste, zu der die Zahlen gehörten. Ein Ereignis mit unbekanntem Feld oder Wert gilt nicht.
        const filter = spaltenFilterLesen(ev.filter)
        if (filter && uebersicht && !planBlick && planSicht !== 'offen') spaltenFilterSetzen(filter)
      } else if (ev.type === 'sage' && ev.text) {
        gesagt = ev.text
        claraBlase('clara', gesagt, true)
        claraAgentWeg()
        if (neuLaden && /erledigt:|ist angelegt/i.test(gesagt)) planFrischen = true
        else { neuLaden = false; planFrischen = false }
      } else if (ev.type === 'fehler') {
        gesagt = ev.text || 'Das hat gerade nicht geklappt.'
        claraBlase('clara', gesagt, true)
        claraAgent('fertig', 'Clara', 'nicht erreichbar')
      }
    }
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      rest += dec.decode(value, { stream: true })
      const zeilen = rest.split('\n')
      rest = zeilen.pop() || ''
      for (const z of zeilen) zug(z)
    }
    zug(rest)
    if (!gesagt) {
      claraBlase('clara', 'Dazu habe ich gerade nichts gesagt.', true)
      claraAgent('fertig', 'Clara', 'fertig')
    }
  } catch {
    if (!gesagt) {
      claraBlase('clara', 'Clara ist gerade nicht erreichbar.', true)
      claraAgent('fertig', 'Clara', 'nicht erreichbar')
    }
  } finally {
    claraLaeuft = false
    document.querySelector('#clara-agenten .agent.wartet')?.remove()
    if (neuLaden) void laden().catch(() => {})
  }
}

async function fotoHochladen(datei: File) {
  if (!/^image\/(jpeg|png|webp)$/.test(datei.type)) {
    melden('Bitte ein Foto als JPG, PNG oder WebP.')
    return
  }
  try {
    const blob = await fotoZuschneiden(datei)
    const r = await fetch('/api/profil/foto', { method: 'PUT', headers: { 'Content-Type': 'image/jpeg' }, body: blob })
    const d = await r.json().catch(() => ({})) as { meldung?: string }
    if (!r.ok) { melden(d.meldung || 'Das Foto konnte nicht gespeichert werden.'); return }
    ich.foto = true
    fotoStand = Date.now()
    zeichnen()
  } catch {
    melden('Dieses Bild ließ sich nicht verwenden.')
  }
}

async function fotoEntfernen() {
  const r = await fetch('/api/profil/foto', { method: 'DELETE' }).catch(() => null)
  if (!r?.ok) { melden('Das Foto konnte nicht entfernt werden.'); return }
  ich.foto = false
  zeichnen()
}

/** Kopfzeile des offenen Plans nachziehen, ohne den Plan neu zu laden. */
function planChrome(): boolean {
  const rahmen = document.querySelector<HTMLIFrameElement>('.plan-rahmen')
  if (!planBlick || !rahmen || rahmen.dataset.url !== planBlick.url) return false
  const nav = document.querySelector('.plan-punkte')
  if (!nav) return false
  document.body.classList.add('plan-offen')
  nav.innerHTML = planPunkte.map((p) => `<button type="button" class="plan-punkt${p.id === planAktiv ? ' aktiv' : ''}" data-punkt="${esc(p.id)}">${esc(p.text)}</button>`).join('')
  nav.querySelectorAll<HTMLButtonElement>('[data-punkt]').forEach((b) => b.addEventListener('click', () => {
    const id = b.dataset.punkt || ''
    if (!id) return
    planAktiv = id
    rahmen.contentWindow?.postMessage({ type: 'planr-reiter', id }, '*')
    planChrome()
  }))
  const offen = plaene.find((p) => p.modul === planBlick!.modul && p.nummer === planBlick!.nummer)
  const versendet = offen?.versendet || ''
  let mail = document.querySelector<HTMLButtonElement>('[data-versand]')
  if (planVersand && !mail) {
    nav.insertAdjacentHTML('afterend', `${PDF_KNOPF}<button type="button" class="aktion versand plan-mail${versendet ? ' versendet' : ''}" data-versand title="${esc(versendet || 'Per E-Mail versenden')}" aria-label="Per E-Mail versenden">${versendet ? BRIEF_GESENDET : BRIEF}</button>`)
    mail = document.querySelector<HTMLButtonElement>('[data-versand]')
    mail?.addEventListener('click', () => rahmen.contentWindow?.postMessage({ type: 'planr-versand' }, '*'))
    document.querySelector<HTMLButtonElement>('[data-pdf]')?.addEventListener('click', () => rahmen.contentWindow?.postMessage({ type: 'planr-pdf' }, '*'))
  } else if (!planVersand && mail) { mail.remove(); document.querySelector('[data-pdf]')?.remove() }
  else if (mail) {
    mail.classList.toggle('versendet', !!versendet)
    mail.title = versendet || 'Per E-Mail versenden'
    mail.innerHTML = versendet ? BRIEF_GESENDET : BRIEF
  }
  requestAnimationFrame(claraBuendig)
  return true
}

function sortKopf(spalte: PlanSpalte, klasse: string, text: string): string {
  const an = sortSpalte === spalte
  const richtung = an ? (sortRichtung === 'auf' ? 'ascending' : 'descending') : 'none'
  return `<button type="button" class="${klasse} sp-sort${an ? ` an ${sortRichtung}` : ''}" data-sort="${spalte}" role="columnheader" aria-sort="${richtung}">${esc(text)}</button>`
}

function listeHtml(karten: PlanKarte[]): string {
  const index = new Map(karten.map((p, i) => [p, i]))
  return faelleZusammen(karten).map((block) => {
    if (!block.fall || block.karten.length < 2) return block.karten.map((p) => zeile(p, index.get(p) ?? 0)).join('')
    const summe = block.karten.reduce((s, p) => s + (Number(p.betrag) || 0), 0)
    const kopf = `<div class="zeile fall-kopf" role="row"><span>${esc(block.titel || 'Ein Fall')}</span><span>${block.karten.length} Entwürfe · ${summe.toLocaleString('de-DE', { style: 'currency', currency: 'EUR' })}</span></div>`
    return kopf + block.karten.map((p) => zeile(p, index.get(p) ?? 0, true)).join('')
  }).join('')
}

function zeichnen() {
  if (!ich?.konto) return
  const frisch = planFrischen
  planFrischen = false
  if (!frisch && planChrome()) return
  document.body.classList.toggle('plan-offen', !!planBlick)
  const gespraech = document.getElementById('clara-spalte')
  if (gespraech) document.body.append(gespraech)
  const leiste = document.getElementById('clara-zeile') as HTMLFormElement | null
  if (leiste) {
    leiste.hidden = true
    document.body.append(leiste)
  }
  const alterRahmen = document.querySelector<HTMLIFrameElement>('.plan-rahmen')
  const rahmenBleibt = !frisch && alterRahmen && planBlick && alterRahmen.dataset.url === planBlick.url ? alterRahmen : null
  if (rahmenBleibt) document.body.append(rahmenBleibt)
  const quelle = planSicht === 'offen' ? offenKarten : plaene
  const nachSpalten = planSicht !== 'offen' && spaltenFilterAn(spaltenFilter)
  const nachNameUndTag = planFiltern(quelle, name, planSicht === 'offen' ? '' : tag)
  const gefiltert = nachSpalten ? spaltenFiltern(nachNameUndTag, spaltenFilter) : nachNameUndTag
  const sichtbar = sortSpalte ? planSortieren(gefiltert, sortSpalte, sortRichtung) : gefiltert
  // Mit Spaltenfilter zählt die Liste wie die KI-Zeile: nur Pläne, keine laufenden Befund-Zeilen.
  const gesamt = planSicht === 'offen' ? offenKarten.length : plaene.filter((p) => (nachSpalten ? istPlanZeile(p) : p.status !== 'verworfen')).length
  const ausschnitt = planSicht === 'offen' ? kassenAusschnitt(sichtbar, offenGrenze) : { gezeigt: sichtbar, rest: 0 }
  const planZahl = (sichtbar.length === gesamt
    ? `${gesamt} ${gesamt === 1 ? 'Plan' : 'Pläne'}`
    : `${sichtbar.length} von ${gesamt}`) + (planSicht === 'offen' && offenGekuerzt ? ', die ältesten fehlen' : '')
  const app = document.querySelector<HTMLDivElement>('#app')!
  const fokus = document.activeElement === document.getElementById('name')
  const cursor = fokus ? (document.getElementById('name') as HTMLInputElement).selectionStart : null
  const planArt = planBlick ? (planerZuModul(planBlick.modul)?.titel || 'Plan') : ''
  const offen = planBlick ? plaene.find((p) => p.modul === planBlick!.modul && p.nummer === planBlick!.nummer) : undefined
  const versendet = offen?.versendet || ''
  const punkte = planBlick ? planPunkte.map((p) => `<button type="button" class="plan-punkt${p.id === planAktiv ? ' aktiv' : ''}" data-punkt="${esc(p.id)}">${esc(p.text)}</button>`).join('') : ''
  const frei = offen?.status === 'freigegeben'
  app.innerHTML = `
  ${ich.sudo ? `<div class="sudo-leiste">Kundenkonto von ${esc(ich.konto.email)}. Geöffnet durch ${esc(ich.sudo)}. <button type="button" data-sudo-ende>Zurück zum Eingang</button></div>` : ''}
  <header class="kopf">
    <div class="marke">
      ${planBlick
        ? `<button type="button" class="marke-heim" data-start title="Zur Übersicht"><span class="logo">${logo()}</span><h1>${esc(planArt)}</h1></button><span class="plan-patient">${esc(offen?.patient || planBlick.titel || 'ohne Namen')}</span><span class="plan-bezeichnung">${esc(planBezeichnung || offen?.bezeichnung || '')}</span><span class="plan-befehle"><button type="button" class="plan-befehl primaer" data-plan-speichern>Speichern</button><button type="button" class="plan-befehl" data-plan-loeschen>Löschen</button><button type="button" class="plan-befehl" data-plan-freigeben title="${frei ? 'Freigabe zurücknehmen, der Plan kann wieder geändert werden' : 'Plan freigeben'}">${frei ? 'Zurückholen' : 'Freigeben'}</button></span><button type="button" class="plan-nav" data-nav="zurueck" title="Zurück" aria-label="Zurück">‹</button><button type="button" class="plan-nav" data-nav="vor" title="Vor" aria-label="Vor">›</button>`
        : `<span class="logo">${logo()}</span><div><h1>PlanR</h1><p>Alle gespeicherten Pläne</p></div>`}
      </div>
      <div class="kopf-rechts">
        ${planBlick ? `<nav class="plan-punkte">${punkte}</nav>${planVersand ? `${PDF_KNOPF}<button type="button" class="aktion versand plan-mail${versendet ? ' versendet' : ''}" data-versand title="${esc(versendet || 'Per E-Mail versenden')}" aria-label="Per E-Mail versenden">${versendet ? BRIEF_GESENDET : BRIEF}</button>` : ''}` : ''}
        <div class="kopf-aktionen">
        ${agent?.lokal ? `<span class="ort-marke${agent.verbunden ? '' : ' aus'}" title="Auf diesem PC läuft eine eigene PlanR-Bridge. Dieser Browser und ${esc(assistentin)} arbeiten mit dem Praxisprogramm dieses PCs.">Dieser PC · ${esc(pvsVon(einstellungen.pvs)?.name || 'Praxisprogramm')}${agent.verbunden ? '' : ' – nicht verbunden'}</span>` : ''}
        ${ich.konto.admin ? `<button type="button" class="import-knopf${agent?.verbunden ? '' : ' hervor'}" data-einrichtung title="Praxissystem verbinden: Bridge, Preise &amp; Positionen">${agent?.verbunden || ich.testabo?.probe ? '' : '<i class="punkt"></i>'}<span>Einrichtung</span></button>` : ''}
        ${ich.konto.admin ? `<button type="button" class="import-knopf" data-zuordnung title="GOZ-Ziffern je Behandlung prüfen">Zuordnung</button>` : ''}
        ${ich.konto.email.toLowerCase() === 'superuser@pickadoc.de' ? '<a class="import-knopf" href="#probe-eingang">Kunden</a>' : ''}
        <button type="button" class="import-knopf" data-importe title="Hochgeladene Pläne: Original und Ergebnis – und neuen Plan importieren">Importe</button>
        <button type="button" class="import-knopf" data-training title="HKPs hochladen, eigene GOZ-Analogpositionen, Labor- und Materialpreise"><span>KI-Training</span></button>
        <button type="button" class="neu-knopf mit-symbol" data-import-neu title="${pvsQuelle() ? `Patient in ${esc(pvsQuelle())} suchen: Befund ansehen, neuen Plan erstellen oder HKP übernehmen` : 'Patient suchen und neuen Plan erstellen'} – jeder Plan gehört zu einem Patienten">${LUPE}<span class="chip-lang">Patientensuche</span><span class="chip-kurz">Suche</span></button>
        </div>
        ${kontoMenu({ name: ich.konto.name || ich.konto.email, email: ich.konto.email, admin: ich.konto.admin, abo: aboText(ich), foto: `/api/profil/foto?v=${fotoStand}`, rechnungen: ich.konto.admin && ich.abo === 'planr' })}
    </div>
  </header>
    ${ich.praxen?.length === 0 ? '<p class="freischalt-hinweis">Sie sind angemeldet, aber noch keiner Praxis zugeordnet. Der Praxis-Admin schaltet Sie in PlanR unter Einstellungen → Benutzer frei.</p>' : ''}
    <div class="seite">
      <aside class="filter">
        <div class="filter-kopf">
        <label class="feld">Name
          <input id="name" type="search" placeholder="Patient oder Nummer" value="${esc(name)}" autocomplete="off">
        </label>
        <button type="button" class="datum-knopf" data-datum aria-expanded="${datumAuf ? 'true' : 'false'}">${MONATE[monat]} ${jahr}${tag ? ' · Tag gewählt' : ''}</button>
        <div class="kalender${datumAuf ? '' : ' zu'}">
        <div class="monat">
          <button type="button" data-monat="-1" aria-label="Vorheriger Monat">‹</button>
          <strong>${MONATE[monat]} ${jahr}</strong>
          <button type="button" data-monat="1" aria-label="Nächster Monat">›</button>
        </div>
        <div class="tage">${kalender()}</div>
        </div>
        </div>
      </aside>
  <main>
        ${planBlick
          ? `<iframe class="plan-rahmen" name="planr-rahmen" src="${esc(planBlick.url)}" data-url="${esc(planBlick.url)}" title="${esc(planBlick.titel)}"></iframe>`
          : `${planSichtLeiste(planZahl)}${sichtbar.length
          ? `<div class="liste" role="table">
              <div class="zeile kopfzeile" role="row">
                ${sortKopf('plan', 'sp-art', 'Plan')}
                ${sortKopf('patient', 'sp-patient', 'Patient')}
                ${sortKopf('zeit', 'sp-zeit', planSicht === 'offen' ? 'Datum' : 'Geändert')}
                ${sortKopf('nummer', 'sp-nr', 'Nummer')}
                ${sortKopf('status', 'sp-status', 'Status')}
                <span class="sp-uebertragen">Übertragen</span>
                <span class="sp-genehmigung">Genehmigung</span>
                ${sortKopf('betrag', 'sp-betrag', 'Betrag')}
                ${sortKopf('termin', 'sp-termin', 'Termin')}
                <span class="sp-aktionen"></span>
              </div>
              ${listeHtml(ausschnitt.gezeigt)}
              ${ausschnitt.rest ? `<div class="liste-mehr"><button type="button" class="chip" data-offen-mehr>Weitere ${Math.min(ausschnitt.rest, KASSE_ZEILEN_SCHRITT)} anzeigen</button><span>${ausschnitt.gezeigt.length} von ${sichtbar.length} gezeigt</span></div>` : ''}
            </div>`
          : `<p class="leer">${esc(planSicht === 'offen'
            ? (offenFehler || (offenLaeuft ? `${pvsName()} wird gelesen.` : offenKarten.length ? 'Keine Pläne für diese Auswahl.' : einstellungen.pvs === 'dens' ? `In ${pvsName()} steht kein Plan mit Bewilligungsdatum und ohne Abrechnung.` : `In ${pvsName()} gibt es keinen eingereichten oder genehmigten Plan ohne Abrechnung.`))
            : 'Keine Pläne für diese Auswahl. Gespeicherte Pläne aus HKP, PAR, KB und den anderen Planern erscheinen hier.')}</p>`}`}
  </main>
      <div id="clara-slot"></div>
    </div>
    ${meldung?.erfolg ? `<div class="erfolg" role="status"><div class="erfolg-karte"><b>Plan übertragen</b><p>${esc(meldung.text)}</p><button type="button" data-erfolg-zu>Verstanden</button></div></div>` : meldung ? `<div class="meldung" role="status"><span>${esc(meldung.text)}</span>${meldung.zurueck ? '<button type="button" data-zurueck>Rückgängig</button>' : ''}</div>` : ''}
    ${planBlick ? '' : terminPopup()}
    ${auswahl && neuFuer ? auswahlKarte(neuFuer) : ''}
    ${aboAuf && ich.testabo ? aboKarte() : ''}
    ${einstellungAuf ? einstellungKarte() : ''}
    ${persoenlichAuf ? persoenlichKarte({ name: ich.konto.name || ich.konto.email, email: ich.konto.email, admin: ich.konto.admin, foto: `/api/profil/foto?v=${fotoStand}`, eigen: !!ich.foto }) : ''}`
  const rahmen = app.querySelector<HTMLIFrameElement>('.plan-rahmen')
  if (rahmenBleibt && rahmen) rahmen.replaceWith(rahmenBleibt)
  const aktiverRahmen = rahmenBleibt ?? rahmen
  if (aktiverRahmen) planRahmenLauschen(aktiverRahmen)
  claraLeiste()
  app.querySelectorAll<HTMLAnchorElement>('a.sp-patient').forEach((a) => a.addEventListener('click', (ev) => {
    if (ev.button !== 0 || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return
    ev.preventDefault()
    const naechster = {
      url: a.href,
      titel: (a.textContent || 'Plan').trim(),
      nummer: a.dataset.nummer || '',
      modul: a.dataset.modul || '',
    }
    if (planBlick?.url === naechster.url && planBlick.nummer === naechster.nummer) return
    planGespraechVergessen()
    planLeisteLeeren()
    planBlick = naechster
    planBezeichnung = plaene.find((p) => p.modul === naechster.modul && p.nummer === naechster.nummer)?.bezeichnung || ''
    urlSetzen('push')
    zeichnen()
  }))
  app.querySelectorAll<HTMLButtonElement>('[data-pdf-zeile]').forEach((b) => b.addEventListener('click', () => {
    const p = sichtbar[Number(b.dataset.pdfZeile)]
    if (p) void pdfAusUebersicht(p, b)
  }))
  app.querySelectorAll<HTMLButtonElement>('[data-loeschen]').forEach((b) => b.addEventListener('click', () => {
    const p = sichtbar[Number(b.dataset.loeschen)]
    if (p) void loeschenFragen(p)
  }))
  app.querySelectorAll<HTMLButtonElement>('[data-vorgang-ende]').forEach((b) => b.addEventListener('click', () => {
    const p = sichtbar[Number(b.dataset.vorgangEnde)]
    if (p?.vorgang) void vorgangEnde(p)
  }))
  app.querySelectorAll<HTMLButtonElement>('[data-befund]').forEach((b) => b.addEventListener('click', () => {
    const p = sichtbar[Number(b.dataset.befund)]
    if (p?.kennung) befundOeffnen(p.kennung, p.patient)
  }))
  app.querySelectorAll<HTMLButtonElement>('[data-schritte]').forEach((b) => b.addEventListener('click', () => {
    const p = sichtbar[Number(b.dataset.schritte)]
    if (p) schritteOeffnen(p.modul, p.nummer, p.patient)
  }))
  app.querySelectorAll<HTMLButtonElement>('[data-export]').forEach((b) => b.addEventListener('click', () => {
    const p = sichtbar[Number(b.dataset.export)]
    if (p) void exportieren(p)
  }))
  app.querySelectorAll<HTMLButtonElement>('[data-import]').forEach((b) => b.addEventListener('click', () => {
    const p = sichtbar[Number(b.dataset.import)]
    if (p) importWaehlen(p)
  }))
  app.querySelector<HTMLButtonElement>('[data-start]')?.addEventListener('click', planSchliessen)
  app.querySelectorAll<HTMLButtonElement>('[data-nav]').forEach((b) => b.addEventListener('click', () => {
    const r = b.dataset.nav === 'vor' ? 'vor' : 'zurueck'
    planNav(r)
  }))
  app.querySelectorAll<HTMLButtonElement>('[data-punkt]').forEach((b) => b.addEventListener('click', () => {
    const id = b.dataset.punkt || ''
    if (!id) return
    planAktiv = id
    document.querySelector<HTMLIFrameElement>('.plan-rahmen')?.contentWindow?.postMessage({ type: 'planr-reiter', id }, '*')
    if (!planChrome()) zeichnen()
  }))
  app.querySelector<HTMLButtonElement>('[data-versand]')?.addEventListener('click', () => {
    document.querySelector<HTMLIFrameElement>('.plan-rahmen')?.contentWindow?.postMessage({ type: 'planr-versand' }, '*')
  })
  app.querySelector<HTMLButtonElement>('[data-pdf]')?.addEventListener('click', () => {
    document.querySelector<HTMLIFrameElement>('.plan-rahmen')?.contentWindow?.postMessage({ type: 'planr-pdf' }, '*')
  })
  const planFenster = () => document.querySelector<HTMLIFrameElement>('.plan-rahmen')?.contentWindow
  app.querySelector<HTMLButtonElement>('[data-plan-speichern]')?.addEventListener('click', () => {
    planFenster()?.postMessage({ type: 'planr-speichern' }, '*')
  })
  app.querySelector<HTMLButtonElement>('[data-plan-freigeben]')?.addEventListener('click', () => {
    planFenster()?.postMessage({ type: 'planr-freigeben' }, '*')
  })
  app.querySelector<HTMLButtonElement>('[data-plan-loeschen]')?.addEventListener('click', () => {
    const p = plaene.find((x) => x.modul === planBlick?.modul && x.nummer === planBlick?.nummer)
    if (!p) return
    void loeschenFragen(p).then(() => {
      if (planBlick && !plaene.some((x) => x.modul === planBlick!.modul && x.nummer === planBlick!.nummer)) planSchliessen()
    })
  })
  if (ich.testabo?.probe) {
    app.querySelectorAll<HTMLElement>('[data-einrichtung], [data-zuordnung], [data-training], [data-import-neu]').forEach((k) => {
      k.classList.add('im-abo')
      k.classList.remove('hervor')
      k.title = 'Gehört zum Abo'
    })
  }
  app.querySelector<HTMLButtonElement>('[data-import-neu]')!.addEventListener('click', () => {
    if (probeStoppt('Die Patientensuche')) return
    const ziel = pvsQuelle()
    const getrennt = !!ziel && !['localhost', '127.0.0.1', '[::1]'].includes(location.hostname) && !agent?.verbunden
    patientensucheOeffnen({
      pvsName: ziel,
      pvsHinweis: !getrennt ? undefined : agent
        ? `Die PlanR-Bridge auf dem Praxisserver ist gerade nicht verbunden – die Suche in ${ziel} geht so nur direkt am Praxis-PC.`
        : `Die Suche in ${ziel} über das Internet braucht die PlanR-Bridge auf dem Praxisserver (Einrichtung → Bridge).`,
      planrPlaene,
      planOeffnen: (t) => { if (t.url) planImRahmen({ url: t.url, titel: t.patient, nummer: t.nummer, modul: t.modul }) },
      neuerPlan: neuerPlanFuer,
      befundOeffnen: befundPvs() ? (nr, titel) => befundOeffnen({ patient: nr }, titel) : undefined,
      dateiWaehlen: () => { if (!testaboStoppt()) importWaehlen(null) },
      geoeffnet: async (nr, hinweise) => { if (!testaboStoppt()) await ausPvsOeffnen(nr, hinweise) },
    })
  })
  app.querySelectorAll<HTMLImageElement>('img[data-avatar]').forEach((img) => img.addEventListener('error', () => img.remove()))
  app.querySelector<HTMLButtonElement>('[data-konto]')?.addEventListener('click', (ev) => {
    ev.stopPropagation()
    const menu = app.querySelector<HTMLElement>('.konto-menu')
    const auf = !!menu?.hasAttribute('hidden')
    menu?.toggleAttribute('hidden', !auf)
    app.querySelector('[data-konto]')?.setAttribute('aria-expanded', auf ? 'true' : 'false')
  })
  app.querySelector<HTMLButtonElement>('[data-persoenlich]')?.addEventListener('click', () => {
    persoenlichAuf = true
    auswahl = false
    zeichnen()
  })
  app.querySelectorAll<HTMLButtonElement>('[data-persoenlich-zu]').forEach((b) => b.addEventListener('click', () => {
    persoenlichAuf = false
    zeichnen()
  }))
  app.querySelector<HTMLInputElement>('[data-foto]')?.addEventListener('change', () => {
    const datei = app.querySelector<HTMLInputElement>('[data-foto]')?.files?.[0]
    if (datei) void fotoHochladen(datei)
  })
  app.querySelector<HTMLButtonElement>('[data-foto-weg]')?.addEventListener('click', () => { void fotoEntfernen() })
  app.querySelector<HTMLButtonElement>('[data-einstellungen]')!.addEventListener('click', () => {
    entwurf = einstellungen
    einstellungAuf = true
    persoenlichAuf = false
    auswahl = false
    urlSetzen('push')
    zeichnen()
    void katalogLaden().then(() => { if (einstellungAuf && !katalogLaeuft) zeichnen() })
    if (ich.konto.admin) void benutzerLaden().then((b) => { benutzer = b; if (einstellungAuf) zeichnen() })
    if (ich.konto.admin) void verbundLaden().then(() => { if (einstellungAuf) zeichnen() })
  })
  app.querySelector<HTMLButtonElement>('[data-einrichtung]')?.addEventListener('click', () => { if (!probeStoppt('Die Einrichtung')) void einrichtungZeigen() })
  app.querySelector<HTMLButtonElement>('[data-importe]')?.addEventListener('click', () => void importeOeffnen())
  app.querySelector<HTMLButtonElement>('[data-zuordnung]')?.addEventListener('click', () => {
    if (probeStoppt('Die Zuordnung')) return
    history.replaceState(null, '', `${location.pathname}${location.search}#zuordnung`)
    void zuordnungOeffnen()
  })
  app.querySelector<HTMLButtonElement>('[data-training]')?.addEventListener('click', () => { if (!probeStoppt('Das KI-Training')) trainingOeffnen({ admin: !!ich.konto.admin }) })
  app.querySelector<HTMLButtonElement>('[data-rechnungen]')?.addEventListener('click', () => void rechnungenZeigen())
  app.querySelector<HTMLButtonElement>('[data-sicherung]')?.addEventListener('click', () => {
    app.querySelector<HTMLElement>('.konto-menu')?.setAttribute('hidden', '')
    app.querySelector('[data-konto]')?.setAttribute('aria-expanded', 'false')
    void import('./sicherungSeite').then((s) => s.sicherungOeffnen(sicherungUmfeld()))
  })
  app.querySelector<HTMLButtonElement>('[data-sudo-ende]')?.addEventListener('click', () => {
    void fetch('/api/probe/sudo', { method: 'DELETE' }).then(() => { location.href = '/#probe-eingang' })
  })
  app.querySelector<HTMLButtonElement>('[data-abmelden]')!.addEventListener('click', () => {
    if (confirm(`${ich.konto.email} auf diesem Gerät abmelden?`)) void abmelden()
  })
  const form = app.querySelector<HTMLFormElement>('[data-einst]')
  if (form) {
    form.addEventListener('submit', (ev) => { ev.preventDefault(); void einstellungenSpeichern() })
    form.querySelector<HTMLSelectElement>('[data-pvs]')?.addEventListener('change', (ev) => {
      const pvs = (ev.target as HTMLSelectElement).value
      entwurf = { ...entwurf, pvs, bridge: pvs ? entwurf.bridge : false }
      zeichnen()
      // Globaler Schalter: gilt sofort für Suche, Übernahme, Übergabe, Preise und die Bridge auf dem Praxisserver
      if (ich.konto.admin || pvsWahl) void einstellungenSpeichern(true)
    })
    form.querySelector<HTMLInputElement>('[data-bridge]')!.addEventListener('change', (ev) => {
      entwurf = { ...entwurf, bridge: (ev.target as HTMLInputElement).checked }
      zeichnen()
    })
    form.querySelector<HTMLInputElement>('[data-ordner]')?.addEventListener('input', (ev) => {
      entwurf = { ...entwurf, ordner: (ev.target as HTMLInputElement).value }
      const knopf = form.querySelector<HTMLButtonElement>('button[type=submit]')!
      knopf.disabled = JSON.stringify(entwurf) === JSON.stringify(einstellungen)
    })
    form.querySelectorAll<HTMLInputElement>('[data-zuordnung]').forEach((x) => x.addEventListener('change', async () => {
      const uid = x.dataset.zuordnung!
      const praxen = [...form.querySelectorAll<HTMLInputElement>('[data-zuordnung]')].filter((y) => y.dataset.zuordnung === uid && y.checked).map((y) => Number(y.value))
      const fehler = await benutzerZuordnen(uid, praxen)
      benutzer = await benutzerLaden()
      melden(fehler || 'Zuordnung gespeichert. Sie gilt ab dem nächsten Laden der Seite des Benutzers.')
    }))
    verbundVerdrahten(form, zeichnen, melden)
    form.querySelector<HTMLButtonElement>('[data-kat-abgleich]')?.addEventListener('click', () => void katalogSenden({ abgleich: true }))
    const wahl = () => ({
      liste: Number(form.querySelector<HTMLSelectElement>('[data-kat-liste]')!.value),
      spalte: Number(form.querySelector<HTMLSelectElement>('[data-kat-spalte]')!.value),
      faktoren: form.querySelector<HTMLInputElement>('[data-kat-faktoren]')!.checked,
      ...(form.querySelector('[data-kat-belliste]') ? {
        belListe: Number(form.querySelector<HTMLSelectElement>('[data-kat-belliste]')!.value),
        belSpalte: Number(form.querySelector<HTMLSelectElement>('[data-kat-belspalte]')!.value),
      } : {}),
    })
    form.querySelectorAll('[data-kat-liste], [data-kat-spalte], [data-kat-faktoren], [data-kat-belliste], [data-kat-belspalte]')
      .forEach((x) => x.addEventListener('change', () => void katalogSenden({ wahl: wahl() })))
  }
  app.querySelector<HTMLButtonElement>('[data-zurueck]')?.addEventListener('click', () => {
    const p = meldung?.zurueck
    if (p) void zurueckholen(p)
  })
  app.querySelector('[data-erfolg-zu]')?.addEventListener('click', () => { meldung = null; zeichnen() })
  app.querySelector('.erfolg')?.addEventListener('click', (ev) => {
    if (ev.target === ev.currentTarget) { meldung = null; zeichnen() }
  })
  const feld = document.getElementById('name') as HTMLInputElement
  feld.addEventListener('input', () => {
    name = feld.value
    offenGrenze = KASSE_ZEILEN_SCHRITT
    filterSetzen()
  })
  if (ausschnitt.rest) {
    // Nachladen heißt hier: mehr Zeilen zeichnen. Die Liste ist schon vollständig geladen.
    const mehr = () => {
      // zeichnen() baut die Liste neu auf: Die Stelle, an der gerade gelesen wird, bleibt stehen.
      const oben = app.querySelector('.liste')?.scrollTop ?? 0
      const seite = window.scrollY
      offenGrenze += KASSE_ZEILEN_SCHRITT
      zeichnen()
      const neu = app.querySelector('.liste')
      if (neu) neu.scrollTop = oben
      if (window.scrollY !== seite) window.scrollTo(0, seite)
    }
    app.querySelector('[data-offen-mehr]')?.addEventListener('click', mehr)
    const liste = app.querySelector<HTMLElement>('.liste')
    liste?.addEventListener('scroll', () => {
      if (liste.scrollTop + liste.clientHeight >= liste.scrollHeight - 400) mehr()
    }, { passive: true })
  }
  if (fokus) {
    feld.focus()
    if (cursor != null) feld.setSelectionRange(cursor, cursor)
  }
  app.querySelector<HTMLButtonElement>('[data-datum]')?.addEventListener('click', () => {
    datumAuf = !datumAuf
    zeichnen()
  })
  app.querySelectorAll<HTMLButtonElement>('[data-monat]').forEach((b) => b.addEventListener('click', () => {
    monat += Number(b.dataset.monat)
    if (monat < 0) { monat = 11; jahr -= 1 }
    if (monat > 11) { monat = 0; jahr += 1 }
    zeichnen()
  }))
  app.querySelectorAll<HTMLButtonElement>('[data-tag]').forEach((b) => b.addEventListener('click', () => {
    tag = tag === b.dataset.tag ? '' : (b.dataset.tag || '')
    datumAuf = false
    filterSetzen()
  }))
  app.querySelectorAll<HTMLButtonElement>('[data-sort]').forEach((b) => b.addEventListener('click', () => {
    const spalte = (b.dataset.sort || '') as PlanSpalte
    if (!spalte) return
    if (sortSpalte === spalte) sortRichtung = sortRichtung === 'auf' ? 'ab' : 'auf'
    else { sortSpalte = spalte; sortRichtung = 'auf' }
    offenGrenze = KASSE_ZEILEN_SCHRITT
    zeichnen()
  }))
  app.querySelectorAll<HTMLButtonElement>('[data-sicht]').forEach((b) => b.addEventListener('click', () => {
    const id = b.dataset.sicht || ''
    planSicht = planSicht === id ? '' : id
    urlSetzen('replace')
    if (planSicht === 'offen') void offenLaden()
    else zeichnen()
  }))
  app.querySelectorAll<HTMLButtonElement>('[data-spalte-weg]').forEach((b) => b.addEventListener('click', () => {
    const rest: SpaltenFilter = { ...spaltenFilter }
    delete rest[b.dataset.spalteWeg as Spalte]
    spaltenFilterSetzen(rest)
  }))
  app.querySelectorAll<HTMLButtonElement>('[data-termin]').forEach((b) => b.addEventListener('click', (ev) => {
    ev.preventDefault()
    ev.stopPropagation()
    void terminOeffnen(b.dataset.termin || '', b.dataset.nummer || '')
  }))
  app.querySelectorAll<HTMLButtonElement>('[data-termin-zu]').forEach((b) => b.addEventListener('click', () => {
    if (terminBlick?.buchen) return
    terminBlick = null
    stammLauf += 1
    slotLauf += 1
    zeichnen()
  }))
  app.querySelectorAll<HTMLButtonElement>('[data-grund]').forEach((b) => b.addEventListener('click', () => {
    if (!terminBlick?.kalender || terminBlick.laden || terminBlick.buchen) return
    terminBlick.grund = b.dataset.grund === 'start' ? 'start' : 'besprechung'
    const vorrang = motivFuerPlan(terminBlick.modul, terminBlick.motive, terminBlick.grund)
    terminBlick.motivId = vorrang?.id ?? ''
    terminBlick.dauer = vorrang?.dauer ?? terminBlick.dauer
    void terminSlots()
  }))
  app.querySelectorAll<HTMLButtonElement>('[data-dauer]').forEach((b) => b.addEventListener('click', () => {
    if (!terminBlick?.kalender || terminBlick.laden || terminBlick.buchen) return
    terminBlick.dauer = Number(b.dataset.dauer) || 30
    terminBlick.motivId = ''
    void terminSlots()
  }))
  app.querySelector<HTMLSelectElement>('[data-behandler]')?.addEventListener('change', (ev) => {
    if (!terminBlick?.kalender || terminBlick.laden || terminBlick.buchen) return
    terminBlick.calendarId = (ev.target as HTMLSelectElement).value
    terminBlick.motivId = ''
    void terminSlots()
  })
  app.querySelector<HTMLSelectElement>('[data-motiv]')?.addEventListener('change', (ev) => {
    if (!terminBlick?.kalender || terminBlick.laden || terminBlick.buchen) return
    terminBlick.motivId = (ev.target as HTMLSelectElement).value
    void terminSlots()
  })
  app.querySelectorAll<HTMLButtonElement>('[data-slot]').forEach((b) => b.addEventListener('click', () => { void terminBuchen(b.dataset.slot || '') }))
  app.querySelectorAll<HTMLButtonElement>('[data-wahl-zu]').forEach((b) => b.addEventListener('click', auswahlSchliessen))
  // Neuer Plan: im Rahmen der Übersicht wie ein Plan aus der Liste, mit Kopfzeile (Speichern, Löschen, Freigeben).
  // Als ganze Seite lief der Planer sonst in Sophies Rahmen ohne diese Zeile, und die Übersicht erfuhr nichts vom Speichern.
  app.querySelectorAll<HTMLAnchorElement>('a[data-neu-plan]').forEach((a) => a.addEventListener('click', (ev) => {
    if (ev.button !== 0 || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey || !a.dataset.modul) return
    ev.preventDefault()
    if (a.dataset.laeuft) return
    a.dataset.laeuft = '1'
    const modul = a.dataset.modul
    const titel = a.dataset.titel || 'Neuer Plan'
    void mitFreierNummer(a.href, modul).then((url) => {
      planImRahmen({ url, titel, nummer: '', modul }, 'replace')
      auftragVerbraucht('neu', 'ab')
    })
  }))
  // Mail-Knopf einer Zeile: Plan im Rahmen öffnen, der Planer fängt mit dem Versand an (?versand=1).
  app.querySelectorAll<HTMLAnchorElement>('a[data-versand-zeile]').forEach((a) => a.addEventListener('click', (ev) => {
    if (ev.button !== 0 || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey || !a.dataset.modul) return
    ev.preventDefault()
    planImRahmen({ url: a.href, titel: a.dataset.titel || 'Plan', nummer: a.dataset.nummer || '', modul: a.dataset.modul })
    auftragVerbraucht('versand')
  }))
  app.querySelectorAll<HTMLButtonElement>('[data-abo-zu]').forEach((b) => b.addEventListener('click', () => { aboAuf = false; zeichnen() }))
  app.querySelector<HTMLFormElement>('[data-abo]')?.addEventListener('input', (ev) => {
    const el = ev.target as HTMLInputElement
    if (!el.name) return
    aboFeld[el.name] = el.type === 'checkbox' ? el.checked : el.value
  })
  app.querySelector<HTMLFormElement>('[data-abo]')?.addEventListener('submit', (ev) => {
    ev.preventDefault()
    const form = ev.currentTarget as HTMLFormElement
    for (const el of form.querySelectorAll<HTMLInputElement>('input')) {
      if (el.name) aboFeld[el.name] = el.type === 'checkbox' ? el.checked : el.value
    }
    void aboSenden()
  })
  app.querySelector<HTMLButtonElement>('[data-ort-vergessen]')?.addEventListener('click', () => { ortVergessen(); location.reload() })
  app.querySelector<HTMLButtonElement>('[data-bridge-laden]')?.addEventListener('click', async (ev) => {
    const knopf = ev.currentTarget as HTMLButtonElement
    knopf.disabled = true
    const r = await (await import('./einrichtung')).bridgeDateiLaden()
    knopf.disabled = false
    if (!r.ok) alert(r.meldung)
  })
  app.querySelector<HTMLButtonElement>('[data-bridge-pc]')?.addEventListener('click', async (ev) => {
    const knopf = ev.currentTarget as HTMLButtonElement
    knopf.disabled = true
    const r = await (await import('./einrichtung')).bridgeSetupPcLaden()
    knopf.disabled = false
    if (!r.ok) alert(r.meldung)
  })
}

async function terminOeffnen(modul: string, nummer: string) {
  const p = plaene.find((x) => x.modul === modul && x.nummer === nummer && !x.vorgang)
  if (!p) return
  const lauf = ++stammLauf
  terminBlick = {
    modul, nummer, name: p.patient || 'Ohne Namen', laden: true, kalender: kalenderErlaubt(ich.abo, ich.claraEigen ?? ich.clara),
    telefon: '', email: '', vorname: '', nachname: '', anrede: '', behandler: [], motive: [],
    grund: 'besprechung', dauer: 30, calendarId: '', motivId: '', slots: [], minuten: 30, slotsLaden: false, fehler: '', buchen: null,
  }
  zeichnen()
  try {
    const r = await fetch(`/api/termine?modul=${encodeURIComponent(modul)}&nummer=${encodeURIComponent(nummer)}`, { cache: 'no-store' })
    const d = await r.json() as { ok?: boolean; kalender?: boolean; stamm?: { name?: string; telefon?: string; email?: string; vorname?: string; nachname?: string; anrede?: string }; behandler?: TerminBehandler[]; motive?: TerminMotiv[]; meldung?: string }
    if (lauf !== stammLauf || !terminBlick) return
    if (!r.ok || !d.ok || !d.stamm) {
      terminBlick.laden = false
      terminBlick.fehler = d.meldung || 'Die Stammdaten ließen sich nicht lesen.'
      zeichnen()
      return
    }
    terminBlick.laden = false
    terminBlick.kalender = d.kalender === true
    terminBlick.name = d.stamm.name || terminBlick.name
    terminBlick.telefon = d.stamm.telefon || ''
    terminBlick.email = d.stamm.email || ''
    terminBlick.vorname = d.stamm.vorname || ''
    terminBlick.nachname = d.stamm.nachname || ''
    terminBlick.anrede = d.stamm.anrede || ''
    terminBlick.fehler = d.meldung || ''
    terminBlick.behandler = d.behandler ?? []
    terminBlick.motive = d.motive ?? []
    terminBlick.calendarId = terminBlick.behandler[0]?.id ?? ''
    const vorrang = motivFuerPlan(modul, terminBlick.motive, terminBlick.grund)
    if (vorrang) {
      terminBlick.motivId = vorrang.id
      terminBlick.dauer = vorrang.dauer
    }
    zeichnen()
    if (terminBlick.kalender) void terminSlots()
  } catch {
    if (lauf !== stammLauf || !terminBlick) return
    terminBlick.laden = false
    terminBlick.fehler = 'Keine Verbindung.'
    zeichnen()
  }
}

async function terminSlots() {
  const b = terminBlick
  if (!b?.kalender) return
  const patientenHinweis = b.fehler
  const motiv = gewaehltesMotiv(b)
  b.motivId = motiv?.id ?? ''
  b.slots = []
  if (!motiv) { b.slotsLaden = false; zeichnen(); return }
  b.slotsLaden = true
  b.minuten = motiv.dauer
  const lauf = ++slotLauf
  zeichnen()
  try {
    const r = await fetch('/api/termine/slots', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ locationId: motiv.locationId, calendarId: b.calendarId, visitMotiveId: motiv.id }),
    })
    const d = await r.json() as { ok?: boolean; slots?: string[]; minuten?: number; meldung?: string }
    if (lauf !== slotLauf || !terminBlick) return
    terminBlick.slotsLaden = false
    terminBlick.slots = d.ok && Array.isArray(d.slots) ? d.slots : []
    terminBlick.minuten = d.minuten || motiv.dauer
    terminBlick.fehler = !d.ok ? (d.meldung || 'Die freien Termine lassen sich gerade nicht aus CalendR lesen.') : patientenHinweis
    zeichnen()
  } catch {
    if (lauf !== slotLauf || !terminBlick) return
    terminBlick.slotsLaden = false
    terminBlick.fehler = patientenHinweis || 'Die freien Termine lassen sich gerade nicht aus CalendR lesen.'
    zeichnen()
  }
}

async function terminBuchen(iso: string) {
  const b = terminBlick
  if (!b?.kalender) return
  const motiv = gewaehltesMotiv(b)
  const badge = slotBadge(iso, b.minuten)
  const arzt = b.behandler.find((k) => k.id === b.calendarId)?.name ?? ''
  if (!motiv || !badge) return
  if (!b.vorname || !b.nachname || b.telefon.replace(/\D/g, '').length < 6 || !geschlecht(b.anrede)) {
    if (!b.fehler) b.fehler = 'Die Patientendaten reichen für einen Termin nicht.'
    zeichnen()
    return
  }
  if (b.buchen) return
  if (!confirm(`Termin am ${badge.tag} um ${badge.uhrzeit} (${badge.laenge}, ${motiv.name}) bei ${arzt} eintragen?`)) return
  b.buchen = { tag: badge.tag, uhrzeit: badge.uhrzeit, laenge: badge.laenge, motiv: motiv.name, arzt }
  b.fehler = ''
  zeichnen()
  try {
    const r = await fetch('/api/termine/buchen', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ modul: b.modul, nummer: b.nummer, locationId: motiv.locationId, calendarId: b.calendarId, visitMotiveId: motiv.id, iso }),
    })
    const d = await r.json() as { ok?: boolean; meldung?: string }
    if (!r.ok || !d.ok) {
      if (terminBlick) {
        terminBlick.buchen = null
        terminBlick.fehler = d.meldung || 'Der Termin ließ sich in CalendR nicht eintragen.'
      }
      zeichnen()
      return
    }
    terminBlick = null
    melden('Termin eingetragen.')
    await laden()
  } catch {
    if (terminBlick) {
      terminBlick.buchen = null
      terminBlick.fehler = 'Keine Verbindung.'
    }
    zeichnen()
  }
}

ausUrl()
window.addEventListener('popstate', () => {
  const warPlan = !!planBlick
  const n = Number((history.state as { n?: number } | null)?.n)
  verlaufJetzt = Number.isFinite(n) ? n : 0
  ausUrl()
  planAusAdresse()
  if (!ich?.konto) return
  if (planSicht === 'offen') void offenLaden()
  else zeichnen()
  if (warPlan && !planBlick) listeNachholen()
})
window.addEventListener('planr-testabo-voll', () => testaboVollOeffnen())

document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return
  if (terminBlick?.buchen) return
  if (terminBlick) { terminBlick = null; stammLauf += 1; slotLauf += 1; zeichnen(); return }
  if (aboAuf) { aboAuf = false; zeichnen(); return }
  if (auswahl || einstellungAuf) auswahlSchliessen()
})

async function aboSenden() {
  aboSendet = true
  aboFehler = ''
  aboFehlerFelder = {}
  zeichnen()
  const text = (k: string) => String(aboFeld[k] ?? '').trim()
  const wahr = (k: string) => aboFeld[k] === true
  try {
    const r = await fetch('/api/testabo/abschluss', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sepa: { inhaber: text('sepa.inhaber'), iban: text('sepa.iban'), bic: text('sepa.bic'), unterschrift: text('sepa.unterschrift'), mandat: wahr('sepa.mandat') },
        zustimmung: { agb: wahr('zustimmung.agb'), datenschutz: wahr('zustimmung.datenschutz'), avv: wahr('zustimmung.avv') },
      }),
    })
    const d = await r.json() as { ok?: boolean; fehler?: Record<string, string>; meldung?: string }
    aboSendet = false
    if (!d.ok) {
      aboFehlerFelder = d.fehler ?? {}
      aboFehler = d.meldung || 'Das Abo konnte nicht abgeschlossen werden.'
      zeichnen()
      return
    }
    aboAuf = false
    aboFehler = ''
    if (ich) ich.testabo = null
    melden('Das reguläre Abo ist abgeschlossen. Weitere Pläne sind frei.', undefined, true)
  } catch {
    aboSendet = false
    aboFehler = 'Keine Verbindung. Bitte erneut versuchen.'
    zeichnen()
  }
}

let listeLauf = 0
async function laden() {
  const lauf = ++listeLauf
  const d = await (await fetch('/api/plaene', { cache: 'no-store' })).json() as { plaene?: PlanKarte[]; testabo?: Ich['testabo'] }
  if (lauf !== listeLauf) return
  plaene = Array.isArray(d.plaene) ? d.plaene : []
  if (ich && 'testabo' in d) ich.testabo = d.testabo
  if (ich.testabo?.voll && !aboGezeigt) { aboAuf = true; aboGezeigt = true }
  planAusAdresse(true)
  zeichnen()
  if (planSicht === 'offen' && !offenLaeuft) void offenLaden()
}

async function vorgangEnde(p: PlanKarte) {
  if (!confirm(`${p.patient} aus der Liste nehmen? Der Befund bleibt gespeichert; geplant wird dann nichts weiter.`)) return
  try {
    await apiJson('/api/befund/vorgang-ende', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ patient: p.vorgang!.patient }) })
  } catch { /* Liste zeigt den Stand vom Server */ }
  await laden()
}

/** Befund und Planung, die gerade im Gespräch entstehen, erscheinen sofort in der Liste */
function vorgaengeLive() {
  if (typeof EventSource === 'undefined') return
  let uhr = 0
  new EventSource('/api/befund/live').addEventListener('befund', () => {
    clearTimeout(uhr)
    uhr = window.setTimeout(() => { if (!document.hidden) void laden().catch(() => {}) }, 1200)
  })
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) return
    if (document.body.classList.contains('plan-offen')) requestAnimationFrame(claraBuendig)
    if (!terminBlick) void laden().catch(() => {})
  })
}

async function katalogLaden() {
  try {
    const k = await (await fetch('/api/praxiskatalog?nur=info', { cache: 'no-store' })).json() as { info?: KatalogInfo | null }
    katalog = k.info ?? null
  } catch { /* bleibt beim letzten Stand */ }
}

async function einstellungenLaden() {
  try {
    const d = await (await fetch('/api/einstellungen', { cache: 'no-store' })).json() as { einstellungen?: Einstellungen; agent?: typeof agent; pvsFest?: boolean; pvsWahl?: boolean }
    if (d.einstellungen) einstellungen = d.einstellungen
    pvsFest = d.pvsFest === true
    pvsWahl = d.pvsWahl === true
    agent = d.agent ?? null
  } catch { /* Maske startet leer */ }
  await katalogLaden()
  entwurf = einstellungen
}

async function einrichtungZeigen(bridgeLaden = false) {
  const { einrichtungOeffnen } = await import('./einrichtung')
  einrichtungOeffnen({
    admin: ich.konto.admin,
    bridgeLaden,
    pvsFest,
    einstellungen,
    geaendert: () => void einstellungenLaden().then(zeichnen),
    importieren: () => app.querySelector<HTMLButtonElement>('[data-import-neu]')?.click(),
  })
}

async function rechnungenZeigen() {
  const { rechnungenOeffnen } = await import('./rechnungen')
  await rechnungenOeffnen({ patient: (modul, nummer) => plaene.find((p) => p.modul === modul && p.nummer === nummer)?.patient ?? '' })
}

const app = document.querySelector<HTMLDivElement>('#app')!
const istSsrStart = app.dataset.ssr === 'homepage'
if (!istSsrStart) app.innerHTML = '<p class="leer">Pläne werden geladen …</p>'
/** Ohne Anmeldung: Startseite für Besucher, #anmelden zeigt die Anmeldung */
function ohneAnmeldung() {
  document.documentElement.classList.remove('app-start')
  document.body.classList.remove('planr-app')
  const form = document.getElementById('clara-zeile')
  if (form) {
    form.hidden = true
    document.body.append(form)
  }
  let ansicht = ''
  const zeigen = async () => {
    const soll = location.hash === '#probe-eingang' ? '#probe-eingang'
      : location.hash.startsWith('#fall/') ? location.hash
      : (['#anmelden', '#einrichtung', '#bridge'].includes(location.hash) || sitzungHinweis) ? 'anmelden'
      : location.hash === '#probe' ? '#probe'
      : location.hash === '#buchen' || location.hash === '#buchen-clara' || location.hash === '#buchen-doku' || location.hash === '#buchen-test' ? location.hash : 'start'
    if (soll === ansicht) return
    const vorher = ansicht
    ansicht = soll
    const hp = await import('./homepage')
    if (soll === 'anmelden') {
      // #anmelden von der Buchung aus: Bestätigung bleibt, die Startseite ersetzt sie nicht.
      const ausBuchung = String(vorher).startsWith('#buchen')
      if (vorher !== 'start' && !ausBuchung) hp.homepage(app)
      anmeldePopup(sitzungHinweis || '', () => {
        sitzungHinweisLoeschen()
        if (ausBuchung) {
          ansicht = vorher
          history.replaceState(null, '', location.pathname + location.search + vorher)
          return
        }
        ansicht = 'start'
        history.replaceState(null, '', location.pathname + location.search)
      })
    } else if (soll === '#probe' || soll.startsWith('#fall/')) {
      anmeldePopupEntfernen()
      hp.homepageVerlassen()
      const { probeSeite } = await import('./probe')
      probeSeite(app, soll.startsWith('#fall/') ? soll.slice(6) : '')
      scrollTo(0, 0)
    } else if (soll === '#probe-eingang') {
      anmeldePopupEntfernen()
      hp.homepageVerlassen()
      const { probeEingangSeite } = await import('./probeEingangSeite')
      probeEingangSeite(app)
      scrollTo(0, 0)
    } else if (soll.startsWith('#buchen')) {
      anmeldePopupEntfernen()
      hp.homepageVerlassen()
      const { buchungSeite } = await import('./buchung')
      buchungSeite(app, soll === '#buchen-doku', soll === '#buchen-test')
      scrollTo(0, 0)
    } else {
      anmeldePopupEntfernen()
      if (vorher !== 'anmelden') hp.homepage(app)
    }
  }
  addEventListener('hashchange', () => {
    if (location.hash !== '#anmelden' && sitzungHinweis) sitzungHinweisLoeschen()
    void zeigen()
  })
  return zeigen()
}

document.addEventListener('click', () => {
  const menu = document.querySelector<HTMLElement>('.konto-menu')
  if (!menu || menu.hidden) return
  menu.hidden = true
  document.querySelector('[data-konto]')?.setAttribute('aria-expanded', 'false')
})
window.addEventListener('resize', () => { if (document.body.classList.contains('plan-offen')) claraBuendig() })
window.addEventListener('message', (ev) => {
  const d = ev.data as { type?: string } | null
  if (!d) return
  const frame = document.querySelector<HTMLIFrameElement>('.plan-rahmen')
  if (frame && ev.source !== frame.contentWindow) return
  if (d.type === 'planr-nav' && ((d as { richtung?: string }).richtung === 'zurueck' || (d as { richtung?: string }).richtung === 'vor')) {
    planNav((d as { richtung: 'zurueck' | 'vor' }).richtung)
    return
  }
  if (d.type === 'planr-leiste' && planBlick) {
    const neu = d as { punkte?: { id?: string; text?: string }[]; aktiv?: string; versand?: boolean }
    const punkte = Array.isArray(neu.punkte)
      ? neu.punkte.filter((p) => p && p.id && p.text).map((p) => ({ id: String(p.id), text: String(p.text) }))
      : []
    const aktiv = String(neu.aktiv || '')
    const versand = neu.versand === true
    const speichern = (neu as { speichern?: boolean }).speichern === true
    const gleich = planVersand === versand && planSpeichern === speichern && planAktiv === aktiv && planPunkte.length === punkte.length && planPunkte.every((p, i) => p.id === punkte[i].id && p.text === punkte[i].text)
    planPunkte = punkte
    planAktiv = aktiv
    planVersand = versand
    planSpeichern = speichern
    if (!gleich && !planChrome()) zeichnen()
    return
  }
  if (d.type === 'planr-bezeichnung' && planBlick) {
    planBezeichnung = String((d as { text?: string }).text || '').trim().slice(0, 80)
    const el = document.querySelector('.plan-bezeichnung')
    if (el) el.textContent = planBezeichnung
    else zeichnen()
    return
  }
  if (d.type === 'planr-versendet' && planBlick) {
    void laden().catch(() => {})
    return
  }
  if (d.type === 'planr-probe-stand' && planBlick && ev.origin === location.origin) {
    const stand = (d as { stand?: { regler?: { privatStufe?: number; titel?: string; gozFaktor?: number }; nachher?: { gesamt?: number; eigenanteil?: number; festzuschuss?: number; honorar?: number; material?: number } } }).stand
    if (!stand?.nachher || !planBlick) return
    const modul = planBlick.modul
    const nummer = planBlick.nummer
    window.clearTimeout(importStandTimer)
    importStandTimer = window.setTimeout(() => {
      void fetch('/api/importe/stand', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ modul, nummer, regler: stand.regler ?? {}, nachher: stand.nachher }),
      }).catch(() => undefined)
    }, 400)
    return
  }
  if (d.type === 'planr-zur-liste' && planBlick) {
    planSchliessen()
    return
  }
  if (d.type === 'planr-status' && planBlick) {
    const status = String((d as { status?: string }).status || '')
    if (!status) return
    plaene = plaene.map((p) => p.modul === planBlick!.modul && p.nummer === planBlick!.nummer ? { ...p, status } : p)
    const knopf = document.querySelector<HTMLButtonElement>('[data-plan-freigeben]')
    if (knopf) {
      const zurueck = status === 'freigegeben'
      knopf.textContent = zurueck ? 'Zurückholen' : 'Freigeben'
      knopf.title = zurueck ? 'Freigabe zurücknehmen, der Plan kann wieder geändert werden' : 'Plan freigeben'
    }
    return
  }
  if (d.type === 'planr-gespeichert' && ev.origin === location.origin) {
    const gemeldet = (d as { plaene?: { modul?: string; nummer?: string; betrag?: number }[] }).plaene
    // Neuer Plan im Rahmen: Mit dem ersten Speichern hat er seine Nummer, ab jetzt steht er in der Adresse.
    // Pläne, die die Liste schon kennt, meldet der Planer auch beim Start; der neue ist der einzige, der noch fehlt.
    const erster = planBlick && !planBlick.nummer && Array.isArray(gemeldet)
      ? gemeldet.find((g) => g.modul === planBlick!.modul && g.nummer && !plaene.some((p) => p.modul === g.modul && p.nummer === g.nummer))
      : undefined
    if (planBlick && erster?.nummer) {
      const nummer = String(erster.nummer)
      // Ab jetzt ein Plan wie jeder andere: Lädt die Übersicht den Rahmen neu (Clara hat den Plan geändert),
      // öffnet sie diesen Plan. Mit der Adresse „neuer Plan“ legte der Planer sonst noch einen an.
      const url = planUrl({ modul: planBlick.modul, nummer }) ?? planBlick.url
      const rahmen = document.querySelector<HTMLIFrameElement>('.plan-rahmen')
      if (rahmen && rahmen.dataset.url === planBlick.url) rahmen.dataset.url = url
      planBlick = { ...planBlick, url, nummer }
      urlSetzen('replace')
    }
    const neu = betraegeUebernehmen(plaene, Array.isArray(gemeldet) ? gemeldet : [])
    if (neu !== plaene) {
      plaene = neu
      if (!planBlick) zeichnen()
    }
    if (!planBlick) listeNachholen()
    return
  }
  if (d.type !== 'planr-blick' || !planBlick) return
  claraEinklappen()
})
document.addEventListener('keydown', (ev) => {
  if (ev.key === 'F12' && document.body.classList.contains('plan-offen')) {
    ev.preventDefault()
    const spalte = document.getElementById('clara-spalte')
    agentFenster(!!spalte?.classList.contains('agent-weg'))
    return
  }
  if (ev.key !== 'Escape') return
  const menu = document.querySelector<HTMLElement>('.konto-menu')
  if (menu && !menu.hidden) {
    menu.hidden = true
    document.querySelector('[data-konto]')?.setAttribute('aria-expanded', 'false')
    return
  }
  if (!persoenlichAuf) return
  persoenlichAuf = false
  zeichnen()
})

function claraSichern() {
  document.body.classList.remove('planr-app', 'plan-offen', 'clara-lesen')
  const form = document.getElementById('clara-zeile') as HTMLFormElement | null
  if (form) {
    form.hidden = true
    document.body.append(form)
  }
  document.getElementById('clara-spalte')?.remove()
}

/** #probe: Ablage · #fall/<token>: ein Fall unter seinem Link */
function probeOeffnen() {
  claraSichern()
  const token = location.hash.startsWith('#fall/') ? location.hash.slice(6) : ''
  return import('./probe').then(({ probeSeite }) => probeSeite(app, token))
}

function probeEingangOeffnen() {
  claraSichern()
  return import('./probeEingangSeite').then(({ probeEingangSeite }) => probeEingangSeite(app))
}

/** Der Superuser gehört in die Kundenliste, nicht in die leere Planübersicht seines Kontos. */
function superuserZuHause(wer: { konto: { email: string }; sudo?: string }) {
  if (wer.sudo || wer.konto.email.toLowerCase() !== 'superuser@pickadoc.de') return false
  const hash = location.hash
  if (hash === '#plaene' || hash === '#probe' || hash === '#probe-eingang' || hash.startsWith('#fall/')) return false
  history.replaceState(null, '', '/#probe-eingang')
  void probeEingangOeffnen()
  return true
}

/**
 * Die Planer führen Pläne und Einstellungen im Browser – je Praxis in einem eigenen Speicher (mandant.ts).
 * Hier wird der Speicher des angemeldeten Kontos gewählt, bevor ein Planer öffnet: Meldet sich an diesem Browser
 * ein anderes Konto an, sieht und meldet es nie die Pläne des vorigen.
 */
function planerSpeicher(mandant: string, name?: string) {
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(mandant) || mandant.length > 40) return
  try {
    if (localStorage.getItem('planr.konto.v1') === mandant && localStorage.getItem('planr.mandant.v1') === mandant) return
    if (mandant !== 'standard') {
      const roh = JSON.parse(localStorage.getItem('planr.mandanten.v1') ?? '[]') as unknown
      const liste = (Array.isArray(roh) ? roh : []) as { id?: string; name?: string }[]
      if (!liste.some((m) => m?.id === mandant)) {
        localStorage.setItem('planr.mandanten.v1', JSON.stringify([...liste, { id: mandant, name: (name ?? '').trim() || 'Praxis' }]))
      }
    }
    localStorage.setItem('planr.konto.v1', mandant)
    localStorage.setItem('planr.mandant.v1', mandant)
  } catch { /* privater Modus: der Planer klärt es selbst (409 der Übersicht) */ }
}

/** Meldet dem Pickadoc-Rahmen, dass PlanR fertig gezeichnet ist: erst dann blendet Sophie PlanR ein. */
function rahmenFertig() {
  if (window.parent !== window) window.parent.postMessage({ art: 'planr-fertig' }, '*')
}

ausPickadoc().then(ichLaden).then(async (erst) => {
  let wer = erst
  // Gemerkte Rahmen-Sitzung abgelaufen: Anmeldung über Pickadoc doch noch holen.
  if (!wer && anmeldungUebersprungen()) {
    rahmenSitzungVergessen()
    wer = await ausPickadoc(true).then(ichLaden)
  }
  if (!wer) { ohneAnmeldung(); rahmenFertig(); return }
  document.body.classList.remove('hp-body')
  document.documentElement.classList.remove('hp-html')
  if (app.dataset.ssr) {
    delete app.dataset.ssr
    app.innerHTML = '<p class="leer">Pläne werden geladen …</p>'
  }
  planerSpeicher(wer.mandant)
  addEventListener('hashchange', () => {
    if (location.hash === '#probe' || location.hash.startsWith('#fall/')) void probeOeffnen()
    if (location.hash === '#probe-eingang') void probeEingangOeffnen()
    if (location.hash === '#plaene') location.reload()
  })
  if (location.hash === '#probe' || location.hash.startsWith('#fall/')) return probeOeffnen()
  if (location.hash === '#probe-eingang') return probeEingangOeffnen()
  if (superuserZuHause(wer)) { rahmenFertig(); return }
  ich = wer
  sitzungBewachen()
  // Erst klären, welche Bridge zu diesem Browser gehört – davon hängen Einstellungen und Katalog ab.
  await ortStarten(() => void einstellungenLaden().then(zeichnen)).catch(() => undefined)
  await einstellungenLaden()
  await laden()
  rahmenFertig()
  // Nicht im geöffneten Kundenkonto: Dessen Pläne gehören nicht von selbst auf den PC des Supports.
  if (ich.praxen?.length !== 0 && !ich.sudo) sicherungPruefen()
  if (ich.praxen?.length !== 0) vorgaengeLive()
  if (claraDa(ich.clara)) {
    void import('./clara').then((c) => c.claraLaden()).then((s) => {
      if (s?.assistantName && s.assistantName !== assistentin) { assistentin = s.assistantName; zeichnen() }
    })
  }
  // Neue Praxis ohne Praxissystem: Assistent startet von selbst (einmal je Tab), #einrichtung öffnet ihn jederzeit
  const probe = !!ich.testabo?.probe
  const neu = ich.konto.admin && !probe && !einstellungen.pvs && !sessionStorage.getItem('planr-einrichtung')
  if (probe) { /* Einrichtung und Zuordnung gehören zum Abo */ }
  else if (location.hash === '#zuordnung' && ich.konto.admin) void zuordnungOeffnen()
  else if (location.hash === '#rechnungen' && ich.konto.admin && ich.abo === 'planr') void rechnungenZeigen()
  else if (location.hash === '#einrichtung' || location.hash === '#bridge' || neu) {
    sessionStorage.setItem('planr-einrichtung', '1')
    void einrichtungZeigen(location.hash === '#bridge')
  }
}).catch(() => { app.innerHTML = '<p class="leer">Die Planliste ist gerade nicht erreichbar.</p>'; rahmenFertig() })
