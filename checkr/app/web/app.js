// ReplyR – Oberfläche. Links das Original (PDF/Scan/Foto) mit markierten Einwänden, rechts der Antwortbrief,
// Verbinder dazwischen, Chatzeile unten mit Antwort-Overlay, Dateibrowser, Drucken, PDF, Senden.
import { boxenFuer, dateiEinlesen, pdfOeffnen, stelleFinden, textImRechteck, textSeiteZeichnen, textSetzen } from './einlesen.js'

// ---------------------------------------------------------------- Grundlagen

const FARBEN = ['#3fa7e6', '#f2a36b', '#ff7aa8', '#7b6fe0', '#2fb38a', '#d9922e', '#4f7fd8']
// Wie auf der Homepage: erkannte Einwände pink, eigene Markierungen blau, Linienende blau
const FARBE_AUTO = '#e0407b'
const FARBE_EIGEN = '#4a78e0'
const markeFarbe = (m) => (m.art === 'eigen' ? FARBE_EIGEN : FARBE_AUTO)
const KOSTENTRAEGER = [['PKV', 'Private Krankenversicherung'], ['Beihilfe', 'Beihilfe'], ['Zusatz', 'Zusatzversicherung'], ['GKV', 'Kasse / Gutachten'], ['Privatpatient', 'Privatpatient']]
const LAENDER = [['Bund', 'Bund'], ['NRW', 'NRW'], ['Bayern', 'Bayern'], ['BW', 'Baden-Württemberg']]
const EMPF = {
  widersprechen: ['Kürzung fachlich nicht berechtigt – Stellungnahme', 'gruen'],
  einspruch_obergutachten: ['Gutachten fachlich angreifbar – Stellungnahme', 'gruen'],
  nachbesserung_anbieten: ['Nachbesserung anbieten', 'gelb'],
  neuer_antrag_mit_aenderungen: ['Neuer Antrag mit Änderungen', 'gelb'],
  pruefen: ['Unterlagen prüfen, dann entscheiden', 'gelb'],
  akzeptieren: ['Anforderung annehmen', 'rot'],
  korrigieren: ['Kostenträger hat recht – Rechnung korrigieren', 'rot'],
  einsicht_202_vvg: ['Einsicht in die Stellungnahme (Vorlage für Patient)', 'blau'],
  patient_informieren: ['Patient informieren (Tarif bzw. Beihilferegel)', 'blau'],
  rueckfrage: ['Rückfrage nötig', 'gelb'],
}
const HINWEIS_TEXT = {
  beleg_unbekannt: 'Ein genannter Beleg existiert nicht in der Datenbank – entfernt.',
  beleg_unsicher: 'Ein Beleg ist nicht sicher genug – nicht zitiert.',
  beleg_nicht_im_kontext: 'Ein Beleg war für diesen Fall nicht freigegeben – entfernt.',
  beleg_passt_nicht: 'Ein Beleg gilt nicht für diesen Kostenträger – entfernt.',
  absatz_ohne_beleg: 'Ein Absatz ohne Beleg wurde gestrichen.',
  freihand_zitat: 'Ein Absatz mit selbst geschriebener Fundstelle wurde gestrichen.',
  zahl_abweichung: 'Eine Zahl passte nicht zu Schreiben bzw. Rechnung – berichtigt oder entfernt.',
  zahl_im_text: 'Eine Zahl im Text hat keine Deckung – bitte prüfen.',
  gebuehr_abweichung: 'Ein Rechnungsbetrag weicht vom Gebührenverzeichnis ab.',
  einwand_unbekannt: 'Eine Einordnung ohne gültigen Einwand wurde verworfen.',
  feld_fehlt: 'Eine Angabe fehlte in der Antwort des Modells.',
  geringe_sicherheit: 'Zuordnung unsicher – bitte fachlich prüfen.',
  empfehlung_abweichend: 'Gesamtempfehlung aus den Einzelpunkten neu bestimmt.',
  kostentraeger_abweichend: 'Kostenträger im Schreiben anders als angegeben.',
  vorlage_ungueltig: 'Eine Vorlage wurde verworfen.',
  sekundaerquelle: 'Ein Beleg stammt nur aus Sekundärliteratur – vorsichtig formulieren.',
  einwand_unsicher: 'Ein Einwand ist in der Datenbank als unsicher markiert – fachlich prüfen.',
  json_ungueltig: 'Die Antwort des Modells war nicht lesbar.',
  stelle_nicht_gefunden: 'Eine Stelle wurde im Schreiben nicht gefunden – ohne Markierung.',
}

const I = {
  upload: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 16V4M7 9l5-5 5 5"/><path d="M4 16v3a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-3"/></svg>',
  ordner: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>',
  speichern: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M5 3h11l3 3v13a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z"/><path d="M7 3v5h8V3M7 21v-7h10v7"/></svg>',
  drucken: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M6 9V3h12v6"/><rect x="3" y="9" width="18" height="8" rx="2"/><path d="M6 14h12v7H6z"/></svg>',
  pdf: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M12 12v6M9 15l3 3 3-3"/></svg>',
  senden: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M22 2 11 13M22 2l-7 20-4-9-9-4z"/></svg>',
  stift: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13 7l4 4"/></svg>',
  plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
  minus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M5 12h14"/></svg>',
  funke: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 2l2.2 6.3L20 10l-5.8 1.7L12 18l-2.2-6.3L4 10l5.8-1.7z"/></svg>',
  pfeil: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
  menu: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M4 7h16M4 12h16M4 17h16"/></svg>',
  neu: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M12 12v6M9 15h6"/></svg>',
  kopie: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/></svg>',
  umbenennen: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M4 20h4L19 9l-4-4L4 16z"/></svg>',
  tonne: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg>',
  zurueck: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 14 4 9l5-5"/><path d="M4 9h11a5 5 0 0 1 0 10h-3"/></svg>',
  haken: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12 5 5 9-10"/></svg>',
}

/** Kleines DOM-Hilfsmittel: h('div.klasse', {attr}, kinder…) */
function h(tag, attrs, ...kinder) {
  const [name, ...klassen] = tag.split('.')
  const el = document.createElement(name || 'div')
  if (klassen.length) el.className = klassen.join(' ')
  if (attrs) {
    for (const [k, v] of Object.entries(attrs)) {
      if (v == null || v === false) continue
      if (k.startsWith('on')) el.addEventListener(k.slice(2), v)
      else if (k === 'html') el.innerHTML = v
      else if (k === 'style' && typeof v === 'object') for (const [sk, sv] of Object.entries(v)) { if (sk.startsWith('--')) el.style.setProperty(sk, sv); else el.style[sk] = sv }
      else if (k === 'text') el.textContent = v
      else el.setAttribute(k, v === true ? '' : v)
    }
  }
  for (const k of kinder.flat()) if (k != null && k !== false) el.append(k instanceof Node ? k : document.createTextNode(String(k)))
  return el
}
const icon = (name) => h('span', { html: I[name], style: { display: 'inline-flex' } })
const knopf = (klasse, inhalt, onclick, attrs = {}) => h(`button.knopf${klasse ? `.${klasse}` : ''}`, { type: 'button', onclick, ...attrs }, ...inhalt)
const idNeu = (p = 'a') => `${p}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`
const heuteDe = () => new Date().toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' })
const datumDe = (iso) => {
  const [j, m, t] = String(iso || '').split('-')
  return j && m && t && j.length === 4 ? `${t.slice(0, 2)}.${m}.${j}` : ''
}
const zeitDe = (iso) => {
  const d = new Date(iso)
  return Number.isNaN(+d) ? '' : `${d.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: '2-digit' })}, ${d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })}`
}
const euro = (n) => (typeof n === 'number' ? `${n.toFixed(2).replace('.', ',')} €` : '')
const mobil = () => window.matchMedia('(max-width: 900px)').matches
const beruehrung = () => window.matchMedia('(pointer: coarse)').matches

function toast(text, fehler = false, ms = 3800) {
  document.querySelectorAll('.toast').forEach((t) => t.remove())
  const t = h('div.toast' + (fehler ? '.fehler' : ''), { role: 'status' }, text)
  document.body.append(t)
  setTimeout(() => t.remove(), ms)
}

async function api(pfad, opt = {}) {
  const init = { ...opt, headers: { ...(opt.headers || {}) } }
  if (opt.json !== undefined) {
    init.body = JSON.stringify(opt.json)
    init.headers['content-type'] = 'application/json'
    init.method = init.method || 'POST'
  }
  delete init.json
  let r, d
  // Clara hat Vorrang vor ReplyR: ist Qwen belegt, wartet die App still und fragt erneut (bis etwa 15 Minuten)
  for (let versuch = 0; ; versuch++) {
    r = await fetch(pfad, init)
    d = await r.json().catch(() => ({}))
    if (!(r.status === 503 && d.warten) || versuch >= 60) break
    toast('Clara telefoniert gerade – ReplyR macht gleich automatisch weiter …', false, 14000)
    await new Promise((ok) => setTimeout(ok, 15000))
  }
  if (r.status === 401 && d.anmelden && !opt.zweiter) {
    // Pickadoc-Anmeldung (Michael 10.12.2026): in Sophie reicht Pickadoc sie herein, eigenständig mit dem Pickadoc-Konto
    if (await anmelden()) return api(pfad, { ...opt, zweiter: true })
    throw new Error('Bitte mit dem Pickadoc-Konto anmelden.')
  }
  if (r.status === 401 && d.pin) { pinDialog(false); throw new Error('Bitte PIN eingeben.') }
  if (!r.ok && !opt.annehmen) throw new Error(d.message || d.meldung || `Fehler ${r.status}`)
  return d
}

// ---------------------------------------------------------------- Zustand

const S = {
  status: null,
  ansicht: 'start',
  akte: null,
  original: null, // { blob, url, pdf }
  originalHochgeladen: false,
  tab: 'versicherung',
  aktivMarke: null,
  aktivAbsatz: null,
  markieren: false,
  zoom: 1,
  mobilSicht: 'original',
  upload: { datei: null, rechnung: null, kt: null, land: null, text: null },
  chatLos: [],
  chatOffen: false,
  speicherTimer: null,
  gespeichertUm: null,
  ungespeichert: false,
  seitenBreite: 0,
}

const absenderGespeichert = () => localStorage.getItem('replyr.absender') || ''
const chatVerlauf = () => (S.akte ? (S.akte.chat ||= []) : S.chatLos)

// ---------------------------------------------------------------- Aufbau

const app = document.getElementById('app')
const verbinder = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
verbinder.id = 'verbinder'
verbinder.setAttribute('aria-hidden', 'true')

// In Pickadoc (Sophie) eingebettet: kein eigener Kopf – Sophies Kopfzeile reicht (Michael 06.12.).
// Im Arbeitsblick bleibt nur eine schmale Leiste mit Titel und den Arbeitsknöpfen.
const EINGEBETTET = window.top !== window
if (EINGEBETTET) document.documentElement.classList.add('eingebettet')

function kopfBauen() {
  if (EINGEBETTET) {
    // Avatar mit Einstellungen, Anleitung und „Beispiel wählen“ auch in Sophie (Michael 10.12.2026)
    if (S.ansicht !== 'arbeit') return h('header.kopf.kopf-eingebettet.kopf-start', null, h('div.kopf-titel'), h('div.kopf-knoepfe'), kontoBauen())
    return h('header.kopf.kopf-eingebettet', null,
      h('div.kopf-titel', null,
        h('input.titel-feld', { value: S.akte.titel, 'aria-label': 'Titel der Akte', oninput: (e) => { S.akte.titel = e.target.value; geaendert() } }),
        h('span.speicher-stand', { id: 'speicher-stand' }, speicherText())),
      h('div.kopf-knoepfe', null,
        knopf('', [icon('neu'), 'Neues Schreiben'], () => neuBeginnen()),
        knopf('', [icon('ordner'), 'Dateien'], () => dateibrowser()),
        knopf('', [icon('speichern'), 'Speichern'], () => speichern(true)),
        knopf('', [icon('drucken'), 'Drucken'], () => drucken()),
        knopf('', [icon('pdf'), 'PDF'], () => pdfHerunterladen()),
        knopf('haupt', [icon('senden'), 'Senden'], () => sendenDialog()),
        knopf('menu-knopf.nur-icon', [icon('menu')], (e) => mobilMenu(e.currentTarget), { 'aria-label': 'Menü' })), kontoBauen())
  }
  const marke = h('button.marke', { type: 'button', title: 'Zur Startseite', onclick: () => neuBeginnen() },
    h('img', { src: 'logo.svg', alt: '' }), h('span.wort', { html: 'Reply<b>R</b>' }))
  const titel = S.ansicht === 'arbeit'
    ? h('div.kopf-titel', null,
      h('input.titel-feld', { value: S.akte.titel, 'aria-label': 'Titel der Akte', oninput: (e) => { S.akte.titel = e.target.value; geaendert() } }),
      h('span.speicher-stand', { id: 'speicher-stand' }, speicherText()))
    : h('div.kopf-titel')
  const st = S.status
  const chip = st ? h('span.modell-chip' + (st.live ? '.live' : ''), { title: st.live ? 'Sprachmodell aktiv' : 'Testmodell: Wissenssuche ohne Sprachmodell. Qwen ist noch nicht angeschlossen.' }, st.live ? `Modell: ${st.modell}` : 'Testmodell (ohne Qwen)') : null
  const k = S.ansicht === 'arbeit'
    ? [
      chip,
      knopf('', [icon('ordner'), 'Dateien'], () => dateibrowser()),
      knopf('', [icon('speichern'), 'Speichern'], () => speichern(true)),
      knopf('', [icon('drucken'), 'Drucken'], () => drucken()),
      knopf('', [icon('pdf'), 'PDF'], () => pdfHerunterladen()),
      knopf('haupt', [icon('senden'), 'Senden'], () => sendenDialog()),
      knopf('menu-knopf.nur-icon', [icon('menu')], (e) => mobilMenu(e.currentTarget), { 'aria-label': 'Menü' }),
    ]
    : [chip]
  return h('header.kopf', null, marke, titel, h('div.kopf-knoepfe', null, ...k), kontoBauen())
}

// ---------------------------------------------------------------- Konto oben rechts (Aufbau wie PlanR)

const TITEL_WEG = new Set(['dr', 'med', 'dent', 'prof', 'dipl', 'za', 'herr', 'frau'])
function initialen(name) {
  const teile = String(name || '').split(/[\s._+-]+/).filter((t) => t.length > 1 && !TITEL_WEG.has(t.toLowerCase()))
  return ((teile[0]?.[0] ?? '') + (teile.length > 1 ? teile.at(-1)[0] : teile[0]?.[1] ?? '')).toUpperCase() || '?'
}
const einstellungen = () => ({ name: 'Praxis', ton: 3, ...JSON.parse(localStorage.getItem('replyr.einstellungen') || '{}') })
const einstellungenSpeichern = (e) => localStorage.setItem('replyr.einstellungen', JSON.stringify(e))
const TON = ['', 'sehr verbindlich', 'freundlich', 'sachlich', 'bestimmt', 'sehr bestimmt']

function kontoBauen() {
  const e = einstellungen()
  const avatar = (gross) => h('span.avatar' + (gross ? '.gross' : ''), null, initialen(e.name))
  const menu = h('div.konto-menu', { hidden: true, role: 'menu' })
  const zu = () => { menu.hidden = true; knopfEl.setAttribute('aria-expanded', 'false') }
  const zeile = (text, fn, klasse = '') => h('button.konto-zeile' + klasse, { type: 'button', role: 'menuitem', onclick: () => { zu(); fn() } }, text)
  const zuletzt = h('div.konto-liste', null, h('small.konto-leer', null, 'Lade …'))
  const fuellen = () => api('/api/akten').then((d) => {
    zuletzt.replaceChildren()
    if (!d.akten.length) zuletzt.append(h('small.konto-leer', null, 'Noch keine gespeicherten Briefe.'))
    for (const a of d.akten.slice(0, 5)) zuletzt.append(zeile(h('span', null, h('b', null, a.titel), h('small', null, `${zeitDe(a.geaendert)} · ${statusText(a.status)}`)), () => akteOeffnen(a.id), '.akte'))
  }).catch(() => zuletzt.replaceChildren(h('small.konto-leer', null, 'Ablage nicht erreichbar.')))
  menu.append(
    h('div.konto-kopf', null, avatar(true), h('div', null, h('strong', null, e.name), h('small', null, S.status?.server ? (S.status.angemeldet ? 'Mit Pickadoc angemeldet' : 'ReplyR online · nicht angemeldet') : 'ReplyR auf diesem PC'), h('small', null, `Ton: ${TON[e.ton]}`))),
    zeile('Einstellungen', () => einstellungenDialog()),
    zeile('Anleitung', () => anleitungDialog()),
    zeile('Beispiel wählen', () => beispieleDialog()),
    zeile('Text einfügen statt Datei', () => textDialog()),
    h('div.konto-trenn'),
    h('div.konto-abschnitt', null, 'Zuletzt bearbeitet'), zuletzt,
    zeile('Alle gespeicherten Briefe', () => dateibrowser()),
  )
  const knopfEl = h('button.avatar-knopf', { type: 'button', 'aria-haspopup': 'menu', 'aria-expanded': 'false', 'aria-label': `Konto von ${e.name}`,
    onclick: (ev) => {
      ev.stopPropagation()
      const auf = menu.hidden
      menu.hidden = !auf
      knopfEl.setAttribute('aria-expanded', String(auf))
      if (auf) { fuellen(); setTimeout(() => document.addEventListener('click', (x) => { if (!menu.contains(x.target)) zu() }, { once: true }), 0) }
    } }, avatar(false))
  return h('div.konto', null, knopfEl, menu)
}

function einstellungenDialog() {
  const e = einstellungen()
  const name = h('input', { type: 'text', value: e.name, 'aria-label': 'Name' })
  const wert = h('b', null, TON[e.ton])
  const regler = h('input', { type: 'range', min: '1', max: '5', step: '1', value: String(e.ton), 'aria-label': 'Aggressivität', oninput: () => { wert.textContent = TON[Number(regler.value)] } })
  dialog('Einstellungen', h('div', null,
    h('label.feld', null, 'Name (für den Avatar)', name),
    h('div.feld', null, h('span', null, 'Aggressivität der Schreiben: ', wert), regler,
      h('div.regler-skala', null, h('span', null, 'verbindlich'), h('span', null, 'sehr bestimmt'))),
    h('p.klein-grau', null, 'Die Tonlage geht an Qwen. Belege, Zahlen und Fundstellen bleiben gleich, es ändert sich nur, wie deutlich der Brief formuliert ist.'),
    briefkopfEditor()),
  [knopf('', ['Probebrief als PDF'], async () => { S.briefkopf = null; await briefkopfLaden(true); briefPdf(PROBEBRIEF, 'Probebrief').save('ReplyR Probebrief.pdf') }),
    knopf('haupt', ['Speichern'], async () => {
      einstellungenSpeichern({ ...e, name: name.value.trim() || 'Praxis', ton: Number(regler.value) })
      if (S.layoutEntwurf) { await api('/api/briefkopf/layout', { method: 'PUT', json: { layout: S.layoutEntwurf } }); S.layoutEntwurf = null }
      S.briefkopf = null
      dialogZu(); render(); toast('Einstellungen gespeichert.')
    })])
}

