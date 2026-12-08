/**
 * Sicherung der Pläne auf diesem PC: alle Pläne der Praxis als eine Datei herunterladen, auf Wunsch einmal täglich
 * von selbst, und einzelne Pläne aus einer Sicherungsdatei zurückholen. Zurückgeholt wird nie über einen
 * vorhandenen Plan: Ist die Nummer frei, kommt der Plan unter ihr wieder, sonst als Kopie unter einer neuen.
 * Das entscheidet der Server (import mit `kopie`); die Beschriftung hier sagt nur, was zu erwarten ist.
 */
import { popup } from './planVergleich'
import { nummerMitReihe, type PlanKarte } from './plaene'
import { merkAus, sicherungFaellig, sicherungLesen, sicherungName, sicherungOrt, sicherungStand, sicherungZahl, tagIn, type Sicherung, type SicherungMerk, type SicherungPlan, type SicherungZeile } from './sicherung'

export interface SicherungUmfeld {
  /** Praxis, zu der sich dieser PC die Sicherung merkt */
  mandant: string
  /** Pläne der Übersicht, wie sie gerade geladen sind */
  plaene: () => PlanKarte[]
  laden: () => Promise<void>
  melden: (text: string) => void
  testaboVoll: () => void
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string)
const euro = (n: number) => n.toLocaleString('de-DE', { style: 'currency', currency: 'EUR' })
const tag = (iso: string) => {
  const d = new Date(iso)
  return Number.isNaN(d.getTime()) ? '' : d.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric', timeZone: 'Europe/Berlin' })
}
const anzahl = (n: number) => `${n} ${n === 1 ? 'Plan' : 'Pläne'}`

function merkLesen(mandant: string): SicherungMerk {
  try {
    return merkAus(localStorage.getItem(sicherungOrt(mandant)))
  } catch {
    return { auto: false }
  }
}

function merkSchreiben(mandant: string, merk: SicherungMerk) {
  try { localStorage.setItem(sicherungOrt(mandant), JSON.stringify(merk)) } catch { /* Browser ohne Speicher: dann ohne Merken */ }
}

async function holen(): Promise<unknown> {
  try {
    const r = await fetch('/api/plaene/sicherung', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })
    const d = await r.json() as { ok?: boolean; sicherung?: unknown }
    return d.ok ? d.sicherung : undefined
  } catch {
    return undefined
  }
}

function herunterladen(inhalt: unknown, name: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([JSON.stringify(inhalt)], { type: 'application/json' }))
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}

/** Holt die Sicherung und legt sie als Datei auf diesen PC. Gibt zurück, was gespeichert wurde (sonst nichts). */
export async function sichern(u: SicherungUmfeld, vonSelbst = false): Promise<Sicherung | undefined> {
  const vorher = merkLesen(u.mandant)
  const heute = tagIn()
  // Gleich merken: Ein zweiter Tab sichert am selben Tag nicht noch einmal. Klappt es nicht, gilt wieder der alte Stand.
  if (vonSelbst) merkSchreiben(u.mandant, { ...vorher, zuletzt: heute })
  const roh = await holen()
  const s = sicherungLesen(roh).sicherung
  const zahl = s ? sicherungZahl(s) : 0
  if (!s || !zahl) {
    if (vonSelbst) merkSchreiben(u.mandant, vorher)
    else u.melden(!s ? 'Die Sicherung hat gerade nicht geklappt.' : s.ohneInhalt.length ? 'Zu den Plänen ist gerade kein Inhalt abrufbar. Nichts gesichert.' : 'Es gibt noch keine Pläne zu sichern.')
    return undefined
  }
  const name = sicherungName()
  herunterladen(roh, name)
  merkSchreiben(u.mandant, { ...merkLesen(u.mandant), zuletzt: heute })
  const ohne = s.ohneInhalt.length ? ` Nicht dabei: ${anzahl(s.ohneInhalt.length)} ohne Inhalt.` : ''
  u.melden(`${vonSelbst ? 'Tägliche Sicherung' : 'Sicherung'} gespeichert: ${name} (${anzahl(zahl)}).${ohne}`)
  return s
}

