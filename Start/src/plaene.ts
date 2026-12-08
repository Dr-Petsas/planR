export type Art = 'Kasse' | 'Privat'

/** Eine Kachel in der gemeinsamen Übersicht. Ohne den Planinhalt. */
export interface PlanKarte {
  modul: string
  kuerzel: string
  art: Art
  nummer: string
  patient: string
  betrag: number
  status: string
  geaendert: string
  /** Query ohne Fragezeichen, z. B. hkp=<id> */
  oeffnen?: string
  /** Zahnärztin / Zahnarzt aus den Praxis-Einstellungen des Planers */
  behandler?: string
  /** HKP: Kennung der angehängten Befund-Datei im MAS-Register */
  befund?: string
  /** HKP liegt schon im Praxisprogramm (Text für die Liste) */
  imPvs?: string
  /** Bezeichnung des Plans, z. B. „Brücke 14 auf 16“ */
  bezeichnung?: string
  /** Kostenvoranschlag per E-Mail an den Patienten (Text für die Liste) */
  versendet?: string
  /** Zahl der Behandlungsschritte, die sich aus den Leistungen des Plans ergeben */
  schritte?: number
  /** Eingetragener CalendR-Termin, ISO-Zeit */
  termin?: string
  /** DS-Win-Praxis (1–9) in einer Praxisgemeinschaft; fehlt = Hauptpraxis des Mandanten */
  praxis?: number
  /** Noch kein Plan, sondern der laufende Weg vom Befund zum Plan (Start/befund01.ts) */
  vorgang?: VorgangZeile
  /** Wie PlanR den Patienten im Praxisprogramm findet (Befund der Zeile) */
  kennung?: PatientKennung
  /** Sichtbare Plan-Nummer, wenn `nummer` die interne Kennung bleibt (HKP) */
  schein?: string
  /** Gemeinsamer Fall aus Implantation und Prothese */
  fall?: string
  fallTitel?: string
  /** Was das Praxisprogramm zum Kassenstand gespeichert hat, wenn es mehr sagt als die Ampel (Text an der Ampel) */
  hinweis?: string
  /**
   * Eigene Kennung des Plans, vom Planer beim ersten Speichern vergeben. Zwei Pläne mit derselben Nummer, aber
   * verschiedener Marke sind verschiedene Pläne (Nummer doppelt vergeben). Pläne aus älteren Planern haben keine.
   */
  marke?: string
}

/** Lauf 1 ist A001, 934 ist A934, 1000 ist B001. Clara-Nummern wie C002 bleiben unverändert. */
export function planNummer(praefix: string, lauf: number, jahr = new Date().getFullYear()): string {
  const n = Math.max(1, Math.floor(lauf) || 1)
  const reihe = Math.floor((n - 1) / 999)
  const ziffer = String(((n - 1) % 999) + 1).padStart(3, '0')
  return `${praefix}-${jahr}-${String.fromCharCode(65 + (reihe % 26))}${ziffer}`
}

const NUMMER_REIHE = /^[A-Za-z]{2,8}-\d{4}-[A-Z]\d{3}$/
const NUMMER_ALT = /^([A-Za-z]{2,8})-(\d{4})-(\d{3})$/

/** IMPL-2026-001 wird IMPL-2026-A001. IMPL-2026-C001 bleibt. */
export function nummerMitReihe(nummer: string): string {
  if (NUMMER_REIHE.test(nummer)) return nummer
  const alt = nummer.match(NUMMER_ALT)
  return alt ? `${alt[1]}-${alt[2]}-A${alt[3]}` : nummer
}

const NUMMER_TEILE = /^[A-Za-z]{2,8}-(\d{4})-([A-Z])(\d{3})$/
/** Kreis C gehört den Sprach-Entwürfen von Clara (entwurfNummer): Läufe 1999 bis 2997. */
const CLARA_KREIS = 2

/** Lauf einer Planer-Nummer dieses Jahres (A001 = 1, B001 = 1000). 0 für Clara-Nummern, andere Jahre und Fremdes. */
export function laufVon(nummer: string, jahr: number): number {
  const t = nummerMitReihe(String(nummer ?? '')).match(NUMMER_TEILE)
  if (!t || Number(t[1]) !== jahr) return 0
  const kreis = t[2].charCodeAt(0) - 65
  return kreis === CLARA_KREIS ? 0 : kreis * 999 + Number(t[3])
}

/**
 * Nächster freier Lauf für einen neuen Plan: hinter allen Nummern, die die Praxis in diesem Jahr kennt
 * (auch gelöschte), und hinter schon vergebenen Läufen. Der Kreis von Clara wird übersprungen.
 */
export function naechsterLauf(belegt: string[], vergeben: number, jahr: number): number {
  const lauf = belegt.reduce((hoch, n) => Math.max(hoch, laufVon(n, jahr)), Math.max(0, Math.floor(vergeben) || 0)) + 1
  return lauf > CLARA_KREIS * 999 && lauf <= (CLARA_KREIS + 1) * 999 ? (CLARA_KREIS + 1) * 999 + 1 : lauf
}

/** Patient im Praxisprogramm: Patientennummer oder Name mit Geburtsdatum */
export interface PatientKennung { patient?: string; vorname?: string; name?: string; geburt?: string }

/**
 * Kennung aus einer Kennung, einem Plan-Patienten (vorname, name, geburtsdatum) oder einem MAS-Patienten
 * (pvsNummer bzw. id aus dem PVS, firstName, lastName, birthDate). Ohne Nummer und ohne Name mit Geburtsdatum: undefined.
 */
export function kennungVon(roh: unknown): PatientKennung | undefined {
  if (!roh || typeof roh !== 'object') return undefined
  const o = roh as Record<string, unknown>
  const t = (...k: string[]) => k.map((x) => (typeof o[x] === 'string' || typeof o[x] === 'number' ? String(o[x]).trim() : '')).find(Boolean) ?? ''
  const nummer = t('patient', 'pvsNummer') || (o.quelle === 'pvs' ? t('id') : '')
  if (/^\d{1,9}$/.test(nummer)) return { patient: nummer }
  const name = t('name', 'lastName').slice(0, 80), vorname = t('vorname', 'firstName').slice(0, 80)
  const geburt = t('geburt', 'geburtsdatum', 'birthDate').slice(0, 10)
  return name && /^\d{4}-\d{2}-\d{2}$/.test(geburt) ? { ...(vorname ? { vorname } : {}), name, geburt } : undefined
}