const PROBEBRIEF = {
  absender: 'Praxis Muster · Musterstraße 1 · 12345 Musterstadt', an: 'Muster Krankenversicherung AG\nLeistungsabteilung\nPostfach 123\n12345 Musterstadt', datum: new Date().toLocaleDateString('de-DE'),
  betreff: 'Ihr Schreiben vom 01.01.2026 – fachliche Stellungnahme der Praxis', anrede: 'Sehr geehrte Damen und Herren,',
  absaetze: [{ text: 'dies ist ein Probebrief, damit Sie sehen, wo Datum, Empfänger, Betreff, Text und Unterschrift auf Ihrem Briefpapier stehen.' }, { text: 'Passen Sie die Felder in den Einstellungen an, bis alles sitzt. '.repeat(6) }],
  gruss: 'Mit freundlichen Grüßen', unterschrift: 'Praxis Muster',
}

/** Briefpapier hinterlegen und Felder darauf ziehen (Vorbild: Nadine, Einstellungen im MAS). */
function briefkopfEditor() {
  const SKALA = 1.6 // px je mm in der Vorschau
  const FELDER = [['recipient', 'Empfänger', 85, 40], ['date', 'Datum', 50, 8], ['subject', 'Betreff', 150, 10], ['body', 'Text', 165, 60], ['signature', 'Unterschrift', 70, 16]]
  const blatt = h('div.bk-blatt', { style: { width: `${210 * SKALA}px`, height: `${297 * SKALA}px` } })
  const status = h('p.klein-grau', null, 'Lade Briefkopf …')
  const zeichnen = (k) => {
    const L = S.layoutEntwurf || k.layout
    blatt.replaceChildren(k.bild ? h('img', { src: k.bild, alt: 'Briefpapier', draggable: 'false' }) : h('div.bk-leer', null, 'Noch kein Briefpapier hinterlegt'))
    // Fließende Felder (y = 0) an ihrer üblichen Stelle zeigen
    const yVon = (slot) => (L[slot].y > 0 ? L[slot].y : slot === 'body' ? L.subject.y + 14 : L.subject.y + 90)
    for (const [slot, titel, wStd, hStd] of FELDER) {
      const f = L[slot]
      const box = h('div.bk-feld', { 'data-slot': slot, title: `${titel} – ziehen zum Verschieben`, style: { left: `${f.x * SKALA}px`, top: `${yVon(slot) * SKALA}px`, width: `${(f.w || wStd) * SKALA}px`, height: `${hStd * SKALA}px` } }, titel)
      let start = null
      box.addEventListener('pointerdown', (ev) => { ev.preventDefault(); box.setPointerCapture(ev.pointerId); start = { x: ev.clientX, y: ev.clientY, fx: f.x, fy: yVon(slot) } })
      box.addEventListener('pointermove', (ev) => {
        if (!start) return
        const nx = Math.max(0, Math.min(200, start.fx + (ev.clientX - start.x) / SKALA))
        const ny = Math.max(0, Math.min(287, start.fy + (ev.clientY - start.y) / SKALA))
        box.style.left = `${nx * SKALA}px`; box.style.top = `${ny * SKALA}px`
        box.dataset.x = nx.toFixed(1); box.dataset.y = ny.toFixed(1)
      })
      box.addEventListener('pointerup', () => {
        if (!start) return
        start = null
        if (!box.dataset.x) return
        S.layoutEntwurf = { ...JSON.parse(JSON.stringify(S.layoutEntwurf || k.layout)) }
        S.layoutEntwurf[slot] = { ...S.layoutEntwurf[slot], x: Number(box.dataset.x), y: Number(box.dataset.y) }
        status.textContent = 'Felder geändert – mit „Speichern“ übernehmen.'
      })
      blatt.append(box)
    }
  }
  const laden = async () => {
    const k = await briefkopfLaden(true)
    status.textContent = k.bild ? 'Felder auf dem Briefpapier an die richtige Stelle ziehen.' : 'PDF oder Bild Ihres Briefpapiers hinterlegen. Ohne Briefpapier schreibt ReplyR einen schlichten Brief.'
    zeichnen(k)
  }
  const datei = h('input', { type: 'file', accept: 'application/pdf,image/png,image/jpeg', style: { display: 'none' }, onchange: async (ev) => {
    const f = ev.target.files[0]
    if (!f) return
    try {
      const r = await fetch('/api/briefkopf', { method: 'PUT', headers: { 'content-type': f.type }, body: f })
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).message || 'Hochladen fehlgeschlagen.')
      S.briefkopf = null
      await laden()
      toast('Briefpapier gespeichert.')
    } catch (e) { toast(e.message, true) }
  } })
  S.layoutEntwurf = null
  laden()
  return h('div.feld.bk', null, h('span', null, 'Briefkopf (Briefpapier der Praxis)'),
    h('div.zeile-knoepfe', null,
      h('label.knopf.klein', null, 'PDF oder Bild hochladen', datei),
      knopf('klein', ['Felder zurücksetzen'], () => { S.layoutEntwurf = JSON.parse(JSON.stringify(STANDARD_LAYOUT)); zeichnen(S.briefkopf || { layout: STANDARD_LAYOUT }); status.textContent = 'Standardlage – mit „Speichern“ übernehmen.' }),
      knopf('klein', ['Briefpapier entfernen'], async () => { await fetch('/api/briefkopf', { method: 'DELETE' }); S.briefkopf = null; await laden() })),
    status, blatt)
}

function anleitungDialog() {
  dialog('Anleitung', h('ol.schritte', null,
    h('li', null, h('span.nr', null, '1'), h('span', null, h('b', null, 'Hochladen. '), 'Schreiben links auf die Seite ziehen oder anklicken: PDF, Scan oder Handyfoto.')),
    h('li', null, h('span.nr', null, '2'), h('span', null, h('b', null, 'Einwände sehen. '), 'Links im Original markiert, rechts die Antwort – mit Linie verbunden.')),
    h('li', null, h('span.nr', null, '3'), h('span', null, h('b', null, 'Nachschärfen. '), 'Links mit der Maus über eine Stelle ziehen: ReplyR markiert den ganzen Satz und kontert ihn. Fragen in der KI-Zeile unten.')),
    h('li', null, h('span.nr', null, '4'), h('span', null, h('b', null, 'Freigeben. '), 'Speichern, drucken, als PDF oder per E-Mail bzw. Nadine senden.')),
    h('li', null, h('span.nr', null, '5'), h('span', null, h('b', null, 'Tonlage. '), 'Unter Einstellungen stellen Sie ein, wie deutlich die Briefe formuliert sind.'))), null, true)
}

function beispieleDialog() {
  dialog('Beispiel wählen', beispieleKarte(), null)
}

function textDialog() {
  const feld = h('textarea.einfuegen-text', { placeholder: 'Text des Schreibens hier einfügen …' })
  dialog('Text einfügen', feld, [knopf('haupt', [icon('funke'), 'Schreiben prüfen'], () => {
    if (feld.value.trim().length < 30) return toast('Bitte den Text des Schreibens einfügen.', true)
    dialogZu()
    Object.assign(S.upload, { datei: null, text: feld.value, beispiel: null, beispielDatei: null })
    los()
  })])
}

function speicherText() {
  if (!S.akte) return ''
  if (S.ungespeichert) return 'Änderungen werden gespeichert …'
  return S.gespeichertUm ? `Gespeichert ${S.gespeichertUm}` : ''
}

function render() {
  app.replaceChildren(...[kopfBauen()].filter(Boolean), S.ansicht === 'arbeit' ? arbeitBauen() : startBauen())
  if (!verbinder.isConnected) document.body.append(verbinder)
  chatBauen()
  if (S.ansicht === 'arbeit') {
    seitenRendern()
    zeichneVerbinder()
  } else verbinder.replaceChildren()
}

// ---------------------------------------------------------------- Startseite

function startBauen() {
  const u = S.upload
  // Zwei DIN-A4-Seiten: links nur die Dropzone, rechts das Antwortfeld (pulsiert nach dem Upload)
  const waehlen = (f) => { if (!f) return; Object.assign(u, { datei: f, text: null, rechnung: null, beispiel: null, beispielDatei: null }); los() }
  const eingabe = h('input', { type: 'file', accept: 'application/pdf,image/*', 'aria-label': 'Schreiben hochladen', onchange: (e) => waehlen(e.target.files[0]) })
  const ablage = h('label.a4.a4-ablage' + (S.warten ? '.belegt' : ''), {
    ondragover: (e) => { e.preventDefault(); ablage.classList.add('drueber') },
    ondragleave: () => ablage.classList.remove('drueber'),
    ondrop: (e) => { e.preventDefault(); ablage.classList.remove('drueber'); waehlen(e.dataTransfer.files[0]) },
  },
  h('div.ablage-icon', { html: I.upload }),
  h('div.gross', null, S.warten ? (u.datei?.name || 'Schreiben') : beruehrung() ? 'Schreiben fotografieren oder wählen' : 'Schreiben hierher ziehen'),
  h('div.klein', null, S.warten ? 'wird eingelesen …' : 'oder klicken – PDF, Scan oder Foto'),
  S.warten ? null : eingabe)
  const antwort = S.warten
    ? warteKarte()
    : h('div.a4.a4-antwort', null, h('div.ablage-icon', { html: I.funke }), h('div.gross', null, 'Hier entsteht die Antwort'),
      h('div.klein', null, 'Links die markierten Einwände, hier die Ausführungen dazu – mit Linien verbunden.'))
  return h('main.a4-buehne', null,
    h('div.a4-titel', null,
      h('h1', null, 'Gekürzt, abgelehnt, begutachtet? ', h('em', null, 'ReplyR kontert belegt.')),
      h('p', null, 'Schreiben links ablegen. ReplyR markiert jeden Einwand und schreibt rechts den Konter – jede Aussage mit Fundstelle aus der Wissensdatenbank.'),
      // Eingebettet fehlt das Konto-Menü; die Wege daraus stehen hier als Links.
      EINGEBETTET ? h('p.start-wege', null,
        knopf('klein', ['Gespeicherte Briefe'], () => dateibrowser()),
        knopf('klein', ['Beispiel wählen'], () => beispieleDialog()),
        knopf('klein', ['Text einfügen statt Datei'], () => textDialog()),
        knopf('klein', ['Anleitung'], () => anleitungDialog())) : null),
    h('div.a4-paar', null, ablage, antwort))
}
// ---------------------------------------------------------------- Beispielschreiben (nachgestellt, als PDF)

function beispieleKarte() {
  const liste = h('div.beispiel-liste', null, h('p.leer-hinweis', null, 'Lade …'))
  const fuellen = (b) => {
    liste.replaceChildren()
    if (!b.length) return liste.append(h('p.leer-hinweis', null, 'Keine Beispielschreiben vorhanden.'))
    for (const x of b) {
      liste.append(h('button.beispiel', { type: 'button', onclick: () => beispielPdfWaehlen(x) },
        h('span.beispiel-icon', { html: I.neu }), h('span', null, h('b', null, x.titel), h('small', null, `${x.datei} · nachgestellt`))))
    }
  }
  if (S.beispiele) fuellen(S.beispiele)
  else api('/api/beispiele').then((d) => { S.beispiele = d.beispiele; fuellen(d.beispiele) }).catch(() => liste.replaceChildren(h('p.leer-hinweis', null, 'Beispiele nicht erreichbar.')))
  return h('div.karte.beispiele', null, h('h2', null, 'Beispiel wählen'),
    h('p.klein-grau', null, 'Nachgestellte Schreiben (PKV, Beihilfe, Zusatzversicherung, Gutachten), keine echten Daten. Ein Klick prüft das Schreiben.'),
    liste)
}

async function beispielPdfWaehlen(x) {
  dialogZu()
  try {
    const r = await fetch(`/api/beispiele/${encodeURIComponent(x.datei)}`)
    if (!r.ok) throw new Error('Beispiel nicht gefunden.')
    const datei = new File([await r.blob()], x.datei, { type: 'application/pdf' })
    const d = await api(`/api/beispiel?nr=${x.nr}`)
    Object.assign(S.upload, { datei, text: null, rechnung: null, kt: d.fall.kostentraeger || null, land: d.fall.land || null, beispiel: d.fall, beispielDatei: datei })
    los()
  } catch (e) { toast(e.message, true) }
}

function warteKarte() {
  const w = S.warten || { titel: '', schritt: 0, text: '' }
  return h('div.a4.a4-antwort.pulsiert', { id: 'warte', role: 'status', 'aria-live': 'polite' },
    h('div.kreisel'), h('h3', null, w.titel), h('p', null, w.text),
    h('div.laden-schritte', null, ...[0, 1, 2, 3].map((n) => h('i' + (n < w.schritt ? '.fertig' : n === w.schritt ? '.jetzt' : '')))))
}

const statusText = (s) => ({ offen: 'offen', versendet: 'versendet', erledigt: 'erledigt', vorbereitet: 'an Nadine vorbereitet' }[s] || s)

async function beispielLaden() {
  try {
    const d = await api('/api/beispiel')
    S.upload.text = d.fall.schreiben
    S.upload.datei = null
    S.upload.kt = d.fall.kostentraeger || null
    S.upload.land = d.fall.land || null
    S.upload.beispiel = d.fall
    render()
    toast('Beispielfall geladen (nachgestellt, keine Patientendaten).')
  } catch (e) { toast(e.message, true) }
}

// ---------------------------------------------------------------- Ablauf: Einlesen → Erkennen

/** Fortschritt rechts in der Antwort-Spalte (kein Vollbild-Overlay mehr). */
function ladenZeigen(titel, schritt) {
  S.warten = { titel, schritt, text: '' }
  const el = document.getElementById('warte')
  if (el) el.replaceWith(warteKarte())
  else render()
  return (text) => {
    if (S.warten) S.warten.text = text
    const p = document.querySelector('#warte p')
    if (p) p.textContent = text
  }
}
const ladenWeg = () => { S.warten = null }

async function los() {
  const u = S.upload
  try {
    let fort = ladenZeigen('Schreiben einlesen', 0)
    const e = u.datei ? await dateiEinlesen(u.datei, fort) : textSetzen(u.text)
    if (e.text.replace(/\s/g, '').length < 30) throw new Error('In der Datei wurde kaum Text erkannt. Bitte ein schärferes Foto oder das PDF verwenden.')
    let rechnungText = null
    if (u.rechnung) {
      fort = ladenZeigen('Rechnung einlesen', 1)
      rechnungText = (await dateiEinlesen(u.rechnung, fort)).text
    }
    // Ab jetzt: links das eingereichte Schreiben, rechts der Fortschritt
    const leer = { ergebnis: { beanstandungen: [], felder: {}, stellungnahme_praxis: { absaetze: [] }, brief_patient: { absaetze: [] } }, modell: '', live: false }
    S.akte = akteAufbauen(e, { schreiben: e.text, kostentraeger: u.kt || undefined, land: u.land || undefined }, leer, u)
    S.original = { blob: e.bytes instanceof Blob ? e.bytes : new Blob([e.bytes], { type: e.mime }) }
    S.ansicht = 'arbeit'
    S.tab = 'versicherung'
    S.aktivMarke = null
    S.aktivAbsatz = null
    S.mobilSicht = 'brief'
    S.warten = { titel: 'Einwände erkennen und Antwort entwerfen', schritt: 2, text: S.status?.live ? 'Qwen wird gefragt, sobald Clara es nicht braucht (bis zu 30 Sekunden) …' : 'Wissensdatenbank wird durchsucht …' }
    render()
    const fall = { schreiben: e.text, kostentraeger: u.kt || undefined, land: u.land || undefined, ton: einstellungen().ton }
    if (rechnungText) fall.plan = rechnungText
    else if (u.beispiel && (u.text === u.beispiel.schreiben || (u.datei && u.datei === u.beispielDatei))) { // nachgestellter Beispielfall: Rechnung/Plan mitgeben
      if (u.beispiel.rechnung) fall.rechnung = u.beispiel.rechnung
      if (u.beispiel.plan) fall.plan = u.beispiel.plan
      if (u.beispiel.praxis_kontext) fall.praxis_kontext = u.beispiel.praxis_kontext
      if (u.beispiel.bereich) fall.bereich = u.beispiel.bereich
    }
    const d = await api('/api/erkennen', { json: { fall } })
    const akte = akteAufbauen(e, fall, d, u)
    S.akte = akte
    S.originalHochgeladen = false
    S.mobilSicht = 'original'
    S.upload = { datei: null, rechnung: null, kt: null, land: null, text: null }
    ladenWeg()
    render()
    await speichern(false)
    const n = akte.marken.length
    toast(n ? `${n} ${n === 1 ? 'Einwand' : 'Einwände'} markiert. Antwortentwurf steht rechts.` : 'Antwortentwurf steht rechts. Eigene Stellen links markieren, dann kontert ReplyR sie.')
    vorschlaegeZeigen()
  } catch (err) {
    ladenWeg()
    if (S.ansicht === 'arbeit' && !S.akte?.ergebnis?.beanstandungen?.length && !S.akte?.modell) { S.ansicht = 'start'; S.akte = null }
    render()
    toast(err.message || String(err), true, 6000)
  }
}

/**
 * Stelle einer Beanstandung im Original finden, damit jede Nummer rechts auch links markiert ist:
 * wörtlich → einzelne Sätze der zitierten Stelle → Anfang der Stelle → Gebührennummer → Betrag (jeweils auf den Satz ausgeweitet).
 */
function stelleSuchen(text, b) {
  const s = String(b.stelle || '')
  const direkt = s ? stelleFinden(text, s) : null
  if (direkt) return direkt
  const saetze = s.split(/(?<=[.!?])\s+/).map((x) => x.trim()).filter((x) => x.length >= 12).sort((a, c) => c.length - a.length)
  for (const x of saetze) { const r = stelleFinden(text, x); if (r) return r }
  if (s.length >= 30) { const r = stelleFinden(text, s.slice(0, 40)); if (r) return satzGrenzen(text, r.von, r.bis) }
  const euro = (n) => (typeof n === 'number' ? n.toFixed(2).replace('.', ',') : null)
  for (const such of [b.nr, euro(b.kuerzung), euro(b.betrag)]) {
    if (!such || String(such).length < 3) continue
    const i = text.indexOf(String(such))
    if (i >= 0) { // die Zeile, in der Nummer bzw. Betrag steht
      const von = text.lastIndexOf('\n', i) + 1
      const nl = text.indexOf('\n', i)
      return { von, bis: nl < 0 ? text.length : nl }
    }
  }
  return null
}

/** Belegte Fundstellen (aus der Datenbank, nie vom Modell) direkt in den Brieftext setzen. */
function mitFundstellen(text, zitate) {
  const z = [...new Set((zitate || []).map((x) => String(x).replace(/\s*\[[^\]]*\]\s*$/, '').trim()).filter(Boolean))]
  if (!z.length || !text) return text
  const t = String(text).trim()
  const ende = /[.!?]$/.test(t) ? t.slice(-1) : ''
  return `${ende ? t.slice(0, -1) : t} (${z.join('; ')})${ende || '.'}`
}