const zeilenText = (zeilen: SicherungZeile[]) => zeilen.map((z) => `${z.kuerzel} ${z.modul === 'hkp' ? '' : nummerMitReihe(z.nummer)} ${z.patient}`.replace(/\s+/g, ' ').trim()).join(', ')

/** Pläne, die ohne Inhalt in der Sicherung stehen: wer sie sind und was hilft */
function ohneInhaltText(s: Sicherung): string {
  const hkps = s.ohneInhalt.filter((z) => z.modul === 'hkp')
  const andere = s.ohneInhalt.filter((z) => z.modul !== 'hkp')
  return (andere.length ? `<p class="si-hinweis"><b>${esc(anzahl(andere.length))} ohne Inhalt, nicht gesichert:</b> ${esc(zeilenText(andere))}. Die Übersicht kennt bei diesen Plänen nur die Zeile. Einmal im Planer öffnen und speichern, dann sind sie in der nächsten Sicherung dabei.</p>` : '')
    + (hkps.length ? `<p class="si-hinweis"><b>${esc(String(hkps.length))} ${hkps.length === 1 ? 'HKP' : 'HKPs'} ohne Inhalt, nicht gesichert:</b> ${esc(zeilenText(hkps))}. Das HKP-Register hat den Inhalt gerade nicht geliefert. Bitte später noch einmal sichern.</p>` : '')
}

/** Beim Öffnen der Übersicht: einmal am Tag von selbst, wenn es an diesem PC eingeschaltet ist. */
export function sicherungVonSelbst(u: SicherungUmfeld): void {
  if (sicherungFaellig(merkLesen(u.mandant))) void sichern(u, true)
}

const STAND_TEXT: Record<ReturnType<typeof sicherungStand>, string> = {
  fehlt: 'fehlt in der Übersicht',
  gleich: 'unverändert vorhanden',
  neuer: 'in der Übersicht inzwischen geändert',
  aelter: 'in der Übersicht älter als hier',
  anderer: 'unter dieser Nummer steht heute ein anderer Plan',
}

function zeile(p: SicherungPlan, liste: string, i: number, heute: PlanKarte[], geholt: Map<string, string>): string {
  const stand = sicherungStand(p, heute)
  const hkp = p.modul === 'hkp'
  const fertig = geholt.get(`${liste}:${i}`)
  const knopf = fertig !== undefined ? `<span class="si-fertig">${esc(fertig)}</span>` : stand === 'gleich' ? ''
    : `<button type="button" class="sb-knopf" data-holen="${liste}:${i}">${hkp ? 'Als neuen HKP anlegen' : stand === 'fehlt' ? 'Zurückholen' : 'Als Kopie zurückholen'}</button>`
  return `<tr class="si-${stand}">
    <td><b>${esc(p.kuerzel)}</b> ${esc(hkp ? '' : nummerMitReihe(p.nummer))}</td>
    <td>${esc(p.patient || 'Ohne Namen')}</td>
    <td class="si-zahl">${esc(euro(p.betrag))}</td>
    <td>${esc(tag(p.geaendert))}</td>
    <td class="si-stand">${esc(fertig !== undefined ? '' : STAND_TEXT[stand])}</td>
    <td class="si-tun">${knopf}</td>
  </tr>`
}

/** Was sich zurückholen lässt, steht oben; unverändert vorhandene Pläne folgen. Jeder Plan behält seine Stelle in der Datei. */
const nachOben = (plaene: SicherungPlan[], heute: PlanKarte[]): [SicherungPlan, number][] => {
  const mit = plaene.map((p, i): [SicherungPlan, number] => [p, i])
  const gleich = (p: SicherungPlan) => sicherungStand(p, heute) === 'gleich'
  return [...mit.filter(([p]) => !gleich(p)), ...mit.filter(([p]) => gleich(p))]
}