export interface VorgangZeile {
  phase: 'befund' | 'planung' | 'angelegt'
  modul: string
  /** Patientennummer im Praxisprogramm */
  patient: string
  /** Zähne, die noch nicht im Praxisprogramm stehen */
  offen: number
  pvs: string
  auftrag: string
  meldung: string
}

/** Name der Zahnärztin / des Zahnarztes, falls der Plan ihn selbst trägt. */
export function behandlerAusPlan(plan: unknown): string {
  if (!plan || typeof plan !== 'object') return ''
  const p = plan as { praxis?: { zahnarzt?: unknown }; einstellungen?: { praxis?: { zahnarzt?: unknown } }; behandler?: unknown }
  const name = [p.praxis?.zahnarzt, p.einstellungen?.praxis?.zahnarzt, p.behandler].find((x) => typeof x === 'string' && x.trim())
  return typeof name === 'string' ? name.trim().slice(0, 80) : ''
}

const MODUL = /^[a-z0-9-]{1,40}$/
const OEFFNEN = /^[a-zA-Z0-9=&%._-]{1,200}$/
const MARKE = /^[A-Za-z0-9-]{8,40}$/
export const DATEI_ID = /^[\w-]{1,40}$/

export function tagVon(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const z = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`
}

export function kartePrüfen(roh: unknown): PlanKarte | null {
  if (!roh || typeof roh !== 'object') return null
  const e = roh as Record<string, unknown>
  const modul = String(e.modul ?? '')
  const nummer = String(e.nummer ?? '').trim()
  const patient = String(e.patient ?? '').trim()
  const art = e.art === 'Privat' ? 'Privat' : e.art === 'Kasse' ? 'Kasse' : ''
  const betrag = Number(e.betrag)
  const geaendert = String(e.geaendert ?? '')
  if (!MODUL.test(modul) || !nummer || nummer.length > 80 || !art) return null
  if (!Number.isFinite(betrag) || patient.length > 160) return null
  if (Number.isNaN(new Date(geaendert).getTime())) return null
  const oeffnen = e.oeffnen ? String(e.oeffnen) : ''
  if (oeffnen && !OEFFNEN.test(oeffnen)) return null
  const karte: PlanKarte = {
    modul,
    kuerzel: String(e.kuerzel ?? modul).slice(0, 8),
    art,
    nummer: nummer.slice(0, 80),
    patient,
    betrag,
    status: String(e.status ?? 'entwurf').slice(0, 40),
    geaendert,
  }
  if (oeffnen) karte.oeffnen = oeffnen
  const befund = String(e.befund ?? '')
  if (DATEI_ID.test(befund)) karte.befund = befund
  const behandler = String(e.behandler ?? '').trim().slice(0, 80) || behandlerAusPlan(e.plan)
  if (behandler) karte.behandler = behandler
  if (Number.isInteger(e.praxis) && (e.praxis as number) >= 1 && (e.praxis as number) <= 9) karte.praxis = e.praxis as number
  const kennung = kennungVon(e.kennung) ?? kennungVon((e.plan as { patient?: unknown } | undefined)?.patient)
  if (kennung) karte.kennung = kennung
  const fall = String(e.fall ?? '').trim()
  if (/^[A-Za-z0-9-]{8,80}$/.test(fall)) {
    karte.fall = fall
    const titel = String(e.fallTitel ?? '').trim().slice(0, 160)
    if (titel) karte.fallTitel = titel
  }
  const bezeichnung = String(e.bezeichnung ?? '').trim().slice(0, 80)
  if (bezeichnung) karte.bezeichnung = bezeichnung
  if (typeof e.marke === 'string' && MARKE.test(e.marke)) karte.marke = e.marke
  return karte
}

export type Ampel = 'aus' | 'gelb' | 'gruen' | 'rot'

/** Noch nicht freigegeben: weder ins Praxisprogramm noch mit leuchtender Ampel. */
export const entwurfStatus = (status?: string) => !status || status === 'entwurf' || status === 'wartet_auf_freigabe'

/**
 * Ampel: Kasse übertragen gelb, bis entschieden. Ein freigegebener Privatplan ist grün. Entwürfe leuchten nicht.
 * „unklar“ leuchtet nie: Das Praxisprogramm hat den Plan beendet, ohne dass PlanR den Grund kennt.
 */
export function ampelStand(p: { status?: string; imPvs?: string; art?: string }): Ampel {
  const status = p.status || ''
  if (entwurfStatus(status)) return 'aus'
  if (p.art === 'Privat') return 'gruen'
  if (status === 'unklar') return 'aus'
  if (status === 'abgelehnt') return 'rot'
  if (status === 'genehmigt' || status === 'in Behandlung') return 'gruen'
  if (status === 'eingereicht' || p.imPvs) return 'gelb'
  return 'aus'
}

/** Spalte Status: in PlanR nur Entwurf oder freigegeben. Die Kasse steht daneben. */
export function freigabeText(status?: string): 'Entwurf' | 'freigegeben' {
  return entwurfStatus(status) ? 'Entwurf' : 'freigegeben'
}

/** Wort an der Ampel. Leer, solange nichts an die Kasse ging. */
export function genehmigungText(status?: string): string {
  if (status === 'abgelehnt') return 'nicht genehmigt'
  if (status === 'unklar') return 'unklar'
  if (status === 'genehmigt' || status === 'in Behandlung') return 'genehmigt'
  if (status === 'eingereicht') return 'gesendet'
  return ''
}

/** Pläne mit derselben Fall-Kennung bleiben ein Block, in der Reihenfolge der Liste. */
export function faelleZusammen(karten: PlanKarte[]): { fall: string; titel: string; karten: PlanKarte[] }[] {
  const gesehen = new Set<string>()
  const aus: { fall: string; titel: string; karten: PlanKarte[] }[] = []
  for (const p of karten) {
    if (p.fall) {
      if (gesehen.has(p.fall)) continue
      gesehen.add(p.fall)
      const gruppe = karten.filter((x) => x.fall === p.fall)
      aus.push({ fall: p.fall, titel: gruppe.find((x) => x.fallTitel)?.fallTitel || '', karten: gruppe })
    } else aus.push({ fall: '', titel: '', karten: [p] })
  }
  return aus
}

/** Nummer für einen Sprach-Entwurf von Clara: eigener Kreis („KV-2026-C001“), damit sie keine Nummer eines Planers trifft. */
export function entwurfNummer(belegt: string[], praefix: string, jahr: number): string {
  const kopf = `${praefix}-${jahr}-C`
  const hoechste = belegt.filter((n) => n.startsWith(kopf)).map((n) => Number(n.slice(kopf.length)))
    .filter((n) => Number.isInteger(n) && n > 0).reduce((a, b) => Math.max(a, b), 0)
  return `${kopf}${String(hoechste + 1).padStart(3, '0')}`
}

/** Ersetzt alle Karten eines Moduls. Leere Liste löscht das Modul. */
export function modulErsetzen(alle: PlanKarte[], modul: string, neu: PlanKarte[]): PlanKarte[] {
  return [...neu.filter((k) => k.modul === modul), ...alle.filter((k) => k.modul !== modul)]
    .sort((a, b) => b.geaendert.localeCompare(a.geaendert))
}

/** In der Übersicht gelöschter Plan. Der Planer räumt ihn beim nächsten Start aus seiner Ablage. */
export interface Grab {
  modul: string
  nummer: string
  /** Stand des gelöschten Plans; später erneut gespeicherte Stände gelten wieder */
  geaendert: string
  am: string
  karte: PlanKarte
}

const GRAB_TAGE = 180
const GRAB_HOECHSTENS = 1000

export const begraben = (k: Pick<PlanKarte, 'modul' | 'nummer' | 'geaendert'>, graeber: Grab[]) =>
  graeber.some((g) => g.modul === k.modul && g.nummer === k.nummer && k.geaendert <= g.geaendert)

export function grabAnlegen(graeber: Grab[], karte: PlanKarte, jetzt = new Date()): Grab[] {
  const grenze = new Date(jetzt.getTime() - GRAB_TAGE * 864e5).toISOString()
  const neu: Grab = { modul: karte.modul, nummer: karte.nummer, geaendert: karte.geaendert, am: jetzt.toISOString(), karte }
  return [neu, ...graeber.filter((g) => !(g.modul === karte.modul && g.nummer === karte.nummer) && g.am >= grenze)].slice(0, GRAB_HOECHSTENS)
}

/** Karte ohne Patient: so meldet sich der Startplan eines Planers (der Betrag kann schon Grundleistungen enthalten) */
export const ohnePatient = (k: { patient?: unknown }): boolean => !String(k.patient ?? '').trim()

/** Karte ohne Patient und ohne Betrag: nichts, was sich aufzuheben lohnt */
export const leereKarte = (k: { patient?: unknown; betrag?: unknown }): boolean => ohnePatient(k) && !(Number(k.betrag) > 0)

/**
 * Nennen zwei Karten denselben Patienten? Beim Tippen wächst der Name (»Er«, »Erna«, »Erna Frisch«), die Felder
 * kommen in beliebiger Reihenfolge (»Frisch«, »Erna Frisch«): Jedes Wort der kürzeren Angabe muss in der längeren
 * als Wortanfang vorkommen. Eine Karte ohne Namen passt zu jeder.
 */
export function gleicherPatient(a: string, b: string): boolean {
  const worte = (s: string) => String(s ?? '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean)
  const x = worte(a), y = worte(b)
  const [kurz, lang] = x.length <= y.length ? [x, y] : [y, x]
  return kurz.every((w) => lang.some((l) => l.startsWith(w) || w.startsWith(l)))
}

/**
 * Ersetzt die Meldung einen Plan, auf dem sie nicht aufbaut? Der Planer nennt den Stand, den er vor dem Speichern
 * kannte (basis; leer beim ersten Speichern eines neuen Plans). Passt er nicht zum abgelegten Stand, ist es ein
 * fremder Plan: die Nummer doppelt vergeben oder zwei Arbeitsplätze am selben Plan. Ältere Planer nennen keine
 * Basis, dort entscheidet der Name des Patienten.
 */
export function ersetztFremden(da: PlanKarte, neu: PlanKarte, basis: unknown): boolean {
  if (da.geaendert === neu.geaendert) return false
  if (typeof basis === 'string') return basis !== da.geaendert
  return !gleicherPatient(da.patient, neu.patient)
}

/**
 * Ist die Meldung ein anderer Plan als der, der unter dieser Nummer schon liegt (in der Übersicht oder im
 * Papierkorb)? Dann bekommt sie die Nummer nicht; ihr Planer nimmt die nächste freie. Jeder neue Plan trägt eine
 * eigene Marke: Bei verschiedener Marke sind es verschiedene Pläne, und ein Plan mit Marke ist nie die Fortsetzung
 * eines Plans ohne. Ohne Marke (ältere Planer) gilt nur, wer sich selbst als neu meldet (Basis leer).
 */
export function andererPlan(belegt: PlanKarte, neu: PlanKarte, basis: unknown): boolean {
  if (belegt.geaendert === neu.geaendert) return false
  if (neu.marke) return belegt.marke !== neu.marke
  return basis === '' && !leereKarte(belegt)
}

/**
 * Meldet sich der Startplan eines Planers unter einer vergebenen Nummer? Ein Browser ohne Planer-Daten öffnet mit
 * der Startnummer (A001) und einem Plan ohne Patient; ältere Planer speichern ihn von selbst. Er ersetzt den
 * abgelegten Plan nicht. Baut die Meldung auf dem abgelegten Stand auf (der Patient wurde bewusst herausgenommen),
 * gilt sie wie jede andere.
 */
export function startplanAbweisen(da: PlanKarte, neu: PlanKarte, basis: unknown): boolean {
  if (da.geaendert === neu.geaendert || basis === da.geaendert) return false
  return (ohnePatient(neu) && !ohnePatient(da)) || (leereKarte(neu) && !leereKarte(da))
}

/** Ein Plan, den eine Meldung unter derselben Nummer ersetzt hat, ohne auf ihm aufzubauen: aufgehoben zum Zurückholen */
export interface Ersetzt {
  am: string
  modul: string
  nummer: string
  karte: PlanKarte
  /** Inhalt, wie ihn der Planer gespeichert hatte */
  inhalt?: unknown
  /** Die Meldung, die ihn ersetzt hat */
  durch: { geaendert: string; basis?: string }
}

const ERSETZT_HOECHSTENS = 300

/** Neueste zuerst; so lange aufgehoben wie der Papierkorb. */
export function ersetztMerken(liste: Ersetzt[], neu: Ersetzt[], jetzt = new Date()): Ersetzt[] {
  const grenze = new Date(jetzt.getTime() - GRAB_TAGE * 864e5).toISOString()
  return [...neu, ...liste.filter((e) => e && typeof e.am === 'string' && e.am >= grenze)].slice(0, ERSETZT_HOECHSTENS)
}

/** Export-/Importdatei eines Plans. `plan` ist der Planinhalt genau so, wie ihn der Planer speichert. */
export interface PlanDatei {
  format: 'planr-plan'
  version: 1
  modul: string
  kuerzel: string
  art: Art
  nummer: string
  patient: string
  betrag: number
  status: string
  exportiert: string
  plan: Record<string, unknown>
}

export const planDateiAus = (k: PlanKarte, plan: Record<string, unknown>, jetzt = new Date()): PlanDatei => ({
  format: 'planr-plan', version: 1, modul: k.modul, kuerzel: k.kuerzel, art: k.art, nummer: k.nummer,
  patient: k.patient, betrag: k.betrag, status: k.status, exportiert: jetzt.toISOString(), plan,
})

const istObjekt = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x)

/** Liest eine Plandatei. Alte Exporte aus dem HKP-Planer („Plan als JSON“) werden als HKP erkannt. */
export function planDateiLesen(roh: unknown): { datei?: PlanDatei; fehler?: string } {
  if (!istObjekt(roh)) return { fehler: 'Die Datei ist kein PlanR-Plan (JSON-Objekt erwartet).' }
  if (roh.format === 'planr-plan') {
    const modul = String(roh.modul ?? '')
    if (!MODUL.test(modul) || !istObjekt(roh.plan)) return { fehler: 'Die Plandatei ist unvollständig (Planer oder Inhalt fehlt).' }
    return {
      datei: {
        format: 'planr-plan', version: 1, modul,
        kuerzel: String(roh.kuerzel ?? modul).slice(0, 8), art: roh.art === 'Privat' ? 'Privat' : 'Kasse',
        nummer: String(roh.nummer ?? '').trim().slice(0, 80), patient: String(roh.patient ?? '').trim().slice(0, 160),
        betrag: Number.isFinite(Number(roh.betrag)) ? Number(roh.betrag) : 0, status: String(roh.status ?? 'entwurf').slice(0, 40),
        exportiert: String(roh.exportiert ?? ''), plan: roh.plan,
      },
    }
  }
  if (istObjekt(roh.zaehne) && istObjekt(roh.verwaltung) && istObjekt(roh.patient)) {
    const { ergebnis: _ergebnis, ...plan } = roh
    const p = roh.patient as { vorname?: string; name?: string }
    const summen = istObjekt(roh.ergebnis) && istObjekt(roh.ergebnis.summen) ? roh.ergebnis.summen : {}
    return {
      datei: {
        format: 'planr-plan', version: 1, modul: 'hkp', kuerzel: 'HKP', art: 'Kasse', nummer: '',
        patient: `${p.vorname ?? ''} ${p.name ?? ''}`.trim(), betrag: Number(summen.gesamt) || 0,
        status: 'wartet_auf_freigabe', exportiert: '', plan,
      },
    }
  }
  return { fehler: 'Die Datei ist kein PlanR-Plan.' }
}

/** Importierter Plan, den der Planer beim nächsten Öffnen in seine Ablage übernimmt */
export interface Eingang {
  modul: string
  nummer: string
  patient: string
  betrag: number
  geaendert: string
  plan: Record<string, unknown>
}

/** Ein Eingang ist erledigt, sobald der Planer den Plan mit diesem oder neuerem Stand meldet. */
export const eingangOffen = (eingang: Eingang[], gemeldet: Pick<PlanKarte, 'modul' | 'nummer' | 'geaendert'>[]) =>
  eingang.filter((e) => !gemeldet.some((k) => k.modul === e.modul && k.nummer === e.nummer && k.geaendert >= e.geaendert))

/** HKPs aus dem MAS-Register: verwerfen nur, solange nichts bei der Kasse liegt */
export const HKP_VERWERFBAR = ['wartet_auf_freigabe', 'freigegeben', 'abgelehnt']
/** Zeile aus DS-Win (genehmigt, nicht abgerechnet) – liegt nicht in PlanR, also nichts löschen oder ersetzen */
export const ausDswin = (k: Pick<PlanKarte, 'modul'>) => k.modul === 'dswin-hkp'
export const loeschbar = (k: PlanKarte) => !ausDswin(k) && (k.modul !== 'hkp' || HKP_VERWERFBAR.includes(k.status))
/** Import ersetzt den Planinhalt – bei HKPs nur, solange er noch auf Freigabe wartet */
export const ersetzbar = (k: PlanKarte) => !ausDswin(k) && (k.modul !== 'hkp' || k.status === 'wartet_auf_freigabe')

/** Gespeicherte Summen in die schon geladene Liste schreiben. Unbekannte Pläne bleiben unverändert. */
export function betraegeUebernehmen(plaene: PlanKarte[], gemeldet: { modul?: string; nummer?: string; betrag?: number }[]): PlanKarte[] {
  const neu = new Map<string, number>()
  for (const g of gemeldet) {
    const modul = String(g.modul ?? '')
    const nummer = String(g.nummer ?? '')
    const betrag = Number(g.betrag)
    if (!modul || !nummer || !Number.isFinite(betrag)) continue
    neu.set(`${modul}|${nummer}`, betrag)
  }
  if (!neu.size) return plaene
  let anders = false
  const liste = plaene.map((p) => {
    const betrag = neu.get(`${p.modul}|${p.nummer}`)
    if (betrag === undefined || betrag === p.betrag) return p
    anders = true
    return { ...p, betrag }
  })
  return anders ? liste : plaene
}

export type PlanSpalte = 'plan' | 'patient' | 'zeit' | 'nummer' | 'status' | 'betrag' | 'termin'

/** Übersicht nach einer Spalte. Leere Termine bleiben hinten. Gleiche Werte behalten die bisherige Reihenfolge. */
export function planSortieren(plaene: PlanKarte[], spalte: PlanSpalte, richtung: 'auf' | 'ab'): PlanKarte[] {
  const faktor = richtung === 'ab' ? -1 : 1
  const text = (p: PlanKarte): string => {
    switch (spalte) {
      case 'plan': return p.kuerzel || ''
      case 'patient': return p.patient || ''
      case 'zeit': return p.geaendert || ''
      case 'nummer': return p.schein || nummerMitReihe(p.nummer)
      case 'status': return freigabeText(p.status)
      case 'termin': return p.termin || ''
      default: return ''
    }
  }
  return plaene
    .map((p, i) => ({ p, i }))
    .sort((a, b) => {
      if (spalte === 'betrag') {
        const d = (Number(a.p.betrag) || 0) - (Number(b.p.betrag) || 0)
        return d === 0 ? a.i - b.i : d * faktor
      }
      const wa = text(a.p)
      const wb = text(b.p)
      if (spalte === 'termin' && !wa !== !wb) return wa ? -1 : 1
      const d = wa.localeCompare(wb, 'de', { numeric: true, sensitivity: 'base' })
      return d === 0 ? a.i - b.i : d * faktor
    })
    .map((x) => x.p)
}

export function planFiltern(plaene: PlanKarte[], name: string, tag: string, planart = '', behandler = ''): PlanKarte[] {
  const n = name.trim().toLowerCase()
  return plaene.filter((p) => {
    if (p.status === 'verworfen') return false
    if (tag && tagVon(p.geaendert) !== tag) return false
    if (planart && p.kuerzel !== planart) return false
    if (behandler === '__ohne__' ? !!p.behandler : behandler && p.behandler !== behandler) return false
    if (!n) return true
    return `${p.patient} ${p.nummer} ${p.kuerzel} ${p.fallTitel || ''}`.toLowerCase().includes(n)
  })
}

/**
 * Die vier Spalten der Übersicht als feste Wörter. Mit ihnen zählt PlanR für die KI-Zeile und filtert die Liste;
 * dieselben Wörter stehen im Block `uebersicht` an Clara und im Ereignis `uebersicht` zurück.
 */
export const SPALTEN_WERTE = {
  freigabe: ['entwurf', 'freigegeben'],
  uebertragung: ['uebertragen', 'leer'],
  // „unklar“ ist ein eigener Wert: nie „genehmigt“ und nie „leer“.
  genehmigung: ['leer', 'gesendet', 'genehmigt', 'nicht genehmigt', 'privat', 'unklar'],
  art: ['kasse', 'privat'],
} as const
export type Spalte = keyof typeof SPALTEN_WERTE
export const SPALTEN = Object.keys(SPALTEN_WERTE) as Spalte[]
export type SpaltenFilter = { -readonly [S in Spalte]?: (typeof SPALTEN_WERTE)[S][number] }
export type SpaltenWorte = Required<SpaltenFilter>

function wortVon<S extends Spalte>(spalte: S, roh: unknown): SpaltenWorte[S] | undefined {
  return (SPALTEN_WERTE[spalte] as readonly string[]).includes(roh as string) ? roh as SpaltenWorte[S] : undefined
}

/** Was die Zeile in den vier Spalten zeigt. Genehmigung ist das Wort an der Ampel, „privat“ beim grünen Privatplan. */
export function spaltenVon(p: Pick<PlanKarte, 'status' | 'imPvs' | 'art'>): SpaltenWorte {
  const privat = p.art === 'Privat'
  const wort = privat && ampelStand(p) === 'gruen' ? 'privat' : genehmigungText(p.status)
  return {
    freigabe: freigabeText(p.status) === 'Entwurf' ? 'entwurf' : 'freigegeben',
    uebertragung: p.imPvs ? 'uebertragen' : 'leer',
    genehmigung: wortVon('genehmigung', wort) ?? 'leer',
    art: privat ? 'privat' : 'kasse',
  }
}

/** Gezählt und nach Spalten gefiltert werden Pläne: keine verworfenen, keine laufenden Befund-Zeilen ohne Plan. */
export const istPlanZeile = (p: Pick<PlanKarte, 'status' | 'vorgang'>) => p.status !== 'verworfen' && !p.vorgang

export interface UebersichtZeile extends SpaltenWorte { anzahl: number }
/** Block `uebersicht` für Clara: nur Zahlen je Kombination der vier Spalten, keine Namen, Nummern oder Beträge. */
export interface UebersichtBlock { v: 1; gesamt: number; eingegrenzt: boolean; zeilen: UebersichtZeile[] }

const UEBERSICHT_ZEILEN_MAX = 20
const UEBERSICHT_BYTES_MAX = 3000
const kombination = (w: SpaltenWorte) => SPALTEN.map((s) => (SPALTEN_WERTE[s] as readonly string[]).indexOf(w[s])).join('.')

/** Zählt die Liste der Übersicht. `eingegrenzt`: auf der Seite steht gerade ein Name oder ein Tag als Filter. */
export function uebersichtZaehlen(plaene: PlanKarte[], eingegrenzt: boolean): UebersichtBlock {
  const je = new Map<string, UebersichtZeile>()
  for (const p of plaene) {
    if (!istPlanZeile(p)) continue
    const w = spaltenVon(p)
    const k = kombination(w)
    const z = je.get(k)
    if (z) z.anzahl += 1
    else je.set(k, { ...w, anzahl: 1 })
  }
  const zeilen = [...je.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([, z]) => z)
  return { v: 1, gesamt: zeilen.reduce((s, z) => s + z.anzahl, 0), eingegrenzt, zeilen }
}

const ganzeZahl = (x: unknown, ab: number): x is number => typeof x === 'number' && Number.isInteger(x) && x >= ab && x <= 99999

/**
 * Block aus dem Browser prüfen und aus den erlaubten Feldern neu aufbauen. Passt ein Wert nicht, entfällt der
 * ganze Block (null): unbekanntes Wort, Zahl außerhalb, mehr als 20 Zeilen, doppelte Kombination, falsche Summe.
 */
export function uebersichtPruefen(roh: unknown): UebersichtBlock | null {
  if (!roh || typeof roh !== 'object' || Array.isArray(roh)) return null
  const b = roh as Record<string, unknown>
  if (b.v !== 1 || !ganzeZahl(b.gesamt, 0)) return null
  if (b.eingegrenzt !== undefined && typeof b.eingegrenzt !== 'boolean') return null
  if (!Array.isArray(b.zeilen) || b.zeilen.length > UEBERSICHT_ZEILEN_MAX) return null
  const gesehen = new Set<string>()
  const zeilen: UebersichtZeile[] = []
  let summe = 0
  for (const z of b.zeilen as unknown[]) {
    if (!z || typeof z !== 'object') return null
    const r = z as Record<string, unknown>
    const freigabe = wortVon('freigabe', r.freigabe)
    const uebertragung = wortVon('uebertragung', r.uebertragung)
    const genehmigung = wortVon('genehmigung', r.genehmigung)
    const art = wortVon('art', r.art)
    if (!freigabe || !uebertragung || !genehmigung || !art || !ganzeZahl(r.anzahl, 1)) return null
    const zeile: UebersichtZeile = { freigabe, uebertragung, genehmigung, art, anzahl: r.anzahl }
    const k = kombination(zeile)
    if (gesehen.has(k)) return null
    gesehen.add(k)
    summe += zeile.anzahl
    zeilen.push(zeile)
  }
  if (summe !== b.gesamt) return null
  const block: UebersichtBlock = { v: 1, gesamt: summe, eingegrenzt: b.eingegrenzt === true, zeilen }
  return new TextEncoder().encode(JSON.stringify(block)).length <= UEBERSICHT_BYTES_MAX ? block : null
}

/** Filter aus dem Ereignis `uebersicht`. Unbekanntes Feld oder unbekannter Wert: das ganze Ereignis gilt nicht (null). */
export function spaltenFilterLesen(roh: unknown): SpaltenFilter | null {
  if (!roh || typeof roh !== 'object' || Array.isArray(roh)) return null
  const filter: SpaltenFilter = {}
  for (const [feld, wert] of Object.entries(roh as Record<string, unknown>)) {
    if (!(SPALTEN as string[]).includes(feld)) return null
    const spalte = feld as Spalte
    const wort = wortVon(spalte, wert)
    if (!wort) return null
    Object.assign(filter, { [spalte]: wort })
  }
  return filter
}

export const spaltenFilterAn = (filter: SpaltenFilter) => SPALTEN.some((s) => filter[s] !== undefined)

/** Spaltenfilter über die Liste. Solange einer gilt, bleiben Befund-Zeilen ohne Plan weg: sonst stimmt die Zahl nicht. */
export function spaltenFiltern(plaene: PlanKarte[], filter: SpaltenFilter): PlanKarte[] {
  if (!spaltenFilterAn(filter)) return plaene
  return plaene.filter((p) => {
    if (!istPlanZeile(p)) return false
    const w = spaltenVon(p)
    return SPALTEN.every((s) => filter[s] === undefined || w[s] === filter[s])
  })
}

/** Für die Adresse der Seite: „genehmigung:genehmigt,art:kasse“. Leer ohne Filter. */
export function spaltenFilterAlsText(filter: SpaltenFilter): string {
  return SPALTEN.filter((s) => filter[s] !== undefined).map((s) => `${s}:${filter[s]}`).join(',')
}

/** Gegenstück zu spaltenFilterAlsText. Ein Text, der nicht passt, ergibt keinen Filter. */
export function spaltenFilterAusText(text: string): SpaltenFilter {
  if (!text.trim()) return {}
  const roh: Record<string, string> = {}
  for (const teil of text.split(',')) {
    const trenn = teil.indexOf(':')
    if (trenn < 1 || teil.slice(0, trenn) in roh) return {}
    roh[teil.slice(0, trenn)] = teil.slice(trenn + 1)
  }
  return spaltenFilterLesen(roh) ?? {}
}

const SPALTEN_WORT: { [S in Spalte]: Record<SpaltenWorte[S], string> } = {
  freigabe: { entwurf: 'Entwürfe', freigegeben: 'freigegeben' },
  uebertragung: { uebertragen: 'übertragen', leer: 'nicht übertragen' },
  genehmigung: { leer: 'ohne Genehmigungsvermerk', gesendet: 'an die Kasse gesendet', genehmigt: 'genehmigt', 'nicht genehmigt': 'nicht genehmigt', privat: 'privat, freigegeben', unklar: 'Stand bei der Kasse unklar' },
  art: { kasse: 'Kassenpläne', privat: 'Privatpläne' },
}

/** Die gesetzten Spaltenfilter mit ihrer Beschriftung für die Leiste über der Liste. */
export function spaltenFilterWorte(filter: SpaltenFilter): { spalte: Spalte; text: string }[] {
  return SPALTEN.filter((s) => filter[s] !== undefined)
    .map((s) => ({ spalte: s, text: (SPALTEN_WORT[s] as Record<string, string>)[filter[s] as string] }))
}

interface HkpKopf {
  id?: string
  status?: string
  erstellt?: string
  aktualisiert?: string
  patient?: { label?: string; id?: string; quelle?: string; pvsNummer?: string; firstName?: string; lastName?: string; birthDate?: string }
  fallId?: string
  fallTitel?: string
  summen?: { gesamt?: number }
  versorgungText?: string
  /** Lese-Link aus MAS: ohne ihn öffnet der Planer über den Tunnel (kein Praxis-Schlüssel) den HKP nicht; b = Änderungen speichern */
  link?: { t?: string; b?: string; c?: string }
  dateien?: { id?: string; art?: string }[]
  praxis?: unknown
}

/** Kennung der Befund-Datei eines HKP aus dem MAS-Register, sonst '' */
export const befundDateiVon = (h: Pick<HkpKopf, 'dateien'>) =>
  (Array.isArray(h.dateien) ? h.dateien : []).find((d) => d?.art === 'befund' && DATEI_ID.test(String(d.id ?? '')))?.id ?? ''

const TOKEN = /^[A-Za-z0-9._-]{1,80}$/

function hkpOeffnen(id: string, link: HkpKopf['link']): string {
  const q = new URLSearchParams({ hkp: id })
  if (link?.t && TOKEN.test(link.t)) {
    q.set('t', link.t)
    if (link.b && TOKEN.test(link.b)) q.set('b', link.b)
    if (link.c && TOKEN.test(link.c)) q.set('c', link.c)
  }
  return q.toString()
}

export interface DswinHkpOffen {
  praxis?: number
  patient?: string
  number?: number
  title?: string
  name?: string
  vorname?: string
  /** Antragsdatum in DS-Win. In DENSoffice bleibt das Feld ungenutzt: die Nummer dort ist lokal. */
  antrag?: string | null
  genehmigt?: string | null
  eingliederung?: string | null
  /**
   * DS-Win: Kennzeichen „wird nicht abgerechnet“, so wie es im Plan steht (J oder N).
   * Fehlt bei DENSoffice, Z1 und bei einer Bridge vor 2.0.14.
   */
  wna?: string | null
  /** DS-Win: Tag der letzten Änderung am Plan */
  geaendert?: string | null
  /**
   * false: Nach seiner Planart geht der Plan nicht an eine gesetzliche Kasse (Privatplan, Kostenvoranschlag,
   * Mehrkostenvereinbarung). Steht nur an solchen Zeilen; ab Bridge 2.0.19.
   */
  kassenplan?: false
}

const kassenDatum = (s: unknown) => /^\d{4}-\d{2}-\d{2}$/.test(String(s ?? '')) ? String(s) : ''

/** Zeile der Bridge für die Liste „Bei der Kasse“. Unbekannte Felder fallen weg. */
export function kassenZeileAusBridge(h: Record<string, unknown>): DswinHkpOffen {
  const geaendert = kassenDatum(h.geaendert)
  return {
    praxis: Number(h.praxis) || undefined,
    patient: String(h.patient ?? ''),
    number: Number(h.number),
    title: String(h.title ?? '').slice(0, 80),
    name: String(h.name ?? '').slice(0, 80),
    vorname: String(h.vorname ?? '').slice(0, 80),
    antrag: h.antrag ? String(h.antrag) : null,
    genehmigt: String(h.genehmigt ?? ''),
    eingliederung: h.eingliederung ? String(h.eingliederung) : null,
    ...(h.wna === undefined || h.wna === null ? {} : { wna: String(h.wna).slice(0, 2) }),
    ...(geaendert ? { geaendert } : {}),
    ...(h.kassenplan === false ? { kassenplan: false as const } : {}),
  }
}

/**
 * Wie viele Zeilen der Bridge nach ihrer Planart ein Kassenplan sind, wie viele nicht, und bei wie vielen die Bridge
 * es offen lässt (unbekannte Planart oder Bridge vor 2.0.19). Nur Anzahlen, für das Protokoll des Servers.
 */
export function kassenplanZahlen(zeilen: Record<string, unknown>[]): { ja: number; nein: number; offen: number } {
  const z = { ja: 0, nein: 0, offen: 0 }
  for (const h of zeilen) z[h?.kassenplan === true ? 'ja' : h?.kassenplan === false ? 'nein' : 'offen']++
  return z
}

/** „wird nicht abgerechnet“: nein (N, leer oder nicht geliefert), ja (J) oder ein Wert, den PlanR nicht kennt. */
export function wnaStand(wna: unknown): 'nein' | 'ja' | 'unbekannt' {
  if (wna === undefined || wna === null) return 'nein'
  const w = String(wna).trim().toUpperCase()
  if (w === '' || w === 'N') return 'nein'
  return w === 'J' ? 'ja' : 'unbekannt'
}

export const WNA_OHNE_ZUSCHUSS = 'In DS-Win ohne Zuschussdatum auf „wird nicht abgerechnet“ gesetzt: abgelehnt, fehlerhaft oder zurückgezogen.'
export const WNA_MIT_ZUSCHUSS = 'In DS-Win mit Zuschussdatum auf „wird nicht abgerechnet“ gesetzt: ersetzt, beendet oder zurückgezogen. Den Stand zeigt DS-Win.'
export const WNA_UNBEKANNT = 'Das Kennzeichen „wird nicht abgerechnet“ hat in DS-Win einen Wert, den PlanR nicht kennt. Den Stand zeigt DS-Win.'

/**
 * Stand bei der Kasse aus den Feldern des Praxisprogramms. DS-Win setzt „wird nicht abgerechnet“, wenn die Praxis
 * eine Ablehnung oder einen fehlerhaften Antrag verarbeitet, und am Ursprungsplan eines Änderungsantrags
 * (Dampsoft, Programmbedienung e-health 5.4, 13.10, 13.11 und 14.12 bis 14.17). Das Kennzeichen lässt sich auch
 * von Hand setzen. Ohne Zuschussdatum gilt der Plan deshalb als nicht genehmigt; mit Zuschussdatum sagt das
 * Kennzeichen nicht, ob er ersetzt, beendet oder zurückgezogen ist: unklar, nie grün.
 * Solange die Praxis eine Ablehnung in DS-Win nicht verarbeitet hat, fehlt das Kennzeichen und der Plan bleibt eingereicht.
 */
export function kassenStand(h: Pick<DswinHkpOffen, 'antrag' | 'genehmigt' | 'eingliederung' | 'wna'>): { status: string; hinweis?: string } | null {
  const genehmigt = kassenDatum(h.genehmigt)
  if (!genehmigt && !kassenDatum(h.antrag)) return null
  const wna = wnaStand(h.wna)
  if (wna === 'unbekannt') return { status: 'unklar', hinweis: WNA_UNBEKANNT }
  if (wna === 'ja') return genehmigt ? { status: 'unklar', hinweis: WNA_MIT_ZUSCHUSS } : { status: 'abgelehnt', hinweis: WNA_OHNE_ZUSCHUSS }
  return { status: genehmigt ? (kassenDatum(h.eingliederung) ? 'in Behandlung' : 'genehmigt') : 'eingereicht' }
}

/**
 * Tage, nach denen nicht genehmigte und unklare Zeilen aus der Liste „Bei der Kasse“ fallen.
 * null: Sie bleiben stehen, bis DS-Win sie nicht mehr liefert. Eine Zahl hier genügt für die Frist.
 */
export const KASSE_ERLEDIGT_FRIST_TAGE: number | null = null

/**
 * DENSoffice schreibt die Antragsnummer in den Plansatz, auch ohne Telematik und ohne Versand.
 * In der Liste bleiben dort nur Pläne mit Bewilligungsdatum. DS-Win und Z1 behalten ihr Antragsdatum.
 * Ein Plan, den das Praxisprogramm nach seiner Planart nicht als Kassenplan führt, steht nie in der Liste:
 * DS-Win trägt das Antragsdatum auch in Privatpläne ein. Nennt die Bridge die Planart nicht, bleibt die Zeile.
 * Mit einer Frist fallen nicht genehmigte und unklare Zeilen weg, gezählt ab der letzten Änderung im
 * Praxisprogramm, sonst ab Zuschuss- oder Antragsdatum.
 */
export function kassenZeileZeigen(
  pvs: string,
  zeile: Pick<DswinHkpOffen, 'antrag' | 'genehmigt' | 'eingliederung' | 'wna' | 'geaendert' | 'kassenplan'>,
  fristTage: number | null = KASSE_ERLEDIGT_FRIST_TAGE,
  heute: Date = new Date(),
): boolean {
  if (zeile.kassenplan === false) return false
  if (pvs === 'dens' && !kassenDatum(zeile.genehmigt)) return false
  if (fristTage === null) return true
  const status = kassenStand(zeile)?.status
  if (status !== 'abgelehnt' && status !== 'unklar') return true
  const seit = kassenDatum(zeile.geaendert) || kassenDatum(zeile.genehmigt) || kassenDatum(zeile.antrag)
  const tage = (heute.getTime() - new Date(`${seit}T12:00:00`).getTime()) / 86_400_000
  return !seit || !Number.isFinite(tage) || tage <= fristTage
}

/** So viele Zeilen der Liste „Bei der Kasse“ reicht PlanR höchstens durch. Die Bridge für DS-Win liefert bis zu dieser Zahl. */
export const KASSE_HOECHSTENS = 20_000

/** Bis Bridge 2.0.14, und in DENSoffice weiterhin, endet die Liste nach 2.000 Zeilen, ohne die Gesamtzahl zu nennen. */
const KASSE_ALTE_GRENZE = 2000

/**
 * Fehlen in der Liste „Bei der Kasse“ Pläne? Ja, wenn das Praxisprogramm mehr Pläne meldet, als angekommen sind.
 * Meldet es keine Gesamtzahl und kamen genau so viele Zeilen an, wie die alte Grenze erlaubt, ist die Liste
 * vermutlich gekürzt: Dann sagt PlanR das, statt eine volle Liste zu behaupten.
 */
export function kassenListeGekuerzt(angekommen: number, gesamt: unknown): boolean {
  if (typeof gesamt === 'number' && Number.isInteger(gesamt) && gesamt >= 0) return gesamt > angekommen
  return angekommen >= KASSE_ALTE_GRENZE
}

/** So viele Zeilen zeichnet die Liste „Bei der Kasse“ zuerst und je Nachladen mehr. Suche, Sortierung und Zahl gelten immer für alle. */
export const KASSE_ZEILEN_SCHRITT = 300

/** Der Teil der Liste, der gezeichnet wird, und wie viele Zeilen noch folgen. */
export function kassenAusschnitt<T>(zeilen: T[], grenze: number): { gezeigt: T[]; rest: number } {
  const n = Math.max(KASSE_ZEILEN_SCHRITT, Math.trunc(grenze) || 0)
  return zeilen.length <= n ? { gezeigt: zeilen, rest: 0 } : { gezeigt: zeilen.slice(0, n), rest: zeilen.length - n }
}

/**
 * Kontrollbuch aus DS-Win oder DENS: Antrag ohne Zuschuss ist eingereicht,
 * Zuschussdatum ist genehmigt, mit Eingliederung in Behandlung. Abgerechnete
 * Pläne kommen nicht an. DENSoffice-Zeilen ohne Bewilligung filtert kassenZeileZeigen vorher.
 * „wird nicht abgerechnet“ aus DS-Win: siehe kassenStand. Kein Link in den Planer.
 */
export function hkpOffenKarten(liste: DswinHkpOffen[]): PlanKarte[] {
  const karten: PlanKarte[] = []
  for (const h of liste) {
    const nummer = Math.trunc(Number(h.number))
    const patientNr = String(h.patient ?? '').trim()
    const genehmigt = kassenDatum(h.genehmigt)
    const antrag = kassenDatum(h.antrag)
    if (!/^\d+$/.test(String(nummer)) || nummer < 1 || !/^\d{1,9}$/.test(patientNr) || (!genehmigt && !antrag)) continue
    const name = [h.vorname, h.name].map((x) => String(x ?? '').trim()).filter(Boolean).join(' ')
    const titel = String(h.title ?? '').trim()
    const wer = [name || `Patient ${patientNr}`, patientNr, titel].filter(Boolean).join(' · ')
    const praxis = Number(h.praxis)
    const stand = genehmigt || antrag
    const kasse = kassenStand(h)!
    karten.push({
      modul: 'dswin-hkp',
      kuerzel: 'HKP',
      art: 'Kasse',
      nummer: String(nummer),
      schein: String(nummer),
      patient: wer.slice(0, 160),
      betrag: 0,
      status: kasse.status,
      geaendert: `${stand}T12:00:00`,
      kennung: { patient: patientNr },
      ...(kasse.hinweis ? { hinweis: kasse.hinweis } : {}),
      ...(Number.isInteger(praxis) && praxis >= 1 && praxis <= 9 ? { praxis } : {}),
    })
  }
  return karten
}

/** MAS-Register → Kacheln. Verworfene Entwürfe bleiben aussen vor. */
export function hkpKarten(liste: HkpKopf[]): PlanKarte[] {
  const karten: PlanKarte[] = []
  for (const h of liste) {
    const id = String(h.id ?? '').trim()
    if (!id || h.status === 'verworfen') continue
    const karte = kartePrüfen({
      modul: 'hkp',
      kuerzel: 'HKP',
      art: 'Kasse',
      nummer: id,
      patient: h.patient?.label || h.versorgungText || 'HKP',
      bezeichnung: String(h.versorgungText ?? '').trim(),
      betrag: Number(h.summen?.gesamt) || 0,
      status: h.status || 'wartet_auf_freigabe',
      geaendert: h.aktualisiert || h.erstellt || new Date(0).toISOString(),
      oeffnen: hkpOeffnen(id, h.link),
      befund: befundDateiVon(h),
      praxis: h.praxis,
      kennung: h.patient,
      fall: h.fallId,
      fallTitel: h.fallTitel,
    })
    if (karte) karten.push(karte)
  }
  return karten
}