function akteAufbauen(e, fall, d, u) {
  const erg = d.ergebnis
  const marken = []
  erg.beanstandungen.forEach((b, i) => {
    const r = stelleSuchen(e.text, b)
    marken.push({
      id: `m${i}`, nr: i + 1, art: 'auto', b: i, farbe: FARBE_AUTO,
      titel: b.grund_stichwort || `Beanstandung ${i + 1}`, text: b.stelle || '',
      boxen: r ? boxenFuer(e.zeilen, r.von, r.bis) : [],
    })
  })
  const absenderZeile = absenderGespeichert()
  const datum = datumDe(erg.felder?.datum) || datumDe(fall.datum)
  const positionen = erg.beanstandungen.filter((b) => b.nr).map((b) => {
    const t = [b.nr]
    if (b.faktor != null) t.push(`Faktor ${String(b.faktor).replace('.', ',')}`)
    if (b.betrag) t.push(`Rechnungsbetrag ${euro(b.betrag)}`)
    if (b.kuerzung != null) t.push(`nicht anerkannt ${euro(b.kuerzung)}`)
    return t.join(', ')
  })
  const absatzAus = (a) => ({ id: idNeu(), text: mitFundstellen(a.text, a.zitate), kern: a.text, inline: true, beleg_ids: a.beleg_ids || [], zitate: a.zitate || [], hinweise: a.hinweise || [], marken: (a.zu || []).map((i) => `m${i}`) })
  const versicherung = {
    absender: absenderZeile, an: '', datum: heuteDe(),
    betreff: `Ihr Schreiben${datum ? ` vom ${datum}` : ''} – fachliche Stellungnahme der Praxis`,
    anrede: 'Sehr geehrte Damen und Herren,',
    absaetze: [
      // Keine Wiederholung der Positionen mehr (Michael 01.12.): der Brief beginnt direkt mit den Kontern
      ...(erg.stellungnahme_praxis?.absaetze || []).map(absatzAus),
    ],
    gruss: 'Mit freundlichen Grüßen', unterschrift: '',
  }
  const patient = {
    absender: absenderZeile, an: '', datum: heuteDe(),
    betreff: 'Ihr Schreiben Ihrer Versicherung – unsere Erläuterung', anrede: 'Guten Tag [Name],',
    absaetze: (erg.brief_patient?.absaetze || []).map(absatzAus),
    gruss: 'Freundliche Grüße', unterschrift: '',
  }
  const quelle = u.datei ? u.datei.name : u.beispiel && u.text === u.beispiel.schreiben ? 'Beispielfall (nachgestellt)' : 'Eingefügter Text'
  return {
    id: crypto.randomUUID(),
    titel: `${fall.kostentraeger || erg.felder?.kostentraeger || 'Schreiben'}${datum ? ` vom ${datum}` : ''} – ${new Date().toLocaleDateString('de-DE')}`,
    angelegt: new Date().toISOString(), status: 'offen',
    kostentraeger: fall.kostentraeger || erg.felder?.kostentraeger || null, land: fall.land || erg.felder?.land || null,
    original: { name: quelle, typ: e.typ, mime: e.mime, seiten: e.seiten },
    zeilen: e.zeilen.map(({ s, a, t, x, y, w, h: hh, von, bis }) => ({ s, a, t, x, y, w, h: hh, von, bis })),
    text: e.text,
    fall,
    ergebnis: erg, modell: d.modell, live: d.live,
    marken,
    briefe: { versicherung, patient },
    vorlage: erg.vorlage_patient ? { ...erg.vorlage_patient } : null,
    chat: [], versand: [],
  }
}

// ---------------------------------------------------------------- Arbeitsfläche

function aktuellerBrief() {
  return S.akte.briefe[S.tab === 'patient' ? 'patient' : 'versicherung']
}

function arbeitBauen() {
  const a = S.akte
  // Links: Markieren-Werkzeuge links, Dateiname rechts
  const links = h('section.spalte.links', { 'aria-label': 'Original' },
    h('div.spalten-kopf', null,
      knopf('klein' + (S.markieren ? '.an' : ''), [icon('stift'), 'Stelle markieren'], () => markierModus(!S.markieren), { id: 'markier-knopf', title: 'Bereich im Original aufziehen, den ReplyR kontern soll' }),
      h('span.legende', { title: 'Pink: Einwand, den ReplyR im Schreiben erkannt hat. Blau: Stelle, die Sie selbst markiert haben.' }, h('i.l-auto'), 'erkannt', h('i.l-eigen'), 'von Ihnen'),
      h('h2.datei-rechts', { title: a.original.name }, a.original.name)),
    h('div.rolle', { id: 'rolle-links', onscroll: zeichneVerbinder },
      aktenkopf(),
      S.markieren ? h('div.markier-hinweis', null, 'Bereich aufziehen, den Sie gekontert haben möchten') : null,
      h('div.seiten', { id: 'seiten', style: { '--zoom': S.zoom } })))

  // Rechts: Brief-Reiter rechtsbündig
  const reiter = h('div.reiter.rechts-buendig', { role: 'tablist' },
    ...[['versicherung', 'An Kostenträger'], ['patient', 'An Patient'], ...(a.vorlage ? [['vorlage', 'Vorlage Patient']] : [])].map(([w, t]) =>
      h('button' + (S.tab === w ? '.an' : ''), { type: 'button', role: 'tab', 'aria-selected': S.tab === w ? 'true' : 'false', onclick: () => { S.tab = w; S.aktivAbsatz = null; render() } }, t)))
  const rechts = h('section.spalte.rechts', { 'aria-label': 'Antwortbrief' },
    h('div.spalten-kopf', null, reiter),
    h('div.rolle', { id: 'rolle-rechts', onscroll: zeichneVerbinder }, h('div.brief-flaeche', null,
      ...(S.warten ? [warteKarte()] : [aktenkopf(), lageLeiste(), S.tab === 'vorlage' ? vorlageBauen() : briefBauen(aktuellerBrief())]))))

  // Zoom mittig zwischen beiden Seiten, gilt für Original und Brief
  const zoom = h('div.zoom-mitte', null,
    knopf('klein.nur-icon', [icon('minus')], () => zoomen(-0.15), { 'aria-label': 'Beide Seiten verkleinern' }),
    h('span.zoom-wert', null, `${Math.round(S.zoom * 100)} %`),
    knopf('klein.nur-icon', [icon('plus')], () => zoomen(0.15), { 'aria-label': 'Beide Seiten vergrößern' }))

  const umschalter = h('div.mobil-umschalter', null, h('div.reiter', null,
    h('button' + (S.mobilSicht === 'original' ? '.an' : ''), { type: 'button', onclick: () => mobilZeigen('original') }, `Original${a.marken.length ? ` · ${a.marken.length}` : ''}`),
    h('button' + (S.mobilSicht === 'brief' ? '.an' : ''), { type: 'button', onclick: () => mobilZeigen('brief') }, 'Antwort')))
  return h('div', { style: { flex: '1', minHeight: '0', display: 'flex', flexDirection: 'column' } }, umschalter,
    h('main.arbeit' + (S.mobilSicht === 'brief' ? '.zeige-brief' : '.zeige-original'), { style: { flex: '1' } }, links, zoom, rechts))
}
function mobilZeigen(sicht) {
  S.mobilSicht = sicht
  render()
}

function lageLeiste() {
  const erg = S.akte.ergebnis
  const [text, farbe] = EMPF[erg.empfehlung] || [erg.empfehlung, 'blau']
  const leiste = h('div.lage-leiste', null,
    h('div.lage-karte', { title: 'Empfehlung aus der Datenbank, vom Zahnarzt zu prüfen' }, h('span.ampel.' + farbe), h('span', null, 'Empfehlung: ', h('b', null, text))))
  for (const f of erg.fristen || []) leiste.append(h('div.lage-karte', null, h('span.ampel.gelb'), h('span', null, h('b', null, 'Frist: '), f.frist || f.titel)))
  const hinweise = (erg.markierungen || []).filter((m) => HINWEIS_TEXT[m.art])
  if (hinweise.length) leiste.append(h('button.lage-karte.knopfartig', { type: 'button', onclick: (e) => pruefhinweise(e.currentTarget) }, h('span.ampel.blau'), h('span', null, `Prüfhinweise: ${hinweise.length}`)))
  leiste.append(h('div.lage-karte', { title: erg.rdg_hinweis }, h('span', null, 'Rolle der Praxis: fachliche Erläuterung')))
  leiste.append(h('div.lage-karte', { title: 'Jeder Absatz, Betreff, Empfänger und Gruß lässt sich direkt anklicken und ändern. Wird automatisch gespeichert und so gedruckt bzw. versendet.' }, h('span', null, '✎ Text anklicken und direkt ändern')))
  const teile = [leiste]
  if (false && erg.rueckfrage?.noetig) { // Keine Rückfragen mehr (Michael, 01.12.2026)
    teile.push(h('div.rueckfrage', null, h('b', null, 'ReplyR braucht eine Rückfrage, bevor es eine Antwort entwirft:'),
      h('ul', null, ...[...(erg.rueckfrage.gruende || []), ...(erg.rueckfrage.fragen || [])].map((t) => h('li', null, t))),
      h('div', { style: { marginTop: '6px' } }, 'Sie können links selbst Stellen markieren und kontern lassen oder unten in der Chatzeile nachfragen.'),
      neuPruefenLeiste()))
  }
  return teile
}

function neuPruefenLeiste() {
  const f = S.akte.fall
  const wahl = { kt: f.kostentraeger || null, land: f.land || null }
  const box = h('div', { style: { marginTop: '10px' } })
  const zeigen = () => {
    box.replaceChildren(
      h('div.chips', null, ...KOSTENTRAEGER.map(([w, t]) => h('button.chip' + (wahl.kt === w ? '.an' : ''), { type: 'button', onclick: () => { wahl.kt = w; zeigen() } }, t))),
      wahl.kt === 'Beihilfe' ? h('div.chips', { style: { marginTop: '6px' } }, ...LAENDER.map(([w, t]) => h('button.chip' + (wahl.land === w ? '.an' : ''), { type: 'button', onclick: () => { wahl.land = w; zeigen() } }, t))) : null,
      h('div', { style: { marginTop: '8px' } }, knopf('klein.haupt', [icon('funke'), 'Mit diesen Angaben neu prüfen'], () => neuErkennen(wahl.kt, wahl.kt === 'Beihilfe' ? wahl.land : null), { disabled: !wahl.kt })))
  }
  zeigen()
  return box
}

async function neuErkennen(kt, land) {
  const a = S.akte
  const fall = { ...a.fall, kostentraeger: kt || undefined, land: land || undefined }
  ladenZeigen('Neu prüfen', 2)('Einwände werden erkannt …')
  try {
    const d = await api('/api/erkennen', { json: { fall } })
    const neu = akteAufbauen({ text: a.text, zeilen: a.zeilen, typ: a.original.typ, mime: a.original.mime, seiten: a.original.seiten }, fall, d, {})
    // Original, Titel, Chat und eigene Markierungen bleiben
    const eigene = a.marken.filter((m) => m.art === 'eigen')
    Object.assign(a, { fall, kostentraeger: neu.kostentraeger, land: neu.land, ergebnis: neu.ergebnis, modell: neu.modell, live: neu.live, briefe: neu.briefe, vorlage: neu.vorlage, marken: [...neu.marken, ...eigene.map((m, i) => ({ ...m, nr: neu.marken.length + i + 1 }))] })
    for (const b of Object.values(a.briefe)) { b.absender = b.absender || absenderGespeichert(); b.anlagen = (a.anlagen || []).map((x) => x.name) }
    S.aktivMarke = null; S.aktivAbsatz = null
    ladenWeg(); geaendert(); render()
    toast(`${neu.marken.length} ${neu.marken.length === 1 ? 'Einwand' : 'Einwände'} markiert.`)
  } catch (e) { ladenWeg(); toast(e.message, true) }
}

function pruefhinweise(anker) {
  const liste = (S.akte.ergebnis.markierungen || []).filter((m) => HINWEIS_TEXT[m.art])
  const zaehl = new Map()
  for (const m of liste) zaehl.set(m.art, (zaehl.get(m.art) || 0) + 1)
  popZeigen(anker, h('div', null, h('h3', null, 'Was die Prüfschicht getan hat'),
    h('p', null, 'ReplyR prüft jede Aussage gegen die Datenbank. Diese Punkte wurden dabei berichtigt oder sind von Ihnen zu prüfen:'),
    h('ul', { style: { margin: '0', paddingLeft: '18px' } }, ...[...zaehl].map(([art, n]) => h('li', null, `${HINWEIS_TEXT[art]}${n > 1 ? ` (${n}×)` : ''}`)))))
}

// ---------------------------------------------------------------- Brief (rechts)

function editierbar(tag, wert, leer, setzen, extra = {}) {
  const el = h(tag + '.ed', { contenteditable: 'plaintext-only', spellcheck: 'true', 'data-leer': leer, ...extra })
  el.textContent = wert || ''
  el.addEventListener('input', () => { setzen(el.innerText.replace(/\n$/, '')); geaendert(); zeichneVerbinder() })
  el.addEventListener('paste', (e) => {
    e.preventDefault()
    document.execCommand('insertText', false, e.clipboardData.getData('text/plain'))
  })
  return el
}

function briefBauen(b) {
  const blatt = h('article.blatt', { id: 'blatt', style: { zoom: String(S.zoom || 1) } },
    editierbar('div.absender', b.absender, 'Absender: Praxis, Straße, Ort (wird für neue Briefe gemerkt)', (v) => { b.absender = v; localStorage.setItem('replyr.absender', v) }),
    editierbar('div.empfaenger', b.an, 'Empfänger (Name und Anschrift)', (v) => { b.an = v }),
    editierbar('div.datum-zeile', b.datum, 'Datum', (v) => { b.datum = v }),
    editierbar('div.betreff', b.betreff, 'Betreff', (v) => { b.betreff = v }),
    editierbar('div.anrede', b.anrede, 'Anrede', (v) => { b.anrede = v }))
  b.absaetze.forEach((a, i) => blatt.append(absatzBauen(b, a, i)))
  blatt.append(h('div.neu-absatz', null,
    h('button', { type: 'button', onclick: () => absatzNeu(b, b.absaetze.length) }, '+ Absatz'),
    h('button', { type: 'button', onclick: () => { document.querySelector('.chat-leiste input')?.focus() } }, 'Mit ReplyR formulieren …')))
  blatt.append(
    editierbar('div.gruss', b.gruss, 'Grußformel', (v) => { b.gruss = v }),
    editierbar('div.unterschrift', b.unterschrift, 'Name, Praxis', (v) => { b.unterschrift = v }),
    (b.anlagen || []).length ? h('div.anlagen', null, h('b', null, 'Anlagen'), h('ul', null, ...b.anlagen.map((n) => h('li', null, n)))) : null)
  return blatt
}

function markeVon(id) { return S.akte.marken.find((m) => m.id === id) }

function absatzBauen(b, a, i) {
  const marken = (a.marken || []).map(markeVon).filter(Boolean)
  const farbe = marken[0]?.farbe
  const nrRand = marken.length ? h('div.nr-rand', null, ...marken.slice(0, 4).map((m) => h('button', { type: 'button', 'data-m': m.id, style: { '--f': markeFarbe(m) }, title: `Einwand ${m.nr}: ${m.titel}`, onclick: (e) => { e.stopPropagation(); markeAktivieren(m.id, 'links') } }, String(m.nr)))) : null
  const text = editierbar('div', a.text, 'Absatz schreiben …', (v) => { a.text = v })
  const belege = (a.beleg_ids || []).length
    ? h('div.belege', null, ...a.beleg_ids.map((id) => {
      const chip = h('button.beleg', { type: 'button', title: 'Beleg aus der Wissensdatenbank', onclick: (e) => belegZeigen(e.currentTarget, id) }, h('span', null, id))
      belegTitel(id).then((q) => { if (!q) return; chip.firstChild.textContent = q.zitat || q.titel; if (q.sicherheit === 'nur_sekundaerquelle') chip.classList.add('sek') })
      return chip
    }))
    : null
  const druck = (a.zitate || []).length && !a.inline ? h('div.fundstellen-druck', null, `(Fundstellen: ${a.zitate.join('; ')})`) : null
  const hinweise = (a.hinweise || []).map((t) => h('span.hinweis-zeile', null, '⚠ ', t))
  const werkzeug = h('div.absatz-werkzeug', null,
    h('button', { type: 'button', title: 'Nach oben', onclick: () => absatzSchieben(b, i, -1) }, '↑'),
    h('button', { type: 'button', title: 'Nach unten', onclick: () => absatzSchieben(b, i, 1) }, '↓'),
    h('button', { type: 'button', title: 'Absatz darunter einfügen', onclick: () => absatzNeu(b, i + 1) }, '+'),
    h('button', { type: 'button', title: 'Absatz löschen', onclick: () => absatzLoeschen(b, i) }, '✕'))
  const el = h('div.absatz' + (S.aktivAbsatz === a.id ? '.aktiv' : ''), {
    'data-id': a.id, 'data-marken': (a.marken || []).join(' '), style: farbe ? { '--f': farbe } : null,
    onclick: () => absatzAktivieren(a.id),
  }, nrRand, werkzeug, text, belege, druck, hinweise.length ? h('div', null, ...hinweise) : null)
  // Bilder, die zu den Markierungen dieses Absatzes angehängt sind (Anlage)
  const bilder = (S.akte.bilder || []).filter((bi) => (a.marken || []).includes(bi.marke))
  if (bilder.length) el.append(h('div.absatz-bilder', null, ...bilder.map((bi) => h('figure', null,
    h('img', { src: bi.daten, alt: bi.titel }),
    h('figcaption', null, bi.titel, h('button', { type: 'button', title: 'Bild entfernen', onclick: (e) => { e.stopPropagation(); bildEntfernen(bi) } }, '×'))))))
  return el
}

function absatzAktivieren(id) {
  if (S.aktivAbsatz === id) return
  S.aktivAbsatz = id
  const a = aktuellerBrief().absaetze.find((x) => x.id === id)
  S.aktivMarke = a?.marken?.[0] || null
  aktivMarkierenDom()
}

function aktivMarkierenDom() {
  document.querySelectorAll('.absatz').forEach((el) => el.classList.toggle('aktiv', el.dataset.id === S.aktivAbsatz))
  document.querySelectorAll('.marke-box, .marke-nr').forEach((el) => el.classList.toggle('aktiv', el.dataset.m === S.aktivMarke))
  zeichneVerbinder()
}

function absatzNeu(b, index, vorlage = null) {
  const a = vorlage || { id: idNeu(), text: '', beleg_ids: [], zitate: [], hinweise: [], marken: [] }
  b.absaetze.splice(index, 0, a)
  S.aktivAbsatz = a.id
  geaendert()
  render()
  const el = document.querySelector(`.absatz[data-id="${a.id}"] .ed`)
  if (el) { el.scrollIntoView({ block: 'center', behavior: 'smooth' }); if (!vorlage) el.focus() }
  return a
}
function absatzSchieben(b, i, d) {
  const j = i + d
  if (j < 0 || j >= b.absaetze.length) return
  ;[b.absaetze[i], b.absaetze[j]] = [b.absaetze[j], b.absaetze[i]]
  geaendert(); render()
}
function absatzLoeschen(b, i) {
  const a = b.absaetze[i]
  if (a.text.trim() && !confirm('Diesen Absatz löschen?')) return
  b.absaetze.splice(i, 1)
  geaendert(); render()
}

function vorlageBauen() {
  const v = S.akte.vorlage
  return h('article.blatt', { id: 'blatt' },
    h('div.vorlage-hinweis', null, v.hinweis || 'Vorlage für den Patienten: selbst prüfen, ausfüllen und unterschreiben.'),
    editierbar('div.betreff', v.titel, 'Titel', (x) => { v.titel = x }),
    editierbar('div', v.text, 'Text der Vorlage', (x) => { v.text = x }))
}

const belegCache = new Map()
function belegTitel(id) {
  if (!belegCache.has(id)) belegCache.set(id, api(`/api/beleg/${encodeURIComponent(id)}`).then((d) => d.quelle).catch(() => null))
  return belegCache.get(id)
}

async function belegZeigen(anker, id) {
  try {
    const q = await belegTitel(id)
    if (!q) throw new Error('Beleg nicht gefunden.')
    popZeigen(anker, h('div', null, h('h3', null, q.titel),
      q.zitat ? h('p', null, h('b', null, 'Fundstelle: '), q.zitat) : null,
      h('p', null, q.kurz),
      h('small', null, `Sicherheit: ${q.sicherheit === 'belegt' ? 'belegt' : q.sicherheit === 'nur_sekundaerquelle' ? 'nur Sekundärquelle – vorsichtig formulieren' : q.sicherheit} · ${q.id}`),
      q.url ? h('div', { style: { marginTop: '6px' } }, h('a', { href: q.url, target: '_blank', rel: 'noopener noreferrer' }, 'Quelle öffnen')) : null))
  } catch (e) { toast(e.message, true) }
}