function block(titel: string, hinweis: string, plaene: SicherungPlan[], liste: string, heute: PlanKarte[], geholt: Map<string, string>): string {
  if (!plaene.length) return ''
  return `<section class="si-block"><h3>${esc(titel)}<span>${plaene.length}</span></h3>${hinweis ? `<p class="si-hinweis">${esc(hinweis)}</p>` : ''}
    <table class="si-tabelle"><thead><tr><th>Plan</th><th>Patient</th><th class="si-zahl">Summe</th><th>Stand</th><th>Heute</th><th></th></tr></thead>
    <tbody>${nachOben(plaene, heute).map(([p, i]) => zeile(p, liste, i, heute, geholt)).join('')}</tbody></table></section>`
}

function inhaltAus(s: Sicherung, datei: string, heute: PlanKarte[], geholt: Map<string, string>): string {
  const ohne = ohneInhaltText(s)
  const kopf = `<p class="si-datei"><b>${esc(datei)}</b>${s.erstellt ? ` · gesichert am ${esc(tag(s.erstellt))}` : ''} · ${esc(anzahl(sicherungZahl(s)))}</p>`
  if (!sicherungZahl(s)) return `${kopf}<p class="sb-fehl">In dieser Datei steht kein Plan mit Inhalt.</p>${ohne}`
  const alle = [...s.plaene, ...s.papierkorb, ...s.ersetzt]
  const da = alle.filter((p) => sicherungStand(p, heute) === 'gleich').length
  const ueberblick = `<p class="si-hinweis">${da === alle.length
    ? 'Alle Pläne dieser Sicherung stehen unverändert in der Übersicht.'
    : `${esc(anzahl(alle.length - da))} ${alle.length - da === 1 ? 'weicht' : 'weichen'} von der Übersicht ab und ${alle.length - da === 1 ? 'steht' : 'stehen'} oben. Zurückholen ersetzt nie einen vorhandenen Plan.`}</p>`
  return kopf + ueberblick
    + block('Pläne', '', s.plaene, 'plaene', heute, geholt)
    + block('Papierkorb', 'Beim Sichern gelöschte Pläne.', s.papierkorb, 'papierkorb', heute, geholt)
    + block('Ersetzte Pläne', 'Pläne, deren Nummer ein anderer Plan übernommen hatte.', s.ersetzt, 'ersetzt', heute, geholt)
    + ohne
}