// ---------------------------------------------------------------- Original (links)

function zoomen(d) {
  S.zoom = Math.max(0.6, Math.min(2.2, S.zoom + d))
  document.getElementById('seiten')?.style.setProperty('--zoom', S.zoom)
  document.querySelector('#blatt')?.style.setProperty('zoom', String(S.zoom))
  const anz = document.querySelector('.zoom-mitte .zoom-wert'); if (anz) anz.textContent = `${Math.round(S.zoom * 100)} %`
  S.seitenBreite = 0
  seitenRendern()
}

let renderLauf = 0
async function seitenRendern() {
  const box = document.getElementById('seiten')
  if (!box || !S.akte) return
  const lauf = ++renderLauf
  const a = S.akte
  if (!S.original) S.original = {}
  if (!S.original.blob && a.original.typ !== 'text') {
    try {
      const r = await fetch(`/api/akten/${a.id}/original`)
      if (!r.ok) throw new Error()
      S.original.blob = await r.blob()
      S.originalHochgeladen = true
    } catch { box.replaceChildren(h('p.leer-hinweis', null, 'Original nicht gefunden.')); return }
  }
  if (lauf !== renderLauf) return
  const breiteCss = Math.min(box.clientWidth - 36, 820 * S.zoom)
  const px = Math.round(Math.max(320, breiteCss) * Math.min(2, window.devicePixelRatio || 1))
  box.replaceChildren()
  const seitenEls = a.original.seiten.map((sg, s) => {
    const el = h('div.seite-o' + (S.markieren ? '.markieren' : ''), { 'data-s': s, style: { aspectRatio: `${sg.b} / ${sg.h}` } })
    const lage = h('div.lage')
    el.append(lage)
    box.append(el)
    markenZeichnen(lage, s)
    markierenAnbinden(el, s)
    return el
  })
  if (a.original.typ === 'bild') {
    if (!S.original.url) S.original.url = URL.createObjectURL(S.original.blob)
    seitenEls[0].prepend(h('img', { src: S.original.url, alt: 'Original', draggable: 'false' }))
  } else if (a.original.typ === 'text') {
    seitenEls.forEach((el, s) => { const c = h('canvas'); textSeiteZeichnen(c, a.zeilen, s, px); el.prepend(c) })
  } else {
    if (!S.original.pdf) S.original.pdf = await pdfOeffnen(new Uint8Array(await S.original.blob.arrayBuffer()))
    for (let s = 0; s < seitenEls.length; s++) {
      if (lauf !== renderLauf) return
      const seite = await S.original.pdf.getPage(s + 1)
      const vp1 = seite.getViewport({ scale: 1 })
      const vp = seite.getViewport({ scale: px / vp1.width })
      const c = h('canvas', { width: Math.round(vp.width), height: Math.round(vp.height) })
      seitenEls[s].prepend(c)
      await seite.render({ canvasContext: c.getContext('2d'), viewport: vp, canvas: c }).promise
    }
  }
  S.seitenBreite = box.clientWidth
  zeichneVerbinder()
}

function markenZeichnen(lage, s) {
  for (const m of S.akte.marken) {
    let erste = true
    for (const bx of m.boxen) {
      if (bx.s !== s) continue
      const st = { left: `${bx.x * 100}%`, top: `${bx.y * 100}%`, width: `${bx.w * 100}%`, height: `${bx.h * 100}%`, '--f': markeFarbe(m) }
      const el = h('div.marke-box' + (m.art === 'eigen' ? '.eigen' : '') + (S.aktivMarke === m.id ? '.aktiv' : ''), { 'data-m': m.id, title: `${m.nr}: ${m.titel}`, style: st, onclick: (e) => { e.stopPropagation(); markeKlick(m, e.currentTarget) }, oncontextmenu: (e) => { e.preventDefault(); e.stopPropagation(); anlageMenu(m, e.clientX, e.clientY) } })
      for (const [k, v] of Object.entries(st)) if (k.startsWith('--')) el.style.setProperty(k, v)
      lage.append(el)
      if (erste) {
        const nr = h('div.marke-nr' + (S.aktivMarke === m.id ? '.aktiv' : ''), { 'data-m': m.id, style: { left: `${bx.x * 100}%`, top: `${bx.y * 100}%` }, onclick: (e) => { e.stopPropagation(); markeKlick(m, e.currentTarget) }, oncontextmenu: (e) => { e.preventDefault(); e.stopPropagation(); anlageMenu(m, e.clientX, e.clientY) } }, String(m.nr))
        nr.style.setProperty('--f', markeFarbe(m))
        lage.append(nr)
        erste = false
      }
    }
  }
}

function absaetzeZuMarke(id) {
  const aus = []
  for (const [schluessel, b] of Object.entries(S.akte.briefe)) b.absaetze.forEach((a) => { if ((a.marken || []).includes(id)) aus.push({ brief: schluessel, a }) })
  return aus
}

function markeKlick(m, anker) {
  if (S.markieren) return
  markeAktivieren(m.id, 'rechts')
  const b = m.b != null ? S.akte.ergebnis.beanstandungen[m.b] : m.info || null
  const [empf] = b ? EMPF[b.empfehlung] || [b.empfehlung] : [null]
  const hat = absaetzeZuMarke(m.id).length > 0
  const wann = b?.wann_berechtigt?.find((t) => t && t.trim())
  popZeigen(anker, h('div', null,
    h('h3', null, `${m.nr}. ${m.titel}`),
    empf ? h('p', null, h('b', null, 'Empfehlung: '), empf) : null,
    b?.nr ? h('p', null, h('b', null, 'Position: '), b.nr, b.kuerzung != null ? ` · nicht anerkannt ${euro(b.kuerzung)}` : '') : null,
    wann ? h('p', null, h('b', null, 'Wann der Kostenträger recht hat: '), wann.length > 420 ? `${wann.slice(0, 420)} …` : wann) : null,
    m.art === 'eigen' ? h('p', null, h('small', null, 'Eigene Markierung')) : null,
    h('div.zeile-knoepfe', null,
      hat ? knopf('klein.himmel', ['Antwort zeigen'], () => { popWeg(); markeAktivieren(m.id, 'rechts', true) }) : null,
      knopf('klein' + (hat ? '' : '.haupt'), [icon('funke'), hat ? 'Nochmals kontern' : 'Kontern lassen'], () => { popWeg(); markeKontern(m) }),
      knopf('klein', [icon('plus'), 'Anlage anhängen'], (e) => { const r = e.currentTarget.getBoundingClientRect(); popWeg(); anlageMenu(m, r.left, r.bottom + 4) }),
      knopf('klein', [icon('tonne'), 'Markierung entfernen'], () => { popWeg(); markeEntfernen(m) }))))
}

// ---------------------------------------------------------------- Bild zu einem Konter anhängen (Röntgen, Foto)

/** Anlagen zu genau dieser Stelle (pink wie blau): Rechtsklick auf die Markierung oder Klick auf die Nummer → „Anlage anhängen“. */
function anlageMenu(m, x, y) {
  const dokEingabe = document.querySelector('.chat-leiste input[type=file]')
  const fuer = (f) => () => { S.anlageMarke = m; f(dokEingabe) }
  menuZeigen(x, y, [
    [h('span', null, h('b', null, `Anlage zu Stelle ${m.nr}`))],
    ['Bild (Röntgen, Foto)', () => bildZurMarke(m)],
    ['Karteikarte von–bis', fuer(karteiDialog)],
    ['Pläne (aus dem PVS)', fuer(plaeneDialog)],
    ['Dokumente (aus dem PVS)', fuer(dokumenteDialog)],
    ['Datei vom Rechner', () => { S.anlageMarke = m; dokEingabe?.click() }],
  ].map(([inhalt, f]) => [inhalt, f || (() => {})]))
}

/** Bild verkleinern (längste Seite 1600 px, JPEG), damit Akte und PDF klein bleiben. */
async function bildVerkleinern(datei) {
  const url = URL.createObjectURL(datei)
  try {
    const img = await new Promise((ok, fehl) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => fehl(new Error('Bild nicht lesbar.')); i.src = url })
    const f = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight))
    const c = document.createElement('canvas')
    c.width = Math.round(img.naturalWidth * f); c.height = Math.round(img.naturalHeight * f)
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height)
    return { daten: c.toDataURL('image/jpeg', 0.85), b: c.width, h: c.height }
  } finally { URL.revokeObjectURL(url) }
}

/** Bild an den Konter einer Markierung hängen: aus dem PVS (sobald die Bildanbindung steht) oder als Datei. */
async function bildZurMarke(m) {
  const q = await quellenLaden()
  const datei = h('input', { type: 'file', accept: 'image/*', style: { display: 'none' }, onchange: async (e) => {
    const f = e.target.files[0]
    if (!f) return
    dialogZu()
    try { await bildAnhaengen(m, f.name, await bildVerkleinern(f)) } catch (err) { toast(err.message, true) }
  } })
  dialog(`Bild zu Stelle ${m.nr} anhängen`, h('div', null,
    h('p.klein-grau', null, `„${m.text.length > 160 ? `${m.text.slice(0, 160)} …` : m.text}“`),
    q.fotos ? h('p', null, 'Bilder aus dem PVS …') : h('div.ohne-bridge', null,
      h('p', null, 'Röntgenbilder und Fotos direkt aus dem PVS (DS-View bzw. DENS) kommen mit der Bildanbindung, an der ich gerade baue. Bis dahin: Bild vom Rechner wählen.'),
      h('label.knopf.haupt', null, 'Bild wählen', datei))), null, true)
}

function bildEntfernen(bi) {
  const a = S.akte
  if (!confirm(`${bi.titel} entfernen?`)) return
  a.bilder = (a.bilder || []).filter((x) => x.id !== bi.id)
  a.anlagen = (a.anlagen || []).filter((x) => x.name !== bi.titel)
  for (const br of Object.values(a.briefe)) br.anlagen = a.anlagen.map((x) => x.name)
  geaendert(); render()
}

async function bildAnhaengen(m, name, bild) {
  const a = S.akte
  const b = a.briefe.versicherung
  let ziel = b.absaetze.filter((x) => (x.marken || []).includes(m.id))
  if (!ziel.length) { // noch kein Konter zur Stelle: Absatz anlegen, der auf das Bild verweist
    const neu = { id: idNeu(), text: '', beleg_ids: [], zitate: [], hinweise: [], marken: [m.id] }
    b.absaetze.push(neu); ziel = [neu]
  }
  const nr = (a.anlagen || []).length + 1
  const titel = `Anlage ${nr}: ${name.replace(/\.[a-z0-9]+$/i, '')} (zu Stelle ${m.nr})`
  a.bilder = [...(a.bilder || []), { id: idNeu('b'), marke: m.id, titel, ...bild }]
  a.anlagen = [...(a.anlagen || []), { name: titel, art: 'bild' }]
  for (const br of Object.values(a.briefe)) br.anlagen = a.anlagen.map((x) => x.name)
  const absatz = ziel[0]
  const verweis = ` (siehe ${titel.split(':')[0]})`
  if (!absatz.text.includes(verweis.trim())) absatz.text = `${absatz.text.trim()}${verweis}`.trim()
  geaendert(); render()
  toast(`${titel} angehängt.`)
}

function markeAktivieren(id, scrollZiel, wechseln = false) {
  S.aktivMarke = id
  const treffer = absaetzeZuMarke(id)
  const imTab = treffer.find((t) => t.brief === (S.tab === 'patient' ? 'patient' : 'versicherung')) || null
  if (!imTab && treffer[0] && (wechseln || S.tab === 'vorlage')) { S.tab = treffer[0].brief; S.aktivAbsatz = treffer[0].a.id; render() }
  else S.aktivAbsatz = (imTab || treffer[0])?.a.id || null
  aktivMarkierenDom()
  if (scrollZiel === 'rechts') {
    if (mobil() && wechseln) mobilZeigen('brief')
    document.querySelector(`.absatz[data-id="${S.aktivAbsatz}"]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' })
  } else {
    if (mobil()) mobilZeigen('original')
    requestAnimationFrame(() => document.querySelector(`.marke-nr[data-m="${id}"], .marke-box[data-m="${id}"]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' }))
  }
  setTimeout(zeichneVerbinder, 380)
}

function markeEntfernen(m) {
  if (!confirm(`Markierung ${m.nr} entfernen? Der Text im Brief bleibt stehen.`)) return
  S.akte.marken = S.akte.marken.filter((x) => x.id !== m.id)
  for (const b of Object.values(S.akte.briefe)) for (const a of b.absaetze) a.marken = (a.marken || []).filter((x) => x !== m.id)
  if (S.aktivMarke === m.id) S.aktivMarke = null
  geaendert(); render()
}

/** Satzgrenzen um [von, bis): Satzende ist . ! ? vor Leerraum oder Zeilenende (nicht in 1.673,36 oder Nr.5), Absatz trennt ebenfalls. */
function satzGrenzen(text, von, bis) {
  const ende = (i) => /[.!?]/.test(text[i]) && (i + 1 >= text.length || /\s/.test(text[i + 1]))
  let a = von
  while (a > 0 && !ende(a - 1) && !(text[a - 1] === '\n' && text[a - 2] === '\n')) a--
  while (a < text.length && /\s/.test(text[a])) a++
  let b = Math.max(bis, a)
  while (b < text.length && !ende(b - 1) && !(text[b] === '\n' && text[b + 1] === '\n')) b++
  return { von: a, bis: b }
}

// Eigene Markierung: Klicken und Ziehen
function markierModus(an) {
  S.markieren = an
  if (an && mobil()) S.mobilSicht = 'original'
  render()
  if (an) toast(beruehrung() ? 'Mit dem Finger einen Rahmen um die Stelle ziehen.' : 'Mit der Maus einen Rahmen um die Stelle ziehen.')
}

function markierenAnbinden(el, s) {
  let start = null
  let rahmen = null
  const punkt = (e) => {
    const r = el.getBoundingClientRect()
    return { x: Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)), y: Math.max(0, Math.min(1, (e.clientY - r.top) / r.height)) }
  }
  el.addEventListener('pointerdown', (e) => {
    // Am PC immer: Klicken und Ziehen markiert. Am Handy nur im Markiermodus (sonst blockiert es das Scrollen).
    if (e.button > 0 || (!S.markieren && beruehrung()) || S.warten) return
    if (e.target.closest('.marke-box, .marke-nr')) return
    e.preventDefault()
    try { el.setPointerCapture(e.pointerId) } catch { /* Zeiger schon weg */ }
    start = punkt(e)
    rahmen = h('div.ziehen-rahmen')
    el.querySelector('.lage').append(rahmen)
  })
  el.addEventListener('pointermove', (e) => {
    if (!start) return
    const p = punkt(e)
    Object.assign(rahmen.style, { left: `${Math.min(p.x, start.x) * 100}%`, top: `${Math.min(p.y, start.y) * 100}%`, width: `${Math.abs(p.x - start.x) * 100}%`, height: `${Math.abs(p.y - start.y) * 100}%` })
  })
  const ende = (e) => {
    if (!start) return
    const p = punkt(e)
    // Einfacher Klick: die Zeile unter dem Zeiger; Ziehen: alle Zeilen im Rahmen (auch flach gezogen)
    const r = { x: Math.min(p.x, start.x), y: Math.min(p.y, start.y), w: Math.max(Math.abs(p.x - start.x), 0.004), h: Math.max(Math.abs(p.y - start.y), 0.004) }
    start = null
    rahmen?.remove()
    // Jede Zeile, die der Rahmen berührt (auch ein dünner Strich quer durch die Zeile)
    const zeilen = S.akte.zeilen.filter((z) => z.s === s && z.y < r.y + r.h && z.y + z.h > r.y && z.x < r.x + r.w && z.x + z.w > r.x)
    if (!zeilen.length) return
    // Auf ganze Sätze ausweiten: von Satzende (. ! ?) davor bis Satzende danach
    const satz = satzGrenzen(S.akte.text, Math.min(...zeilen.map((z) => z.von)), Math.max(...zeilen.map((z) => z.bis)))
    const text = S.akte.text.slice(satz.von, satz.bis).replace(/\s+/g, ' ').trim()
    if (!text) { toast('An dieser Stelle wurde kein Text erkannt.', true); return }
    const nr = Math.max(0, ...S.akte.marken.map((m) => m.nr)) + 1
    const m = { id: idNeu('e'), nr, art: 'eigen', b: null, farbe: FARBE_EIGEN, titel: 'Eigene Markierung', text, boxen: boxenFuer(S.akte.zeilen, satz.von, satz.bis) }
    S.akte.marken.push(m)
    S.markieren = false
    S.aktivMarke = m.id
    geaendert()
    render()
    const anker = document.querySelector(`.marke-nr[data-m="${m.id}"]`)
    popZeigen(anker, h('div', null,
      h('h3', null, 'Diese Stelle kontern?'),
      h('p', null, text.length > 260 ? `„${text.slice(0, 260)} …“` : `„${text}“`),
      h('div.zeile-knoepfe', null,
        knopf('klein.haupt', [icon('funke'), 'Kontern lassen'], () => { popWeg(); markeKontern(m) }),
        knopf('klein', ['Nur markieren'], () => popWeg()),
        knopf('klein', ['Verwerfen'], () => { popWeg(); S.akte.marken = S.akte.marken.filter((x) => x.id !== m.id); geaendert(); render() }))))
  }
  el.addEventListener('pointerup', ende)
  el.addEventListener('pointercancel', () => { start = null; rahmen?.remove() })
}