/** Fenster „Sicherung der Pläne“ */
export function sicherungOeffnen(u: SicherungUmfeld): void {
  const merk = merkLesen(u.mandant)
  const d = popup('Sicherung der Pläne', `
    <div class="sb-leiste si-leiste">
      <button type="button" class="sb-knopf voll" data-sichern>Jetzt sichern</button>
      <button type="button" class="sb-knopf" data-si-datei>Plan aus einer Sicherung zurückholen</button>
      <span class="sb-fehl" data-si-zuletzt></span>
    </div>
    <p class="si-text">„Jetzt sichern“ lädt alle Pläne der Praxis als eine Datei auf diesen PC, in den Download-Ordner des Browsers. Die Datei enthält Patientendaten. Bewahren Sie sie so geschützt auf wie Ihre übrigen Praxisdaten.</p>
    <label class="si-auto"><input type="checkbox" data-si-auto${merk.auto ? ' checked' : ''}> An diesem PC einmal täglich von selbst sichern, sobald PlanR geöffnet wird</label>
    <p class="si-meldung" data-si-meldung role="status"></p>
    <div data-si-liste></div>`)
  d.classList.add('si-popup')
  const zuletzt = d.querySelector<HTMLElement>('[data-si-zuletzt]')!
  const meldung = d.querySelector<HTMLElement>('[data-si-meldung]')!
  const liste = d.querySelector<HTMLElement>('[data-si-liste]')!
  const standZeigen = () => {
    const z = merkLesen(u.mandant).zuletzt
    zuletzt.textContent = z ? `Zuletzt an diesem PC gesichert: ${tag(`${z}T12:00:00Z`)}` : 'An diesem PC noch nicht gesichert.'
  }
  standZeigen()
  // Meldungen im Fenster: Die Meldezeile der Übersicht liegt hinter dem Fenster.
  const hier: SicherungUmfeld = { ...u, melden: (text) => { meldung.textContent = text } }

  d.querySelector<HTMLButtonElement>('[data-sichern]')!.addEventListener('click', async (ev) => {
    const knopf = ev.currentTarget as HTMLButtonElement
    knopf.disabled = true
    meldung.textContent = 'Die Pläne werden gesammelt …'
    const s = await sichern(hier)
    knopf.disabled = false
    standZeigen()
    // Was nicht in der Datei steht, gleich nennen. Eine geöffnete Sicherungsdatei bleibt dabei stehen.
    if (s && !offen) liste.innerHTML = ohneInhaltText(s)
  })
  d.querySelector<HTMLInputElement>('[data-si-auto]')!.addEventListener('change', (ev) => {
    const an = (ev.currentTarget as HTMLInputElement).checked
    merkSchreiben(u.mandant, { ...merkLesen(u.mandant), auto: an })
    meldung.textContent = an
      ? 'Eingeschaltet. Ab jetzt legt PlanR an diesem PC einmal am Tag eine Sicherung in den Download-Ordner.'
      : 'Ausgeschaltet. An diesem PC wird nicht mehr von selbst gesichert.'
  })

  let offen: { s: Sicherung; datei: string } | null = null
  /** In diesem Fenster schon zurückgeholt: Zeile → was daraus wurde */
  const geholt = new Map<string, string>()
  const zeigen = () => { if (offen) liste.innerHTML = inhaltAus(offen.s, offen.datei, u.plaene(), geholt) }
  const feld = Object.assign(document.createElement('input'), { type: 'file', accept: '.json,application/json', hidden: true })
  d.append(feld)
  d.querySelector<HTMLButtonElement>('[data-si-datei]')!.addEventListener('click', () => { feld.value = ''; feld.click() })
  feld.addEventListener('change', async () => {
    const f = feld.files?.[0]
    if (!f) return
    let roh: unknown
    try {
      roh = JSON.parse(await f.text())
    } catch {
      offen = null
      liste.innerHTML = ''
      meldung.textContent = 'Die Datei ist kein gültiges JSON.'
      return
    }
    const { sicherung, fehler } = sicherungLesen(roh)
    if (!sicherung) {
      offen = null
      liste.innerHTML = ''
      meldung.textContent = fehler || 'Die Datei ist keine PlanR-Sicherung.'
      return
    }
    offen = { s: sicherung, datei: f.name }
    geholt.clear()
    meldung.textContent = ''
    // Verglichen wird mit dem Stand von jetzt, nicht mit der Liste von vorhin.
    await u.laden().catch(() => undefined)
    zeigen()
  })
  liste.addEventListener('click', async (ev) => {
    const knopf = (ev.target as HTMLElement).closest<HTMLButtonElement>('[data-holen]')
    if (!knopf || !offen) return
    const [name, i] = (knopf.dataset.holen ?? '').split(':')
    const p = (name === 'papierkorb' ? offen.s.papierkorb : name === 'ersetzt' ? offen.s.ersetzt : offen.s.plaene)[Number(i)]
    if (!p) return
    knopf.disabled = true
    let r: { ok?: boolean; meldung?: string; nummer?: string; testaboVoll?: boolean }
    try {
      r = await (await fetch('/api/plaene/import', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ datei: p, kopie: true }) })).json()
    } catch {
      r = { ok: false, meldung: 'Keine Verbindung.' }
    }
    if (!r.ok) {
      knopf.disabled = false
      meldung.textContent = r.meldung || 'Zurückholen hat nicht geklappt.'
      if (r.testaboVoll) { d.remove(); u.testaboVoll() }
      return
    }
    await u.laden().catch(() => undefined)
    geholt.set(knopf.dataset.holen ?? '', p.modul === 'hkp' ? 'neu angelegt' : `zurückgeholt als ${nummerMitReihe(r.nummer ?? p.nummer)}`)
    const wer = p.patient || 'Ohne Namen'
    meldung.textContent = p.modul === 'hkp'
      ? `HKP von ${wer} neu im Register angelegt. Er wartet auf Freigabe.`
      : `Plan von ${wer} zurückgeholt als ${p.kuerzel} ${nummerMitReihe(r.nummer ?? p.nummer)}. Der Planer übernimmt ihn beim nächsten Öffnen.`
    zeigen()
  })
}