async function markeKontern(m) {
  const fort = ladenZeigen('Stelle kontern', 2)
  fort('Einwand wird in der Datenbank gesucht …')
  try {
    const r = await api('/api/kontern', { json: { fall: { ...S.akte.fall, ton: einstellungen().ton }, stelle: m.text } })
    ladenWeg()
    const b = S.akte.briefe.versicherung
    if (r.beanstandung) {
      m.titel = r.beanstandung.grund_stichwort || m.titel
      m.info = { grund_stichwort: r.beanstandung.grund_stichwort, empfehlung: r.beanstandung.empfehlung, nr: r.beanstandung.nr, kuerzung: r.beanstandung.kuerzung, wann_berechtigt: r.beanstandung.wann_berechtigt }
    }
    const neue = (r.absaetze || []).map((a) => ({ id: idNeu(), text: mitFundstellen(a.text, a.zitate), kern: a.text, inline: true, beleg_ids: a.beleg_ids, zitate: a.zitate, hinweise: a.hinweise || [], marken: [m.id] }))
    let pos = b.absaetze.length
    const verbunden = b.absaetze.map((a, i) => ((a.marken || []).includes(m.id) ? i : -1)).filter((i) => i >= 0)
    if (verbunden.length) pos = verbunden.at(-1) + 1
    S.tab = 'versicherung'
    if (neue.length) {
      b.absaetze.splice(pos, 0, ...neue)
      S.aktivAbsatz = neue[0].id
      S.aktivMarke = m.id
      geaendert(); render()
      if (mobil()) mobilZeigen('brief')
      document.querySelector(`.absatz[data-id="${neue[0].id}"]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' })
      toast(S.status?.live ? 'Antwort zur markierten Stelle eingefügt.' : 'Antwort aus der Wissensdatenbank eingefügt (Testmodell – bitte fachlich prüfen).')
    } else {
      const leer = { id: idNeu(), text: '', beleg_ids: [], zitate: [], hinweise: ['Kein passender Einwand in der Wissensdatenbank – bitte selbst formulieren oder in der Chatzeile nachfragen.'], marken: [m.id] }
      b.absaetze.splice(pos, 0, leer)
      S.aktivAbsatz = leer.id
      geaendert(); render()
      toast('Dazu fand ReplyR keinen sicheren Einwand in der Datenbank. Ein leerer Absatz ist angelegt.', true, 6000)
    }
  } catch (e) { ladenWeg(); toast(e.message, true) }
}

// ---------------------------------------------------------------- Verbinder

let verbinderPlan = 0
function zeichneVerbinder() {
  if (verbinderPlan) return
  verbinderPlan = requestAnimationFrame(() => { verbinderPlan = 0; verbinderJetzt() })
}
function verbinderJetzt() {
  verbinder.replaceChildren()
  if (S.ansicht !== 'arbeit' || mobil() || S.tab === 'vorlage') return
  const L = document.getElementById('rolle-links')?.getBoundingClientRect()
  const R = document.getElementById('rolle-rechts')?.getBoundingClientRect()
  if (!L || !R) return
  const ns = 'http://www.w3.org/2000/svg'
  const klemm = (v, a, b) => Math.max(a, Math.min(b, v))
  for (const absEl of document.querySelectorAll('.absatz[data-marken]')) {
    const ids = absEl.dataset.marken.split(' ').filter(Boolean)
    if (!ids.length) continue
    const ar = absEl.getBoundingClientRect()
    for (const id of ids) {
      const m = markeVon(id)
      const boxEl = document.querySelector(`.marke-box[data-m="${id}"]`)
      if (!m || !boxEl) continue
      const mr = boxEl.getBoundingClientRect()
      // Wie auf der Homepage: jede Verbindung sichtbar, pink (erkannt) bzw. blau (eigen), Ende blau,
      // beim Zeigen auf eine Markierung die übrigen blass.
      const sichtL = mr.bottom > L.top && mr.top < L.bottom
      const sichtR = ar.bottom > R.top + 4 && ar.top < R.bottom - 4
      const sx = Math.min(mr.right + 4, L.right - 2)
      const sy = klemm(mr.top + mr.height / 2, L.top + 6, L.bottom - 6)
      // Ende genau an der Nummer des Absatzes (gleiche Nummer wie links), sonst am Absatzanfang
      const nrEl = absEl.querySelector(`.nr-rand [data-m="${id}"]`)
      const nrR = nrEl?.getBoundingClientRect()
      const ex = nrR ? nrR.left - 2 : ar.left - 6
      const ey = klemm(nrR ? nrR.top + nrR.height / 2 : ar.top + Math.min(16, ar.height / 2), R.top + 6, R.bottom - 6)
      const aktiv = S.aktivMarke === id
      const an = (!S.aktivMarke || aktiv) && sichtL && sichtR
      const farbe = m.art === 'eigen' ? FARBE_EIGEN : FARBE_AUTO
      const dx = Math.max(30, (ex - sx) * 0.5)
      const p = document.createElementNS(ns, 'path')
      p.setAttribute('d', `M${sx},${sy} C${sx + dx},${sy} ${ex - dx},${ey} ${ex},${ey}`)
      p.setAttribute('stroke', farbe)
      p.setAttribute('class', 'hp-linie')
      p.style.opacity = an || aktiv ? '1' : '.18'
      p.style.strokeWidth = aktiv ? '3.4' : '2.2'
      verbinder.append(p)
      for (const [cx, cy, f] of [[sx, sy, farbe], [ex, ey, FARBE_EIGEN]]) {
        const c = document.createElementNS(ns, 'circle')
        c.setAttribute('cx', cx); c.setAttribute('cy', cy); c.setAttribute('r', '4.5'); c.setAttribute('fill', f)
        c.style.opacity = an || aktiv ? '1' : '.25'
        verbinder.append(c)
      }
    }
  }
}
window.addEventListener('resize', () => {
  zeichneVerbinder()
  const box = document.getElementById('seiten')
  if (box && S.seitenBreite && Math.abs(box.clientWidth - S.seitenBreite) > 60) { clearTimeout(window.__rr); window.__rr = setTimeout(seitenRendern, 250) }
})

// ---------------------------------------------------------------- Popover, Kontextmenü

function popWeg() { document.querySelectorAll('.pop').forEach((p) => p.remove()) }
function popZeigen(anker, inhalt) {
  popWeg()
  const p = h('div.pop', { role: 'dialog' }, inhalt)
  document.body.append(p)
  const r = anker ? anker.getBoundingClientRect() : { left: innerWidth / 2, bottom: innerHeight / 3, top: innerHeight / 3 }
  const pr = p.getBoundingClientRect()
  let x = Math.min(innerWidth - pr.width - 12, Math.max(12, r.left))
  let y = r.bottom + 8
  if (y + pr.height > innerHeight - 12) y = Math.max(12, r.top - pr.height - 8)
  p.style.left = `${x}px`; p.style.top = `${y}px`
}
function menuWeg() { document.querySelectorAll('.kontext-menu').forEach((m) => m.remove()) }
function menuZeigen(x, y, eintraege) {
  menuWeg()
  const m = h('div.kontext-menu', { role: 'menu' }, ...eintraege.map(([inhalt, f]) => h('button', { type: 'button', role: 'menuitem', onmousedown: (e) => e.preventDefault(), onclick: () => { menuWeg(); f() } }, ...[].concat(inhalt))))
  document.body.append(m)
  const r = m.getBoundingClientRect()
  m.style.left = `${Math.min(x, innerWidth - r.width - 8)}px`
  m.style.top = `${Math.min(y, innerHeight - r.height - 8)}px`
  return m
}
document.addEventListener('pointerdown', (e) => {
  if (!e.target.closest('.pop') && !e.target.closest('.marke-box, .marke-nr')) popWeg()
  if (!e.target.closest('.kontext-menu')) menuWeg()
  if (S.chatOffen && !e.target.closest('.chat-overlay, .chat-leiste, .kontext-menu')) chatZu()
}, true)
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { popWeg(); menuWeg(); chatZu() }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's' && S.akte) { e.preventDefault(); speichern(true) }
})

function mobilMenu(anker) {
  const r = anker.getBoundingClientRect()
  menuZeigen(r.right - 220, r.bottom + 6, [
    [[icon('ordner'), 'Dateien'], () => dateibrowser()],
    [[icon('speichern'), 'Speichern'], () => speichern(true)],
    [[icon('drucken'), 'Drucken'], () => drucken()],
    [[icon('pdf'), 'PDF herunterladen'], () => pdfHerunterladen()],
    [[icon('senden'), 'Senden'], () => sendenDialog()],
    [[icon('neu'), 'Neues Schreiben'], () => neuBeginnen()],
  ])
}

// ---------------------------------------------------------------- Chatzeile

let chatLeiste = null
let chatOverlay = null
function chatBauen() {
  if (!chatLeiste) {
    const eingabe = h('input', { type: 'text', placeholder: 'KI-Zeile: Frage oder Änderung an diesem Brief …', 'aria-label': 'KI-Zeile', enterkeyhint: 'send' })
    eingabe.addEventListener('focus', chatAuf)
    eingabe.addEventListener('click', chatAuf)
    eingabe.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); chatSenden(eingabe) } })
    // Plus: Kartei und Dokumente (z. B. aus SignR) zur Akte hochladen – ReplyR erkennt Patient und Fall
    const dokEingabe = h('input', { type: 'file', multiple: true, accept: 'application/pdf,image/*,text/plain', style: { display: 'none' }, onchange: (e) => { dokumenteHochladen([...e.target.files]); e.target.value = '' } })
    const plus = h('button.chat-plus', { type: 'button', 'aria-label': 'Kontext einbinden', title: 'Kontext einbinden: Karteikarte, Pläne oder Dokumente aus dem PVS', html: I.plus, onclick: (e) => { e.stopPropagation(); plusMenu(plus, dokEingabe) } })
    chatLeiste = h('div.chat-leiste', null, plus, dokEingabe, h('span.ki-marke', { 'aria-hidden': 'true' }, 'KI'), eingabe,
      h('button.senden', { type: 'button', onclick: () => chatSenden(eingabe) }, 'Senden'))
    // Ton-Regler direkt über der KI-Zeile: Verstellen formuliert den Brief sofort neu
    const tonWert = h('b', null, TON[einstellungen().ton])
    const tonRegler = h('input', { type: 'range', min: '1', max: '5', step: '1', value: String(einstellungen().ton), 'aria-label': 'Aggressivität des Briefs',
      oninput: () => { tonWert.textContent = TON[Number(tonRegler.value)] },
      onchange: () => { const t = Number(tonRegler.value); einstellungenSpeichern({ ...einstellungen(), ton: t }); briefTonAendern(t) } })
    tonLeiste = h('div.ton-leiste', null, h('span', null, 'verbindlich'), tonRegler, h('span', null, 'sehr bestimmt'), h('span.ton-wert', null, 'Ton: ', tonWert))
    document.body.append(tonLeiste)
    chatOverlay = h('div.chat-overlay', { role: 'log', 'aria-live': 'polite' })
    chatOverlay.addEventListener('contextmenu', chatKontext)
    document.addEventListener('selectionchange', chatAuswahlMobil)
    document.body.append(chatOverlay, chatLeiste)
  }
  chatInhalt()
}
// ---------------------------------------------------------------- Plus: Kontext einbinden (Karteikarte, Dokumente aus SignR)

let kontextQuellen = null
async function quellenLaden() {
  if (!kontextQuellen) kontextQuellen = await api('/api/kontext/quellen').catch(() => ({ pvs: false, signr: false }))
  return kontextQuellen
}

function plusMenu(anker, dokEingabe) {
  document.querySelectorAll('.plus-menu').forEach((m) => m.remove())
  const r = anker.getBoundingClientRect()
  const unter = h('div.plus-unter', null,
    h('button', { type: 'button', onclick: () => { zu(); karteiDialog(dokEingabe) } }, h('b', null, 'Karteikarte'), h('small', null, 'Einträge von – bis')),
    h('button', { type: 'button', onclick: () => { zu(); plaeneDialog(dokEingabe) } }, h('b', null, 'Pläne (aus dem PVS)'), h('small', null, 'HKP und andere Pläne, die im Praxisprogramm liegen')),
    h('button', { type: 'button', onclick: () => { zu(); fotosDialog(dokEingabe) } }, h('b', null, 'Fotos (aus DS-View)'), h('small', null, 'Röntgen- und Patientenbilder')),
    h('button', { type: 'button', onclick: () => { zu(); dokumenteDialog(dokEingabe) } }, h('b', null, 'Dokumente (aus dem PVS)'), h('small', null, 'Gutachten, Befunde, Briefe aus der Dokumentenverwaltung')))
  const menu = h('div.plus-menu', { style: { left: `${Math.max(8, r.left)}px`, bottom: `${window.innerHeight - r.top + 8}px` } },
    h('div.plus-eintrag.hat-unter', { tabindex: '0' }, h('span', null, 'Kontext einbinden'), h('span.pfeil', null, '›'), unter),
    h('button.plus-eintrag', { type: 'button', onclick: () => { zu(); dokEingabe.click() } }, 'Datei vom Rechner hochladen'))
  const zu = () => menu.remove()
  document.body.append(menu)
  setTimeout(() => document.addEventListener('click', (x) => { if (!menu.contains(x.target)) zu() }, { once: true }), 0)
}

/** Ohne PVS-Verbindung: klar sagen und den Datei-Weg anbieten. */
function ohneBridge(was, dokEingabe) {
  return h('div.ohne-bridge', null,
    h('p', null, `${was} kommt, sobald ReplyR wie PlanR mit dem PVS der Praxis verbunden ist. Bis dahin: Datei hochladen (Export aus dem PVS bzw. PDF aus SignR).`),
    knopf('haupt', ['Datei hochladen'], () => { dialogZu(); dokEingabe.click() }))
}

/** Patient im PVS wählen (über PlanR und die PlanR-Bridge der Praxis); einmal je Akte. */
async function pvsPatient() {
  if (S.akte.pvsPatient) return S.akte.pvsPatient
  // Offener Fall in Sophie: der Patient kommt von dort und wird in DS-Win über seine Nummer gefunden (kein Freitext).
  const sp = S.sophiePatient
  if (sp?.nummer) {
    try {
      const d = await api(`/api/kontext/pvs/patienten?q=${encodeURIComponent(sp.nummer)}`)
      const p = (d.patienten || []).find((x) => String(x.id) === String(sp.nummer))
      if (p) {
        S.akte.pvsPatient = p
        S.akte.patient = { ...(S.akte.patient || {}), name: `${p.vorname} ${p.name}`.trim(), geburtsdatum: p.geburtsdatum || S.akte.patient?.geburtsdatum }
        geaendert()
        return p
      }
    } catch (e) { toast(e.message, true) }
  }
  // Ohne Fall aus Sophie: der Patient, den das Modell im Schreiben erkannt hat. Gibt es in DS-Win genau einen mit diesem
  // Namen (und passendem Geburtsdatum, wenn bekannt), wird er ohne Rückfrage genommen.
  if (!sp && !S.akte.patient?.name && S.akte.text) {
    // Noch kein Name: das Modell liest ihn aus dem Schreiben (nur wörtlich Vorhandenes, siehe /api/patient)
    try {
      const r = await api('/api/patient', { json: { schreiben: S.akte.text.slice(0, 12000), dokumente: [] } })
      const neu = Object.fromEntries(Object.entries(r.patient || {}).filter(([, v]) => v))
      if (neu.name) S.akte.patient = { ...(S.akte.patient || {}), ...neu }
    } catch { /* dann die Suche */ }
  }
  const erkannt = S.akte.patient?.name
  if (!sp && erkannt) {
    try {
      const d = await api(`/api/kontext/pvs/patienten?q=${encodeURIComponent(erkannt)}`)
      const geb = S.akte.patient?.geburtsdatum
      const passend = (d.patienten || []).filter((x) => !geb || !x.geburtsdatum || datumDe(x.geburtsdatum) === geb || x.geburtsdatum === geb)
      if (passend.length === 1) {
        const p = passend[0]
        S.akte.pvsPatient = p
        S.akte.patient = { ...(S.akte.patient || {}), name: `${p.vorname} ${p.name}`.trim(), geburtsdatum: p.geburtsdatum || geb }
        geaendert()
        toast(`Patient aus dem Schreiben: ${p.vorname} ${p.name}`)
        return p
      }
    } catch (e) { toast(e.message, true) }
  }
  return new Promise((fertig) => {
    const feld = h('input', { type: 'search', placeholder: 'Name oder Patientennummer', value: sp ? [sp.name, sp.vorname].filter(Boolean).join(' ') : S.akte.patient?.name || '' })
    const liste = h('div.dok-liste', null, h('p.klein-grau', null, 'Name eingeben und suchen.'))
    const suchen = async () => {
      liste.replaceChildren(h('p.leer-hinweis', null, 'Suche im PVS …'))
      try {
        const d = await api(`/api/kontext/pvs/patienten?q=${encodeURIComponent(feld.value.trim())}`)
        liste.replaceChildren(...(d.patienten.length ? d.patienten.slice(0, 20).map((p) => h('button.dok-zeile', { type: 'button', onclick: () => {
          S.akte.pvsPatient = p
          S.akte.patient = { ...(S.akte.patient || {}), name: `${p.vorname} ${p.name}`.trim(), geburtsdatum: p.geburtsdatum || S.akte.patient?.geburtsdatum }
          geaendert(); dialogZu(); fertig(p)
        } }, h('span', null, h('b', null, `${p.name}, ${p.vorname}`), h('small', null, [p.geburtsdatum && `geb. ${datumDe(p.geburtsdatum) || p.geburtsdatum}`, p.ort, `Nr. ${p.id}`].filter(Boolean).join(' · '))))) : [h('p.leer-hinweis', null, 'Kein Patient gefunden.')]))
      } catch (e) { liste.replaceChildren(h('p.leer-hinweis', null, e.message)) }
    }
    feld.addEventListener('keydown', (e) => { if (e.key === 'Enter') suchen() })
    dialog('Patient im PVS wählen', h('div', null, h('div.zeile-knoepfe', null, feld, knopf('haupt', ['Suchen'], suchen)), liste), null, true)
    if (feld.value) suchen()
  })
}

async function karteiDialog(dokEingabe) {
  if (!S.akte) return toast('Bitte zuerst das Schreiben hochladen.', true)
  const q = await quellenLaden()
  if (!q.pvs) return dialog('Karteikarte einbinden', ohneBridge('Die Karteikarte direkt aus dem PVS', dokEingabe), null, true)
  const p = await pvsPatient()
  const heute = new Date().toISOString().slice(0, 10)
  const vor = new Date(Date.now() - 365 * 864e5).toISOString().slice(0, 10)
  const von = h('input', { type: 'date', value: vor })
  const bis = h('input', { type: 'date', value: heute })
  dialog('Karteikarte einbinden', h('div', null,
    h('p.klein-grau', null, `Patient: ${p.vorname} ${p.name}${p.geburtsdatum ? `, geb. ${datumDe(p.geburtsdatum) || p.geburtsdatum}` : ''}`),
    h('div.zeile-zwei', null, h('label.feld', null, 'von', von), h('label.feld', null, 'bis', bis)),
    h('p.klein-grau', null, 'Aus dem PVS kommen die Notizen und die abgerechneten Leistungen der Karteikarte in diesem Zeitraum.')),
  [knopf('haupt', ['Einbinden'], async () => {
    try {
      // Neuer Weg (Notizen + Leistungen); solange PlanR ihn noch nicht kennt, die abgerechneten Leistungen
      let d = await api(`/api/kontext/pvs/kartei?${new URLSearchParams({ patient: p.id, von: von.value, bis: bis.value })}`, { annehmen: true })
      if (!d.ok) d = await api(`/api/kontext/pvs/leistungen?${new URLSearchParams({ nummer: p.id, name: p.name, vorname: p.vorname, geburt: p.geburtsdatum || '', von: von.value, bis: bis.value })}`)
      for (const hw of d.hinweise || []) toast(hw, true, 6000)
      if (!d.text) return toast('In diesem Zeitraum steht nichts in der Karteikarte.', true)
      dialogZu()
      await kontextAnhaengen([{ name: `Karteikarte ${datumDe(von.value)} – ${datumDe(bis.value)}`, text: d.text, art: 'kartei' }])
    } catch (e) { toast(e.message, true, 6000) }
  })], true)
}

async function plaeneDialog(dokEingabe) {
  if (!S.akte) return toast('Bitte zuerst das Schreiben hochladen.', true)
  const q = await quellenLaden()
  if (!q.pvs) return dialog('Pläne aus dem PVS einbinden', ohneBridge('Die Pläne direkt aus dem PVS', dokEingabe), null, true)
  const p = await pvsPatient()
  const liste = h('div.dok-liste', null, h('p.leer-hinweis', null, 'Lade Pläne aus dem PVS …'))
  const gewaehlt = new Map()
  dialog('Pläne aus dem PVS einbinden', h('div', null, h('p.klein-grau', null, `Patient: ${p.vorname} ${p.name}`), liste), [knopf('haupt', ['Einbinden'], async () => {
    if (!gewaehlt.size) return toast('Bitte mindestens einen Plan wählen.', true)
    dialogZu()
    await kontextAnhaengen([...gewaehlt.values()].map((x) => ({ name: `Plan Nr. ${x.nummer}${x.planart ? ` (${x.planart})` : ''}${x.datum ? ` vom ${datumDe(x.datum) || x.datum}` : ''}`, text: planZeile(x), art: 'plan' })))
  })], true)
  try {
    const d = await api(`/api/kontext/pvs/hkps?patient=${encodeURIComponent(p.id)}`)
    liste.replaceChildren(...(d.hkps.length ? d.hkps.map((x) => h('label.dok-zeile', null,
      h('input', { type: 'checkbox', onchange: (e) => (e.target.checked ? gewaehlt.set(x.nummer, x) : gewaehlt.delete(x.nummer)) }),
      h('span', null, h('b', null, `Plan Nr. ${x.nummer}${x.planart ? ` · ${x.planart}` : ''}`), h('small', null, [x.datum && (datumDe(x.datum) || x.datum), x.bezeichnung, x.status, x.betrag ? euro(x.betrag) : ''].filter(Boolean).join(' · '))))) : [h('p.leer-hinweis', null, 'Im PVS liegen zu diesem Patienten keine Pläne.')]))
  } catch (e) { liste.replaceChildren(h('p.leer-hinweis', null, e.message)) }
}
const planZeile = (x) => [`Plan Nr. ${x.nummer}${x.planart ? ` (${x.planart})` : ''}`, x.datum && `vom ${datumDe(x.datum) || x.datum}`, x.bezeichnung, x.status && `Status: ${x.status}`, x.betrag ? `Betrag: ${euro(x.betrag)}` : ''].filter(Boolean).join(', ')

function fotosDialog(dokEingabe) {
  dialog('Fotos aus DS-View einbinden', ohneBridge('Die Auswahl der Fotos aus DS-View', dokEingabe), null, true)
}
/** Seiten eines PDF als Bilder (höchstens 4 Seiten, längste Seite 1600 px). */
async function pdfAlsBilder(bytes) {
  const pdf = await pdfOeffnen(bytes)
  const bilder = []
  for (let s = 1; s <= Math.min(pdf.numPages, 4); s++) {
    const seite = await pdf.getPage(s)
    const vp1 = seite.getViewport({ scale: 1 })
    const vp = seite.getViewport({ scale: 1600 / Math.max(vp1.width, vp1.height) })
    const c = document.createElement('canvas')
    c.width = Math.round(vp.width); c.height = Math.round(vp.height)
    await seite.render({ canvasContext: c.getContext('2d'), viewport: vp, canvas: c }).promise
    bilder.push({ daten: c.toDataURL('image/jpeg', 0.85), b: c.width, h: c.height })
  }
  return { bilder, seiten: pdf.numPages, pdf }
}

/** Text eines PDF (Textebene), für Kontext ohne Markierung. */
async function pdfText(pdf) {
  const teile = []
  for (let s = 1; s <= Math.min(pdf.numPages, 10); s++) {
    const t = await (await pdf.getPage(s)).getTextContent()
    teile.push(t.items.map((x) => x.str).join(' '))
  }
  return teile.join('\n').replace(/[ \t]+/g, ' ').trim()
}

/** Dokumente aus dem PVS (DS-Win: Dokumentenverwaltung) an die Markierung bzw. als Kontext an den Brief hängen. */
async function pvsDokumenteDialog() {
  const p = await pvsPatient()
  const m = S.anlageMarke && S.akte.marken.find((x) => x.id === S.anlageMarke.id)
  S.anlageMarke = null
  const liste = h('div.dok-liste', null, h('p.leer-hinweis', null, 'Lade Dokumente aus dem PVS …'))
  const gewaehlt = new Map()
  dialog(m ? `Dokumente aus dem PVS zu Stelle ${m.nr}` : 'Dokumente aus dem PVS einbinden', h('div', null, h('p.klein-grau', null, `Patient: ${p.vorname} ${p.name}`), liste), [knopf('haupt', ['Einbinden'], async () => {
    if (!gewaehlt.size) return toast('Bitte mindestens ein Dokument wählen.', true)
    dialogZu()
    const texte = []
    for (const x of gewaehlt.values()) {
      try {
        toast(`Hole „${x.titel || 'Dokument'}“ aus dem PVS …`, false, 8000)
        const d = (await api(`/api/kontext/pvs/dokument?patient=${encodeURIComponent(p.id)}&nr=${encodeURIComponent(x.nr)}`)).dokument
        const bytes = Uint8Array.from(atob(d.base64), (c) => c.charCodeAt(0))
        const titel = `${d.titel || d.name}${d.date ? ` vom ${datumDe(d.date) || d.date}` : ''}`
        if (d.mime === 'application/pdf') {
          const { bilder, pdf } = await pdfAlsBilder(bytes)
          if (m) for (const [i, b] of bilder.entries()) await bildAnhaengen(m, bilder.length > 1 ? `${titel} S. ${i + 1}` : titel, b)
          else texte.push({ name: titel, text: (await pdfText(pdf)) || titel, art: 'dokument' })
        } else if (m) {
          await bildAnhaengen(m, titel, await bildVerkleinern(new File([bytes], d.name, { type: d.mime })))
        } else texte.push({ name: titel, text: titel, art: 'dokument' })
      } catch (e) { toast(e.message, true) }
    }
    if (texte.length) await kontextAnhaengen(texte)
  })], true)
  try {
    const d = await api(`/api/kontext/pvs/dokumente?patient=${encodeURIComponent(p.id)}`)
    const items = d.items || []
    liste.replaceChildren(...(items.length ? items.map((x) => h('label.dok-zeile' + (x.holbar ? '' : '.aus'), null,
      h('input', { type: 'checkbox', disabled: !x.holbar, onchange: (e) => (e.target.checked ? gewaehlt.set(x.nr, x) : gewaehlt.delete(x.nr)) }),
      h('span', null, h('b', null, x.titel || 'Dokument'), h('small', null, [x.date && (datumDe(x.date) || x.date), (x.typ || '').toUpperCase(), x.holbar ? '' : 'Dateityp nicht übernehmbar'].filter(Boolean).join(' · '))))) : [h('p.leer-hinweis', null, 'Im PVS liegen zu diesem Patienten keine Dokumente.')]))
  } catch (e) { liste.replaceChildren(h('p.leer-hinweis', null, e.message)) }
}

async function dokumenteDialog(dokEingabe) {
  if (!S.akte) return toast('Bitte zuerst das Schreiben hochladen.', true)
  const q = await quellenLaden()
  if (q.pvs) return pvsDokumenteDialog()
  const liste = h('div.dok-liste', null, q.signr ? h('p.leer-hinweis', null, 'Lade …') : ohneBridge('Die Auswahl der Dokumente aus SignR', dokEingabe))
  const gewaehlt = new Set()
  dialog('Dokumente einbinden (aus SignR)', liste, q.signr ? [knopf('haupt', ['Einbinden'], async () => {
    try {
      const doks = []
      for (const id of gewaehlt) { const d = await api(`/api/kontext/dokument/${encodeURIComponent(id)}`); doks.push({ name: d.name, text: d.text, art: 'dokument' }) }
      dialogZu()
      await kontextAnhaengen(doks)
    } catch (e) { toast(e.message, true) }
  })] : null, true)
  if (q.signr) {
    try {
      const d = await api(`/api/kontext/dokumente?patient=${encodeURIComponent(S.akte.patient?.name || '')}`)
      liste.replaceChildren(...(d.dokumente.length ? d.dokumente.map((x) => h('label.dok-zeile', null,
        h('input', { type: 'checkbox', onchange: (e) => (e.target.checked ? gewaehlt.add(x.id) : gewaehlt.delete(x.id)) }),
        h('span', null, h('b', null, x.name), h('small', null, x.datum ? datumDe(x.datum) : '')))) : [h('p.leer-hinweis', null, 'Zu diesem Patienten liegen keine Dokumente vor.')]))
    } catch (e) { liste.replaceChildren(h('p.leer-hinweis', null, e.message)) }
  }
}

/** Unterlagen als Anlage an die Akte hängen; die KI schreibt den Brief mit diesem Kontext neu, wo das Thema es braucht. */
async function kontextAnhaengen(texte) {
  const a = S.akte
  const m = S.anlageMarke && a.marken.find((x) => x.id === S.anlageMarke.id)
  S.anlageMarke = null
  if (m) {
    // Anlage zu genau einer Stelle: nummeriert, nur der Konter dieser Stelle wird mit dem Kontext neu geschrieben
    const titel = texte.map((t, i) => `Anlage ${(a.anlagen || []).length + i + 1}: ${t.name} (zu Stelle ${m.nr})`)
    a.anlagen = [...(a.anlagen || []), ...titel.map((name, i) => ({ name, art: texte[i].art || 'dokument', marke: m.id }))]
    for (const b of Object.values(a.briefe)) b.anlagen = a.anlagen.map((x) => x.name)
    const kontext = texte.map((t, i) => `--- ${titel[i]} ---\n${t.text}`).join('\n\n').slice(0, 15000)
    a.fall.praxis_kontext = [a.fall.praxis_kontext, `UNTERLAGEN ZU STELLE ${m.nr} (liegen als Anlage bei):\n${kontext}`].filter(Boolean).join('\n\n').slice(-30000)
    geaendert()
    toast(`Angehängt an Stelle ${m.nr}. Der Konter dazu wird mit den Unterlagen neu geschrieben …`)
    const b = a.briefe.versicherung
    const alt = b.absaetze.filter((x) => (x.marken || []).includes(m.id)).map((x) => x.id)
    await markeKontern(m)
    // Alte Konter dieser Stelle durch die neuen ersetzen, Verweis auf die Anlage(n) anhängen
    const neu = b.absaetze.filter((x) => (x.marken || []).includes(m.id) && !alt.includes(x.id))
    if (neu.length) b.absaetze = b.absaetze.filter((x) => !alt.includes(x.id))
    const ziel = (neu.length ? neu : b.absaetze.filter((x) => (x.marken || []).includes(m.id)))[0]
    if (ziel) ziel.text = `${ziel.text.trim()} (siehe ${titel.map((t) => t.split(':')[0]).join(', ')})`.trim()
    geaendert(); render()
    return
  }
  a.anlagen = [...(a.anlagen || []), ...texte.map((t) => ({ name: t.name, art: t.art || 'dokument' }))]
  const kartei = texte.map((t) => `--- ${t.name} ---\n${t.text}`).join('\n\n').slice(0, 15000)
  a.fall.praxis_kontext = [a.fall.praxis_kontext, `KARTEI UND DOKUMENTE DER PRAXIS (liegen dem Brief als Anlage bei):\n${kartei}`].filter(Boolean).join('\n\n').slice(-30000)
  for (const b of Object.values(a.briefe)) b.anlagen = a.anlagen.map((x) => x.name)
  geaendert()
  toast('Unterlagen angehängt. Der Brief wird mit diesem Kontext neu geschrieben …')
  await neuErkennen(a.kostentraeger, a.land)
}

/** Kartei/Dokumente einlesen, Patient und Fall erkennen lassen, als Kontext an die Akte hängen. */
async function dokumenteHochladen(dateien) {
  if (!dateien.length) return
  if (!S.akte) return toast('Bitte zuerst das Schreiben hochladen, dann Kartei und Dokumente dazu.', true, 5000)
  try {
    const texte = []
    for (const d of dateien.slice(0, 8)) {
      toast(`Lese ${d.name} …`)
      const t = d.type === 'text/plain' ? await d.text() : (await dateiEinlesen(d, () => {})).text
      texte.push({ name: d.name, text: t.slice(0, 20000) })
    }
    const r = await api('/api/patient', { json: { schreiben: S.akte.text.slice(0, 12000), dokumente: texte } })
    const a = S.akte
    a.dokumente = [...(a.dokumente || []), ...texte.map((t) => ({ name: t.name, zeichen: t.text.length }))]
    a.patient = { ...(a.patient || {}), ...Object.fromEntries(Object.entries(r.patient || {}).filter(([, v]) => v)) }
    if (a.patient.name && !a.titel.includes(a.patient.name)) a.titel = `${a.patient.name} – ${a.titel}`
    toast(a.patient.name ? `Erkannt: ${a.patient.name}${a.patient.fall ? ` – ${a.patient.fall}` : ''}` : 'Patient nicht sicher erkannt.')
    // Als Anlage an den Brief, Kontext für Konter; der Brief wird damit neu geschrieben
    await kontextAnhaengen(texte.map((t) => ({ ...t, art: 'dokument' })))
    if (a.patient.name) for (const b of Object.values(a.briefe)) b.betreff = b.betreff.includes(a.patient.name) ? b.betreff : `${b.betreff} – Patient: ${a.patient.name}`
    geaendert(); render()
  } catch (e) { toast(e.message, true) }
}

/** Förmlicher Kopf über Original und Antwort: Patient, Fall, Aktenzeichen, Datum (nur Erkanntes, nichts erfunden). */
function aktenkopf() {
  const p = S.akte?.patient
  const f = S.akte?.ergebnis?.felder || {}
  const teile = [
    p?.name && ['Patient', p.name], p?.geburtsdatum && ['geb.', p.geburtsdatum], (p?.fall) && ['Fall', p.fall],
    (p?.aktenzeichen) && ['Aktenzeichen', p.aktenzeichen], (S.akte?.kostentraeger || f.kostentraeger) && ['Kostenträger', S.akte.kostentraeger || f.kostentraeger],
    (f.datum || p?.datum) && ['Schreiben vom', datumDe(f.datum) || p.datum],
  ].filter(Boolean)
  if (!teile.length) return null
  return h('div.aktenkopf', null, ...teile.map(([k, v]) => h('span', null, h('small', null, k), h('b', null, v))))
}

function chatAuf() {
  S.chatOffen = true
  chatInhalt()
  chatOverlay.classList.add('offen')
  chatOverlay.scrollTop = chatOverlay.scrollHeight
}
function chatZu() {
  S.chatOffen = false
  chatOverlay?.classList.remove('offen')
}

function chatInhalt(denkt = false) {
  if (!chatOverlay) return
  const v = chatVerlauf()
  const kopf = h('div.chat-kopf', null, h('b', null, 'ReplyR'), h('span', null, S.status?.live ? `· ${S.status.modell}` : '· Testmodell: Antworten aus der Wissensdatenbank'),
    v.length ? h('button.link-knopf', { type: 'button', onclick: () => { v.length = 0; if (S.akte) geaendert(); chatInhalt() } }, 'Verlauf leeren') : null)
  const teile = [kopf]
  if (!v.length) teile.push(h('p.leer-hinweis', null, S.akte ? 'Fragen Sie zur Rechtslage, zu einer Position oder lassen Sie sich Argumente heraussuchen. Text in einer Antwort markieren und mit der rechten Maustaste in den Brief übernehmen.' : 'Fragen Sie zur Rechtslage oder zu einer Gebührenposition.'))
  for (const n of v) {
    if (n.rolle === 'ich') { teile.push(h('div.nachricht.ich', null, n.text)); continue }
    const m = h('div.nachricht.replyr')
    if (n.vorschlaege?.length) { // Vorschläge der KI zum Anklicken: was den Brief stärker machen würde
      m.append(h('div', null, h('b', null, 'Das könnte den Brief noch stärker machen:')),
        h('div.vorschlaege', null, ...n.vorschlaege.map((vs) => h('button.vorschlag' + (vs.erledigt ? '.erledigt' : ''), { type: 'button', disabled: vs.erledigt, onclick: () => vorschlagAusfuehren(vs) },
          h('span.vs-art', null, VORSCHLAG_ART[vs.art] || 'Ergänzen'), h('span', null, vs.text), vs.nr != null ? h('small', null, `Stelle ${vs.nr + 1}`) : null))))
      teile.push(m)
      continue
    }
    if (!n.absaetze?.length) m.append(h('div', null, n.hinweis || 'Keine Antwort.'))
    for (const a of n.absaetze || []) {
      m.append(h('div.chat-absatz', { 'data-belege': (a.beleg_ids || []).join(' ') }, a.text,
        (a.zitate || []).length ? h('div.fund', null, `Fundstelle: ${a.zitate.join('; ')}`) : null))
    }
    if (n.absaetze?.length && n.hinweis) m.append(h('div.hinweis', null, n.hinweis))
    if (n.quellen?.length) m.append(h('details.quellen', null, h('summary', null, `Quellen (${n.quellen.length})`),
      h('ul', null, ...n.quellen.map((q) => h('li', null, q.zitat || q.titel, q.url ? [' · ', h('a', { href: q.url, target: '_blank', rel: 'noopener noreferrer' }, 'öffnen')] : null)))))
    teile.push(m)
  }
  if (denkt) teile.push(h('div.nachricht.replyr.denkt', null, h('span.denk-punkte', null, h('i'), h('i'), h('i')), S.status?.live ? ' ReplyR fragt Qwen, sobald Clara es nicht braucht …' : ' ReplyR sucht in der Wissensdatenbank …'))
  if (v.some((n) => n.rolle === 'replyr' && n.absaetze?.length)) teile.push(h('div.chat-tipp', null, beruehrung() ? 'Text markieren, dann „In Brief einfügen“ tippen.' : 'Text markieren → rechte Maustaste → „In Brief einfügen“'))
  chatOverlay.replaceChildren(...teile)
}

// ---------------------------------------------------------------- Vorschläge der KI (Overlay): anklicken, die KI baut ein

const VORSCHLAG_ART = { argument: 'Argument', kartei: 'Karteikarte', bild: 'Bild', plan: 'Plan', dokument: 'Dokument' }

/** Aus rueckfrage.fragen ("art|nr|text") werden Vorschläge; Unbrauchbares fällt weg. */
function vorschlaegeAus(erg) {
  return (erg?.rueckfrage?.fragen || []).map((f) => {
    const [art, nr, ...rest] = String(f).split('|')
    const text = rest.join('|').trim()
    const n = Number(nr)
    if (!VORSCHLAG_ART[art?.trim()] || !text) return null
    return { id: idNeu('v'), art: art.trim(), nr: Number.isInteger(n) && n >= 0 && n < (erg.beanstandungen || []).length ? n : null, text }
  }).filter(Boolean).slice(0, 4)
}

function vorschlaegeZeigen() {
  const vs = vorschlaegeAus(S.akte?.ergebnis)
  if (!vs.length) return
  chatVerlauf().push({ rolle: 'replyr', vorschlaege: vs })
  S.chatOffen = true
  chatInhalt()
  chatOverlay.classList.add('offen')
}

async function vorschlagAusfuehren(vs) {
  const a = S.akte
  if (!a) return
  const m = vs.nr != null ? a.marken.find((x) => x.b === vs.nr) : null
  const dok = document.querySelector('.chat-leiste input[type=file]')
  vs.erledigt = true
  chatInhalt()
  if (vs.art === 'argument') {
    a.fall.praxis_kontext = [a.fall.praxis_kontext, `ZUSÄTZLICH IM KONTER AUSFÜHREN: ${vs.text}`].filter(Boolean).join('\n\n').slice(-30000)
    if (m) {
      const b = a.briefe.versicherung
      const alt = b.absaetze.filter((x) => (x.marken || []).includes(m.id)).map((x) => x.id)
      await markeKontern(m)
      if (b.absaetze.some((x) => (x.marken || []).includes(m.id) && !alt.includes(x.id))) b.absaetze = b.absaetze.filter((x) => !alt.includes(x.id))
      geaendert(); render()
    } else await neuErkennen(a.kostentraeger, a.land)
    return
  }
  if (m) S.anlageMarke = m
  if (vs.art === 'bild') return m ? bildZurMarke(m) : dok?.click()
  if (vs.art === 'kartei') return karteiDialog(dok)
  if (vs.art === 'plan') return plaeneDialog(dok)
  if (vs.art === 'dokument') return dokumenteDialog(dok)
}

// ---------------------------------------------------------------- Ganzen Brief in neuen Ton bringen (Regler über der KI-Zeile)

let tonLeiste = null

/** Absatztext ohne die vom Programm angehängten Fundstellen. */
function ohneFundstellen(a) {
  if (!a.inline || !(a.zitate || []).length) return a.text
  const z = [...new Set(a.zitate.map((x) => String(x).replace(/\s*\[[^\]]*\]\s*$/, '').trim()).filter(Boolean))]
  const suf = ` (${z.join('; ')})`
  const i = a.text.lastIndexOf(suf)
  return i < 0 ? a.text : a.text.slice(0, i) + a.text.slice(i + suf.length)
}

let tonLauf = 0
async function briefTonAendern(ton) {
  if (!S.akte || S.ansicht !== 'arbeit' || S.warten) { toast(`Ton gespeichert: ${TON[ton]}. Gilt für das nächste Schreiben.`); return }
  const lauf = ++tonLauf
  if (S.tab !== 'versicherung') { S.tab = 'versicherung'; render() }
  S.akte.fall.ton = ton
  const b = S.akte.briefe.versicherung
  const liste = b.absaetze.filter((a) => a.text?.trim())
  if (!liste.length) return
  const els = liste.map((a) => document.querySelector(`.absatz[data-id="${a.id}"] .ed`))
  els.forEach((el) => el?.classList.add('denkt'))
  toast(`Brief wird ${TON[ton]} formuliert …`)
  try {
    const d = await api('/api/tonlage', { json: { absaetze: liste.map(ohneFundstellen), ton, empfaenger: 'kostentraeger' } })
    if (lauf !== tonLauf) return // Regler inzwischen weiter verstellt
    els.forEach((el) => el?.classList.remove('denkt'))
    for (let i = 0; i < liste.length; i++) {
      const neu = d.absaetze?.[i]
      if (!neu) continue
      const a = liste[i]
      const text = a.inline ? mitFundstellen(neu, a.zitate) : neu
      a.text = text
      a.kern = neu
      const el = document.querySelector(`.absatz[data-id="${a.id}"] .ed`)
      if (el) await tippen(el, '', text, '')
      if (lauf !== tonLauf) return
    }
    geaendert()
    zeichneVerbinder()
    toast(d.hinweis || `Brief jetzt ${TON[ton]}.`)
  } catch (e) {
    els.forEach((el) => el?.classList.remove('denkt'))
    toast(e.message, true)
  }
}

// ---------------------------------------------------------------- Markierten Brieftext neu schreiben (ersetzt im Brief)

/** Merkt sich eine Markierung im Brief (rechts), damit die KI-Zeile sie ersetzen kann. */
function briefAuswahlMerken() {
  const sel = window.getSelection()
  if (!sel || sel.isCollapsed || !sel.rangeCount) return
  const r = sel.getRangeAt(0)
  const ed = r.commonAncestorContainer.nodeType === 1 ? r.commonAncestorContainer.closest?.('.absatz .ed') : r.commonAncestorContainer.parentElement?.closest('.absatz .ed')
  if (!ed) return
  const id = ed.closest('.absatz')?.dataset.id
  const vor = document.createRange(); vor.selectNodeContents(ed); vor.setEnd(r.startContainer, r.startOffset)
  const von = vor.toString().length
  const text = r.toString()
  if (text.trim().length < 3) return
  S.briefAuswahl = { id, von, bis: von + text.length, text, zeit: Date.now() }
  chatHinweisZeigen()
}
document.addEventListener('mouseup', (e) => setTimeout(() => {
  const sel = window.getSelection()
  if (sel?.isCollapsed && e.target.closest?.('.blatt') && S.briefAuswahl) { S.briefAuswahl = null; chatHinweisZeigen(); return }
  briefAuswahlMerken()
}, 0))
document.addEventListener('keyup', (e) => { if (e.shiftKey) briefAuswahlMerken() })

function chatHinweisZeigen() {
  const ein = document.querySelector('.chat-leiste input')
  if (!ein) return
  const a = S.briefAuswahl
  ein.placeholder = a ? 'KI-Zeile: markierten Text neu schreiben – z. B. „schärfer“, „kürzer“' : 'KI-Zeile: Frage oder Änderung an diesem Brief …'
  document.querySelector('.chat-leiste')?.classList.toggle('ersetzt', Boolean(a))
}

function absatzSuchen(id) {
  for (const b of Object.values(S.akte?.briefe || {})) { const a = b.absaetze.find((x) => x.id === id); if (a) return { b, a } }
  return null
}

/** Neuen Text Buchstabe für Buchstabe in den Absatz schreiben. */
async function tippen(el, vorher, neu, nachher) {
  el.classList.add('tippt')
  const schritt = Math.max(1, Math.round(neu.length / 160))
  for (let i = 0; i <= neu.length; i += schritt) {
    el.textContent = vorher + neu.slice(0, i) + nachher
    await new Promise((r) => setTimeout(r, 14))
  }
  el.textContent = vorher + neu + nachher
  el.classList.remove('tippt')
}

async function briefAuswahlUmschreiben(anweisung) {
  const aw = S.briefAuswahl
  const f = aw && absatzSuchen(aw.id)
  if (!f) { S.briefAuswahl = null; chatHinweisZeigen(); return false }
  const { a } = f
  // Text kann sich seit dem Markieren geändert haben: Stelle erneut suchen
  let von = a.text.slice(aw.von, aw.bis) === aw.text ? aw.von : a.text.indexOf(aw.text)
  if (von < 0) { toast('Die markierte Stelle ist nicht mehr im Absatz. Bitte neu markieren.', true); S.briefAuswahl = null; chatHinweisZeigen(); return true }
  const el = document.querySelector(`.absatz[data-id="${aw.id}"] .ed`)
  el?.classList.add('denkt')
  try {
    const d = await api('/api/umschreiben', { json: { auswahl: aw.text, absatz: a.text, anweisung, ton: einstellungen().ton, empfaenger: S.tab === 'patient' ? 'patient' : 'kostentraeger' } })
    el?.classList.remove('denkt')
    if (!d.text) { toast(d.hinweis || 'Keine neue Fassung.', true, 6000); return true }
    const vorher = a.text.slice(0, von)
    const nachher = a.text.slice(von + aw.text.length)
    a.text = vorher + d.text + nachher
    if (el) await tippen(el, vorher, d.text, nachher)
    geaendert()
    zeichneVerbinder()
    if (d.hinweis) toast(d.hinweis)
  } catch (e) {
    el?.classList.remove('denkt')
    toast(e.message, true)
  }
  S.briefAuswahl = null
  chatHinweisZeigen()
  return true
}

async function chatSenden(eingabe) {
  const frage = eingabe.value.trim()
  if (!frage) return
  // Ist rechts im Brief Text markiert (in den letzten 5 Minuten), ersetzt ReplyR ihn direkt
  if (S.briefAuswahl && Date.now() - S.briefAuswahl.zeit < 300_000) {
    eingabe.value = ''
    await briefAuswahlUmschreiben(frage)
    return
  }
  eingabe.value = ''
  const v = chatVerlauf()
  v.push({ rolle: 'ich', text: frage })
  chatAuf()
  chatInhalt(true)
  chatOverlay.scrollTop = chatOverlay.scrollHeight
  try {
    const fall = S.akte ? S.akte.fall : null
    const verlauf = v.slice(-7, -1).map((n) => ({ rolle: n.rolle, text: n.text || (n.absaetze || []).map((a) => a.text).join(' ') }))
    const d = await api('/api/chat', { json: { frage, fall, verlauf } })
    v.push({ rolle: 'replyr', absaetze: d.absaetze, quellen: d.quellen, hinweis: d.hinweis, modell: d.modell })
  } catch (e) {
    v.push({ rolle: 'replyr', absaetze: [], hinweis: e.message })
  }
  if (S.akte) geaendert()
  chatInhalt()
  chatOverlay.classList.add('offen')
  S.chatOffen = true
  chatOverlay.scrollTop = chatOverlay.scrollHeight
}

function auswahlImChat() {
  const sel = window.getSelection()
  if (!sel || sel.isCollapsed || !sel.rangeCount) return null
  const text = sel.toString().trim()
  if (!text) return null
  const r = sel.getRangeAt(0)
  const knoten = r.commonAncestorContainer.nodeType === 1 ? r.commonAncestorContainer : r.commonAncestorContainer.parentElement
  if (!knoten?.closest('.chat-overlay')) return null
  const ids = new Set()
  for (const el of chatOverlay.querySelectorAll('.chat-absatz')) if (r.intersectsNode(el)) for (const id of (el.dataset.belege || '').split(' ').filter(Boolean)) ids.add(id)
  return { text, ids: [...ids], rect: r.getBoundingClientRect() }
}

function chatKontext(e) {
  const a = auswahlImChat()
  if (!a) return
  e.preventDefault()
  menuZeigen(e.clientX, e.clientY, [
    [[h('b', null, '↳'), ` In Brief einfügen${S.akte ? ` (${S.tab === 'patient' ? 'an Patient' : 'an Kostenträger'})` : ''}`], () => ausChatEinfuegen(a)],
    [['⧉', ' Kopieren'], () => navigator.clipboard?.writeText(a.text)],
  ])
}

let mobilAuswahlTimer = 0
function chatAuswahlMobil() {
  if (!beruehrung()) return
  clearTimeout(mobilAuswahlTimer)
  mobilAuswahlTimer = setTimeout(() => {
    const a = auswahlImChat()
    if (!a) { if (!document.querySelector('.kontext-menu:hover')) menuWeg(); return }
    menuZeigen(Math.max(8, a.rect.left), Math.max(8, a.rect.top - 52), [[[h('b', null, '↳'), ' In Brief einfügen'], () => ausChatEinfuegen(a)]])
  }, 350)
}

async function ausChatEinfuegen(a) {
  if (!S.akte) { toast('Bitte zuerst ein Schreiben öffnen, dann einfügen.', true); return }
  if (S.tab === 'vorlage') S.tab = 'versicherung'
  const b = aktuellerBrief()
  const i = S.aktivAbsatz ? b.absaetze.findIndex((x) => x.id === S.aktivAbsatz) : -1
  const index = i >= 0 ? i + 1 : b.absaetze.length
  try {
    const d = await api('/api/einfuegen', { json: { auswahl: a.text, beleg_ids: a.ids, davor: b.absaetze[index - 1]?.text || b.anrede, danach: b.absaetze[index]?.text || b.gruss, empfaenger: S.tab === 'patient' ? 'patient' : 'kostentraeger' } })
    const vorher = S.aktivAbsatz ? b.absaetze.find((x) => x.id === S.aktivAbsatz) : null
    const neu = { id: idNeu(), text: d.absatz.text, beleg_ids: d.absatz.beleg_ids, zitate: d.absatz.zitate, hinweise: d.absatz.hinweise || [], marken: vorher?.marken ? [...vorher.marken] : [] }
    window.getSelection()?.removeAllRanges()
    chatZu()
    if (mobil()) S.mobilSicht = 'brief'
    absatzNeu(b, index, neu)
    setTimeout(() => document.querySelector(`.absatz[data-id="${neu.id}"]`)?.scrollIntoView({ block: 'center', behavior: 'smooth' }), 60)
    toast(d.hinweis || 'In den Brief eingefügt und sprachlich angepasst.')
  } catch (e) { toast(e.message, true) }
}

// ---------------------------------------------------------------- Speichern, Dateien

function geaendert() {
  if (!S.akte) return
  S.ungespeichert = true
  const st = document.getElementById('speicher-stand')
  if (st) st.textContent = speicherText()
  clearTimeout(S.speicherTimer)
  S.speicherTimer = setTimeout(() => speichern(false), 1600)
}

let speichertGerade = null
async function speichern(laut) {
  if (!S.akte) return
  clearTimeout(S.speicherTimer)
  if (speichertGerade) await speichertGerade.catch(() => {})
  speichertGerade = (async () => {
    const a = S.akte
    if (!S.originalHochgeladen && S.original?.blob) {
      const r = await fetch(`/api/akten/${a.id}/original`, { method: 'PUT', headers: { 'content-type': S.original.blob.type || a.original.mime }, body: S.original.blob })
      if (!r.ok) throw new Error('Original konnte nicht gespeichert werden.')
      S.originalHochgeladen = true
    }
    await api(`/api/akten/${a.id}`, { method: 'PUT', json: { akte: a } })
    S.ungespeichert = false
    S.gespeichertUm = new Date().toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })
    const st = document.getElementById('speicher-stand')
    if (st) st.textContent = speicherText()
    if (laut) toast('Gespeichert.')
  })()
  try { await speichertGerade } catch (e) { toast(e.message, true) } finally { speichertGerade = null }
}

async function akteOeffnen(id, ort = 'akten') {
  try {
    if (S.akte && S.ungespeichert) await speichern(false)
    const d = await api(`/api/akten/${id}${ort === 'papierkorb' ? '?ort=papierkorb' : ''}`)
    if (S.original?.url) URL.revokeObjectURL(S.original.url)
    S.akte = d.akte
    S.original = null
    S.originalHochgeladen = true
    S.ansicht = 'arbeit'
    S.tab = 'versicherung'
    S.aktivMarke = null
    S.aktivAbsatz = null
    S.markieren = false
    S.mobilSicht = 'original'
    S.gespeichertUm = zeitDe(d.akte.geaendert)
    S.ungespeichert = false
    dialogZu()
    render()
  } catch (e) { toast(e.message, true) }
}

async function neuBeginnen() {
  if (S.akte && S.ungespeichert) await speichern(false)
  if (S.original?.url) URL.revokeObjectURL(S.original.url)
  S.akte = null
  S.original = null
  S.ansicht = 'start'
  S.markieren = false
  dialogZu()
  render()
}

function dialogZu() { document.querySelectorAll('.dialog-hg').forEach((d) => d.remove()) }
function dialog(titel, inhalt, fuss, schmal = false) {
  dialogZu()
  const hg = h('div.dialog-hg', { onclick: (e) => { if (e.target === hg) dialogZu() } },
    h('div.dialog' + (schmal ? '.schmal' : ''), { role: 'dialog', 'aria-modal': 'true', 'aria-label': titel },
      h('header', null, h('h2', null, titel), h('button.zu', { type: 'button', 'aria-label': 'Schließen', onclick: dialogZu }, '×')),
      h('div.inhalt', null, inhalt), fuss ? h('footer', null, ...fuss) : null))
  document.body.append(hg)
  return hg
}

async function dateibrowser() {
  const zustand = { ort: 'akten', filter: 'alle', suche: '', akten: [] }
  const liste = h('div.db-liste')
  const sucheFeld = h('input', { type: 'search', placeholder: 'Suchen nach Titel, Kostenträger, Datei …', 'aria-label': 'Suchen', oninput: (e) => { zustand.suche = e.target.value.toLowerCase(); zeigen() } })
  const filterReiter = h('div.reiter')
  const ortReiter = h('div.reiter')
  const laden = async () => {
    liste.replaceChildren(h('p.leer-hinweis', { style: { padding: '14px' } }, 'Lade …'))
    try { zustand.akten = (await api(`/api/akten${zustand.ort === 'papierkorb' ? '?ort=papierkorb' : ''}`)).akten } catch (e) { toast(e.message, true); zustand.akten = [] }
    zeigen()
  }
  const reiterZeigen = () => {
    ortReiter.replaceChildren(...[['akten', 'Briefe'], ['papierkorb', 'Papierkorb']].map(([w, t]) => h('button' + (zustand.ort === w ? '.an' : ''), { type: 'button', onclick: () => { zustand.ort = w; reiterZeigen(); laden() } }, t)))
    filterReiter.style.display = zustand.ort === 'papierkorb' ? 'none' : ''
    filterReiter.replaceChildren(...[['alle', 'Alle'], ['offen', 'Offen'], ['versendet', 'Versendet'], ['erledigt', 'Erledigt']].map(([w, t]) => h('button' + (zustand.filter === w ? '.an' : ''), { type: 'button', onclick: () => { zustand.filter = w; reiterZeigen(); zeigen() } }, t)))
  }
  const aktion = (name, titel, f) => h('button', { type: 'button', title: titel, 'aria-label': titel, html: I[name], onclick: (e) => { e.stopPropagation(); f() } })
  const zeigen = () => {
    const passend = zustand.akten.filter((a) => (zustand.ort === 'papierkorb' || zustand.filter === 'alle' || a.status === zustand.filter || (zustand.filter === 'offen' && a.status === 'vorbereitet'))
      && (!zustand.suche || `${a.titel} ${a.kostentraeger || ''} ${a.original || ''}`.toLowerCase().includes(zustand.suche)))
    liste.replaceChildren()
    if (!passend.length) liste.append(h('p.leer-hinweis', { style: { padding: '14px' } }, zustand.ort === 'papierkorb' ? 'Der Papierkorb ist leer.' : 'Keine Briefe gefunden.'))
    for (const a of passend) {
      const name = h('div.name', { onclick: () => zustand.ort === 'akten' && akteOeffnen(a.id) }, h('b', null, a.titel), h('small', null, `${zeitDe(a.geaendert)} · ${a.original || '–'}${a.kostentraeger ? ` · ${a.kostentraeger}` : ''}${a.empfehlung && EMPF[a.empfehlung] ? ` · ${EMPF[a.empfehlung][0]}` : ''}`))
      const typ = String(a.original || '').toLowerCase().endsWith('.pdf') ? 'PDF' : a.original && /\.(jpe?g|png|webp|heic)$/i.test(a.original) ? 'BILD' : 'TEXT'
      const aktionen = zustand.ort === 'akten'
        ? [
          aktion('umbenennen', 'Umbenennen', () => {
            const f = h('input.umbenennen-feld', { value: a.titel })
            name.replaceChildren(f); f.focus(); f.select()
            const fertig = async () => {
              const t = f.value.trim()
              if (t && t !== a.titel) {
                const d = await api(`/api/akten/${a.id}`)
                d.akte.titel = t
                await api(`/api/akten/${a.id}`, { method: 'PUT', json: { akte: d.akte } })
                if (S.akte?.id === a.id) { S.akte.titel = t; render() }
              }
              laden()
            }
            f.addEventListener('keydown', (e) => { if (e.key === 'Enter') f.blur(); if (e.key === 'Escape') { f.value = a.titel; f.blur() } })
            f.addEventListener('blur', fertig, { once: true })
          }),
          aktion('kopie', 'Kopie anlegen', async () => { await api(`/api/akten/${a.id}/kopie`, { json: { titel: `${a.titel} (Kopie)` } }); toast('Kopie angelegt.'); laden() }),
          aktion('tonne', 'In den Papierkorb', async () => {
            await api(`/api/akten/${a.id}/papierkorb`, { method: 'POST' })
            if (S.akte?.id === a.id) { S.akte = null; S.ansicht = 'start'; render() }
            toast('In den Papierkorb gelegt.'); laden()
          }),
        ]
        : [
          aktion('zurueck', 'Wiederherstellen', async () => { await api(`/api/akten/${a.id}/wiederherstellen`, { method: 'POST' }); toast('Wiederhergestellt.'); laden() }),
          aktion('tonne', 'Endgültig löschen', async () => {
            if (!confirm(`„${a.titel}“ endgültig löschen? Das kann nicht rückgängig gemacht werden.`)) return
            await api(`/api/akten/${a.id}/loeschen`, { method: 'POST' }); toast('Endgültig gelöscht.'); laden()
          }),
        ]
      liste.append(h('div.db-zeile', null, h('div.typ', null, typ), name, h('span.status.' + a.status, null, statusText(a.status)), h('div.aktionen', null, ...aktionen)))
    }
  }
  reiterZeigen()
  const fuss = [
    S.akte ? knopf('', [icon('kopie'), 'Speichern unter …'], async () => {
      const t = prompt('Titel der Kopie:', `${S.akte.titel} (Kopie)`)
      if (!t) return
      await speichern(false)
      const d = await api(`/api/akten/${S.akte.id}/kopie`, { json: { titel: t } })
      await akteOeffnen(d.kopf.id)
      toast('Als neue Akte gespeichert.')
    }) : null,
    knopf('haupt', [icon('neu'), 'Neues Schreiben'], () => neuBeginnen()),
  ].filter(Boolean)
  dialog('Gespeicherte Briefe', h('div', null, h('div.db-leiste', null, ortReiter, filterReiter, sucheFeld), liste), fuss)
  laden()
}

// ---------------------------------------------------------------- Drucken, PDF

function drucken() {
  if (S.tab === 'vorlage' && !S.akte.vorlage) S.tab = 'versicherung'
  if (mobil()) { S.mobilSicht = 'brief'; render() }
  setTimeout(() => window.print(), 60)
}

// ---------------------------------------------------------------- Briefkopf (wie Nadine im MAS)

const STANDARD_LAYOUT = { date: { x: 125, y: 50 }, recipient: { x: 25, y: 50, w: 85 }, subject: { x: 25, y: 100 }, body: { x: 25, y: 0, w: 165 }, signature: { x: 25, y: 0 }, folgeTop: 30, unten: 270 }

/** Lädt Layout und Briefpapier (erste Seite als Bild) einmal; danach synchron für briefPdf verfügbar. */
async function briefkopfLaden(neu = false) {
  if (S.briefkopf && !neu) return S.briefkopf
  const k = { layout: STANDARD_LAYOUT, bild: null, typ: null }
  try {
    const d = await api('/api/briefkopf/layout')
    k.layout = { ...STANDARD_LAYOUT, ...d.layout }
    if (d.vorhanden) {
      const r = await fetch('/api/briefkopf')
      const blob = await r.blob()
      k.typ = blob.type
      if (blob.type === 'application/pdf') {
        const pdf = await pdfOeffnen(new Uint8Array(await blob.arrayBuffer()))
        const seite = await pdf.getPage(1)
        const vp1 = seite.getViewport({ scale: 1 })
        const vp = seite.getViewport({ scale: 1654 / vp1.width }) // ca. 200 dpi
        const c = document.createElement('canvas')
        c.width = Math.round(vp.width); c.height = Math.round(vp.height)
        await seite.render({ canvasContext: c.getContext('2d'), viewport: vp, canvas: c }).promise
        k.bild = c.toDataURL('image/jpeg', 0.9)
      } else {
        k.bild = await new Promise((ok) => { const fr = new FileReader(); fr.onload = () => ok(fr.result); fr.readAsDataURL(blob) })
      }
    }
  } catch { /* ohne Briefkopf: Standardbrief */ }
  S.briefkopf = k
  return k
}

function briefPdf(b, titel) {
  const { jsPDF } = window.jspdf
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  const k = S.briefkopf || { layout: STANDARD_LAYOUT, bild: null }
  const L = { ...STANDARD_LAYOUT, ...k.layout }
  const pt = 0.3528 // 1 pt in mm
  const hintergrund = () => { if (k.bild) doc.addImage(k.bild, k.bild.startsWith('data:image/png') ? 'PNG' : 'JPEG', 0, 0, 210, 297, undefined, 'FAST') }
  hintergrund()
  let x = L.body.x
  let breite = L.body.w || 165
  let y = 0
  const neueSeite = () => { doc.addPage(); hintergrund(); y = L.folgeTop }
  const schreib = (text, { groesse = 10.5, fett = false, farbe = [27, 35, 51], abstand = 2, zeile = 1.42, xx = null, bb = null, ausrichten = null } = {}) => {
    if (!text) return
    doc.setFont('helvetica', fett ? 'bold' : 'normal')
    doc.setFontSize(groesse)
    doc.setTextColor(...farbe)
    const hoch = groesse * pt * zeile
    for (const roh of String(text).split('\n')) {
      const teile = roh.trim() ? doc.splitTextToSize(roh, bb ?? breite) : ['']
      for (const t of teile) {
        if (y + hoch > L.unten) neueSeite()
        doc.text(t, xx ?? x, y + groesse * pt, ausrichten ? { align: ausrichten } : undefined)
        y += hoch
      }
    }
    y += abstand
  }
  // Ohne Briefpapier: Absenderzeile wie bisher über dem Empfänger
  if (!k.bild && b.absender) {
    y = Math.max(20, L.recipient.y - 12)
    schreib(b.absender, { groesse: 7.5, farbe: [100, 110, 130], xx: L.recipient.x, bb: L.recipient.w || 85 })
  }
  y = L.recipient.y
  schreib(b.an, { xx: L.recipient.x, bb: L.recipient.w || 85 })
  y = L.date.y
  schreib(b.datum, { xx: L.date.x, bb: 210 - L.date.x - 15 })
  y = Math.max(L.subject.y, y + 4)
  schreib(b.betreff, { fett: true, abstand: 5, xx: L.subject.x, bb: 210 - L.subject.x - 20 })
  if (L.body.y > 0) y = Math.max(y, L.body.y)
  schreib(b.anrede, { abstand: 3 })
  for (const a of b.absaetze || []) {
    if (!a.text?.trim()) continue
    schreib(a.text, { abstand: (a.zitate || []).length ? 1 : 3.2 })
    if ((a.zitate || []).length && !a.inline) schreib(`(Fundstellen: ${a.zitate.join('; ')})`, { groesse: 8.5, farbe: [95, 104, 122], abstand: 3.2 })
  }
  y += 2
  if (L.signature.y > 0) y = Math.max(y, L.signature.y)
  schreib(b.gruss, { abstand: 11, xx: L.signature.x })
  schreib(b.unterschrift, { xx: L.signature.x })
  if ((b.anlagen || []).length) { y += 6; schreib('Anlagen', { fett: true, abstand: 1 }); for (const n of b.anlagen) schreib(`– ${n}`, { abstand: 0.5 }) }
  // Angehängte Bilder je auf einer eigenen Seite mit Überschrift
  for (const bi of (S.akte?.bilder || []).filter((x) => (b.anlagen || []).includes(x.titel))) {
    neueSeite()
    schreib(bi.titel, { fett: true, abstand: 4 })
    const maxB = 170, maxH = L.unten - y - 5
    const f = Math.min(maxB / bi.b, maxH / bi.h)
    doc.addImage(bi.daten, 'JPEG', (210 - bi.b * f) / 2, y, bi.b * f, bi.h * f)
  }
  const n = doc.getNumberOfPages()
  if (n > 1) for (let i = 1; i <= n; i++) { doc.setPage(i); doc.setFontSize(8); doc.setTextColor(150, 158, 172); doc.text(`Seite ${i} von ${n}`, 190, L.unten + 6, { align: 'right' }) }
  doc.setProperties({ title: titel, creator: 'ReplyR' })
  return doc
}
function aktuellerDruckBrief() {
  if (S.tab === 'vorlage' && S.akte.vorlage) {
    const v = S.akte.vorlage
    return { absender: '', an: '', datum: '', betreff: v.titel, anrede: '', absaetze: [{ text: v.text }], gruss: '', unterschrift: '' }
  }
  return aktuellerBrief()
}
const dateiName = () => `${(S.akte.titel || 'ReplyR').replace(/[\\/:*?"<>|]+/g, '-').slice(0, 80)} – ${S.tab === 'patient' ? 'Patient' : S.tab === 'vorlage' ? 'Vorlage' : 'Stellungnahme'}.pdf`

async function pdfHerunterladen() {
  try {
    await briefkopfLaden()
    const doc = briefPdf(aktuellerDruckBrief(), S.akte.titel)
    doc.save(dateiName())
  } catch (e) { toast(`PDF fehlgeschlagen: ${e.message}`, true) }
}

function briefAlsText(b) {
  return [b.betreff, '', b.anrede, '', ...(b.absaetze || []).filter((a) => a.text?.trim()).flatMap((a) => [a.text + ((a.zitate || []).length && !a.inline ? `\n(Fundstellen: ${a.zitate.join('; ')})` : ''), '']), b.gruss, b.unterschrift].join('\n').trim()
}

// ---------------------------------------------------------------- Senden

function sendenDialog() {
  const v = S.status?.versand || { smtp: false, nadine: false, frei: false, testEmpfaenger: [] }
  const b = aktuellerDruckBrief()
  const z = { weg: v.nadine && !v.smtp ? 'nadine' : 'smtp', anhang: true }
  const an = h('input', { type: 'email', value: v.testEmpfaenger?.[0] || '', placeholder: 'name@beispiel.de', autocomplete: 'email' })
  const betreff = h('input', { type: 'text', value: b.betreff || '' })
  const begleit = h('textarea')
  begleit.value = S.tab === 'patient'
    ? `Guten Tag,\n\nanbei erhalten Sie unser Schreiben zu Ihrer Erstattung.\n\nFreundliche Grüße\n${b.unterschrift || b.absender || ''}`.trim()
    : `Sehr geehrte Damen und Herren,\n\nanbei erhalten Sie unsere fachliche Stellungnahme als PDF.\n\nMit freundlichen Grüßen\n${b.unterschrift || b.absender || ''}`.trim()
  const meldung = h('div')
  const wahl = h('div.weg-wahl')
  const zustandText = () => {
    const teile = []
    if (z.weg === 'smtp' && !v.smtp) teile.push(h('div.meldung.warn', null, 'Noch kein E-Mail-Konto eingerichtet. Zugangsdaten werden nur in der lokalen Datei daten\\replyr.env hinterlegt (siehe Anleitung), nie im Programm.'))
    if (z.weg === 'nadine') teile.push(h('div.meldung.info', null, v.nadine ? 'Nadine sendet die Mail mit dem Brief als PDF sofort aus dem Postfach der Praxis. Die Mail steht danach in Nadine.' : 'Nadine ist noch nicht angebunden – die Übergabe wird nur als Datei abgelegt.'))
    if (!v.frei && !(z.weg === 'nadine' && v.nadine)) teile.push(h('div.meldung.info', null, v.testEmpfaenger?.length ? `Testbetrieb: Senden nur an ${v.testEmpfaenger.join(', ')}.` : 'Testbetrieb: Es ist noch kein Testempfänger eingetragen – Senden ist gesperrt.'))
    meldung.replaceChildren(...teile)
  }
  const wahlZeigen = () => {
    wahl.replaceChildren(
      h('button' + (z.weg === 'smtp' ? '.an' : ''), { type: 'button', onclick: () => { z.weg = 'smtp'; wahlZeigen() } }, h('b', null, 'E-Mail-Konto der Praxis'), h('small', null, v.smtp ? 'Eingerichtet – Versand direkt aus ReplyR.' : 'Standard-Postfach (SMTP), noch nicht eingerichtet.')),
      h('button' + (z.weg === 'nadine' ? '.an' : ''), { type: 'button', onclick: () => { z.weg = 'nadine'; wahlZeigen() } }, h('b', null, 'Über Nadine'), h('small', null, 'Aus dem Postfach der Praxis.')))
    zustandText()
  }
  wahlZeigen()
  const haken = h('input', { type: 'checkbox', checked: true, onchange: (e) => { z.anhang = e.target.checked } })
  const ergebnis = h('div')
  const sendKnopf = knopf('haupt', [icon('senden'), 'Senden'], async () => {
    sendKnopf.disabled = true
    ergebnis.replaceChildren()
    try {
      if (z.anhang) await briefkopfLaden()
      const pdf = z.anhang ? { filename: dateiName(), base64: briefPdf(b, S.akte.titel).output('datauristring').split(',')[1] } : null
      const r = await api('/api/senden', { json: { weg: z.weg, an: an.value.trim(), betreff: betreff.value, text: z.anhang ? begleit.value : `${begleit.value}\n\n${briefAlsText(b)}`, pdf }, annehmen: true })
      ergebnis.replaceChildren(h('div.meldung.' + (r.ok ? 'ok' : 'fehler'), null, r.meldung || (r.ok ? 'Erledigt.' : 'Nicht gesendet.'),
        r.url ? h('div', null, h('a', { href: r.url, target: '_blank', rel: 'noopener' }, 'Nadine öffnen')) : null))
      ergebnis.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
      toast(r.meldung || (r.ok ? 'Erledigt.' : 'Nicht gesendet.'), !r.ok, 6000)
      if (r.ok) {
        S.akte.versand ||= []
        S.akte.versand.push({ am: new Date().toISOString(), weg: r.weg, an: an.value.trim(), vorbereitet: r.vorbereitet })
        S.akte.status = r.vorbereitet ? 'vorbereitet' : 'versendet'
        geaendert()
      }
    } catch (e) { ergebnis.replaceChildren(h('div.meldung.fehler', null, e.message)) }
    sendKnopf.disabled = false
  })
  const bisher = (S.akte.versand || []).length
    ? h('div', { style: { fontSize: '12.5px', color: 'var(--grau)', marginTop: '6px' } }, 'Bisher: ', S.akte.versand.map((x) => `${zeitDe(x.am)} ${x.weg === 'nadine' ? 'Nadine' : 'E-Mail'} an ${x.an}${x.vorbereitet ? ' (vorbereitet)' : ''}`).join(' · '))
    : null
  dialog('Brief senden', h('div', null, wahl, meldung,
    h('label.feld', null, 'Empfänger (E-Mail)', an),
    h('label.feld', null, 'Betreff', betreff),
    h('label.feld', null, 'Begleittext', begleit),
    h('label.haken', null, haken, `Brief als PDF anhängen (${S.tab === 'patient' ? 'Brief an Patient' : S.tab === 'vorlage' ? 'Vorlage' : 'Stellungnahme'})`),
    ergebnis, bisher),
  [knopf('', ['Abbrechen'], dialogZu), sendKnopf], true)
}

// ---------------------------------------------------------------- Anmeldung mit dem Pickadoc-Konto

/** Ursprünge von Pickadoc, die ReplyR einbetten (wie RAHMEN_ERLAUBT im Server). */
const PICKADOC = new Set(['https://docgenda.web.app', 'https://docgenda.firebaseapp.com', 'https://cal.pickadoc.de', 'https://dens-one.pickadoc-tunnel.com', 'http://localhost:3000', 'http://localhost:3057'])
let anmeldung = null
let uebergabeWarten = null

async function anmeldenMit(koerper) {
  const r = await fetch('/api/anmelden', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...koerper, eingebettet: EINGEBETTET }) })
  const d = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(d.message || 'Die Anmeldung hat nicht geklappt.')
  const e = einstellungen()
  if (d.name && (!e.name || e.name === 'Praxis')) einstellungenSpeichern({ ...e, name: d.name })
  try { S.status = await api('/api/status') } catch { /* bleibt */ }
  return true
}

if (EINGEBETTET) {
  // Sophie reicht die Pickadoc-Anmeldung (Refresh-Token) und den Patienten des offenen Falls herein.
  window.addEventListener('message', (ev) => {
    if (ev.source !== window.parent || !PICKADOC.has(ev.origin)) return
    const d = ev.data || {}
    if (d.art === 'replyr-sitzung' && typeof d.refreshToken === 'string') {
      const fertig = uebergabeWarten
      uebergabeWarten = null
      anmeldenMit({ uebergabe: d.refreshToken }).then(() => fertig?.(true), (e) => { toast(e.message, true, 6000); fertig?.(false) })
    }
    if (d.art === 'replyr-patient') {
      S.sophiePatient = d.patient && typeof d.patient === 'object' ? d.patient : null
      if (S.akte && S.sophiePatient && !S.akte.pvsPatient) S.akte.patient = { ...(S.akte.patient || {}), name: [S.sophiePatient.vorname, S.sophiePatient.name].filter(Boolean).join(' ') }
    }
  })
  window.parent.postMessage({ art: 'replyr-bereit' }, '*')
}

/** Anmelden: eingebettet über Pickadoc (kein Passwort), eigenständig mit E-Mail und Passwort des Pickadoc-Kontos. */
function anmelden() {
  if (anmeldung) return anmeldung
  anmeldung = (EINGEBETTET
    ? new Promise((fertig) => {
      uebergabeWarten = fertig
      // Nur der Ursprung, der eingebettet hat, bekommt die Frage; der Refresh-Token kommt nur von Pickadoc zurück.
      window.parent.postMessage({ art: 'replyr-bereit' }, '*')
      setTimeout(() => { if (uebergabeWarten === fertig) { uebergabeWarten = null; toast('Pickadoc hat die Anmeldung nicht weitergereicht. Bitte die Seite neu laden.', true, 6000); fertig(false) } }, 8000)
    })
    : pickadocDialog()).finally(() => { anmeldung = null })
  return anmeldung
}

function pickadocDialog() {
  return new Promise((fertig) => {
    const email = h('input', { type: 'email', autocomplete: 'username', 'aria-label': 'E-Mail' })
    const pw = h('input', { type: 'password', autocomplete: 'current-password', 'aria-label': 'Passwort' })
    const los = async () => {
      try { await anmeldenMit({ email: email.value, passwort: pw.value }); dialogZu(); fertig(true) } catch (e) { toast(e.message, true) }
    }
    pw.addEventListener('keydown', (e) => { if (e.key === 'Enter') los() })
    const d = dialog('Mit Pickadoc anmelden', h('div', null,
      h('p', null, 'Für Karteikarte, Pläne und Dokumente aus dem Praxisprogramm melden Sie sich mit Ihrem Pickadoc-Konto an.'),
      h('label.feld', null, 'E-Mail', email), h('label.feld', null, 'Passwort', pw)),
    [knopf('', ['Abbrechen'], () => { dialogZu(); fertig(false) }), knopf('haupt', ['Anmelden'], los)], true)
    d.classList.add('pin-dialog')
    setTimeout(() => email.focus(), 50)
  })
}

// ---------------------------------------------------------------- PIN (Handy im Praxisnetz)

function pinDialog(passwort = false) {
  if (document.querySelector('.pin-dialog')) return
  const f = passwort
    ? h('input', { type: 'password', autocomplete: 'current-password', 'aria-label': 'Passwort' })
    : h('input', { type: 'password', inputmode: 'numeric', autocomplete: 'off', 'aria-label': 'PIN' })
  const los = async () => {
    const r = await fetch('/api/pin', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ pin: f.value, eingebettet: window.top !== window }) })
    const d = await r.json().catch(() => ({}))
    if (r.ok) location.reload(); else toast(d.message || (passwort ? 'Passwort falsch.' : 'PIN falsch.'), true)
  }
  f.addEventListener('keydown', (e) => { if (e.key === 'Enter') los() })
  const inhalt = passwort
    ? h('div', null,
      h('p', null, 'Bitte mit dem Passwort der Praxis anmelden.'),
      h('label.feld', null, 'Passwort', f),
      h('p.hinweis-test', null, 'Testbetrieb: bitte nur nachgestellte Fälle hochladen, keine echten Patientendaten.'))
    : h('div', null, h('p', null, 'Bitte die PIN der Praxis eingeben.'), h('label.feld', null, 'PIN', f))
  const d = dialog(passwort ? 'ReplyR anmelden' : 'ReplyR entsperren', inhalt, [knopf('haupt', [passwort ? 'Anmelden' : 'Entsperren'], los)], true)
  d.classList.add('pin-dialog')
  setTimeout(() => f.focus(), 50)
}

// ---------------------------------------------------------------- Start

window.addEventListener('beforeunload', (e) => { if (S.ungespeichert) { speichern(false); e.preventDefault() } })
window.matchMedia('(max-width: 900px)').addEventListener('change', () => { if (S.ansicht === 'arbeit') render() })

;(async () => {
  try { S.status = await api('/api/status') } catch { S.status = null }
  render()
})()
