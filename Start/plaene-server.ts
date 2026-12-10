import { mkdir, readFile, readdir, rename, rm, stat, writeFile } from 'node:fs/promises'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { copyFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs'
import { dirname } from 'node:path'
import {
  andererPlan, befundDateiVon, begraben, eingangOffen, entwurfNummer, ersetzbar, ersetztFremden, ersetztMerken, gleicherPatient, grabAnlegen, hkpKarten, HKP_VERWERFBAR, kartePrüfen, KASSE_HOECHSTENS, kassenListeGekuerzt, kassenplanZahlen, kassenZeileAusBridge, kassenZeileZeigen, kennungVon, leereKarte, modulErsetzen, naechsterLauf, nummerMitReihe, planDateiAus, planDateiLesen, planNummer, startplanAbweisen, uebersichtPruefen,
  type Eingang, type Ersetzt, type Grab, type PlanKarte,
} from './src/plaene.ts'
import { planerZuModul } from './src/planer.ts'
import { sicherungAus, type SicherungTeil } from './src/sicherung.ts'
import { behandlungsschritte, positionenAusFassung, positionenAusHkp, schritteAnzahl, type Schritte } from './src/schritte.ts'
import { nachSchritten } from './src/rechnungGliederung.ts'
import { dsWinPlanText } from './pvsText.ts'
import { GOZ_KLASSEN_IDS } from './src/gozKlassen.ts'
import { einstellungenPruefen, LEER, MANDANT_RE, pvsFreiKonten, pvsStehtFest, pvsVon } from './src/einstellungen.ts'
import {
  PVS_BEFUND, PVS_LEISTUNGEN, PVS_OFFEN, PVS_CONNECTOR, PVS_PLANER, PVS_SUCHE, TEILPLANUNG_NUR_GEPLANT, zeileRNurGeplant, NACHSTELL_PATIENT, bridgeFolgtEinstellung, bridgeKann, bridgeKannGemeldet, bridgePvsGemeldet, bridgeSollPvs, bridgeWaehlen, nachstellen, planInsPvsMoeglich, pvsFuerBridge, befundAuftrag, befundAusPvs, hkpFuerPvs, patientWaehlen, vermerkText, type PlanPatient, type PvsBefund, type PvsTreffer, type PvsVermerk, type PvsWahl,
} from './src/pvs.ts'
import { patientFuerLesen } from './src/pvsLesen.ts'
import { zaehlungSicher } from './src/pvsZaehlung.ts'
import {
  AgentHub, Bremse, accessPruefen, accessSchluessel, auftragErlaubt, cookieWert, neuerSchluessel, neuerSetupCode, nurPruefung, paketSchluesselSetzen, schluesselHash, schluesselPasst,
  setupCodeFinden, setupCodeSetzen, Anwesenheit, neueOrtKennung, ortGueltig, type AccessEinstellung, type AgentListe, type AgentStand,
} from './pvs-agent-server.ts'
import { PAKETE, TESTABO_PLAENE, aboAbschlussPruefen, buchungPruefen, ibanVerdeckt, infoMail, kundenMail, probeBuchung, testaboAbschliessen, testaboDazu, type Buchung } from './buchung.ts'
import { arztAusPickadoc, arztDerPraxis, avatarHolen, signaturVonVerknuepft } from './pickadocArzt.ts'
import { freieSlots, kalenderStand, terminEintragen, terminNachsehen } from './terminKalender.ts'
import { eigeneKalender, geschlecht, kalenderErlaubt, motiveDerKalender, patientAbgleichen, stammAus, vermerkNachKalender, type Akte, type Stamm } from './src/termin.ts'
import { infoAdresse, mailSenden } from './mail.ts'
import {
  BETREIBER, artErlaubt, darfEingangSehen, dateinameSicher, eingangAnlegen, eingangDatei, eingangEinmalMelden, eingangEntfernen, eingangFuerMandant, eingangListe, eingangSichtbar, eingangStand, eingangText,
  eingangZuordnen, faelleAus, fallAnlegen, fallFinden, fallTeile, idGueltig, passwortPasst, probeEmail, probeGesperrt, standNachziehen, standPruefen, zugangNamen,
  type PlanSumme, type ProbeKarte,
} from './probeEingang.ts'
import {
  FIREBASE, PRUEFEN_MS, SITZUNG_COOKIE, SITZUNG_TAGE, SUDO_COOKIE, benutzerVermerken, darfSehen, einloggen, erneuern, googleSchluessel, hauptpraxis, idTokenHolen, mandantVon, neuesToken, registerVon, tokenPruefen,
  passwortVergessen, praxenVon, praxenZurAnzeige, praxisNr, sitzungFinden, sitzungHash, sitzungenAufraeumen, zugaengePruefen,
  type Konto, type PraxisInfo, type Sitzung, type Zugaenge,
} from './anmeldung.ts'
import { spawn } from 'node:child_process'
import { timingSafeEqual } from 'node:crypto'
import { isoDatum, nummerAusSuche, patientPerNummer, stammdatenAusPvs } from './pvsPatient.ts'
import { kundenBauen, masKonten, probeLoeschen, type KundeZahlen, type ProbeKurz } from './kundenBackend.ts'
import { geloeschtFreigeben, geloeschtMerken, geloeschtPruefen, istGesperrt, istPlanrGeloescht, kontoMerken, kontoStand, kontoUmfang, loeschPlan, pvsVormerken, sperreLoesen, sperreSetzen, sperrenPruefen, sudoKonto, type Geloescht, type Sperre } from './kundenKonto.ts'
import { PROBE_PASSWORT } from './demoKonto.ts'
import { zipMitDatei } from './zipAnhang.ts'
import {
  UST_SATZ, abrechnen, ausstellerVollstaendig, euroText, leeresZaehlwerk, monatMerken, monatVon, monatsname, naechsteNummer, rechnungErstellen, rechnungHtml,
  zaehlwerkAktualisieren, type Aussteller, type Empfaenger, type Gesehen, type Rechnung, type Zaehlwerk,
} from './rechnung.ts'
import type { Paket } from './src/paket.ts'
import { aenderungen, katalogBilden, rohPruefen, unbekannte, wahlPruefen, type Ablage, type Bekannt } from './praxiskatalog.ts'
import { altMeldungGilt, einstSetzen, staendePruefen } from './planerEinst.ts'
import { fallAnsicht, fallAufnehmen, fallEntfernen, regelnAus, type Fall, type Praxisregel } from './src/fallkatalog.ts'
import {
  ablageKuerzen, befundAnsicht, befundFreigeben, befundLinkPruefen, befundLive, befundMelden, befundOhnePvs, gleichesPvs, nachAenderung, nachLesen, nachSchreiben, offeneKiefer, verwerfen,
  vorgangBeenden, vorgangKarten, vorgangLaeuft, vorgangMelden, zaehneAktuell, type Befund01,
} from './befund01.ts'
import { planHandyAusKopf, planHandyDarf, planHandyMeldung, planHandyPruefen, type PlanHandy } from './planHandy.ts'
import {
  CODE_MINUTEN, bridgeMandanten, claraImVerbund, codeFinden, codeSetzen, codeVerbrauchen, eigenerMandant, eigenesRegister, entkoppeln, gaesteVon, koppeln, koppelnPruefen,
  neuerVerbundCode, verbundVon, type VerbundCode,
} from './verbund.ts'
import { funnelAuswerten, funnelBuchen, istFunnelSchritt, type FunnelDatei, type FunnelSchritt } from './funnel.ts'
import { rahmenToken, sitzungsCookie } from './sitzungsCookie.ts'
import { entwurfBetrag, rechnungLaden } from './entwurfBetrag.ts'
import { PDF_ANLAUF_MS, PDF_COOKIE, PDF_FRIST_MS, PDF_GILT_MS, PdfAuftraege, browserStarten, pdfDarfLesen, pdfEinstellung, pdfFassung, pdfPruefen, pdfSeite, planerAdresse, type PdfEinstellung, type PdfMeldung } from './pdfRender.ts'

// Plan, HKP und Befund ins Praxisprogramm: die Bridge sichert und prüft dabei ganze Tabellen (große Praxis: über eine Minute).
const SCHREIB_MS = 270_000
const ORDNER = process.env.PLANR_DATEN?.trim() || 'F:/PlanR/Start/data'
/** Ablage eines Mandanten: Pläne, Papierkorb, Inhalte, Eingang, Behandler – jede Praxis für sich */
const ABLAGE = (mandant: string, name: 'plaene' | 'geloescht' | 'inhalte' | 'eingang' | 'behandler' | 'befunde' | 'versendet' | 'termine' | 'einstellungen' | 'einst-stand' | 'nummern' | 'ersetzt') => `${ORDNER}/mandanten/${mandant}/${name}.json`
/**
 * PDF je Plan, wie der Planer es beim Versenden baut (Michael 04.12.2026: Clara schickt jeden Plan über Nadine).
 * Der Planer legt es nach dem Speichern ab; Stand = Änderungszeit des Inhalts beim Ablegen.
 */
const PDF_ORDNER = (mandant: string) => `${ORDNER}/mandanten/${mandant}/pdf`
const PDF_DATEI = (mandant: string, modul: string, nummer: string) => `${PDF_ORDNER(mandant)}/${modul}__${nummer.replace(/[^A-Za-z0-9-]/g, '_')}.pdf`
type PdfVermerk = { stand: string; dateiname: string; am: string; groesse: number }
const pdfVermerkeLesen = async (m: string) => {
  const roh = await jsonLesen<unknown>(`${PDF_ORDNER(m)}/vermerke.json`, {})
  return (roh && typeof roh === 'object' && !Array.isArray(roh) ? roh : {}) as Record<string, PdfVermerk>
}
/** PDF eines Plans ablegen und vermerken, für welchen Stand des Plans es gilt. Nur innerhalb von `exklusiv`. */
async function pdfAblegen(m: string, modul: string, nummer: string, stand: string, dateiname: string, inhalt: Buffer) {
  const datei = PDF_DATEI(m, modul, nummer)
  await mkdir(PDF_ORDNER(m), { recursive: true })
  await writeFile(`${datei}.tmp`, inhalt)
  await rename(`${datei}.tmp`, datei)
  await jsonSchreiben(`${PDF_ORDNER(m)}/vermerke.json`, {
    ...await pdfVermerkeLesen(m),
    [schluessel(modul, nummer)]: { stand, dateiname, am: new Date().toISOString(), groesse: inhalt.length },
  })
}
/** Pickadoc-Praxis → Mandant, Benutzer → DS-Win-Praxen (anmeldung.ts) */
const ZUGAENGE = `${ORDNER}/zugaenge.json`
const SITZUNGEN = `${ORDNER}/sitzungen.json`

// Vor der Anmeldung lag eine einzige Ablage direkt in data/ – sie gehört dem bisherigen Mandanten „standard“.
for (const name of ['plaene', 'geloescht', 'inhalte', 'eingang', 'behandler'] as const) {
  const alt = `${ORDNER}/${name}.json`, neu = ABLAGE('standard', name)
  if (existsSync(alt) && !existsSync(neu)) {
    mkdirSync(dirname(neu), { recursive: true })
    copyFileSync(alt, neu)
  }
}
/** PVS und Bridge je Mandant */
const EINSTELLUNGEN = `${ORDNER}/einstellungen.json`
/** HKPs, die schon im PVS liegen: `hkp|nummer` → Vermerk */
const PVS_VERMERKE = `${ORDNER}/pvs-export.json`
/** PVS-Agent je Mandant: Schlüssel-Hash und freigegebene Anmeldungen (pvs-agent-schluessel.ts) */
const AGENTEN = `${ORDNER}/pvs-agenten.json`
/** Cloudflare Access vor dem Tunnel: { team, aud } – sonst CF_ACCESS_TEAM / CF_ACCESS_AUD */
const CF_ACCESS = `${ORDNER}/cf-access.json`
/** { ziel: "https://planr.pickadoc.de" }: Bridges, die noch hier abholen, werden dorthin durchgereicht. Nicht mit auf den Zielserver kopieren. */
const BRIDGE_WEITER = `${ORDNER}/bridge-weiter.json`
/** Buchungen von der Startseite (enthalten IBAN – bleiben im Datenordner) */
const BUCHUNGEN = `${ORDNER}/buchungen.json`
/** Cookie-freie Conversion-Tageszähler (keine IPs, keine Nutzer-IDs) */
const FUNNEL = `${ORDNER}/funnel.json`
/** Installationspaket für den Praxisserver (Bridge: paket-bauen.ps1) */
const AGENT_PAKET = `${ORDNER}/downloads/PlanR-Bridge.zip`
/** Dasselbe als Setup in einer Datei; PlanR hängt beim Herunterladen den Einrichtungscode an den Dateinamen. */
const AGENT_SETUP = `${ORDNER}/downloads/PlanR-Bridge-Setup.exe`
/** Programmdateien für die Selbstaktualisierung der installierten Bridges, mit signiertem Manifest */
const BRIDGE_UPDATE = `${ORDNER}/downloads/PlanR-Bridge-Update.zip`
const BRIDGE_UPDATE_INFO = `${ORDNER}/downloads/PlanR-Bridge-Update.json`
const TUNNEL_HOST = 'planr.pickadoc-tunnel.com'
const HERKUNFT = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$|^https:\/\/[a-z0-9-]+\.pickadoc-tunnel\.com$/
const MODUL_RE = /^[a-z0-9-]{1,40}$/

type Inhalte = Record<string, { geaendert: string; plan: Record<string, unknown>; pvs?: Record<string, unknown>[] }>


/** Höchstens zwei Pläne (MKV + Privatvereinbarung), jeder klein genug für den Connector (64 KB). */
function pvsFassung(roh: unknown): Record<string, unknown>[] | undefined {
  if (!Array.isArray(roh) || !roh.length || roh.length > 2) return undefined
  const ok = roh.every((p) => p && typeof p === 'object' && !Array.isArray(p) && (p as { format?: unknown }).format === 'planr-plan' && JSON.stringify(p).length <= 50_000)
  return ok ? roh as Record<string, unknown>[] : undefined
}
const schluessel = (modul: string, nummer: string) => `${modul}|${nummer}`

function masSchluessel(): string {
  if (process.env.PLANR_HKP_KEY?.trim()) return process.env.PLANR_HKP_KEY.trim()
  try {
    const env = readFileSync(process.env.MAS_ENV_DATEI ?? 'F:/MAS-2/backend/.env', 'utf8')
    return env.match(/^\s*PLANR_HKP_KEY\s*=\s*["']?([^"'\r\n#]*)/m)?.[1].trim() ?? ''
  } catch {
    return ''
  }
}

let kette: Promise<unknown> = Promise.resolve()
function exklusiv<T>(fn: () => Promise<T>): Promise<T> {
  const lauf = kette.then(fn, fn)
  kette = lauf.then(() => undefined, () => undefined)
  return lauf
}

async function jsonLesen<T>(datei: string, leer: T): Promise<T> {
  try {
    return JSON.parse(await readFile(datei, 'utf8')) as T
  } catch {
    return leer
  }
}

/** Erst in eine Nebendatei, dann umbenennen: ein Absturz mitten im Schreiben hinterlässt nie eine halbe Datei. */
async function jsonSchreiben(datei: string, daten: unknown): Promise<void> {
  await mkdir(dirname(datei), { recursive: true })
  const tmp = `${datei}.${process.pid}.tmp`
  await writeFile(tmp, JSON.stringify(daten), 'utf8')
  await rename(tmp, datei)
}

async function dateiLesen(m: string): Promise<PlanKarte[]> {
  const roh = await jsonLesen<unknown>(ABLAGE(m, 'plaene'), [])
  return Array.isArray(roh) ? roh.map(kartePrüfen).filter((k): k is PlanKarte => !!k) : []
}
const dateiSchreiben = (m: string, liste: PlanKarte[]) => jsonSchreiben(ABLAGE(m, 'plaene'), liste.filter((k) => k.modul !== 'hkp'))

async function graeberLesen(m: string): Promise<Grab[]> {
  const roh = await jsonLesen<unknown>(ABLAGE(m, 'geloescht'), [])
  return Array.isArray(roh) ? roh.filter((g) => g && typeof g.modul === 'string' && typeof g.nummer === 'string' && g.karte) : []
}
const graeberSchreiben = (m: string, liste: Grab[]) => jsonSchreiben(ABLAGE(m, 'geloescht'), liste)

const inhalteLesen = async (m: string) => {
  const roh = await jsonLesen<unknown>(ABLAGE(m, 'inhalte'), {})
  return (roh && typeof roh === 'object' && !Array.isArray(roh) ? roh : {}) as Inhalte
}

/** Summe und Regler der gespeicherten Pläne, damit „Nachher“ bei den Importen nicht auf dem ersten Öffnen stehen bleibt. */
async function planSummen(mandant: string): Promise<PlanSumme[]> {
  const [plaene, inhalte] = await Promise.all([dateiLesen(mandant), inhalteLesen(mandant)])
  return plaene.filter((k) => k.status !== 'verworfen').map((k) => {
    const plan = inhalte[schluessel(k.modul, k.nummer)]?.plan as { regler?: Record<string, unknown> } | undefined
    const regler = plan?.regler ?? {}
    const stufe = typeof regler.begleitStufe === 'number' ? regler.begleitStufe : typeof regler.laborStufe === 'number' ? regler.laborStufe : undefined
    const goz = typeof regler.gozFaktor === 'number' ? regler.gozFaktor : undefined
    return { modul: k.modul, nummer: k.nummer, betrag: k.betrag, ...(stufe !== undefined ? { stufe } : {}), ...(goz !== undefined ? { gozFaktor: goz } : {}) }
  })
}

async function importeMitPlan(karten: ProbeKarte[]): Promise<ProbeKarte[]> {
  const mandanten = [...new Set(karten.map((k) => k.mandant).filter((m): m is string => !!m))]
  const summen = new Map<string, PlanSumme[]>()
  await Promise.all(mandanten.map(async (m) => summen.set(m, await planSummen(m).catch(() => []))))
  return karten.map((k) => {
    const stand = standNachziehen(k.stand, summen.get(k.mandant ?? '') ?? [])
    return stand && stand !== k.stand ? { ...k, stand } : k
  })
}
const eingangLesen = async (m: string) => {
  const roh = await jsonLesen<unknown>(ABLAGE(m, 'eingang'), [])
  return (Array.isArray(roh) ? roh.filter((e) => e && typeof e.modul === 'string' && typeof e.nummer === 'string' && e.plan) : []) as (Eingang & { praxis?: number })[]
}

// ---------- Anmeldung und Sitzung ----------

/** Wer fragt: Pickadoc-Konto, sein PlanR-Mandant und die DS-Win-Praxen, die er sieht (null = alle) */
interface Wer {
  konto: Konto; mandant: string; register: string; praxen: number[] | null; haupt: number; ort?: string; sudo?: string
  /** Browser ohne Fenster, der das PDF eines Plans baut (pdfRender.ts): kein Benutzer, liest nur für diesen einen Plan */
  pdf?: true
  /** Der Plan, für den der Browser ohne Fenster das PDF baut */
  pdfPlan?: { modul: string; nummer: string }
  /** Privatplan mit Reglern in der Clara-App (planHandy.ts): kein Benutzer, nur dieser eine Plan */
  handy?: PlanHandy
}

/** Der Browser merkt sich hier die Bridge, die auf seinem PC läuft (Demo-PC, Einzelplatz) */
const ORT_COOKIE = 'planr_ort'
/** Unter diesem Schlüssel liegen PVS-Einstellung und Bridge des Fragers: die Bridge an seinem PC, sonst die der Praxis */
const pvsOrt = (w: Wer) => w.ort ?? w.mandant
const anwesenheit = new Anwesenheit()

const zugaengeLesen = async () => zugaengePruefen(await jsonLesen<unknown>(ZUGAENGE, {}))

/** Vom Superuser gesperrte PlanR-Konten (kundenKonto.ts). Betrifft nur PlanR, nicht das Pickadoc-Konto. */
const GESPERRT = `${ORDNER}/gesperrt.json`
let sperren: Sperre[] | null = null
const sperrenLesen = async () => (sperren ??= sperrenPruefen(await jsonLesen<unknown>(GESPERRT, [])))
const KONTO_GESPERRT = 'Ihr PlanR-Zugang ist gesperrt. Bitte rufen Sie uns an: 0211 3029 3035.'
/** Anfragen mit gültiger Sitzung, deren PlanR-Konto gesperrt ist */
const gesperrteAnfrage = new WeakSet<IncomingMessage>()

/** Gelöschte PlanR-Konten. Eine neue Buchung nimmt die Adresse wieder von der Liste. */
const GELOESCHT = `${ORDNER}/geloeschte-konten.json`
let geloeschte: Geloescht[] | null = null
const geloeschteLesen = async () => (geloeschte ??= geloeschtPruefen(await jsonLesen<unknown>(GELOESCHT, [])))
const geloeschteSchreiben = async (liste: Geloescht[]) => { geloeschte = liste; await jsonSchreiben(GELOESCHT, liste) }
const KONTO_GELOESCHT = 'Dieses PlanR-Konto wurde gelöscht. Eine neue Buchung legt es neu an. Das Pickadoc-Konto bleibt bestehen.'
const geloeschteAnfrage = new WeakSet<IncomingMessage>()
const planrKontoWeg = async (k: { email?: string; clientId?: string; role?: string }) =>
  !darfEingangSehen(k.email ?? '', k.role) && istPlanrGeloescht(await geloeschteLesen(), k)

let sitzungen: Sitzung[] | null = null
let sitzungKette: Promise<unknown> = Promise.resolve()
/** Sitzungen und Zugänge haben eine eigene Warteschlange – sie laufen auch innerhalb von `exklusiv`. */
function sitzungExklusiv<T>(fn: (liste: Sitzung[]) => Promise<T>): Promise<T> {
  const lauf = sitzungKette.then(async () => {
    sitzungen ??= (await jsonLesen<Sitzung[]>(SITZUNGEN, [])).filter((s) => s && typeof s.hash === 'string' && s.konto?.uid)
    return fn(sitzungen)
  })
  sitzungKette = lauf.then(() => undefined, () => undefined)
  return lauf
}
const sitzungenSpeichern = async (liste: Sitzung[]) => {
  sitzungen = sitzungenAufraeumen(liste)
  await jsonSchreiben(SITZUNGEN, sitzungen)
}

function werAus(z: Zugaenge, konto: Konto): Wer {
  return { konto, mandant: mandantVon(z, konto), register: registerVon(z, konto), praxen: praxenVon(z, konto), haupt: hauptpraxis(z, konto) }
}

/** Sitzung zum Cookie; alle PRUEFEN_MS fragt PlanR bei Firebase nach, ob das Konto noch gilt (gesperrt, Rolle geändert). */
/** Cookie, im DENS-ONE-Rahmen der mitgeschickte Sitzungskopf. */
function sitzungsToken(req: IncomingMessage): string {
  return rahmenToken(req.headers['x-planr-sitzung']) || cookieWert(req.headers.cookie, SITZUNG_COOKIE)
}

/** Laufende PDF-Aufträge an den Browser ohne Fenster (pdfRender.ts) */
const pdfAuftraege = new PdfAuftraege()

/**
 * Anfrage des Browsers ohne Fenster, der gerade das PDF eines Plans baut: Sein Cookie ist ein Auftrag für genau
 * einen Plan, kein Praxis-Zugang. undefined = kein (gültiger) Auftrag, es gilt die gewöhnliche Anmeldung;
 * null = Auftrag da, aber diese Anfrage steht ihm nicht zu.
 */
async function pdfWer(req: IncomingMessage): Promise<Wer | null | undefined> {
  const a = pdfAuftraege.finden(cookieWert(req.headers.cookie, PDF_COOKIE))
  if (!a) return undefined
  const [url, query = ''] = String(req.url ?? '').split('?')
  if (!pdfDarfLesen(a, req.method ?? 'GET', url, new URLSearchParams(query))) return null
  const w = await werFuerClient(a.clientId)
  if (!w || w.mandant !== a.mandant) return null
  return {
    ...w, pdf: true, pdfPlan: { modul: a.modul, nummer: a.nummer },
    konto: { uid: '', email: '', name: 'PDF', clientId: a.clientId, role: '', admin: false },
    // Praxisverbund: Kopf und Sicht der Praxis, zu der der Plan gehört
    praxen: a.praxis === undefined ? w.praxen : [a.praxis],
  }
}

/** Planer in der Clara-App mit dem Handy-Schlüssel im Kopf: nur dieser eine Plan. undefined = kein Schlüssel da. */
async function handyWer(req: IncomingMessage): Promise<Wer | null | undefined> {
  const kopf = req.headers['x-planr-handy']
  if (!kopf) return undefined
  const a = planHandyAusKopf(kopf, masSchluessel())
  const [url, query = ''] = String(req.url ?? '').split('?')
  if (!a || !planHandyDarf(a, req.method ?? 'GET', url, new URLSearchParams(query))) return null
  const w = await werFuerClient(a.clientId)
  if (!w) return null
  return { ...w, handy: a, konto: { uid: '', email: '', name: 'Handy', clientId: a.clientId, role: '', admin: false } }
}

/**
 * Link aus der Clara-Karte (?c=&m=&plan=&t=): prüft den Schlüssel von MAS und öffnet den Planer dieses Moduls mit dem
 * Plan, der Praxis und dem Schlüssel für den Kopf (planHandy.ts). Michael 10.12.2026: "Privatpläne kriegen Regler jetzt".
 */
async function planHandyLink(res: ServerResponse, query: string) {
  const q = new URLSearchParams(query)
  const a = planHandyPruefen({ c: q.get('c'), m: q.get('m'), n: q.get('plan'), t: q.get('t') }, masSchluessel())
  const w = a ? await werFuerClient(a.clientId) : null
  const p = a ? planerZuModul(a.modul) : undefined
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('Referrer-Policy', 'no-referrer')
  if (!a || !w || !p?.host) {
    res.statusCode = 404
    res.setHeader('Content-Type', 'text/html; charset=utf-8')
    return void res.end('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><p style="font:16px system-ui;padding:24px">Dieser Link gilt nicht mehr. Bitte Clara noch einmal nach dem Plan fragen.</p>')
  }
  const ziel = new URLSearchParams({ plan: a.nummer, mandant: w.mandant, ph: [a.clientId, a.modul, a.nummer, q.get('t') ?? ''].join('~') })
  res.statusCode = 302
  res.setHeader('Location', `/planer/${p.host}/?${ziel}`)
  res.end()
}

async function werIst(req: IncomingMessage): Promise<Wer | null> {
  const pdf = await pdfWer(req)
  if (pdf !== undefined) return pdf
  const handy = await handyWer(req)
  if (handy !== undefined) return handy
  const sudoToken = cookieWert(req.headers.cookie, SUDO_COOKIE)
  const normal = sitzungsToken(req)
  const s = await sitzungExklusiv(async (liste) => (sudoToken && sitzungFinden(liste, sudoToken)) || (normal && sitzungFinden(liste, normal)) || null)
  if (!s) return null
  const jetzt = Date.now()
  // Der Superuser hat kein Pickadoc-Konto: die Sitzung bleibt lokal, Firebase wird nicht gefragt.
  if (!s.sudo && !darfEingangSehen(s.konto.email, s.konto.role) && jetzt - s.geprueft > PRUEFEN_MS) {
    const r = await erneuern(s.erneuern).catch(() => null)
    if (r && !r.ok && r.status !== 502) {
      await sitzungExklusiv((liste) => sitzungenSpeichern(liste.filter((x) => x.hash !== s.hash)))
      return null
    }
    // Firebase gerade nicht erreichbar: die Sitzung gilt weiter, geprüft wird beim nächsten Mal.
    if (r?.ok) Object.assign(s, { konto: r.wert.konto, erneuern: r.wert.erneuern, geprueft: jetzt })
  }
  if (jetzt - s.zuletzt > 10 * 60_000 || s.geprueft === jetzt) {
    s.zuletzt = jetzt
    await sitzungExklusiv((liste) => sitzungenSpeichern(liste))
  }
  // Vom Superuser gesperrt: die Praxis kommt nicht hinein, der Superuser über seinen Zugang weiterhin.
  if (!s.sudo && !darfEingangSehen(s.konto.email, s.konto.role) && istGesperrt(await sperrenLesen(), s.konto)) {
    gesperrteAnfrage.add(req)
    return null
  }
  if (!s.sudo && await planrKontoWeg(s.konto)) {
    await sitzungExklusiv((liste) => sitzungenSpeichern(liste.filter((x) => x.hash !== s.hash)))
    geloeschteAnfrage.add(req)
    return null
  }
  // Buchung beendet (MAS oder PlanR-Abo gekündigt): die Sitzung gilt nicht mehr
  if (!s.sudo && !darfEingangSehen(s.konto.email, s.konto.role)) {
  const b = await berechtigung(s.konto.clientId)
  if (b && !b.erlaubt) {
    abgelehnt.add(req)
    return null
    }
  }
  const w = werAus(await zugaengeLesen(), s.konto)
  if (s.sudo) w.sudo = s.sudo
  const ort = cookieWert(req.headers.cookie, ORT_COOKIE)
  if (ort && MANDANT_RE.test(ort) && await ortErlaubt(w.mandant, ort)) w.ort = ort
  return w
}
/** Anfragen mit gültiger Sitzung, deren Praxis PlanR nicht (mehr) gebucht hat */
const abgelehnt = new WeakSet<IncomingMessage>()

const istSicher = (req: IncomingMessage) => req.headers['x-forwarded-proto'] === 'https' || String(req.headers.host ?? '').endsWith('.pickadoc-tunnel.com')
const sicher = (req: IncomingMessage) => (istSicher(req) ? '; Secure' : '')

/** Beendet die Sitzung im eigenen Fenster und, falls vorhanden, im DENS-ONE-Rahmen. */
function sitzungWeg(req: IncomingMessage): string[] {
  const secure = istSicher(req)
  const leer = (name: string, rahmen: boolean) => sitzungsCookie(name, '', 0, secure, rahmen)
  return secure
    ? [leer(SITZUNG_COOKIE, false), leer(SITZUNG_COOKIE, true), leer(SUDO_COOKIE, false)]
    : [leer(SITZUNG_COOKIE, false), leer(SUDO_COOKIE, false)]
}

const anmeldeBremse = new Bremse(8, 15 * 60_000)
/** Absender: Cloudflare-Tunnel bzw. Caddy (nur wenn die Anfrage lokal ankommt, sonst ist der Kopf gefälscht) */
const ip = (req: IncomingMessage) => {
  const direkt = req.socket.remoteAddress ?? ''
  const lokal = ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(direkt)
  const weiter = lokal ? String(req.headers['x-forwarded-for'] ?? '').split(',')[0].trim() : ''
  return String(req.headers['cf-connecting-ip'] ?? '') || weiter || direkt
}

/** Profilfoto je Konto, nur das eigene, nur JPEG nach dem Zuschnitt im Browser */
function profilPfad(uid: string): string | null {
  if (!/^[A-Za-z0-9_-]{6,128}$/.test(uid)) return null
  return `${ORDNER}/profile/${uid}.jpg`
}

const werInfo = (w: Wer, z: Zugaenge) => ({
  ok: true,
  konto: { name: w.konto.name, email: w.konto.email, admin: w.konto.admin },
  mandant: w.mandant,
  praxen: w.praxen,
  praxisNamen: Object.fromEntries((z.mandanten[w.konto.clientId]?.praxen ?? []).map((p) => [p.nummer, p.name ?? `Praxis ${p.nummer}`])),
  // Gekoppelte Konten: mit einem MAS-Konto gilt dessen volle Clara für beide. claraEigen = was das Konto selbst gebucht hat (Termine, Rechnung).
  ...((b, cv) => (cv ? { clara: cv.stufe, claraEigen: b?.clara ?? 'aus' } : { clara: b?.clara ?? 'aus' }))(
    berechtigungen.get(w.konto.clientId)?.b, claraImVerbund(z, w.konto.clientId, berechtigungen.get(w.konto.clientId)?.b.claraVerbund)),
  abo: ((b) => (b?.mas ? 'mas' : b?.planr ? 'planr' : ''))(berechtigungen.get(w.konto.clientId)?.b),
  foto: (() => { const p = profilPfad(w.konto.uid); return !!p && existsSync(p) })(),
  ...(w.sudo ? { sudo: w.sudo } : {}),
})

function lesenBytes(req: IncomingMessage, hoechstens: number): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const teile: Buffer[] = []
    let n = 0
    req.on('data', (c: Buffer) => {
      n += c.length
      if (n > hoechstens) {
        reject(new Error('zu_gross'))
        req.destroy()
        return
      }
      teile.push(c)
    })
    req.on('end', () => resolve(Buffer.concat(teile)))
    req.on('error', reject)
  })
}

const pickadocFoto = new Map<string, { art: string; daten: Buffer | null; bis: number }>()

/** Porträt der verknüpften Pickadoc-Praxis, nur wenn es dieselbe Person ist. */
async function portraetVerknuepft(w: Wer): Promise<{ art: string; daten: Buffer } | null> {
  if (!w.register || w.register === w.konto.clientId) return null
  const eigen = await arztAusPickadoc(w.konto.clientId, w.konto.uid).catch(() => null)
  if (!eigen?.name) return null
  const fremd = await arztDerPraxis(w.register, eigen.name).catch(() => null)
  return fremd?.uid ? avatarHolen(w.register, fremd.uid).catch(() => null) : null
}

/** Eigenes Foto, sonst das Porträt aus dem eigenen Pickadoc-Profil, sonst das der verknüpften Praxis. */
async function profilAusPickadoc(w: Wer): Promise<{ art: string; daten: Buffer } | null> {
  const key = `${w.konto.clientId}|${w.konto.uid}`
  const alt = pickadocFoto.get(key)
  if (alt && alt.bis > Date.now()) return alt.daten ? { art: alt.art, daten: alt.daten } : null
  const bild = await avatarHolen(w.konto.clientId, w.konto.uid).catch(() => null) ?? await portraetVerknuepft(w)
  pickadocFoto.set(key, { art: bild?.art ?? '', daten: bild?.daten ?? null, bis: Date.now() + (bild ? 10 : 1) * 60_000 })
  return bild
}

function fotoSenden(res: ServerResponse, art: string, daten: Buffer) {
  res.statusCode = 200
  res.setHeader('Content-Type', art)
  res.setHeader('Cache-Control', 'private, no-store')
  res.end(daten)
}

/** GET liefert das Foto, PUT speichert ein JPEG, DELETE entfernt es. */
async function profilFoto(req: IncomingMessage, res: ServerResponse, w: Wer) {
  const datei = profilPfad(w.konto.uid)
  if (!datei || !eigeneSeite(req)) return json(res, 403, { ok: false })
  if (req.method === 'GET') {
    try {
      fotoSenden(res, 'image/jpeg', await readFile(datei))
    } catch {
      const fremd = await profilAusPickadoc(w)
      if (!fremd) return json(res, 404, { ok: false })
      fotoSenden(res, fremd.art, fremd.daten)
    }
    return
  }
  if (req.method === 'DELETE') {
    await rm(datei, { force: true })
    return json(res, 200, { ok: true })
  }
  if (req.method !== 'PUT') return json(res, 405, { ok: false })
  let roh: Buffer
  try { roh = await lesenBytes(req, 200_000) } catch { return json(res, 413, { ok: false, meldung: 'Das Bild ist zu groß.' }) }
  if (roh.length < 32 || roh[0] !== 0xff || roh[1] !== 0xd8 || roh[2] !== 0xff) return json(res, 400, { ok: false, meldung: 'Bitte ein Foto wählen.' })
  await mkdir(dirname(datei), { recursive: true })
  await writeFile(datei, roh)
  json(res, 200, { ok: true })
}

/** GET: wer bin ich · POST {email, passwort}: anmelden · DELETE: abmelden */
async function anmeldungEndpunkt(req: IncomingMessage, res: ServerResponse) {
  res.setHeader('Cache-Control', 'no-store')
  if (req.method === 'GET') {
    const w = await werIst(req)
    if (w) return json(res, 200, { ...werInfo(w, await zugaengeLesen()), testabo: await testaboInfo(w.konto.clientId) })
    return json(res, 401, { ok: false, anmelden: true, ...(gesperrteAnfrage.has(req) ? { meldung: KONTO_GESPERRT } : geloeschteAnfrage.has(req) ? { meldung: KONTO_GELOESCHT } : abgelehnt.has(req) ? { meldung: NICHT_GEBUCHT } : {}) })
  }
  if (!eigeneSeite(req)) return json(res, 403, { ok: false })
  if (req.method === 'DELETE') {
    const token = sitzungsToken(req)
    const sudo = cookieWert(req.headers.cookie, SUDO_COOKIE)
    const weg = new Set([token, sudo].filter(Boolean).map(sitzungHash))
    if (weg.size) await sitzungExklusiv((liste) => sitzungenSpeichern(liste.filter((x) => !weg.has(x.hash))))
    res.setHeader('Set-Cookie', sitzungWeg(req))
    return json(res, 200, { ok: true })
  }
  if (req.method !== 'POST') return json(res, 405, { ok: false })
  const b = JSON.parse(await lesenBody(req, 8000)) as { email?: unknown; passwort?: unknown; uebergabe?: unknown }
  // Aus Pickadoc geöffnet: die dortige Firebase-Sitzung (Refresh-Token) wird übernommen, Google bestätigt das Konto.
  const uebergabe = typeof b.uebergabe === 'string' && /^[A-Za-z0-9_-]{20,4000}$/.test(b.uebergabe) ? b.uebergabe : ''
  const email = String(b.email ?? '').trim().toLowerCase().slice(0, 200)
  const passwort = String(b.passwort ?? '').slice(0, 200)
  if (!uebergabe && (!email || !passwort)) return json(res, 400, { ok: false, meldung: 'Bitte E-Mail-Adresse und Passwort eingeben.' })
  if (anmeldeBremse.gesperrt(ip(req)) || (!uebergabe && anmeldeBremse.gesperrt(email))) {
    return json(res, 429, { ok: false, meldung: 'Zu viele Fehlversuche. Bitte in 15 Minuten erneut versuchen.' })
  }
  // Dieselbe Adresse und dasselbe Passwort wie im Betreiber-Eingang, auch über „Anmelden“ auf der Hauptseite.
  if (!uebergabe && email === BETREIBER) {
    const hash = betreiberHash()
    if (!hash || !passwortPasst(passwort, hash)) {
      anmeldeBremse.fehler(ip(req))
      anmeldeBremse.fehler(email)
      return json(res, 401, { ok: false, meldung: 'Anmeldung hat nicht geklappt.' })
    }
    const konto = betreiberKonto()
    await betreiberSitzung(req, res, konto)
    const z = await zugaengeLesen()
    return json(res, 200, { ...werInfo(werAus(z, konto), z), testabo: null })
  }
  const r = uebergabe ? await erneuern(uebergabe) : await einloggen(email, passwort)
  if (!r.ok) {
    if (r.status === 401 || r.status === 403) {
      anmeldeBremse.fehler(ip(req))
      if (!uebergabe) anmeldeBremse.fehler(email)
    }
    return json(res, r.status, { ok: false, meldung: uebergabe ? 'Die Anmeldung aus Pickadoc ließ sich nicht übernehmen. Bitte hier anmelden.' : r.meldung })
  }
  const { konto, erneuern: refresh } = r.wert
  if (!darfEingangSehen(konto.email, konto.role) && istGesperrt(await sperrenLesen(), konto)) return json(res, 403, { ok: false, meldung: KONTO_GESPERRT })
  if (await planrKontoWeg(konto)) return json(res, 403, { ok: false, meldung: KONTO_GELOESCHT })
  const frei = await berechtigung(konto.clientId)
  if (!frei) return json(res, 503, { ok: false, meldung: 'Die Freischaltung lässt sich gerade nicht prüfen. Bitte in ein paar Minuten erneut versuchen.' })
  // Der Probe-Eingang ist kein Kunden-Backend: der Betreiber kommt auch ohne gebuchtes PlanR hinein.
  if (!frei.erlaubt && !darfEingangSehen(konto.email, konto.role)) return json(res, 403, { ok: false, meldung: NICHT_GEBUCHT })
  const gestartet = await sitzungStarten(req, res, konto, refresh, !!uebergabe)
  json(res, 200, {
    ...werInfo(werAus(gestartet.z, konto), gestartet.z),
    testabo: await testaboInfo(konto.clientId),
    // Nur für den Rahmen: der Browser verwirft das Cookie auf der fremden Seite, die Seite schickt den Wert als Kopf.
    ...(uebergabe ? { rahmenSitzung: gestartet.token } : {}),
  })
}

/** Konto vermerken, Sitzung anlegen und das Cookie setzen (Anmeldung und frisch gebuchte Praxis). */
async function sitzungStarten(req: IncomingMessage, res: ServerResponse, konto: Konto, refresh: string, rahmen = false): Promise<{ z: Zugaenge; token: string }> {
  if (await planrKontoWeg(konto)) throw new Error('planr-geloescht')
  const z = await sitzungExklusiv(async () => {
    const neu = benutzerVermerken(await zugaengeLesen(), konto)
    await jsonSchreiben(ZUGAENGE, neu)
    return neu
  })
  const token = neuesToken()
  const jetzt = Date.now()
  await sitzungExklusiv((liste) => sitzungenSpeichern([...liste, { hash: sitzungHash(token), konto, erneuern: refresh, seit: new Date(jetzt).toISOString(), geprueft: jetzt, zuletzt: jetzt }]))
  res.setHeader('Set-Cookie', sitzungsCookie(SITZUNG_COOKIE, token, SITZUNG_TAGE * 86400, istSicher(req), rahmen))
  return { z, token }
}

async function passwortEndpunkt(req: IncomingMessage, res: ServerResponse) {
  res.setHeader('Cache-Control', 'no-store')
  if (req.method !== 'POST' || !eigeneSeite(req)) return json(res, 403, { ok: false })
  const email = String((JSON.parse(await lesenBody(req, 1000)) as { email?: unknown }).email ?? '').trim().toLowerCase().slice(0, 200)
  if (!email.includes('@')) return json(res, 400, { ok: false, meldung: 'Bitte den Benutzernamen eingeben.' })
  if (anmeldeBremse.gesperrt(`mail|${ip(req)}`)) return json(res, 429, { ok: false, meldung: 'Bitte etwas später erneut versuchen.' })
  anmeldeBremse.fehler(`mail|${ip(req)}`)
  await passwortVergessen(email)
  json(res, 200, { ok: true, meldung: 'Falls es zu diesem Benutzernamen ein Konto gibt, ist eine E-Mail zum Zurücksetzen unterwegs.' })
}

/**
 * Benutzer der eigenen Pickadoc-Praxis und ihre DS-Win-Praxen (nur Praxis-Admins).
 * GET liest dabei die Praxen frisch vom PVS-Server, sofern die Bridge verbunden ist.
 */
async function benutzerEndpunkt(req: IncomingMessage, res: ServerResponse, w: Wer) {
  res.setHeader('Cache-Control', 'no-store')
  if (!w.konto.admin) return json(res, 403, { ok: false, meldung: 'Benutzer verwalten dürfen nur Praxis-Admins.' })
  const clientId = w.konto.clientId
  if (req.method === 'GET') {
    const c = await pvsConnector(req, { ...w, praxen: null }, 'hkp').catch(() => null)
    if (c?.rufen && c.id === 'dampsoft') {
      const r = await c.rufen<{ items?: PraxisInfo[] }>('/praxen', { ms: 15_000 }).catch(() => null)
      const praxen = (r?.ok ? r.daten.items ?? [] : []).filter((p) => praxisNr(p.nummer) !== null && (p.patienten ?? 0) > 0)
        .map((p) => ({ nummer: p.nummer, name: String(p.name ?? '').slice(0, 80), kzvNr: String(p.kzvNr ?? '').slice(0, 20), patienten: Number(p.patienten) || 0 }))
      if (praxen.length) {
        await sitzungExklusiv(async () => {
          const z = await zugaengeLesen()
          z.mandanten[clientId] ??= { mandant: w.mandant }
          for (const eintrag of Object.values(z.mandanten)) if (eintrag.mandant === w.mandant) eintrag.praxen = praxen
          await jsonSchreiben(ZUGAENGE, z)
        })
      }
    }
    const z = await zugaengeLesen()
    // Mehrere Pickadoc-Praxen können sich eine Ablage teilen (z. B. Klinik und Praxisgemeinschaft)
    const benutzer = Object.entries(z.benutzer).filter(([, b]) => mandantVon(z, b) === w.mandant)
      .map(([uid, b]) => ({ uid, email: b.email, name: b.name, role: b.role, praxen: praxenVon(z, { uid, clientId: b.clientId, email: b.email }), zuletzt: b.zuletzt, ich: uid === w.konto.uid }))
      .sort((a, b) => a.email.localeCompare(b.email))
    return json(res, 200, { ok: true, praxen: praxenZurAnzeige(z, clientId, (await einstellungenImVerbund(pvsOrt(w))).pvs), benutzer })
  }
  if (req.method !== 'PUT' || !eigeneSeite(req)) return json(res, 405, { ok: false })
  const b = JSON.parse(await lesenBody(req, 2000)) as { uid?: unknown; praxen?: unknown }
  const uid = String(b.uid ?? '')
  const praxen = b.praxen === null ? null : Array.isArray(b.praxen) ? [...new Set(b.praxen.map(praxisNr).filter((n): n is number => n !== null))].sort() : undefined
  if (praxen === undefined) return json(res, 400, { ok: false })
  return sitzungExklusiv(async () => {
    const z = await zugaengeLesen()
    const ziel = z.benutzer[uid]
    if (!ziel || mandantVon(z, ziel) !== w.mandant) return json(res, 404, { ok: false, meldung: 'Diesen Benutzer gibt es in Ihrer Praxis nicht.' })
    if (praxen === null) delete ziel.praxen
    else ziel.praxen = praxen
    await jsonSchreiben(ZUGAENGE, z)
    json(res, 200, { ok: true })
  })
}

// ---------- HKP-Register in MAS ----------

/** MAS läuft am Praxis-PC; PlanR auf dem Server erreicht es über PLANR_MAS (z. B. https://mas.pickadoc-tunnel.com). */
const MAS = `${process.env.PLANR_MAS?.trim().replace(/\/+$/, '') || 'http://127.0.0.1:4000'}/planr`
interface HkpDoc { id?: string; status?: string; version?: number; aktualisiert?: string; planJson?: string; dateien?: { id?: string; art?: string }[] }

/** HKP-Register des Mandanten (zugaenge.json, sonst die eigene Pickadoc-Praxis) – nie das einer anderen */
const mas = (w: Wer, pfad: string, init: { method?: string; body?: unknown } = {}) => masPlanr(w, `/hkp${pfad}`, init)

async function masPlanr(w: Wer, pfad: string, init: { method?: string; body?: unknown; ms?: number } = {}): Promise<{ ok: boolean; status: number; daten: Record<string, unknown> }> {
  const key = masSchluessel()
  if (!key) return { ok: false, status: 503, daten: { message: 'HKP-Register nicht erreichbar (kein PlanR-Schlüssel).' } }
  const [weg, q = ''] = pfad.split('?')
  const query = new URLSearchParams(q)
  query.set('clientId', w.register)
  const r = await fetch(`${MAS}${weg}?${query}`, {
    method: init.method ?? 'GET',
    headers: { 'X-PlanR-Key': key, 'Content-Type': 'application/json' },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
    signal: AbortSignal.timeout(init.ms ?? 6000),
  })
  return { ok: r.ok, status: r.status, daten: await r.json().catch(() => ({})) as Record<string, unknown> }
}

/** HKPs der eigenen Praxen. Die Register-Kennung bleibt, die sichtbare Nummer ist HKP-Jahr-A001. */
async function hkpSchein(mandant: string, karten: PlanKarte[]): Promise<PlanKarte[]> {
  const datei = `${ORDNER}/mandanten/${mandant}/hkp-nummern.json`
  const buch = await jsonLesen<Record<string, string>>(datei, {})
  const belegt = new Set(Object.values(buch).filter((n) => typeof n === 'string'))
  let neu = false
  const offen = karten.filter((k) => !buch[k.nummer]).sort((a, b) => a.geaendert.localeCompare(b.geaendert))
  for (const k of offen) {
    const jahr = Number(k.geaendert.slice(0, 4)) || new Date().getFullYear()
    let lauf = 1
    let nr = planNummer('HKP', lauf, jahr)
    while (belegt.has(nr) && lauf < 20000) nr = planNummer('HKP', ++lauf, jahr)
    buch[k.nummer] = nr
    belegt.add(nr)
    neu = true
  }
  if (neu) await jsonSchreiben(datei, buch)
  return karten.map((k) => ({ ...k, schein: buch[k.nummer] || nummerMitReihe(k.nummer) }))
}

async function hkpsAusMas(w: Wer): Promise<PlanKarte[] | null> {
  try {
    const r = await mas(w, '?link=1')
    if (!r.ok) return null
    const liste = (Array.isArray(r.daten.hkps) ? r.daten.hkps : []) as (Parameters<typeof hkpKarten>[0][number] & { praxis?: unknown })[]
    const karten = hkpKarten(liste.filter((h) => darfSehen(w.praxen, praxisNr(h.praxis) ?? undefined, w.haupt)))
    return hkpSchein(w.mandant, karten)
  } catch {
    return null
  }
}

interface Berechtigung {
  erlaubt: boolean; mas: boolean; planr: boolean; clara: 'voll' | 'planr' | 'aus'; doku: boolean
  /** Gekoppelte Konten: die Clara dieses Kontos (praxis) gilt auch hier. clara bleibt die eigene Buchung. */
  claraVerbund?: { praxis: string; stufe: 'voll' | 'planr' }
}
const berechtigungen = new Map<string, { b: Berechtigung; zeit: number }>()

/**
 * Darf diese Pickadoc-Praxis PlanR nutzen (MAS gebucht oder PlanR-Abo)? MAS kennt das Billing.
 * null = MAS gerade nicht erreichbar und kein Stand der letzten 24 Stunden bekannt.
 */
async function berechtigung(clientId: string): Promise<Berechtigung | null> {
  const alt = berechtigungen.get(clientId)
  if (alt && Date.now() - alt.zeit < 10 * 60_000) return alt.b
  try {
    const key = masSchluessel()
    const r = await fetch(`${MAS}/berechtigung?clientId=${encodeURIComponent(clientId)}`, {
      headers: { 'X-PlanR-Key': key }, signal: AbortSignal.timeout(5000),
    })
    const d = await r.json() as Partial<Berechtigung> & { ok?: boolean }
    if (!r.ok || !d.ok) throw new Error(`berechtigung ${r.status}`)
    const cv = d.claraVerbund
    const b: Berechtigung = {
      erlaubt: d.erlaubt === true, mas: d.mas === true, planr: d.planr === true, clara: d.clara === 'voll' || d.clara === 'planr' ? d.clara : 'aus', doku: d.doku === true,
      ...(cv && typeof cv.praxis === 'string' && cv.praxis && (cv.stufe === 'voll' || cv.stufe === 'planr') ? { claraVerbund: { praxis: cv.praxis, stufe: cv.stufe } } : {}),
    }
    berechtigungen.set(clientId, { b, zeit: Date.now() })
    return b
  } catch {
    return alt && Date.now() - alt.zeit < 24 * 3600_000 ? alt.b : null
  }
}
/** Nach Koppeln und Entkoppeln: für alle Konten der Kopplung neu bei MAS fragen, wessen Clara gilt. */
const kopplungVergessen = (z: Zugaenge, ...konten: string[]) => {
  for (const k of konten) berechtigungen.delete(k)
  for (const id of Object.keys(z.mandanten)) if (konten.includes(verbundVon(z, id)?.haupt ?? '')) berechtigungen.delete(id)
}
const NICHT_GEBUCHT = 'PlanR ist für Ihre Praxis nicht gebucht. Es ist in Pickadoc MAS enthalten oder einzeln unter planr.pickadoc.de buchbar.'

/** Ein HKP – nur, wenn er zu den Praxen des Angemeldeten gehört */
const hkpHolen = async (w: Wer, id: string): Promise<HkpDoc | null> => {
  const r = await mas(w, `/${encodeURIComponent(id)}`)
  const h = r.ok ? (r.daten.hkp as HkpDoc & { praxis?: unknown }) : null
  return h && darfSehen(w.praxen, praxisNr(h.praxis) ?? undefined, w.haupt) ? h : null
}

/** Geschriebene HKPs liegen im Register, nicht in inhalte.json. Die Schritte kommen aus den gespeicherten Positionen. */
const hkpSchrittCache = new Map<string, Schritte>()
async function hkpSchritte(w: Wer, id: string, stand = ''): Promise<Schritte | null> {
  const key = `${w.mandant}|${id}|${stand}`
  const da = stand ? hkpSchrittCache.get(key) : undefined
  if (da) return da
  const h = await hkpHolen(w, id)
  if (!h) return null
  const schritte = behandlungsschritte(positionenAusHkp(h.planJson))
  if (stand) {
    hkpSchrittCache.set(key, schritte)
    if (hkpSchrittCache.size > 200) {
      const erst = hkpSchrittCache.keys().next().value
      if (erst) hkpSchrittCache.delete(erst)
    }
  }
  return schritte
}

/**
 * HKP-Planer → Register (/api/register/…): wie MAS /planr/…, aber mit der PlanR-Sitzung statt dem MAS-Schlüssel.
 * Register des Mandanten, nur HKPs der eigenen Praxen; neue HKPs bekommen Praxis-Stempel und Bearbeiter.
 */
async function registerEndpunkt(req: IncomingMessage, res: ServerResponse, url: string, w: Wer) {
  res.setHeader('Cache-Control', 'no-store')
  const weg = url.slice('/api/register'.length)
  const id = weg.match(/^\/hkp\/([A-Za-z0-9_-]{1,80})(?:\/|$)/)?.[1]
  const weiter = (r: { status: number; daten: Record<string, unknown> }) => json(res, r.status, r.daten)
  const body = async () => req.method === 'GET' ? undefined : JSON.parse((await lesenBody(req, 4_000_000)) || '{}') as Record<string, unknown>
  if (req.method === 'GET' && weg === '/status') return weiter(await masPlanr(w, '/status'))
  if (req.method === 'POST' && weg === '/praxis') return weiter(await masPlanr(w, '/praxis', { method: 'POST', body: await body() }))
  if (weg === '/hkp' && req.method === 'GET') {
    const r = await mas(w, '')
    if (!r.ok) return weiter(r)
    const liste = (Array.isArray(r.daten.hkps) ? r.daten.hkps : []) as { praxis?: unknown }[]
    return json(res, 200, { ...r.daten, hkps: liste.filter((h) => darfSehen(w.praxen, praxisNr(h.praxis) ?? undefined, w.haupt)) })
  }
  if (weg === '/hkp' && req.method === 'POST') {
    if (w.praxen?.length === 0) return json(res, 403, { ok: false, message: 'Ihr Zugang ist noch keiner Praxis zugeordnet.' })
    if (!await exklusiv(() => testaboMerken(w.konto.clientId, 1))) return json(res, 409, { ok: false, testaboVoll: true, message: TESTABO_VOLL })
    const r = await mas(w, '', { method: 'POST', body: { ...await body(), praxis: stempel(w), wer: w.konto.email } })
    if (!r.ok) await exklusiv(() => testaboMerken(w.konto.clientId, -1))
    return weiter(r)
  }
  if (!id) return json(res, 404, { ok: false, error: 'nicht_gefunden' })
  if (!(await hkpHolen(w, id))) return json(res, 404, { ok: false, error: 'nicht_gefunden' })
  const rest = weg.slice(`/hkp/${id}`.length)
  if (req.method === 'GET' && (rest === '' || /^\/datei\/[A-Za-z0-9_-]{1,80}$/.test(rest))) return weiter(await mas(w, `/${id}${rest}`))
  if (req.method === 'PUT' && rest === '') return weiter(await mas(w, `/${id}`, { method: 'PUT', body: { ...await body(), wer: w.konto.email } }))
  json(res, 404, { ok: false, error: 'nicht_gefunden' })
}

/** Status eines HKP im MAS-Register setzen; `nurVon` schützt vor Überschreiben eines inzwischen geänderten Stands. */
async function hkpStatus(w: Wer, id: string, status: string, nurVon: string[]): Promise<{ ok: boolean; vorher?: string; meldung?: string }> {
  const h = await hkpHolen(w, id)
  if (!h) return { ok: false, meldung: 'HKP nicht gefunden.' }
  const vorher = String(h.status ?? '')
  if (!nurVon.includes(vorher)) return { ok: false, vorher, meldung: `Der HKP ist ${vorher.replace(/_/g, ' ')} und kann hier nicht geändert werden.` }
  const p = await mas(w, `/${encodeURIComponent(id)}`, { method: 'PUT', body: { status, version: h.version } })
  return p.ok ? { ok: true, vorher } : { ok: false, vorher, meldung: 'Der HKP wurde inzwischen geändert – Seite neu laden.' }
}

// ---------- Antworten ----------

function json(res: ServerResponse, status: number, daten: unknown) {
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.end(JSON.stringify(daten))
}

/** Plan aus der Übersicht löschen. HKPs werden im Register verworfen, die übrigen begraben. */
const sichtbar = (w: Wer, k: { praxis?: number }) => darfSehen(w.praxen, k.praxis, w.haupt)
/** Stempel für neue Pläne: die Praxis des Benutzers, bei mehreren die erste (null = alle → Hauptpraxis) */
const stempel = (w: Wer) => (w.praxen?.length ? w.praxen[0] : w.haupt)

async function loeschen(w: Wer, modul: string, nummer: string, res: ServerResponse) {
  const m = w.mandant
  if (modul === 'hkp') {
    const r = await hkpStatus(w, nummer, 'verworfen', HKP_VERWERFBAR)
    if (!r.ok) return json(res, 409, { ok: false, meldung: r.meldung })
    const karte = kartePrüfen({ modul: 'hkp', kuerzel: 'HKP', art: 'Kasse', nummer, patient: '', betrag: 0, status: r.vorher, geaendert: new Date().toISOString(), praxis: stempel(w) })
    if (karte) await graeberSchreiben(m, grabAnlegen(await graeberLesen(m), karte))
    return json(res, 200, { ok: true })
  }
  const datei = await dateiLesen(m)
  const karte = datei.find((k) => k.modul === modul && k.nummer === nummer && sichtbar(w, k))
  if (!karte) return json(res, 404, { ok: false, meldung: 'Plan nicht gefunden.' })
  await graeberSchreiben(m, grabAnlegen(await graeberLesen(m), karte))
  await dateiSchreiben(m, datei.filter((k) => k !== karte))
  await jsonSchreiben(ABLAGE(m, 'eingang'), (await eingangLesen(m)).filter((e) => !(e.modul === modul && e.nummer === nummer)))
  json(res, 200, { ok: true })
}

async function zurueckholen(w: Wer, modul: string, nummer: string, res: ServerResponse) {
  const m = w.mandant
  const graeber = await graeberLesen(m)
  const grab = graeber.find((g) => g.modul === modul && g.nummer === nummer && sichtbar(w, g.karte))
  if (!grab) return json(res, 404, { ok: false, meldung: 'Nichts zum Zurückholen.' })
  if (modul === 'hkp') {
    const r = await hkpStatus(w, nummer, grab.karte.status, ['verworfen'])
    if (!r.ok) return json(res, 409, { ok: false, meldung: r.meldung })
  } else {
    const datei = await dateiLesen(m)
    await dateiSchreiben(m, modulErsetzen(datei, modul, [grab.karte, ...datei.filter((k) => k.modul === modul && k.nummer !== nummer)]))
  }
  await graeberSchreiben(m, graeber.filter((g) => g !== grab))
  json(res, 200, { ok: true })
}

async function exportieren(w: Wer, modul: string, nummer: string, res: ServerResponse) {
  if (modul === 'hkp') {
    const h = await hkpHolen(w, nummer)
    const karte = h ? hkpKarten([h])[0] : undefined
    if (!h || !karte) return json(res, 404, { ok: false, meldung: 'HKP nicht gefunden.' })
    return json(res, 200, { ok: true, datei: planDateiAus(karte, JSON.parse(h.planJson || '{}')) })
  }
  const karte = (await dateiLesen(w.mandant)).find((k) => k.modul === modul && k.nummer === nummer && sichtbar(w, k))
  const inhalt = (await inhalteLesen(w.mandant))[schluessel(modul, nummer)]
  if (!karte) return json(res, 404, { ok: false, meldung: 'Plan nicht gefunden.' })
  if (!inhalt) return json(res, 409, { ok: false, meldung: 'Den Planinhalt kennt die Übersicht noch nicht – den Planer einmal öffnen, dann klappt der Export.' })
  json(res, 200, { ok: true, datei: planDateiAus(karte, inhalt.plan) })
}

/** Wenige Anfragen zugleich, Ergebnisse in der Reihenfolge der Liste */
async function nacheinander<T, R>(liste: T[], zugleich: number, fn: (x: T) => Promise<R>): Promise<R[]> {
  const aus = new Array<R>(liste.length)
  let i = 0
  await Promise.all(Array.from({ length: Math.min(zugleich, liste.length) }, async () => {
    while (i < liste.length) {
      const n = i++
      aus[n] = await fn(liste[n])
    }
  }))
  return aus
}

/**
 * Sicherung für den PC des Nutzers: alle Pläne, die er sieht, mit Inhalt als eine Datei (src/sicherung.ts) – dazu
 * der Papierkorb und Pläne, die unter ihrer Nummer ersetzt wurden. HKPs liegen im Register (MAS) und werden einzeln
 * geholt, außerhalb der Warteschlange; ist das Register nicht erreichbar oder dauert es zu lange, stehen sie ohne
 * Inhalt als Zeile in der Sicherung. Hier wird nur gelesen.
 */
async function sichern(w: Wer, res: ServerResponse) {
  const m = w.mandant
  const stand = await exklusiv(async () => ({
    karten: (await dateiLesen(m)).filter((k) => k.modul !== 'hkp' && sichtbar(w, k)),
    inhalte: await inhalteLesen(m), graeber: await graeberLesen(m), ersetzt: await ersetztLesen(m),
    hkps: (await hkpsAusMas(w)) ?? [],
  }))
  const da = new Set(stand.karten.map((k) => schluessel(k.modul, k.nummer)))
  const plaene: SicherungTeil[] = stand.karten.map((karte) => ({ karte, plan: stand.inhalte[schluessel(karte.modul, karte.nummer)]?.plan }))
  // Der Inhalt unter dem Schlüssel gehört zum gelöschten Plan nur, solange kein neuer Plan die Nummer trägt.
  const papierkorb: SicherungTeil[] = stand.graeber.filter((g) => g.modul !== 'hkp' && sichtbar(w, g.karte) && !da.has(schluessel(g.modul, g.nummer)))
    .flatMap((g) => {
      const karte = kartePrüfen(g.karte)
      return karte ? [{ karte, plan: stand.inhalte[schluessel(g.modul, g.nummer)]?.plan, am: g.am }] : []
    })
  const ersetzt: SicherungTeil[] = stand.ersetzt.filter((e) => e && e.modul !== 'hkp' && e.karte && sichtbar(w, e.karte))
    .flatMap((e) => {
      const karte = kartePrüfen(e.karte)
      return karte ? [{ karte, plan: (e.inhalt as { plan?: unknown } | undefined)?.plan, am: e.am }] : []
    })
  const ende = Date.now() + 40_000
  const hkps = await nacheinander(stand.hkps, 5, async (karte): Promise<SicherungTeil> => {
    if (Date.now() > ende) return { karte }
    try {
      const h = await hkpHolen(w, karte.nummer)
      return { karte, plan: h?.planJson ? JSON.parse(h.planJson) : undefined }
    } catch {
      return { karte }
    }
  })
  json(res, 200, { ok: true, sicherung: sicherungAus({ plaene: [...plaene, ...hkps], papierkorb, ersetzt }) })
}

/** Befund-Datei (KZBV-Kürzel), die Clara beim Anlegen an den HKP gehängt hat */
async function befundLaden(w: Wer, modul: string, nummer: string, res: ServerResponse) {
  if (modul !== 'hkp') return json(res, 404, { ok: false, meldung: 'Nur HKPs haben eine Befund-Datei.' })
  const h = await hkpHolen(w, nummer)
  if (!h) return json(res, 404, { ok: false, meldung: 'HKP nicht gefunden.' })
  const dateiId = befundDateiVon(h)
  if (!dateiId) return json(res, 404, { ok: false, meldung: 'An diesem HKP hängt keine Befund-Datei.' })
  const r = await mas(w, `/${encodeURIComponent(nummer)}/datei/${encodeURIComponent(dateiId)}`)
  const datei = r.daten.datei as { name?: unknown; inhalt?: unknown } | undefined
  if (!r.ok || typeof datei?.inhalt !== 'string') return json(res, 404, { ok: false, meldung: 'Die Befund-Datei ist gerade nicht abrufbar.' })
  json(res, 200, { ok: true, befund: { name: String(datei.name ?? 'Befund.json'), inhalt: datei.inhalt } })
}

// ---------- Export ins PVS (pvsConnectoR) ----------

/** Direkt an diesem PC (nicht über den Tunnel) */
function amPraxisPc(req: IncomingMessage) {
  const host = String(req.headers.host ?? '').split(':')[0]
  const lokal = ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress ?? '')
  // Hinter Caddy (planr.pickadoc.de) kommt alles von 127.0.0.1 – das ist kein Praxis-PC
  const weitergeleitet = !!req.headers['cf-connecting-ip'] || !!req.headers['x-forwarded-for']
  return lokal && !weitergeleitet && host !== TUNNEL_HOST && ['127.0.0.1', 'localhost', '[::1]'].includes(host)
}

const hub = new AgentHub()

const agentenLesen = async () => {
  const roh = await jsonLesen<unknown>(AGENTEN, {})
  return (roh && typeof roh === 'object' && !Array.isArray(roh) ? roh : {}) as AgentListe
}

async function accessEinstellung(): Promise<AccessEinstellung | null> {
  const datei = await jsonLesen<Partial<AccessEinstellung>>(CF_ACCESS, {})
  const team = String(process.env.CF_ACCESS_TEAM ?? datei.team ?? '').trim()
  const aud = String(process.env.CF_ACCESS_AUD ?? datei.aud ?? '').trim()
  return /^[a-z0-9-]{1,63}$/.test(team) && /^[0-9a-f]{64}$/.test(aud) ? { team, aud } : null
}

async function anmeldung(req: IncomingMessage) {
  const cfg = await accessEinstellung()
  const token = String(req.headers['cf-access-jwt-assertion'] ?? '')
  if (!cfg || !token) return null
  return accessPruefen(token, cfg, () => accessSchluessel(cfg.team)).catch(() => null)
}

type Rufer = <T>(pfad: string, init?: { method?: 'GET' | 'POST'; body?: unknown; ms?: number; headers?: Record<string, string> }) =>
  Promise<{ ok: boolean; status: number; daten: T & { error?: string } }>

/** Die Bridge bzw. der Connector liefert nur Patienten dieser DS-Win-Praxen (fehlt der Kopf: alle). */
const praxenKopf = (praxen: number[] | null): Record<string, string> => (praxen === null ? {} : { 'X-DSWin-Praxen': praxen.join(',') || '0' })

const agentRufer = (mandant: string, praxen: number[] | null): Rufer => async <T,>(pfad: string, init: Parameters<Rufer>[1] = {}) => {
  const method = init.method ?? 'GET'
  if (!auftragErlaubt(method, pfad)) throw new Error('auftrag_nicht_erlaubt')
  const start = Date.now()
  const r = await hub.rufen(mandant, { method, pfad, body: init.body, headers: { ...init.headers, ...praxenKopf(praxen) }, ms: init.ms ?? 10_000 })
    .catch((e: Error) => { bridgeMelden(mandant, `${method} ${pfad.split('?')[0]}: ${e.message} nach ${Math.round((Date.now() - start) / 1000)} s`); throw e })
  if (Date.now() - start > 5000) console.log('[planr] Bridge', mandant, method, pfad.split('?')[0], '->', r.status, 'nach', Math.round((Date.now() - start) / 1000), 's')
  if (!r.ok) bridgeMelden(mandant, `${method} ${pfad.split('?')[0]} -> ${r.status} ${String((r.daten as { error?: unknown }).error ?? '').slice(0, 160)}`)
  return r as { ok: boolean; status: number; daten: T & { error?: string } }
}

/** Praxiskopf der Planer: gepflegte Daten je Praxis-Nr. (praxisdaten.json), sonst Buchung und PVS-Praxisname */
const PRAXISDATEN = (m: string) => `${ORDNER}/mandanten/${m}/praxisdaten.json`
const PRAXIS_FELDER = ['name', 'zahnarzt', 'strasse', 'plz', 'ort', 'telefon', 'email', 'zahnarztNr', 'abrechnungsNr'] as const
async function praxisdaten(res: ServerResponse, w: Wer) {
  const z = await zugaengeLesen()
  const nr = w.praxen?.[0] ?? w.haupt
  const gepflegt = (await jsonLesen<Record<string, Record<string, unknown>>>(PRAXISDATEN(w.mandant), {}))?.[String(nr)] ?? {}
  const b = await buchungFuer(z, w.konto.clientId).catch(() => null)
  const pvsName = z.mandanten[w.konto.clientId]?.praxen?.find((p) => p.nummer === nr)?.name ?? ''
  const roh: Record<string, unknown> = {
    ...(b ? { name: b.praxis.name, strasse: b.praxis.strasse, plz: b.praxis.plz, ort: b.praxis.ort, telefon: b.praxis.telefon, email: b.praxis.email } : {}),
    ...(pvsName ? { zahnarzt: pvsName } : {}),
    ...gepflegt,
  }
  const praxis = Object.fromEntries(PRAXIS_FELDER.map((k) => [k, typeof roh[k] === 'string' ? (roh[k] as string).trim() : '']).filter(([, v]) => v))
  const kopf = String(praxis.zahnarzt ?? '')
  let arzt = await arztAusPickadoc(w.konto.clientId, w.konto.uid, kopf).catch(() => null)
  if (!arzt?.signatur && w.register && w.register !== w.konto.clientId) {
    const fremd = await arztDerPraxis(w.register, arzt?.name || kopf).catch(() => null)
    arzt = signaturVonVerknuepft(arzt, fremd)
  }
  json(res, 200, { ok: true, nummer: nr, praxis, ...(arzt ? { arzt: { name: arzt.name, signatur: arzt.signatur } } : {}) })
}

/** Privatpläne mit „Versenden“ im Planer */
const MIT_VERSAND = new Set(['privat-kb', 'privat-kv', 'privat-impl', 'privat-kons', 'privat-par', 'privat-kfo'])
interface VersandVermerk { am: string; an: string; weg: 'nadine' | 'mailprogramm' }
const versendetLesen = async (m: string) => {
  const roh = await jsonLesen<unknown>(ABLAGE(m, 'versendet'), {})
  return (roh && typeof roh === 'object' && !Array.isArray(roh) ? roh : {}) as Record<string, VersandVermerk>
}
interface TerminVermerk { iso: string; behandler: string; grund: string; minuten: number; am: string; appointmentId?: string; locationId?: string }
const termineLesen = async (m: string) => {
  const roh = await jsonLesen<unknown>(ABLAGE(m, 'termine'), {})
  return (roh && typeof roh === 'object' && !Array.isArray(roh) ? roh : {}) as Record<string, TerminVermerk>
}

async function refreshHolen(req: IncomingMessage): Promise<string> {
  const token = sitzungsToken(req)
  if (!token) return ''
  const s = await sitzungExklusiv(async (liste) => sitzungFinden(liste, token))
  return s?.erneuern ?? ''
}

/** Gelöschte oder verschobene CalendR-Termine aus der Planliste nehmen. Bei Ausfall bleibt der Vermerk. */
async function termineAbgleichen(req: IncomingMessage, w: Wer, liste: PlanKarte[], termine: Record<string, TerminVermerk>): Promise<Record<string, TerminVermerk> | null> {
  const offen = liste.filter((k) => termine[schluessel(k.modul, k.nummer)]?.iso)
  if (!offen.length) return null
  const token = await idTokenHolen(await refreshHolen(req))
  if (!token) return null
  const stand = await kalenderStand(w.konto.clientId).catch(() => null)
  const orte = [...new Set((stand?.behandler ?? []).map((k) => k.locationId))]
  const neu = { ...termine }
  let geaendert = false
  await Promise.all(offen.map(async (k) => {
    const key = schluessel(k.modul, k.nummer)
    const alt = neu[key]
    if (!alt) return
    const fund = await terminNachsehen(token, w.konto.clientId, alt, k.patient || '', orte).catch(() => 'unbekannt' as const)
    if (fund === 'unbekannt') return
    const danach = vermerkNachKalender(alt, fund)
    if (danach === alt) return
    geaendert = true
    if (danach) neu[key] = danach
    else {
      delete neu[key]
      console.log('[planr] Termin weg', key)
    }
  }))
  return geaendert ? neu : null
}
const versandText = (v: VersandVermerk) => {
  const am = new Date(v.am).toLocaleString('de-DE', { timeZone: 'Europe/Berlin', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })
  return v.weg === 'nadine' ? `Am ${am} über Nadine an ${v.an || 'den Patienten'} gesendet` : `Am ${am} als Mail an ${v.an || 'den Patienten'} vorbereitet (Mailprogramm)`
}

const vermerkeLesen = async () => {
  const roh = await jsonLesen<unknown>(PVS_VERMERKE, {})
  return (roh && typeof roh === 'object' && !Array.isArray(roh) ? roh : {}) as Record<string, PvsVermerk>
}

async function connector<T>(basis: string, pfad: string, init: { method?: string; body?: unknown; ms?: number; headers?: Record<string, string> } = {}) {
  const r = await fetch(`${basis}${pfad}`, {
    method: init.method ?? 'GET',
    headers: { Accept: 'application/json', ...(init.body === undefined ? {} : { 'Content-Type': 'application/json' }), ...init.headers },
    body: init.body === undefined ? undefined : JSON.stringify(init.body),
    signal: AbortSignal.timeout(init.ms ?? 10_000),
  })
  return { ok: r.ok, status: r.status, daten: await r.json().catch(() => ({})) as T & { error?: string } }
}

/**
 * Jede Übergabe ans Praxisprogramm als eigene Datei: was genau gesendet wurde und was das PVS geantwortet hat.
 * Liegt neben den Plänen (data/pvs-ablage/<Praxis>/), wird nie überschrieben und geht mit in die Datensicherung.
 */
async function pvsAblegen(w: Wer, c: PvsWeg, art: string, patientId: string, gesendet: unknown, antwort: unknown, bezug?: string) {
  const am = new Date().toISOString()
  const datei = `${ORDNER}/pvs-ablage/${w.mandant}/${am.replace(/[:.]/g, '-')}-${art}-${patientId}.json`
  try {
    await mkdir(dirname(datei), { recursive: true })
    await writeFile(datei, JSON.stringify({ am, von: w.konto.name, pvs: c.id, art, patientId, bezug, gesendet, antwort }, null, 1), { flag: 'wx' })
  } catch (e) {
    console.error('[planr] PVS-Ablage nicht geschrieben', datei, e instanceof Error ? e.message : e)
  }
}

/** Holt das PVS-Fenster nach vorn, damit der Plan dort gleich geöffnet werden kann. */
function pvsNachVorn(pvs: string) {
  const prozess = ({ dens: 'DensOffice', dampsoft: 'dswin', 'cgm-z1pro': 'z1men' } as Record<string, string>)[pvs]
  if (!prozess) return
  const befehl = `$p = Get-Process ${prozess} -ErrorAction SilentlyContinue | Select-Object -First 1; if ($p) { (New-Object -ComObject WScript.Shell).AppActivate($p.Id) | Out-Null }`
  try {
    spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', befehl], { detached: true, stdio: 'ignore', windowsHide: true }).unref()
  } catch { /* Fenster bleibt, wo es ist */ }
}

/** Das längste Wort eines Namens: ältere Connectoren finden „Müller Lüdenscheid“ nicht als ein Suchwort. Ausgewählt wird danach über den vollen Namen. */
const suchwort = (name: string) => name.trim().split(/\s+/).reduce((a, b) => (b.length > a.length ? b : a), '')

/** Patient des Plans im PVS: genau ein Treffer nach Name (und Geburtsdatum), sonst eine Meldung mit HTTP-Status. */
async function pvsPatient(c: PvsWeg, patient: PlanPatient, fremd = false): Promise<{ id?: string; status?: number; meldung?: string }> {
  const gesucht = fremd ? NACHSTELL_PATIENT : patient
  const vorname = String(gesucht.vorname ?? '').trim(), nachname = String(gesucht.name ?? '').trim()
  const q = c.id === 'dampsoft' ? new URLSearchParams({ q: suchwort(nachname || vorname), limit: '100' }) : new URLSearchParams({ firstName: vorname, lastName: nachname })
  const suche = await c.rufen!<{ items?: PvsZeile[] }>(`/patients?${q}`)
  if (!suche.ok) return { status: 502, meldung: `${c.name}: ${suche.daten.error ?? `Patientensuche fehlgeschlagen (HTTP ${suche.status}).`}` }
  const treffer = (suche.daten.items ?? []).map((t) => ({ ...t, id: String(t.id ?? t.patientNumber ?? '') }))
  const wahl = patientWaehlen(treffer, patient, c.name!)
  return wahl.id ? { id: wahl.id } : { status: 409, meldung: wahl.fehler }
}

/** Privat-ZE, Implantologie, Kons und Füllungs-MKV: die beim Speichern gerechnete Fassung als Plan(e) in DS-Win anlegen. */
async function planInsPvs(req: IncomingMessage, w: Wer, modul: string, nummer: string, res: ServerResponse) {
  const art = PVS_PLANER[modul]
  const karte = (await dateiLesen(w.mandant)).find((k) => k.modul === modul && k.nummer === nummer)
  if (!karte || !sichtbar(w, karte)) return json(res, 404, { ok: false, meldung: 'Plan nicht gefunden.' })
  if (!karte.status || karte.status === 'entwurf' || karte.status === 'wartet_auf_freigabe') {
    return json(res, 409, { ok: false, meldung: 'Ein Entwurf kann nicht ins Praxisprogramm übertragen werden. Bitte zuerst freigeben.' })
  }
  let inhalt = (await inhalteLesen(w.mandant))[schluessel(modul, nummer)]
  let plaene = pvsFassung(inhalt?.pvs)
  // Per Sprache freigegeben, Fassung fehlt: der unsichtbare Planer rechnet sie jetzt (wie am PC beim Speichern).
  const lauf = inhalt && !plaene ? pdfErzeugen(w, modul, nummer) : null
  if (lauf) {
    await Promise.race([lauf, new Promise((r) => setTimeout(r, PDF_WARTEN_MS))]).catch(() => undefined)
    inhalt = (await inhalteLesen(w.mandant))[schluessel(modul, nummer)]
    plaene = pvsFassung(inhalt?.pvs)
  }
  if (!inhalt || !plaene) {
    return json(res, 409, { ok: false, meldung: `Für diesen ${art} liegt noch keine Fassung fürs Praxisprogramm vor – den Plan im Planer öffnen und einmal speichern.` })
  }
  const c = await pvsConnector(req, w)
  if (!c.rufen) return wegFehler(res, c)
  if (!c.id || !planInsPvsMoeglich(c.id, modul)) return json(res, 400, { ok: false, meldung: `${art}e gehen bisher nicht nach ${c.name}.` })
  const nr = c.id === 'dens' ? 'Kostenvoranschlag Nr.' : 'Plan Nr.'

  const patient = (inhalt.plan.patient ?? {}) as PlanPatient
  const fremd = nachstellen(w.sudo, w.ort, c.id)
  const angelegt: number[] = []
  const hinweise: string[] = []
  try {
    const wahl = await pvsPatient(c, patient, fremd)
    if (!wahl.id) return json(res, wahl.status ?? 409, { ok: false, meldung: wahl.meldung })
    for (const voll of plaene) {
      // Dieselbe Folge wie die Behandlungsschritte. Überschriften gibt es nur auf der Rechnung, nicht in dieser Übergabe.
      // Die Sitzung gehört den Behandlungsschritten, das Praxisprogramm kennt das Feld nicht.
      const roh = Array.isArray(voll.positionen) ? voll.positionen as Record<string, unknown>[] : []
      const geordnet = {
        ...voll,
        positionen: nachSchritten(roh, (p) => ({ ebene: String(p.ebene ?? ''), nr: String(p.nr ?? ''), sitzung: Number(p.sitzung) || 0 }), modul === 'privat-impl')
          .map(({ sitzung: _s, ...rest }) => rest),
      }
      const plan = c.id === 'dampsoft' ? dsWinPlanText(geordnet) : geordnet
      const anlage = await c.rufen<{ number?: number; label?: string; hinweise?: string[] }>(`/patients/${encodeURIComponent(wahl.id)}/plaene/import`, {
        method: 'POST', body: { json: JSON.stringify(plan) }, ms: SCHREIB_MS, headers: { 'X-DSWIN-EDIT': '1' },
      })
      if (!anlage.ok || typeof anlage.daten.number !== 'number') {
        const schon = angelegt.length ? ` Bereits angelegt: ${nr} ${angelegt.join(', ')}.` : ''
        return json(res, 422, { ok: false, meldung: `${c.name} hat den ${art} nicht übernommen: ${anlage.daten.error ?? `HTTP ${anlage.status}`}.${schon}` })
      }
      angelegt.push(anlage.daten.number)
      await pvsAblegen(w, c, 'plan', wahl.id, plan, anlage.daten, schluessel(modul, nummer))
      hinweise.push(...(anlage.daten.hinweise ?? []).map((h) => `${anlage.daten.label ?? 'Plan'} ${anlage.daten.number}: ${h}`))
    }
    const vermerk: PvsVermerk = { pvs: c.id, patientId: wahl.id, planNr: angelegt[0], ...(angelegt.length > 1 ? { plaene: angelegt } : {}), am: new Date().toISOString() }
    await jsonSchreiben(PVS_VERMERKE, { ...await vermerkeLesen(), [schluessel(modul, nummer)]: vermerk })
    if (!c.agent) pvsNachVorn(c.id)
    const wer = `${patient.vorname ?? ''} ${patient.name ?? ''}`.trim()
    const wo = fremd
      ? `${art} von ${wer} zum Nachstellen auf Max Mustermann (Nr. ${wahl.id}) in ${c.name} als ${nr} ${angelegt.join(' und ')} angelegt. Dort Max Mustermann öffnen und die Kostenvoranschläge neu laden.`
      : `${art} für ${wer} in ${c.name} als ${nr} ${angelegt.join(' und ')} angelegt. Dort: Patient (Nr. ${wahl.id}) öffnen und die ${c.id === 'dens' ? 'Kostenvoranschläge' : 'Planauswahl'} neu laden.`
    json(res, 200, {
      ok: true,
      meldung: wo + (hinweise.length ? ` Hinweise: ${hinweise.join(' ')}` : ''),
    })
  } catch (e) {
    json(res, 503, { ok: false, meldung: stumm(c, e) + (angelegt.length ? ` Bereits angelegt: ${nr} ${angelegt.join(', ')}.` : '') })
  }
}

async function insPvs(req: IncomingMessage, w: Wer, modul: string, nummer: string, res: ServerResponse) {
  if (PVS_PLANER[modul]) return planInsPvs(req, w, modul, nummer, res)
  if (modul !== 'hkp') return json(res, 400, { ok: false, meldung: 'Dieser Plan geht noch nicht ins Praxisprogramm.' })
  const c = await pvsConnector(req, w)
  if (!c.rufen) return wegFehler(res, c)
  const pvs = { id: c.id!, name: c.name! }

  const hkp = await hkpHolen(w, nummer)
  if (!hkp) return json(res, 404, { ok: false, meldung: 'HKP nicht gefunden.' })
  if (!hkp.status || hkp.status === 'entwurf' || hkp.status === 'wartet_auf_freigabe') {
    return json(res, 409, { ok: false, meldung: 'Ein Entwurf kann nicht ins Praxisprogramm übertragen werden. Bitte zuerst freigeben.' })
  }
  const r = await mas(w, `/${encodeURIComponent(nummer)}/rechnung`)
  if (!r.ok) return json(res, r.status === 404 ? 404 : 502, { ok: false, meldung: r.status === 404 ? 'HKP nicht gefunden.' : String(r.daten.message ?? 'Der HKP ließ sich in MAS nicht berechnen.') })
  const plan = r.daten.plan as { patient?: PlanPatient } & Record<string, unknown>
  const patient = plan.patient ?? {}

  const dampsoft = pvs.id === 'dampsoft'
  const fremd = nachstellen(w.sudo, w.ort, pvs.id)
  try {
    const wahl = await pvsPatient(c, patient, fremd)
    if (!wahl.id) return json(res, wahl.status ?? 409, { ok: false, meldung: wahl.meldung })

    // DS-Win nimmt HKPs nur über den Import-Endpunkt mit Schreibfreigabe an (Connector mit --enable-write).
    const ergebnis = r.daten.ergebnis as Record<string, unknown>
    const gesendet = hkpFuerPvs(plan, ergebnis, pvs.id)
    const anlage = await c.rufen<{ number?: number; hinweise?: string[] }>(`/patients/${encodeURIComponent(wahl.id)}/hkps${dampsoft ? '/import' : ''}`, {
      method: 'POST', body: { json: gesendet }, ms: SCHREIB_MS,
      headers: dampsoft ? { 'X-DSWIN-EDIT': '1' } : undefined,
    })
    if (!anlage.ok || typeof anlage.daten.number !== 'number') {
      return json(res, 422, { ok: false, meldung: `${pvs.name} hat den HKP nicht übernommen: ${anlage.daten.error ?? `HTTP ${anlage.status}`}` })
    }
    await pvsAblegen(w, c, 'hkp', wahl.id, JSON.parse(gesendet), anlage.daten, `hkp|${nummer}`)
    const vermerk: PvsVermerk = { pvs: pvs.id, patientId: wahl.id, planNr: anlage.daten.number, am: new Date().toISOString() }
    await jsonSchreiben(PVS_VERMERKE, { ...await vermerkeLesen(), [`hkp|${nummer}`]: vermerk })
    if (!c.agent) pvsNachVorn(pvs.id)
    const wer = `${patient.vorname ?? ''} ${patient.name ?? ''}`.trim()
    const dort = fremd
      ? `Nachgestellt auf Max Mustermann (Nr. ${wahl.id}). Dort die Pläne neu laden.`
      : dampsoft
      ? `Dort: Patient (Nr. ${wahl.id}) öffnen und die HKP-Auswahl neu laden.`
      : pvs.id === 'cgm-z1pro'
        ? `Dort: Patient (Nr. ${wahl.id}) öffnen und Plan ${vermerk.planNr} in der Planauswahl neu laden.`
        : `Dort: Patient (Nr. ${wahl.id}) → Prothetik → Plan ${vermerk.planNr} öffnen.`
    const zuSagen = [...(anlage.daten.hinweise ?? []), ...(zeileRNurGeplant(plan, ergebnis, pvs.id) ? [TEILPLANUNG_NUR_GEPLANT] : [])]
    const hinweise = zuSagen.length ? ` Hinweise: ${zuSagen.join(' ')}` : ''
    json(res, 200, { ok: true, meldung: `HKP ${fremd ? 'von' : 'für'} ${wer} in ${pvs.name} als Plan Nr. ${vermerk.planNr} angelegt. ${dort}${hinweise}` })
  } catch (e) {
    json(res, 503, { ok: false, meldung: stumm(c, e) })
  }
}

interface PvsWeg { id?: string; name?: string; agent?: boolean; rufen?: Rufer; fehler?: string; status?: number }

const wegFehler = (res: ServerResponse, c: PvsWeg) => json(res, c.status ?? 409, { ok: false, pvs: c.name, meldung: c.fehler })

const stumm = (c: PvsWeg, e?: unknown) => e instanceof Error && e.message === 'nicht_abgeholt'
  ? 'Die PlanR-Bridge holt keine Aufträge ab: Der Windows-Dienst „PlanR-Bridge“ auf dem Praxisrechner läuft nicht oder erreicht PlanR nicht. '
    + 'Bitte dort unter „Dienste“ prüfen bzw. C:\\ProgramData\\PlanR-Bridge\\agent.log ansehen – oder rufen Sie uns an: 0211 3029 3035.'
  : c.agent
    ? `Die PlanR-Bridge der Praxis antwortet nicht – läuft ${c.name} auf dem Server?`
    : `Der ${c.name}-Connector antwortet nicht – läuft er auf diesem PC?`

/**
 * Bridge des Mandanten; im Praxis-Verbund auch die einer gekoppelten Praxis – eine Bridge auf dem Praxisserver reicht.
 * Verbunden geht vor eingerichtet; null = im ganzen Verbund keine eingerichtet.
 */
async function bridgeFuer(mandant: string): Promise<{ m: string; stand: AgentStand | null } | null> {
  const [z, agenten, e] = await Promise.all([zugaengeLesen(), agentenLesen(), einstellungenImVerbund(mandant)])
  const eingerichtet = bridgeMandanten(z, mandant).filter((k) => agenten[k])
  // Mehrere Bridges im Verbund: die nehmen, die das eingestellte Praxisprogramm hat – nicht eine andere umstellen.
  const m = bridgeWaehlen(eingerichtet, e.pvs, (k) => hub.verbunden(k))
  if (!m) return null
  return { m, stand: hub.verbunden(m) }
}

/** Bridge am einzelnen PC gilt für die Praxis, für die sie eingerichtet wurde, und für die mit ihr gekoppelten */
async function ortErlaubt(mandant: string, ort: string) {
  const [z, agenten] = await Promise.all([zugaengeLesen(), agentenLesen()])
  return bridgeMandanten(z, mandant).some((m) => ortGueltig(agenten, m, ort))
}

/** PVS-Einstellung des Mandanten; hat die Haupt-Praxis noch keine, gilt die einer gekoppelten Praxis */
async function einstellungenImVerbund(mandant: string) {
  const [alle, z] = await Promise.all([jsonLesen<Record<string, unknown>>(EINSTELLUNGEN, {}), zugaengeLesen()])
  const eigen = alle[mandant] ? einstellungenPruefen(alle[mandant]) : LEER
  if (eigen.pvs) return eigen
  for (const k of bridgeMandanten(z, mandant).slice(1)) {
    const e = alle[k] ? einstellungenPruefen(alle[k]) : LEER
    if (e.pvs) return e
  }
  return eigen
}

/** Einstellung, der diese Bridge folgen muss: die der Ablage, die sie gerade bedient. */
async function pvsDasDieseBridgeFaerht(bridge: string): Promise<string> {
  const [z, agenten, alle] = await Promise.all([
    zugaengeLesen(), agentenLesen(), jsonLesen<Record<string, unknown>>(EINSTELLUNGEN, {}),
  ])
  const ablagen: Record<string, string[]> = {}
  for (const e of Object.values(z.mandanten)) {
    const ablage = e.mandant
    if (!ablage || ablagen[ablage]) continue
    ablagen[ablage] = bridgeMandanten(z, ablage).filter((k) => agenten[k])
  }
  const einstellung: Record<string, PvsWahl> = {}
  for (const [k, roh] of Object.entries(alle)) {
    const e = einstellungenPruefen(roh)
    if (e.pvs) einstellung[k] = { pvs: e.pvs, geaendert: e.geaendert }
  }
  return pvsFuerBridge(bridge, ablagen, (m) => hub.verbunden(m), einstellung)
}

/**
 * Weg zum PVS des Mandanten: über seine Bridge, sobald sie verbunden ist, sonst zum Connector auf diesem PC
 * (nur direkt hier). Wer angemeldet ist, darf – von überall, auch vom Handy; sehen kann er nur seine Praxen.
 * `suche` reicht für Patientensuche und HKP-Liste.
 */
async function pvsConnector(req: IncomingMessage, w: Wer, zweck: 'suche' | 'hkp' = 'hkp'): Promise<PvsWeg> {
  const { praxen } = w
  if (praxen?.length === 0) return { status: 403, fehler: 'Sie sind noch keiner Praxis zugeordnet. Bitte vom Praxis-Admin in PlanR (Einstellungen → Benutzer) freischalten lassen.' }
  const ort = pvsOrt(w)
  const e = await einstellungenImVerbund(ort)
  const pvs = pvsVon(e.pvs)
  if (!pvs || !e.bridge) return { fehler: 'Kein Praxisprogramm eingestellt bzw. die Verbindung dorthin ist aus (Einstellungen).' }
  const basis = (zweck === 'suche' ? PVS_SUCHE : PVS_CONNECTOR)[pvs.id]
  if (!basis) return { name: pvs.name, fehler: zweck === 'suche' ? `Für ${pvs.name} gibt es noch keine Patientensuche.` : `HKPs aus ${pvs.name} kann PlanR noch nicht übernehmen.` }
  const bridge = await bridgeFuer(ort)
  const stand = bridge?.stand ?? null
  if (w.ort && !stand) return { status: 503, name: pvs.name, fehler: 'Die PlanR-Bridge auf diesem PC ist nicht verbunden – läuft der Dienst „PlanR-Bridge“ hier?' }
  if (stand?.pvs && stand.pvs !== pvs.id) {
    const fehler = !bridgeKann(stand, pvs.id)
      ? `Auf dem Rechner der PlanR-Bridge ist ${pvs.name} nicht zu finden – sie arbeitet mit ${pvsVon(stand.pvs)?.name ?? stand.pvs}. Für ${pvs.name} braucht es die Bridge auf dem Rechner, auf dem ${pvs.name} liegt.`
      : bridgeFolgtEinstellung(stand.version)
      ? `Die PlanR-Bridge stellt gerade auf ${pvs.name} um. Bitte in einer Minute erneut versuchen.`
      : `Die PlanR-Bridge der Praxis arbeitet mit ${stand.pvs}, eingestellt ist ${pvs.name}.`
    return { status: 409, name: pvs.name, fehler }
  }
  if (bridge && stand) return { id: pvs.id, name: pvs.name, agent: true, rufen: agentRufer(bridge.m, praxen) }
  if (bridge) {
    const zuletzt = hub.zuletzt(bridge.m)
    bridgeMelden(bridge.m, `nicht verbunden (${zuletzt ? `zuletzt vor ${Math.round((Date.now() - zuletzt) / 1000)} s` : 'seit dem Serverstart nie'})`)
  }
  if (!amPraxisPc(req)) return { status: 503, name: pvs.name, fehler: `Die PlanR-Bridge der Praxis ist nicht verbunden – läuft der Dienst „PlanR-Bridge“ auf dem ${pvs.name}-Server?` }
  return {
    id: pvs.id, name: pvs.name, agent: false,
    rufen: <T,>(pfad: string, init: Parameters<Rufer>[1] = {}) => connector<T>(basis, pfad, { ...init, headers: { ...init.headers, ...praxenKopf(praxen) } }),
  }
}

type PvsZeile = PvsTreffer & { patientNumber?: string; city?: string; postalCodeAndCity?: string }

/** Patientensuche und HKP-Liste im PVS (nur lesen) */
const kassenplanGemeldet = new Map<string, string>()

/** Protokoll, nur Anzahlen: wie viele Zeilen der Liste „Bei der Kasse“ kein Kassenplan sind. Einmal je Stand. */
function kassenplanMelden(mandant: string, zeilen: Record<string, unknown>[], gezeigt: number) {
  const z = kassenplanZahlen(zeilen)
  const text = `${zeilen.length} Zeilen, Kassenplan ja ${z.ja}, nein ${z.nein} (nicht gezeigt), offen ${z.offen}, gezeigt ${gezeigt}`
  if (kassenplanGemeldet.get(mandant) === text) return
  kassenplanGemeldet.set(mandant, text)
  console.log('[planr] Bei der Kasse', mandant, text)
}

async function pvsLesen(req: IncomingMessage, w: Wer, art: string, q: URLSearchParams, res: ServerResponse) {
  const c = await pvsConnector(req, w, 'suche')
  if (!c.rufen) return wegFehler(res, c)
  const dampsoft = c.id === 'dampsoft'
  try {
    if (art === 'patienten') {
      const woerter = (q.get('q') ?? '').trim().toLocaleLowerCase('de').split(/\s+/).filter(Boolean).slice(0, 4)
      if (!woerter.length) return json(res, 400, { ok: false, meldung: 'Name oder Patientennummer eingeben.' })
      const rufen = c.rufen
      const liste = async (text: string) => {
        const r = await rufen<{ items?: PvsZeile[] }>(`/patients?${new URLSearchParams({ q: text })}`, { ms: 45_000 })
        if (!r.ok) throw new Error(`${c.name}: ${r.daten.error ?? `HTTP ${r.status}`}`)
        return r.daten.items ?? []
      }
      const nummer = nummerAusSuche(q.get('q') ?? '')
      let zeilen: PvsZeile[]
      try {
        zeilen = nummer
          ? await patientPerNummer<PvsZeile>(nummer, async (n) => {
            const z = await rufen<PvsZeile>(`/patients/${n}`)
            return z.ok ? z.daten : null
          }, liste)
          : (await liste(woerter.reduce((a, b) => (b.length > a.length ? b : a))))
            .filter((p) => woerter.every((w) => `${p.firstName ?? ''} ${p.lastName ?? ''}`.toLocaleLowerCase('de').includes(w)))
      } catch (e) {
        if (e instanceof Error && e.message.startsWith(`${c.name}:`)) return json(res, 502, { ok: false, meldung: e.message })
        throw e
      }
      const patienten = zeilen
        .map((p) => ({
          id: String(p.id ?? p.patientNumber ?? ''), vorname: p.firstName ?? '', name: p.lastName ?? '',
          geburtsdatum: p.birthDate ?? '', ort: p.city ?? p.postalCodeAndCity ?? '',
        }))
        .filter((p) => p.id)
      return json(res, 200, { ok: true, pvs: c.name, patienten })
    }
    if (art === 'hkps-offen') {
      if (!PVS_OFFEN.has(c.id!)) return json(res, 422, { ok: false, meldung: `Diese Liste liest PlanR aus ${c.name} noch nicht.` })
      const r = await c.rufen<{ items?: Record<string, unknown>[]; total?: unknown }>('/hkps/offen', { ms: 60_000 })
      if (!r.ok) {
        const alt = r.status === 403 || r.status === 404
        return json(res, 502, {
          ok: false,
          meldung: alt
            ? `Die PlanR-Bridge an ${c.name} kennt diese Abfrage noch nicht. Sie holt das Update selbst; sonst unter Einrichtung die Bridge erneut laden.`
            : `${c.name}: ${String(r.daten.error ?? `HTTP ${r.status}`)}`,
        })
      }
      const zeilen = Array.isArray(r.daten.items) ? r.daten.items : []
      const plaene = zeilen.slice(0, KASSE_HOECHSTENS).map(kassenZeileAusBridge).filter((h) => kassenZeileZeigen(c.id!, h))
      kassenplanMelden(w.mandant, zeilen.slice(0, KASSE_HOECHSTENS), plaene.length)
      const gekuerzt = kassenListeGekuerzt(Math.min(zeilen.length, KASSE_HOECHSTENS), r.daten.total)
      return json(res, 200, gekuerzt ? { ok: true, plaene, gekuerzt: true } : { ok: true, plaene })
    }
    const id = q.get('patient') ?? ''
    if (!(dampsoft ? /^\d{1,5}$/ : /^\d{1,9}$/).test(id)) return json(res, 400, { ok: false })
    if (art === 'patient') {
      const z = await c.rufen<Record<string, unknown>>(`/patients/${id}`)
      if (!z.ok) return json(res, z.status === 404 ? 404 : 502, { ok: false, meldung: `${c.name}: ${String(z.daten.error ?? `HTTP ${z.status}`)}` })
      return json(res, 200, { ok: true, patient: stammdatenAusPvs(z.daten) })
    }
    const r = dampsoft
      ? await c.rufen<{ items?: Record<string, unknown>[] }>(`/patients/${id}/hkps`, { ms: 30_000 })
      : await c.rufen<{ hkps?: Record<string, unknown>[] }>(`/patients/${id}/clinical`, { ms: 30_000 })
    if (!r.ok) return json(res, 502, { ok: false, meldung: `${c.name}: ${r.daten.error ?? `HTTP ${r.status}`}` })
    const roh = ('items' in r.daten ? r.daten.items : (r.daten as { hkps?: Record<string, unknown>[] }).hkps) ?? []
    const hkps = roh.map((h) => ({
      nummer: Number(h.number), datum: String(h.date ?? ''), planart: String(h.planType ?? ''),
      bezeichnung: String(h.description ?? h.title ?? ''), status: String(h.status ?? ''),
      betrag: Number(h.estimatedTotal ?? h.total) || 0,
    })).sort((a, b) => b.nummer - a.nummer)
    return json(res, 200, { ok: true, pvs: c.name, hkps, uebernehmbar: !!PVS_CONNECTOR[c.id!] })
  } catch (e) {
    return json(res, 503, { ok: false, meldung: stumm(c, e) })
  }
}

/** HKP aus dem PVS ins MAS-Register übernehmen; Mapping macht der Connector */
async function ausPvs(req: IncomingMessage, w: Wer, patient: string, planNr: string, res: ServerResponse) {
  if (!await exklusiv(() => testaboMerken(w.konto.clientId, 1))) return json(res, 409, { ok: false, testaboVoll: true, meldung: TESTABO_VOLL })
  const zurueck = () => exklusiv(() => testaboMerken(w.konto.clientId, -1))
  const mandant = w.mandant
  const c = await pvsConnector(req, w)
  if (!c.rufen) { await zurueck(); return wegFehler(res, c) }
  let r, praxis = stempel(w)
  try {
    r = await c.rufen<{ plan?: Record<string, unknown>; hinweise?: string[] }>(`/patients/${patient}/hkps/${planNr}/planr`, { ms: 30_000 })
    // Der HKP gehört zur Praxis des Patienten (Praxisgemeinschaft); ältere Bridges kennen die Abfrage noch nicht.
    const zeile = await c.rufen<{ praxis?: unknown }>(`/patients/${patient}`).catch(() => null)
    praxis = (zeile?.ok ? praxisNr(zeile.daten.praxis) : null) ?? praxis
  } catch (e) {
    await zurueck()
    return json(res, 503, { ok: false, meldung: stumm(c, e) })
  }
  if (!r.ok || !r.daten.plan) { await zurueck(); return json(res, r.status === 404 ? 404 : 502, { ok: false, meldung: `${c.name}: ${r.daten.error ?? 'HKP ließ sich nicht lesen.'}` }) }
  const hinweise = [...(r.daten.hinweise ?? [])]
  const fehlen = unbekannte(r.daten.plan, bekannteListen(), (await katalogLesen(mandant, pvsOrt(w)))?.katalog)
  if (fehlen.length) {
    const k = await katalogAbgleichen(c, mandant, pvsOrt(w))
    if (k.ok) praxisWissenMelden(w)
    const rest = k.ok ? unbekannte(r.daten.plan, bekannteListen(), k.ablage.katalog) : fehlen
    if (!k.ok) hinweise.push(`Unbekannte Positionen (${fehlen.join(', ')}); Abgleich der Leistungsverzeichnisse mit ${c.name} hat nicht geklappt: ${k.meldung}`)
    else if (rest.length) hinweise.push(`${rest.join(', ')} steht weder in den PlanR-Listen noch in den Leistungsverzeichnissen von ${c.name} – bitte im Plan prüfen.`)
    else hinweise.push(`Preise & Positionen aus ${c.name} aktualisiert (${fehlen.join(', ')} waren PlanR noch unbekannt).`)
  }
  const m = await mas(w, '', { method: 'POST', body: { plan: r.daten.plan, status: 'wartet_auf_freigabe', versorgungText: `aus ${c.name} (Plan ${planNr})`, praxis, wer: w.konto.email } })
  const neu = m.daten.hkp as { id?: string } | undefined
  if (!m.ok || !neu?.id) { await zurueck(); return json(res, 400, { ok: false, meldung: String(m.daten.message ?? 'Der HKP konnte nicht angelegt werden.') }) }
  json(res, 200, { ok: true, nummer: neu.id, hinweise })
}

/** Je Praxisprogramm eine eigene Ablage: Wer das PVS umstellt, rechnet nicht mit den Preisen des vorigen weiter. */
const katalogDatei = (mandant: string, pvs?: string) => `${ORDNER}/praxiskatalog/${mandant}${pvs ? `.${pvs}` : ''}.json`
/** So nennen sich die Connectoren im Katalog – daran ist die frühere Ablage ohne PVS im Dateinamen zuzuordnen. */
const KATALOG_PVS: Record<string, string> = { dampsoft: 'DS-Win', dens: 'DENSoffice', 'cgm-z1pro': 'Z1.PRO' }

/** Praxiskatalog des eingestellten Praxisprogramms; ein Katalog aus einem anderen PVS gilt nicht. */
async function katalogLesen(mandant: string, ort = mandant): Promise<Ablage | null> {
  const pvs = (await einstellungenImVerbund(ort)).pvs
  if (!pvs) return null
  const eigen = await jsonLesen<Ablage | null>(katalogDatei(mandant, pvs), null)
  if (eigen?.katalog && eigen.roh) return eigen
  const frueher = await jsonLesen<Ablage | null>(katalogDatei(mandant), null)
  return frueher?.katalog && frueher.roh && frueher.katalog.pvs === KATALOG_PVS[pvs] ? frueher : null
}

let bekannt: Bekannt | null = null
/** Nummern der mitgelieferten GOZ- und BEB-Listen (Startseite /daten) */
function bekannteListen(): Bekannt {
  if (bekannt) return bekannt
  const nummern = (datei: string) => {
    try {
      const d = JSON.parse(readFileSync(`F:/PlanR/Start/public/daten/${datei}`, 'utf8')) as { eintraege?: { nr?: string }[] }
      return new Set((d.eintraege ?? []).map((e) => String(e.nr ?? '')))
    } catch {
      return new Set<string>()
    }
  }
  bekannt = { goz: nummern('goz-2012.json'), beb: nummern('beb-itz-2024.json') }
  return bekannt
}

type KatalogErgebnis = { ok: true; ablage: Ablage } | { ok: false; status: number; meldung: string }
const abgleichLaeuft = new Map<string, Promise<KatalogErgebnis>>()

/** Leistungsverzeichnisse aus dem PVS lesen und als Praxiskatalog ablegen; die Wahl (Liste/Spalte) bleibt erhalten. */
function katalogAbgleichen(c: PvsWeg, mandant: string, ort = mandant): Promise<KatalogErgebnis> {
  const laeuft = abgleichLaeuft.get(mandant)
  if (laeuft) return laeuft
  const p = (async (): Promise<KatalogErgebnis> => {
    let r
    try {
      r = await c.rufen!<Record<string, unknown>>('/praxis/katalog', { ms: 540_000 })
    } catch (e) {
      return { ok: false, status: 503, meldung: stumm(c, e) }
    }
    if (r.status === 404) return { ok: false, status: 501, meldung: `${c.name} liefert seine Leistungsverzeichnisse noch nicht – PlanR-Bridge bzw. Connector aktualisieren.` }
    if (!r.ok) return { ok: false, status: 502, meldung: `${c.name}: ${r.daten.error ?? `HTTP ${r.status}`}` }
    const roh = rohPruefen(r.daten)
    if (!roh) return { ok: false, status: 502, meldung: `${c.name}: Antwort unvollständig.` }
    return exklusiv(async () => {
      const alt = await katalogLesen(mandant, ort)
      const katalog = katalogBilden(roh, wahlPruefen(null, roh, alt?.wahl))
      const ablage: Ablage = { roh, wahl: katalog.wahl, katalog, aenderungen: aenderungen(alt?.katalog, katalog) }
      await jsonSchreiben(katalogDatei(mandant, c.id), ablage)
      return { ok: true as const, ablage }
    })
  })().finally(() => abgleichLaeuft.delete(mandant))
  abgleichLaeuft.set(mandant, p)
  return p
}

/**
 * Neuer Praxiskatalog -> Claras Wissensbasis im MAS sofort nachziehen (Analogpositionen, Eigenlabor, BEL, Ketten,
 * ohne Preise). Je Praxis getrennt: die eigene und, im Verbund, die Register-Praxis. Nie blockierend.
 */
function praxisWissenMelden(w: Wer) {
  for (const id of new Set([w.konto.clientId, w.register].filter(Boolean))) {
    void masPlanr({ register: id } as Wer, '/praxis-wissen', { method: 'POST', ms: 180_000 }).catch(() => null)
  }
}

/** Fallkatalog-Regeln in Claras Wissensbasis. true, sobald mindestens eine Praxis sie angenommen hat. */
async function stilMelden(w: Wer, regeln: Praxisregel[]): Promise<boolean> {
  let ok = false
  for (const id of new Set([w.konto.clientId, w.register].filter(Boolean))) {
    try {
      const r = await masPlanr({ register: id } as Wer, '/praxis-stil', { method: 'POST', body: { regeln }, ms: 20_000 })
      ok = ok || r.ok
    } catch { /* Clara holt beim nächsten Upload nach */ }
  }
  return ok
}

const katalogInfo = (a: Ablage | null) => a && {
  pvs: a.katalog.pvs, stand: a.katalog.stand, wahl: a.wahl, listeName: a.katalog.listeName, belListeName: a.katalog.belListeName ?? '',
  listen: a.roh.listen, vorschlag: a.roh.vorschlag ?? null, vorschlagKasse: a.roh.vorschlagKasse ?? null, aenderungen: a.aenderungen ?? null,
  anzahl: {
    bel: a.katalog.bel?.length ?? 0,
    eigenlabor: a.katalog.eigenlabor.filter((e) => e.ersetzt).length,
    material: a.katalog.eigenlabor.filter((e) => e.material).length,
    goz: a.katalog.goz.filter((g) => g.eigen).length,
    kuerzel: a.katalog.goz.filter((g) => g.kuerzel).length,
    faktoren: a.katalog.goz.filter((g) => g.faktor).length,
    komplexe: a.katalog.komplexe.length,
  },
}

interface FallAblage { faelle: Fall[]; clara?: boolean }
const fallDatei = (mandant: string) => `${ORDNER}/fallkatalog/${mandant}.json`

/** Fallkatalog der Einrichtung: vollständige Pläne je Art, daraus die Praxisregeln für Clara. */
function fallkatalog(req: IncomingMessage, res: ServerResponse, w: Wer) {
  const datei = fallDatei(w.mandant)
  const antwort = (faelle: Fall[], clara: boolean, meldung = '') => {
    const sicht = fallAnsicht(faelle)
    json(res, 200, { ok: true, ...sicht, clara, ...(meldung ? { meldung } : {}) })
  }
  if (req.method === 'GET') {
    jsonLesen<FallAblage>(datei, { faelle: [] })
      .then((a) => antwort(Array.isArray(a.faelle) ? a.faelle : [], !!a.clara))
      .catch(() => json(res, 500, { ok: false }))
    return
  }
  if (req.method !== 'POST' || !eigeneSeite(req)) return json(res, 403, { ok: false })
  if (!w.konto.admin) return json(res, 403, { ok: false, meldung: 'Pläne für Clara hochladen dürfen nur Praxis-Admins.' })
  lesenBody(req, 2_000_000).then(async (text) => {
    const b = JSON.parse(text) as { slot?: unknown; datei?: unknown; entfernen?: unknown }
    const slot = String(b.slot ?? '')
    await exklusiv(async () => {
      const alt = await jsonLesen<FallAblage>(datei, { faelle: [] })
      const faelle = Array.isArray(alt.faelle) ? alt.faelle : []
      let neu = faelle
      let hinweis = ''
      if (b.entfernen === true) {
        const r = fallEntfernen(faelle, slot)
        if (!r.entfernt) return json(res, 404, { ok: false, meldung: 'Für diese Art liegt kein Plan vor.' })
        neu = r.faelle
        hinweis = 'Letzten Plan dieser Art entfernt.'
      } else {
        const r = fallAufnehmen(faelle, slot, b.datei)
        if (r.fehler || !r.fall) return json(res, 400, { ok: false, meldung: r.fehler || 'Das hat gerade nicht geklappt.' })
        neu = r.faelle
        hinweis = r.fall && fallAnsicht(neu).zeilen.find((z) => z.id === slot)?.fertig
          ? 'Plan übernommen. Diese Art ist vollständig.'
          : 'Plan übernommen.'
      }
      const regeln = regelnAus(neu)
      await jsonSchreiben(datei, { faelle: neu, clara: false })
      const clara = await stilMelden(w, regeln)
      if (clara) await jsonSchreiben(datei, { faelle: neu, clara: true })
      antwort(neu, clara, clara ? hinweis : `${hinweis} Clara übernimmt die Regeln, sobald die Verbindung steht.`)
    })
  }).catch(() => { if (!res.headersSent) json(res, 400, { ok: false, meldung: 'Die Datei ist kein gültiges JSON.' }) })
}

/**
 * Praxiskatalog: GET für Planer und Übersicht (`nur=info` ohne die Listen), POST nur aus der Übersicht –
 * `abgleich` liest die Verzeichnisse neu aus dem PVS, `wahl` stellt Laborliste/Preisspalte/Faktoren um.
 */
function praxiskatalog(req: IncomingMessage, res: ServerResponse, query: string, w: Wer) {
  const q = new URLSearchParams(query)
  const mandant = w.mandant
  if (req.method === 'GET') {
    katalogLesen(mandant, pvsOrt(w))
      .then((a) => json(res, 200, { ok: true, info: katalogInfo(a), ...(q.get('nur') === 'info' ? {} : { katalog: a?.katalog ?? null }) }))
      .catch(() => json(res, 500, { ok: false }))
    return
  }
  if (req.method !== 'POST' || !eigeneSeite(req)) return json(res, 403, { ok: false })
  lesenBody(req, 2000).then(async (text) => {
    const b = JSON.parse(text) as { abgleich?: unknown; wahl?: unknown }
    if (b.abgleich === true) {
      const c = await pvsConnector(req, w)
      if (!c.rufen) return wegFehler(res, c)
      const k = await katalogAbgleichen(c, mandant, pvsOrt(w))
      if (k.ok) praxisWissenMelden(w)
      return k.ok ? json(res, 200, { ok: true, info: katalogInfo(k.ablage) }) : json(res, k.status, { ok: false, meldung: k.meldung })
    }
    return exklusiv(async () => {
      const alt = await katalogLesen(mandant, pvsOrt(w))
      if (!alt) return json(res, 404, { ok: false, meldung: 'Noch keine Preise & Positionen aus dem PVS übernommen.' })
      const katalog = katalogBilden(alt.roh, wahlPruefen(b.wahl, alt.roh, alt.wahl), alt.katalog.stand)
      const ablage: Ablage = { roh: alt.roh, wahl: katalog.wahl, katalog, aenderungen: aenderungen(alt.katalog, katalog) }
      await jsonSchreiben(katalogDatei(mandant, (await einstellungenImVerbund(pvsOrt(w))).pvs), ablage)
      praxisWissenMelden(w)
      json(res, 200, { ok: true, info: katalogInfo(ablage) })
    })
  }).catch(() => { if (!res.headersSent) json(res, 400, { ok: false, meldung: 'Das hat gerade nicht geklappt.' }) })
}

/**
 * Plandatei übernehmen. Mit `ziel` ersetzt sie den Plan dieser Zeile (gleicher Planer Pflicht), ohne `ziel`
 * kommt sie unter ihrer eigenen Nummer dazu. HKPs gehen direkt ins MAS-Register, alles andere in den Eingang
 * des Planers. Als `kopie` (Zurückholen aus einer Sicherung) ersetzt der Plan nichts: Ist seine Nummer inzwischen
 * vergeben, bekommt er die nächste freie Nummer der Praxis.
 */
async function importieren(w: Wer, roh: unknown, ziel: PlanKarte | null, res: ServerResponse, kopie = false) {
  const m = w.mandant
  const { datei, fehler } = planDateiLesen(roh)
  if (!datei) return json(res, 400, { ok: false, meldung: fehler })
  const planer = planerZuModul(datei.modul)
  if (!planer) return json(res, 400, { ok: false, meldung: `Für „${datei.modul}“ gibt es keinen Planer.` })
  if (ziel && ziel.modul !== datei.modul) {
    const zielPlaner = planerZuModul(ziel.modul)
    return json(res, 409, { ok: false, meldung: `Die Datei ist ein ${planer.titel}-Plan, die Zeile gehört zum ${zielPlaner?.titel ?? ziel.modul}.` })
  }

  if (datei.modul === 'hkp') {
    if (ziel) {
      if (!ersetzbar(ziel)) return json(res, 409, { ok: false, meldung: 'Der HKP wartet nicht mehr auf Freigabe – ersetzen geht nur in PlanR selbst.' })
      const h = await hkpHolen(w, ziel.nummer)
      if (!h) return json(res, 404, { ok: false, meldung: 'HKP nicht gefunden.' })
      if (h.status !== 'wartet_auf_freigabe') return json(res, 409, { ok: false, meldung: 'Der HKP wartet nicht mehr auf Freigabe – Seite neu laden.' })
      const r = await mas(w, `/${encodeURIComponent(ziel.nummer)}`, { method: 'PUT', body: { plan: datei.plan, version: h.version } })
      return r.ok ? json(res, 200, { ok: true, nummer: ziel.nummer }) : json(res, 409, { ok: false, meldung: String(r.daten.message ?? 'Der HKP wurde inzwischen geändert – Seite neu laden.') })
    }
    if (!await testaboMerken(w.konto.clientId, 1)) return json(res, 409, { ok: false, testaboVoll: true, meldung: TESTABO_VOLL })
    const r = await mas(w, '', { method: 'POST', body: { plan: datei.plan, status: 'wartet_auf_freigabe', versorgungText: 'HKP (importiert)', praxis: stempel(w), wer: w.konto.email } })
    const neu = r.daten.hkp as { id?: string } | undefined
    if (!r.ok) await testaboMerken(w.konto.clientId, -1)
    return r.ok ? json(res, 200, { ok: true, nummer: neu?.id }) : json(res, 400, { ok: false, meldung: String(r.daten.message ?? 'Der HKP konnte nicht angelegt werden.') })
  }

  let nummer = ziel?.nummer ?? datei.nummer
  if (!nummer) return json(res, 400, { ok: false, meldung: 'Die Plandatei hat keine Plan-Nummer.' })
  let vergabe: { alt: Record<string, { jahr?: unknown; lauf?: unknown }>; jahr: number; lauf: number } | undefined
  // Zurückholen ersetzt nie: Ist die Nummer frei (oder liegt nur derselbe Plan im Papierkorb), behält der Plan sie.
  const vergeben = kopie && ((await dateiLesen(m)).some((k) => k.modul === datei.modul && k.nummer === nummer)
    || (await graeberLesen(m)).some((g) => g.modul === datei.modul && g.nummer === nummer && !gleicherPatient(g.karte.patient, datei.patient)))
  if (vergeben) {
    const praefix = nummerMitReihe(nummer).match(/^([A-Za-z]{2,8})-\d{4}-[A-Z]\d{3}$/)?.[1]
    if (!praefix) return json(res, 400, { ok: false, meldung: `Aus der Plan-Nummer ${nummer} lässt sich keine neue bilden.` })
    vergabe = await freierLauf(m, datei.modul)
    nummer = planNummer(praefix, vergabe.lauf, vergabe.jahr)
  }
  const schonDa = (await dateiLesen(m)).some((k) => k.modul === datei.modul && k.nummer === nummer)
  const geaendert = new Date().toISOString()
  const plan = typeof datei.plan.nummer === 'string' ? { ...datei.plan, nummer } : datei.plan
  const karte = kartePrüfen({
    modul: datei.modul, kuerzel: datei.kuerzel, art: datei.art, nummer,
    patient: ziel && !datei.patient ? ziel.patient : datei.patient, betrag: datei.betrag, status: 'entwurf', geaendert,
    praxis: ziel?.praxis ?? stempel(w),
  })
  if (!karte) return json(res, 400, { ok: false, meldung: 'Die Plandatei ist unvollständig.' })
  if ((await dateiLesen(m)).some((k) => k.modul === karte.modul && k.nummer === nummer && !sichtbar(w, k))) {
    return json(res, 409, { ok: false, meldung: `Die Plan-Nummer ${nummer} gehört schon zu einer anderen Praxis.` })
  }
  if (!ziel && !schonDa && !await testaboMerken(w.konto.clientId, 1)) return json(res, 409, { ok: false, testaboVoll: true, meldung: TESTABO_VOLL })
  // Die Nummer der Kopie ist vergeben: Der nächste neue Plan bekommt die folgende.
  if (vergabe) await jsonSchreiben(ABLAGE(m, 'nummern'), { ...vergabe.alt, [datei.modul]: { jahr: vergabe.jahr, lauf: vergabe.lauf } })
  await inDenEingang(m, karte, plan)
  json(res, 200, { ok: true, nummer })
}

/** Plan in Übersicht, Inhalte und Eingang des Planers – der Planer übernimmt ihn beim nächsten Öffnen als Entwurf. */
async function inDenEingang(m: string, karte: PlanKarte, plan: Record<string, unknown>) {
  const gleich = (x: { modul: string; nummer: string }) => x.modul === karte.modul && x.nummer === karte.nummer
  const plaene = await dateiLesen(m)
  await dateiSchreiben(m, modulErsetzen(plaene, karte.modul, [karte, ...plaene.filter((k) => k.modul === karte.modul && k.nummer !== karte.nummer)]))
  const inhalte = await inhalteLesen(m)
  inhalte[schluessel(karte.modul, karte.nummer)] = { geaendert: karte.geaendert, plan }
  await jsonSchreiben(ABLAGE(m, 'inhalte'), inhalte)
  await jsonSchreiben(ABLAGE(m, 'eingang'), [
    { modul: karte.modul, nummer: karte.nummer, patient: karte.patient, betrag: karte.betrag, geaendert: karte.geaendert, plan, praxis: karte.praxis },
    ...(await eingangLesen(m)).filter((e) => !gleich(e)),
  ])
  await graeberSchreiben(m, (await graeberLesen(m)).filter((g) => !gleich(g)))
}

/**
 * Sprach-Entwürfe von Clara (MAS planrEntwuerfe) abholen: erst in MAS mit der neuen Nummer als abgeholt
 * melden – so kommt ein von Clara gerade zurückgenommener Entwurf nicht mehr an –, dann in den Eingang des Planers.
 */
const ENTWURF_PLANER: Record<string, { kuerzel: string; praefix: string; art: 'Kasse' | 'Privat' }> = {
  'privat-kv': { kuerzel: 'ZE', praefix: 'KV', art: 'Privat' },
  'kons-mkv': { kuerzel: 'MKV', praefix: 'FMKV', art: 'Kasse' },
  'privat-kons': { kuerzel: 'KONS', praefix: 'PK', art: 'Privat' },
  'privat-impl': { kuerzel: 'IMPL', praefix: 'IMPL', art: 'Privat' },
  'privat-kb': { kuerzel: 'KB', praefix: 'PKB', art: 'Privat' },
}

async function entwuerfeAbholen(w: Wer): Promise<void> {
  if (!masSchluessel()) return
  let liste: unknown[] = []
  try {
    const r = await masPlanr(w, '/entwuerfe')
    if (!r.ok || !Array.isArray(r.daten.entwuerfe)) return
    liste = r.daten.entwuerfe
  } catch {
    return
  }
  const m = w.mandant
  for (const roh of liste) {
    const e = (roh ?? {}) as { id?: unknown; modul?: unknown; patient?: unknown; betrag?: unknown; plan?: unknown; fallId?: unknown; fallTitel?: unknown }
    const modul = String(e.modul ?? '')
    const meta = ENTWURF_PLANER[modul]
    const id = String(e.id ?? '')
    if (!meta || !/^[\w-]{1,60}$/.test(id) || !e.plan || typeof e.plan !== 'object' || Array.isArray(e.plan)) continue
    const belegt = [...(await dateiLesen(m)), ...(await graeberLesen(m))].filter((k) => k.modul === modul).map((k) => k.nummer)
    const nummer = entwurfNummer(belegt, meta.praefix, new Date().getFullYear())
    const geaendert = new Date().toISOString()
    const plan = { ...(e.plan as Record<string, unknown>), nummer }
    // MAS rechnet nur vorläufig; die Übersicht soll gleich die Summe des Planers mit den Praxispreisen zeigen.
    const betrag = entwurfBetrag(await rechnungLaden(), modul, plan, (await einstLesen(m))[modul], Number(e.betrag) || 0)
    const karte = kartePrüfen({
      modul, kuerzel: meta.kuerzel, art: meta.art, nummer, patient: String(e.patient ?? ''), betrag,
      status: 'entwurf', geaendert, praxis: stempel(w), fall: e.fallId, fallTitel: e.fallTitel,
    })
    if (!karte) continue
    try {
      const ab = await masPlanr(w, `/entwuerfe/${encodeURIComponent(id)}/abgeholt`, { method: 'POST', body: { nummer } })
      if (!ab.ok) continue
    } catch {
      continue
    }
    await inDenEingang(m, karte, plan)
    console.log(`[plaene] Sprach-Entwurf ${id} als ${modul} ${nummer} abgeholt`)
  }
}

/**
 * Ein Planer meldet seine Ablage (Köpfe für die Liste, Inhalte für den Export). Die Meldung wird
 * zusammengeführt, nicht ersetzt: jeder Browser hat seine eigene Ablage, ein Plan verschwindet nur
 * durch ausdrückliches Löschen (`entfernt`) oder die Tonne.
 */
async function behandlerLesen(m: string): Promise<Record<string, string>> {
  const roh = await jsonLesen<unknown>(ABLAGE(m, 'behandler'), {})
  return roh && typeof roh === 'object' && !Array.isArray(roh) ? roh as Record<string, string> : {}
}

/** Einstellungen der Planer (Faktoren, Preise), wie sie der zuletzt meldende Browser der Praxis führt – Clara rechnet damit. */
async function einstLesen(m: string): Promise<Record<string, Record<string, unknown>>> {
  const roh = await jsonLesen<unknown>(ABLAGE(m, 'einstellungen'), {})
  return roh && typeof roh === 'object' && !Array.isArray(roh) ? roh as Record<string, Record<string, unknown>> : {}
}

const einstStaendeLesen = async (m: string) => staendePruefen(await jsonLesen<unknown>(ABLAGE(m, 'einst-stand'), {}))

/**
 * Zentrale Einstellungen eines Planers: GET liefert den Stand der Praxis samt Fassung, PUT übernimmt einen neuen –
 * nur auf Basis der aktuellen Fassung, sonst kommt der aktuelle Stand zurück (409).
 */
async function planerEinst(req: IncomingMessage, res: ServerResponse, query: string, w: Wer) {
  const m = w.mandant
  const stand = async (modul: string) => {
    const s = (await einstStaendeLesen(m))[modul]
    return { mandant: m, modul, v: s?.v ?? 0, zeit: s?.zeit ?? '', von: s?.von ?? '', einst: (await einstLesen(m))[modul] ?? null }
  }
  if (req.method === 'GET') {
    const modul = new URLSearchParams(query).get('modul') ?? ''
    if (!MODUL_RE.test(modul) || modul === 'hkp') return json(res, 400, { ok: false })
    return json(res, 200, { ok: true, ...await stand(modul) })
  }
  if (req.method !== 'PUT') return json(res, 405, { ok: false })
  if (m !== 'standard' && !new URLSearchParams(query).has('pm')) return json(res, 409, { ok: false, falscherMandant: true, mandant: m })
  const b = JSON.parse(await lesenBody(req, 400_000) || '{}') as { modul?: unknown; einst?: unknown; basis?: unknown }
  const modul = String(b.modul ?? '')
  if (!MODUL_RE.test(modul) || modul === 'hkp') return json(res, 400, { ok: false })
  const r = await exklusiv(async () => {
    const e = einstSetzen(await einstLesen(m), await einstStaendeLesen(m), modul, b.einst, b.basis, w.konto.name || w.konto.email, new Date().toISOString())
    if (e.ok) {
      await jsonSchreiben(ABLAGE(m, 'einstellungen'), e.alle)
      await jsonSchreiben(ABLAGE(m, 'einst-stand'), e.staende)
    }
    return e
  })
  if (r.ok) return json(res, 200, { ok: true, mandant: m, modul, v: r.v })
  if (r.grund === 'konflikt') return json(res, 409, { ok: false, konflikt: true, ...await stand(modul) })
  json(res, 400, { ok: false })
}

async function melden(w: Wer, body: { modul?: string; plaene?: unknown[]; entfernt?: unknown[]; behandler?: unknown; einst?: unknown }, res: ServerResponse, ohneMarke = false) {
  const m = w.mandant
  const modul = String(body.modul ?? '')
  // Ein alter Planer-Stand nennt seine Praxis nicht: Seine Browser-Ablage kann von einem anderen Konto stammen.
  if (ohneMarke && m !== 'standard' && modul !== 'hkp') return json(res, 409, { ok: false, falscherMandant: true, mandant: m })
  if (MODUL_RE.test(modul) && modul !== 'hkp' && body.einst && typeof body.einst === 'object' && !Array.isArray(body.einst)) {
    const alle = await einstLesen(m)
    const neu = JSON.stringify(body.einst)
    // Gibt es einen zentralen Stand der Praxis, zählt die Meldung eines einzelnen (alten) Browsers nicht mehr.
    if (altMeldungGilt(await einstStaendeLesen(m), modul) && neu.length <= 200_000 && JSON.stringify(alle[modul] ?? null) !== neu) {
      await jsonSchreiben(ABLAGE(m, 'einstellungen'), { ...alle, [modul]: body.einst })
    }
    // Nur Einstellungen gemeldet (im Planer geändert, kein Plan gespeichert): An der Ablage ändert sich nichts.
    const leer = (x: unknown) => !Array.isArray(x) || !x.length
    if (leer(body.plaene) && leer(body.entfernt)) return json(res, 200, { ok: true })
  }
  const behandler = String(body.behandler ?? '').trim().slice(0, 80)
  if (modul === 'hkp' && behandler) {
    await jsonSchreiben(ABLAGE(m, 'behandler'), { ...await behandlerLesen(m), hkp: behandler })
    return json(res, 200, { ok: true })
  }
  if (!MODUL_RE.test(modul) || modul === 'hkp') return json(res, 400, { ok: false })
  let graeber = await graeberLesen(m)
  const neu: PlanKarte[] = []
  const inhalteNeu: Inhalte = {}
  const alt = await dateiLesen(m)
  const karten = new Map(alt.filter((k) => k.modul === modul).map((k) => [k.nummer, k]))
  for (const e of Array.isArray(body.plaene) ? body.plaene : []) {
    const k = kartePrüfen({ ...(e as object), modul, praxis: undefined })
    if (!k || begraben(k, graeber)) continue
    // Pläne einer anderen Praxis fasst eine Meldung nicht an (gleiche Nummer in zwei Browsern).
    const da = karten.get(k.nummer)
    if (da && !sichtbar(w, da)) continue
    k.praxis = da?.praxis ?? stempel(w)
    neu.push(k)
    const plan = (e as { plan?: unknown }).plan
    const pvs = PVS_PLANER[modul] ? pvsFassung((e as { pvs?: unknown }).pvs) : undefined
    if (plan && typeof plan === 'object' && !Array.isArray(plan)) {
      inhalteNeu[schluessel(modul, k.nummer)] = { geaendert: k.geaendert, plan: plan as Record<string, unknown>, ...(pvs ? { pvs } : {}) }
    }
  }
  // Der Stand, den der Planer vor dem Speichern kannte (leer beim ersten Speichern eines neuen Plans).
  const basen = new Map<string, unknown>()
  for (const e of Array.isArray(body.plaene) ? body.plaene : []) {
    const { nummer, basis } = (e ?? {}) as { nummer?: unknown; basis?: unknown }
    if (typeof basis === 'string') basen.set(nummerMitReihe(String(nummer ?? '')), basis)
  }
  const inhalte = await inhalteLesen(m)
  const abgeloest: Ersetzt[] = []
  // Liegt unter der Nummer schon ein anderer Plan (in der Übersicht oder im Papierkorb), bekommt die Meldung sie
  // nicht: Nichts wird ersetzt, die Antwort nennt die Nummer als vergeben, der Planer nimmt die nächste freie.
  const vergeben = new Set<string>()
  for (const k of neu) {
    const belegt = karten.get(k.nummer) ?? graeber.find((g) => g.modul === modul && g.nummer === k.nummer)?.karte
    if (belegt && andererPlan(belegt, k, basen.get(k.nummer))) {
      vergeben.add(k.nummer)
      delete inhalteNeu[schluessel(modul, k.nummer)]
    }
  }
  const gueltig = neu.filter((k) => !vergeben.has(k.nummer))
  // Ein älterer Stand desselben Plans überschreibt weder einen neueren noch einen offenen Import.
  const frisch = gueltig.filter((k) => !karten.has(k.nummer))
  let testaboVollAntwort = false
  let meldungen = gueltig
  if (frisch.length && !await testaboMerken(w.konto.clientId, frisch.length)) {
    testaboVollAntwort = true
    meldungen = gueltig.filter((k) => karten.has(k.nummer))
    for (const k of frisch) delete inhalteNeu[schluessel(modul, k.nummer)]
  }
  const eingang = eingangOffen(await eingangLesen(m), meldungen)
  const offen = new Set(eingang.filter((x) => x.modul === modul).map((x) => x.nummer))
  for (const k of meldungen) {
    const da = karten.get(k.nummer)
    if (!k.behandler && da?.behandler) k.behandler = da.behandler
    if (!k.fall && da?.fall) { k.fall = da.fall; if (da.fallTitel) k.fallTitel = da.fallTitel }
    const s = schluessel(modul, k.nummer)
    if (offen.has(k.nummer) || (da && da.geaendert > k.geaendert)) delete inhalteNeu[s]
    // Der Startplan eines Planers (Browser ohne Planer-Daten, Startnummer A001) ersetzt keinen abgelegten Plan.
    else if (da && startplanAbweisen(da, k, basen.get(k.nummer))) delete inhalteNeu[s]
    else {
      // Baut die Meldung nicht auf dem abgelegten Plan auf (Nummer doppelt vergeben, zwei Arbeitsplätze am selben
      // Plan), wird er aufgehoben statt spurlos ersetzt.
      const basis = basen.get(k.nummer)
      const fremd = !!da && ersetztFremden(da, k, basis)
      if (da && fremd && !leereKarte(da)) {
        abgeloest.push({ am: new Date().toISOString(), modul, nummer: k.nummer, karte: da, inhalt: inhalte[s], durch: { geaendert: k.geaendert, ...(typeof basis === 'string' ? { basis } : {}) } })
      }
      // Ein älterer Planer nennt keine Marke: Schreibt er am selben Plan weiter, behält der Plan seine.
      if (da?.marke && !k.marke && !fremd) k.marke = da.marke
      karten.set(k.nummer, k)
    }
  }
  for (const e of Array.isArray(body.entfernt) ? body.entfernt : []) {
    const { nummer, geaendert } = (e ?? {}) as { nummer?: unknown; geaendert?: unknown }
    const da = karten.get(String(nummer))
    if (!da || !sichtbar(w, da) || da.geaendert > String(geaendert ?? '')) continue
    karten.delete(da.nummer)
    graeber = grabAnlegen(graeber, da)
  }
  const datei = modulErsetzen(alt, modul, [...karten.values()])
  if (abgeloest.length) await jsonSchreiben(ABLAGE(m, 'ersetzt'), ersetztMerken(await ersetztLesen(m), abgeloest))
  await dateiSchreiben(m, datei)
  await graeberSchreiben(m, graeber)
  for (const s of Object.keys(inhalte)) if (s.startsWith(`${modul}|`) && !karten.has(s.slice(modul.length + 1))) delete inhalte[s]
  await jsonSchreiben(ABLAGE(m, 'inhalte'), { ...inhalte, ...inhalteNeu })
  await jsonSchreiben(ABLAGE(m, 'eingang'), eingang)
  if (testaboVollAntwort) return json(res, 409, { ok: false, testaboVoll: true, meldung: TESTABO_VOLL })
  // Der Planer zählt mit: Sein nächster neuer Plan beginnt hinter der höchsten Nummer der Praxis.
  json(res, 200, { ok: true, anzahl: karten.size, lauf: (await freierLauf(m, modul, datei, graeber, eingang)).lauf, ...(vergeben.size ? { vergeben: [...vergeben] } : {}) })
}

function herkunft(req: IncomingMessage): string {
  const o = String(req.headers.origin ?? '')
  return HERKUNFT.test(o) ? o : ''
}

function kopf(res: ServerResponse, origin: string) {
  if (origin) {
    res.setHeader('Access-Control-Allow-Origin', origin)
    // Die Planer laufen unter eigenen Adressen und schicken die PlanR-Sitzung mit (credentials: 'include').
    res.setHeader('Access-Control-Allow-Credentials', 'true')
    res.setHeader('Access-Control-Allow-Methods', 'GET, PUT, POST, OPTIONS')
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type')
    res.setHeader('Vary', 'Origin')
  }
  res.setHeader('Cache-Control', 'no-store')
}

function lesenBody(req: IncomingMessage, hoechstens = 5_000_000): Promise<string> {
  return new Promise((resolve, reject) => {
    const teile: Buffer[] = []
    let n = 0
    req.on('data', (c: Buffer) => {
      n += c.length
      if (n > hoechstens) {
        reject(new Error('zu_gross'))
        req.destroy()
        return
      }
      teile.push(c)
    })
    req.on('end', () => resolve(Buffer.concat(teile).toString('utf8')))
    req.on('error', reject)
  })
}

const AKTIONEN = ['loeschen', 'zurueck', 'export', 'import', 'befund', 'pvs', 'pvs-import', 'nummer', 'sicherung'] as const
type Aktion = (typeof AKTIONEN)[number]

/**
 * Nächster freier Lauf für einen neuen Plan (die Übersicht reicht ihn dem Planer als ?ab= mit).
 * Der Zähler eines Planers liegt im Browser: Ohne Planer-Daten (neuer Arbeitsplatz, geleerter Browser) fing er
 * bei 1 an, der neue Plan traf die Nummer eines vorhandenen und ersetzte ihn beim Speichern. Vergebene Läufe
 * werden gemerkt, damit zwei Plätze zur selben Zeit nie denselben bekommen. Läuft in der Warteschlange (exklusiv).
 */
async function nummerVergeben(w: Wer, modul: string, res: ServerResponse) {
  const m = w.mandant
  const { alt, jahr, lauf } = await freierLauf(m, modul)
  await jsonSchreiben(ABLAGE(m, 'nummern'), { ...alt, [modul]: { jahr, lauf } })
  json(res, 200, { ok: true, lauf })
}

/**
 * Nächster freier Lauf eines Planers, ohne ihn zu vergeben: hinter der höchsten Nummer der Praxis in Plänen,
 * Papierkorb und Eingang und hinter schon vergebenen Läufen. Jede Meldung und der Abgleich nennen ihn dem Planer,
 * damit auch ein direkt geöffneter Planer (ohne Übersicht) nicht mit dem Zähler seines Browsers eine vergebene Nummer trifft.
 */
async function freierLauf(m: string, modul: string, karten?: PlanKarte[], graeber?: Grab[], eingang?: Eingang[]) {
  const jahr = new Date().getFullYear()
  const [k, g, e, vergeben] = await Promise.all([
    karten ?? dateiLesen(m), graeber ?? graeberLesen(m), eingang ?? eingangLesen(m),
    jsonLesen<Record<string, { jahr?: unknown; lauf?: unknown }>>(ABLAGE(m, 'nummern'), {}),
  ])
  // Alle Pläne des Planers zählen, auch die einer anderen Praxis im selben Konto: Eine Meldung fasst deren Nummern nicht an.
  const belegt = [...k, ...g, ...e].filter((x) => x.modul === modul).map((x) => x.nummer)
  const alt = vergeben && typeof vergeben === 'object' && !Array.isArray(vergeben) ? vergeben : {}
  const bisher = alt[modul]?.jahr === jahr ? Number(alt[modul].lauf) || 0 : 0
  return { alt, jahr, lauf: naechsterLauf(belegt, bisher, jahr) }
}

/** Pläne, die eine Meldung ersetzt hat, ohne auf ihnen aufzubauen (ersetzt.json der Praxis) */
const ersetztLesen = async (m: string) => {
  const roh = await jsonLesen<unknown>(ABLAGE(m, 'ersetzt'), [])
  return (Array.isArray(roh) ? roh : []) as Ersetzt[]
}

const eigeneSeite = (req: IncomingMessage) =>
  !req.headers.origin || String(req.headers.origin) === `${req.headers['x-forwarded-proto'] === 'https' ? 'https' : 'http'}://${req.headers.host}`

/** Einstellungen lesen (auch die Planer) und speichern (nur die Übersicht). */
const PVS_FREI = pvsFreiKonten(process.env.PLANR_PVS_FREI)
/** Entwicklerkonto: darf zwischen allen Praxisprogrammen wechseln */
const pvsFrei = (w: Wer) => PVS_FREI.has(w.konto.email.toLowerCase())

function einstellungen(req: IncomingMessage, res: ServerResponse, w: Wer) {
  const mandant = w.mandant
  if (req.method === 'GET') {
    Promise.all([einstellungenImVerbund(pvsOrt(w)), bridgeFuer(pvsOrt(w))])
      .then(([e, bridge]) => {
        const stand = bridge?.stand
        const agent = bridge ? { verbunden: !!stand, pvs: stand?.pvs, version: stand?.version, lokal: !!w.ort } : null
        const frei = pvsFrei(w)
        const pvsFest = pvsStehtFest({ pvs: e.pvs, bridge: !!bridge, frei })
        json(res, 200, { ok: true, mandant, einstellungen: e, agent, admin: w.konto.admin, pvsFest, pvsWahl: frei })
      })
      .catch(() => json(res, 500, { ok: false }))
    return
  }
  if (req.method !== 'POST' || !eigeneSeite(req)) return json(res, 403, { ok: false })
  if (!w.konto.admin && !pvsFrei(w)) return json(res, 403, { ok: false, meldung: 'Die Einstellungen ändern dürfen nur Praxis-Admins.' })
  lesenBody(req, 20_000).then((text) => exklusiv(async () => {
    const neu = { ...einstellungenPruefen(JSON.parse(text)), geaendert: new Date().toISOString() }
    const [bisher, bridge] = await Promise.all([einstellungenImVerbund(pvsOrt(w)), bridgeFuer(pvsOrt(w))])
    if (neu.pvs !== bisher.pvs && pvsStehtFest({ pvs: bisher.pvs, bridge: !!bridge, frei: pvsFrei(w) })) {
      return json(res, 403, { ok: false, meldung: `Das Praxisprogramm ist fest eingestellt (${pvsVon(bisher.pvs)?.name ?? bisher.pvs}). Für einen Wechsel rufen Sie uns an: 0211 3029 3035.` })
    }
    const alle = await jsonLesen<Record<string, unknown>>(EINSTELLUNGEN, {})
    await jsonSchreiben(EINSTELLUNGEN, { ...alle, [pvsOrt(w)]: neu })
    json(res, 200, { ok: true, mandant, einstellungen: neu })
  })).catch(() => { if (!res.headersSent) json(res, 400, { ok: false, meldung: 'Speichern hat nicht geklappt.' }) })
}

/**
 * Der PVS-Agent einer Praxis holt hier Aufträge ab (Long-Poll) und liefert die Antworten des Connectors.
 * Anmeldung: X-PlanR-Mandant + Bearer-Schlüssel; über den Tunnel zusätzlich das Access-Token seines Service-Tokens.
 */
async function agentEndpunkt(req: IncomingMessage, res: ServerResponse, url: string, query: string) {
    res.setHeader('Cache-Control', 'no-store')
  const mandant = String(req.headers['x-planr-mandant'] ?? '')
  const schluessel = String(req.headers.authorization ?? '').replace(/^Bearer\s+/i, '')
  if (!MANDANT_RE.test(mandant) || !schluesselPasst(await agentenLesen(), mandant, schluessel)) {
    bridgeMelden(mandant, 'abgewiesen: Schlüssel passt nicht (älteres Paket installiert?)')
    return json(res, 401, { ok: false })
  }
  if (!amPraxisPc(req) && await accessEinstellung() && !await anmeldung(req)) {
    bridgeMelden(mandant, 'abgewiesen: Access-Anmeldung fehlt')
    return json(res, 401, { ok: false })
  }
  const q = new URLSearchParams(query)
  const version = (q.get('version') ?? '').slice(0, 40) || undefined
  const status = (q.get('status') ?? '').replace(/[\u0000-\u001f]/g, ' ').slice(0, 160) || undefined
  const pruefung = url === '/api/pvs-agent/auftrag' && req.method === 'GET' && nurPruefung(version, status)
  const setup = url === '/api/pvs-agent/setup'
  if (!hub.verbunden(mandant) && !pruefung && !setup) bridgeMelden(mandant, `meldet sich an (${String(req.headers['user-agent'] ?? '').slice(0, 40)})`)
  if (await bridgeWeiterleiten(req, res, url, query)) return
  if (setup) return setupFortschritt(req, res, mandant)
  if (url.startsWith('/api/pvs-agent/update')) return bridgeUpdate(res, url, mandant, version)

  if (pruefung) {
    bridgeGeprueft.set(mandant, Date.now())
    bridgeMelden(mandant, `Installation geprüft (Bridge ${version})`)
    res.statusCode = 204
    return void res.end()
  }
  if (url === '/api/pvs-agent/auftrag' && req.method === 'GET') {
    const pvs = bridgePvsGemeldet(q.get('pvs'))
    if (status !== bridgeStatus.get(mandant)) {
      bridgeStatus.set(mandant, status)
      console.log('[planr] Bridge', mandant, 'Zustand:', status ?? '(ohne Angabe)')
    }
    if (status === 'bereit') await ortEinstellungAnlegen(mandant, q.get('pvs') ?? '')
    // Solange der Connector noch startet, kurz warten: „bereit“ soll Setup und Assistent sofort erreichen.
    const ms = status && status !== 'bereit' ? 5_000 : 25_000
    const kann = bridgeKannGemeldet(q.get('kann'))
    const auftrag = await hub.abholen(mandant, ms, { pvs, version, status, kann }, (weg) => res.on('close', weg))
    if (res.writableEnded || res.destroyed) {
      if (auftrag) hub.zurueckstellen(mandant, auftrag)
    return
  }
    // Die Einstellung in PlanR ist der Schalter. Die Bridge, die eine Ablage gerade bedient,
    // folgt deren Einstellung – nicht einer älteren eigenen, sonst bleibt sie auf Dampsoft stehen.
    const soll = bridgeSollPvs(await pvsDasDieseBridgeFaerht(mandant), pvs, kann)
    if (!auftrag) {
      if (soll) return json(res, 200, { pvs: soll })
      res.statusCode = 204
      res.end()
      return
    }
    if (auftrag.ms > 30_000) console.log('[planr] Bridge', mandant, 'holt', auftrag.method, auftrag.pfad.split('?')[0])
    return json(res, 200, soll ? { auftrag, pvs: soll } : { auftrag })
  }
  if (url === '/api/pvs-agent/antwort' && req.method === 'POST') {
    try {
      const b = JSON.parse(await lesenBody(req, 20_000_000)) as { id?: unknown; status?: unknown; daten?: unknown }
      const status = Number(b.status)
      const daten = b.daten && typeof b.daten === 'object' && !Array.isArray(b.daten) ? b.daten as Record<string, unknown> : {}
      if (typeof b.id !== 'string' || !Number.isInteger(status)) return json(res, 400, { ok: false })
      const da = hub.antworten(mandant, b.id, { ok: status >= 200 && status < 300, status, daten })
      return json(res, da ? 200 : 404, { ok: da })
    } catch {
      return json(res, 400, { ok: false })
    }
  }
  json(res, 405, { ok: false })
}

/** Eine Bridge am einzelnen PC bringt ihre Einstellung mit: Beim ersten Melden gilt das PVS, das sie dort gefunden hat. */
const ortOhneEinstellung = new Set<string>()
async function ortEinstellungAnlegen(ort: string, pvs: string) {
  if (ortOhneEinstellung.has(ort)) return
  ortOhneEinstellung.add(ort)
  if (!(await agentenLesen())[ort]?.lokalVon || !pvsVon(pvs)) return
  await exklusiv(async () => {
    const alle = await jsonLesen<Record<string, unknown>>(EINSTELLUNGEN, {})
    if (alle[ort]) return
    await jsonSchreiben(EINSTELLUNGEN, { ...alle, [ort]: { ...einstellungenPruefen({ pvs, bridge: true }), geaendert: new Date().toISOString() } })
    console.log('[planr] Bridge', ort, 'am PC: Einstellung angelegt mit', pvs)
  })
}

/**
 * POST { browser, aktiv }: Der Browser meldet sich (alle paar Sekunden und bei jeder Bedienung). Die Antwort sagt ihm,
 * mit welchem PVS er verbunden ist. Abfragen von MAS und Clara richten sich nicht danach (werFuerClient).
 */
async function ortEndpunkt(req: IncomingMessage, res: ServerResponse, w: Wer) {
  res.setHeader('Cache-Control', 'no-store')
  if (req.method !== 'POST' || !eigeneSeite(req)) return json(res, 403, { ok: false })
  const b = JSON.parse(await lesenBody(req, 500) || '{}') as { browser?: unknown; aktiv?: unknown }
  const browser = String(b.browser ?? '')
  if (!/^[A-Za-z0-9_-]{8,40}$/.test(browser)) return json(res, 400, { ok: false })
  anwesenheit.melden(w.mandant, browser, w.ort ?? '', b.aktiv === true)
  const [e, bridge] = await Promise.all([einstellungenImVerbund(pvsOrt(w)), bridgeFuer(pvsOrt(w))])
  json(res, 200, { ok: true, lokal: !!w.ort, pvs: e.pvs, name: pvsVon(e.pvs)?.name ?? '', verbunden: !!bridge?.stand })
}

const bridgeGemeldet = new Map<string, number>()
const bridgeStatus = new Map<string, string | undefined>()
/** Letzte Installationsprüfung je Praxis: Der Assistent zeigt damit, dass nur noch der Windows-Dienst fehlt. */
const bridgeGeprueft = new Map<string, number>()
const GEPRUEFT_MS = 15 * 60_000
/** hinweis: zum Abschluss, z. B. dass die Bridge nur liest oder welche von mehreren DS-Win-Kopien sie nimmt */
interface SetupStand { beginn: number; am: number; schritt: number; gesamt: number; text: string; fehler: boolean; fertig: boolean; details: string; hinweis: string }
/** Fortschritt des Setups auf dem Praxisserver – der Assistent im Browser zeigt ihn live. */
const bridgeSetup = new Map<string, SetupStand>()
const SETUP_MS = 30 * 60_000

/**
 * POST vom Setup: Schritt x von y. GET: Ist der neue Dienst verbunden? Erst ein Abruf nach Setup-Beginn zählt –
 * die eben beendete alte Bridge gilt sonst noch bis zu ONLINE_MS als verbunden.
 */
async function setupFortschritt(req: IncomingMessage, res: ServerResponse, mandant: string) {
  if (req.method === 'GET') {
    const stand = hub.verbunden(mandant)
    const neu = stand && stand.am > (bridgeSetup.get(mandant)?.beginn ?? 0) ? stand : null
    return json(res, 200, { ok: true, verbunden: !!neu, status: neu?.status, version: neu?.version })
  }
  if (req.method !== 'POST') return json(res, 405, { ok: false })
  let b: Record<string, unknown>
  try {
    b = JSON.parse(await lesenBody(req, 20_000) || '{}') as Record<string, unknown>
  } catch {
    return json(res, 400, { ok: false })
  }
  const zahl = (v: unknown) => Math.max(0, Math.min(20, Math.trunc(Number(v)) || 0))
  const jetzt = Date.now()
  const schritt = zahl(b.schritt)
  const s: SetupStand = {
    beginn: schritt <= 2 ? jetzt : bridgeSetup.get(mandant)?.beginn ?? jetzt,
    am: jetzt, schritt, gesamt: zahl(b.gesamt) || 5,
    text: String(b.text ?? '').replace(/[\u0000-\u001f]/g, ' ').slice(0, 200),
    fehler: b.fehler === true, fertig: b.fertig === true,
    details: b.fehler === true ? String(b.details ?? '').slice(-4000) : '',
    hinweis: String(b.hinweis ?? '').replace(/[\u0000-\u0009\u000b-\u001f]/g, ' ').slice(0, 800),
  }
  bridgeSetup.set(mandant, s)
  console.log('[planr] Bridge', mandant, `Setup ${String(b.version ?? '').slice(0, 10)} ${s.schritt}/${s.gesamt}${s.fehler ? ' FEHLER' : ''}: ${s.text}${s.hinweis ? ` – ${s.hinweis.replace(/\n/g, ' | ')}` : ''}`)
  if (s.fehler && s.details) console.log(s.details.slice(-2000))
  json(res, 200, { ok: true })
}

/** Höchstens einmal je Minute, Praxis und Meldung ins Protokoll – eine abgewiesene Bridge fragt alle paar Sekunden. */
function bridgeMelden(mandant: string, text: string) {
  const k = `${mandant}|${text}`
  if (Date.now() - (bridgeGemeldet.get(k) ?? 0) < 60_000) return
  bridgeGemeldet.set(k, Date.now())
  console.log('[planr] Bridge', MANDANT_RE.test(mandant) ? mandant : '(ohne Mandant)', text)
}

/**
 * Selbstaktualisierung der Bridge: Manifest (Version, Prüfsumme, Signatur) und Programmdateien. Signiert wird auf dem
 * Entwickler-PC; die Bridge prüft die Signatur selbst – PlanR reicht die Dateien nur durch.
 */
async function bridgeUpdate(res: ServerResponse, url: string, mandant: string, version?: string) {
  if (url === '/api/pvs-agent/update/paket') {
    const daten = await readFile(BRIDGE_UPDATE).catch(() => null)
    if (!daten) return json(res, 404, { ok: false })
    bridgeMelden(mandant, 'lädt das Update')
    res.setHeader('Content-Type', 'application/zip')
    return void res.end(daten)
  }
  if (url !== '/api/pvs-agent/update') return json(res, 404, { ok: false })
  const manifest = await jsonLesen<Record<string, unknown> | null>(BRIDGE_UPDATE_INFO, null)
  if (!manifest || typeof manifest.version !== 'string' || manifest.version === version) {
    res.statusCode = 204
    return void res.end()
  }
  json(res, 200, manifest)
}

async function bridgeWeiterleiten(req: IncomingMessage, res: ServerResponse, url: string, query: string) {
  if (req.headers['x-planr-weitergeleitet']) return false
  const { ziel } = await jsonLesen<{ ziel?: unknown }>(BRIDGE_WEITER, {})
  if (typeof ziel !== 'string' || !/^https:\/\/[a-z0-9.-]+$/i.test(ziel)) return false
  const kopf: Record<string, string> = { 'X-PlanR-Weitergeleitet': '1' }
  for (const k of ['authorization', 'x-planr-mandant', 'user-agent', 'content-type']) {
    const v = req.headers[k]
    if (typeof v === 'string') kopf[k] = v
  }
  const body = req.method === 'POST' ? await lesenBody(req, 20_000_000) : undefined
  // Legt die Bridge auf, muss auch der Long-Poll am Ziel enden, sonst geht dort ein Auftrag ins Leere.
  const weg = new AbortController()
  res.on('close', () => weg.abort())
  try {
    const r = await fetch(`${ziel}${url}${query ? `?${query}` : ''}`, {
      method: req.method, headers: kopf, body, signal: AbortSignal.any([weg.signal, AbortSignal.timeout(40_000)]),
    })
    const daten = Buffer.from(await r.arrayBuffer())
    if (res.writableEnded || res.destroyed) return true
    res.statusCode = r.status
    const art = r.headers.get('content-type')
    if (art) res.setHeader('Content-Type', art)
    res.end(daten)
  } catch {
    if (!res.headersSent && !res.destroyed) json(res, 502, { ok: false })
  }
  return true
}

const DOWNLOAD_SEITE = `<!doctype html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>PlanR-Bridge herunterladen</title><style>body{font:16px/1.5 system-ui,sans-serif;max-width:46rem;margin:2rem auto;padding:0 1rem;color:#1d2733}
a.knopf{display:inline-block;background:#1f6feb;color:#fff;padding:.7rem 1.2rem;border-radius:.5rem;text-decoration:none;font-weight:600}
code{background:#eef2f6;padding:.1rem .3rem;border-radius:.25rem}li{margin:.4rem 0}</style></head><body>
<h1>PlanR-Bridge für den Praxisserver</h1>
<p>Die Bridge verbindet DS-Win, DENSoffice bzw. Z1.PRO auf dem Praxisserver mit PlanR. Sie baut die Verbindung selbst auf; am Server wird kein Port geöffnet. Zusätzliche Software ist nicht nötig.</p>
<p><a class="knopf" href="/download/PlanR-Bridge.zip">Download erneut starten</a></p>
<p>Beim Öffnen von <b>planr.pickadoc.de/download</b> startet die Datei von selbst. Sie heißt PlanR-Bridge.zip und liegt im Ordner Downloads. Eine Anmeldung ist nicht nötig.</p>
<h2>Einrichten (einmal, auf dem Server mit DS-Win, DENSoffice bzw. Z1.PRO)</h2>
<p>Am besten auf dem Rechner, auf dem der DS-Win-Ordner (<code>TDAMP</code>) liegt und den die Arbeitsplätze als Netzlaufwerk verbinden.</p>
<ol>
<li>ZIP auf den Server kopieren und entpacken (Rechtsklick → „Alle extrahieren“).</li>
<li><code>Installieren.cmd</code> doppelklicken und die Windows-Abfrage mit „Ja“ bestätigen.</li>
<li>Das Fenster meldet „Connector bereit“ und „PlanR verbunden“ – fertig. Die Bridge startet ab jetzt mit dem Server.</li>
</ol>
<h2>Arbeiten mit PlanR</h2>
<p>PlanR über <code>https://planr.pickadoc.de</code> öffnen – am Praxis-PC, zu Hause oder am Handy – und mit <b>Benutzername und Passwort</b> anmelden. Jeder sieht nur die Patienten und Pläne seiner Praxis; in einer Praxisgemeinschaft ordnet der Praxis-Admin die Benutzer in PlanR unter Einstellungen → Benutzer zu.</p>
<p>Entfernen: <code>Entfernen.cmd</code> im entpackten Ordner doppelklicken. Notaus: Datei <code>STOP</code> in <code>C:\\ProgramData\\PlanR-Bridge</code> anlegen.</p>
</body></html>`

const BRIDGE_DOWNLOAD_FREI = true
const BRIDGE_DOWNLOAD_SPERRE = 'Der Download der PlanR-Bridge ist gesperrt.'

function bridgeDownloadSperren(res: ServerResponse) {
  res.statusCode = 403
  res.setHeader('Content-Type', 'text/plain; charset=utf-8')
  res.setHeader('Cache-Control', 'no-store')
  res.end(BRIDGE_DOWNLOAD_SPERRE)
}

/** Acht Zeichen aus dem Dateinamen, ohne Muster für Sätze. */
function setupCodeAusUrl(url: string): string | null {
  const anfang = '/download/PlanR-Bridge-Setup-'
  const ende = '.exe'
  if (!url.startsWith(anfang) || !url.endsWith(ende)) return null
  const code = url.slice(anfang.length, -ende.length)
  if (code.length !== 8) return null
  for (const ch of code) {
    const ok = (ch >= 'A' && ch <= 'Z') || (ch >= 'a' && ch <= 'z') || (ch >= '0' && ch <= '9')
    if (!ok) return null
  }
  return code
}

/** Angemeldet: die Adresse selbst heißt PlanR-Bridge-Setup-CODE.exe. Speichern unter behält dann die Praxis. */
async function setupExeSenden(req: IncomingMessage, res: ServerResponse, url: string) {
  const daten = await readFile(AGENT_SETUP).catch(() => null)
  if (!daten || daten.length < 1024 || daten.toString('latin1', 0, 2) !== 'MZ') {
    return json(res, 404, { ok: false, meldung: 'Das Bridge-Setup ist noch nicht gebaut (Bridge: paket-bauen.ps1).' })
  }
  const ausUrl = setupCodeAusUrl(url)
  if (ausUrl) {
    const treffer = setupCodeFinden(await agentenLesen(), ausUrl)
    if (!treffer) return json(res, 404, { ok: false, meldung: 'Diese Bridge-Datei ist abgelaufen. Bitte in PlanR erneut herunterladen.' })
    res.setHeader('X-PlanR-Code', ausUrl)
    res.setHeader('Content-Type', 'application/vnd.microsoft.portable-executable')
    res.setHeader('Content-Disposition', `attachment; filename="PlanR-Bridge-Setup-${ausUrl}.exe"`)
    res.setHeader('Content-Length', String(daten.length))
    res.end(req.method === 'HEAD' ? undefined : daten)
    return
  }
  const w = await werIst(req).catch(() => null)
  if (w?.mandant) {
    const code = neuerSetupCode()
    const praxis = (await zugaengeLesen()).mandanten[w.konto.clientId]?.praxen?.[0]?.name ?? ''
    await exklusiv(async () => {
      const liste = await agentenLesen()
      liste[w.mandant] = setupCodeSetzen(liste[w.mandant], code, praxis, Date.now())
      await jsonSchreiben(AGENTEN, liste)
    })
    console.log('[planr] Bridge-Setup für', w.mandant, 'von', w.konto.email)
    res.statusCode = 302
    res.setHeader('Location', `/download/PlanR-Bridge-Setup-${code}.exe`)
    res.end()
    return
  }
  res.setHeader('Content-Type', 'application/vnd.microsoft.portable-executable')
  res.setHeader('Content-Disposition', 'attachment; filename="PlanR-Bridge-Setup.exe"')
  res.setHeader('Content-Length', String(daten.length))
  res.end(req.method === 'HEAD' ? undefined : daten)
}

function download(req: IncomingMessage, res: ServerResponse, url: string, query = '') {
  if (req.method !== 'GET' && req.method !== 'HEAD') return json(res, 405, { ok: false })
  // Cloudflare hält .zip sonst zwischengespeichert und liefert nach einem Neubau das alte Paket.
  res.setHeader('Cache-Control', 'no-store')
  if (!BRIDGE_DOWNLOAD_FREI) return bridgeDownloadSperren(res)
  if ((url === '/download' || url === '/download/') && new URLSearchParams(query).get('anleitung') === '1') {
    stat(AGENT_PAKET).then((s) => Math.round(s.mtimeMs).toString(36), () => '0').then((stand) => {
      res.setHeader('Content-Type', 'text/html; charset=utf-8')
      res.end(DOWNLOAD_SEITE.replace('STAND', stand))
    })
    return
  }
  if (url === '/download/PlanR-Bridge-Setup.exe' || setupCodeAusUrl(url)) {
    void setupExeSenden(req, res, url)
    return
  }
  readFile(AGENT_PAKET).then((daten) => {
    res.setHeader('Content-Type', 'application/zip')
    res.setHeader('Content-Disposition', 'attachment; filename="PlanR-Bridge.zip"')
    res.setHeader('Content-Length', String(daten.length))
    res.end(req.method === 'HEAD' ? undefined : daten)
  }).catch(() => json(res, 404, { ok: false, meldung: 'Das Bridge-Paket ist noch nicht gebaut (Bridge: paket-bauen.ps1).' }))
}

const buchungBremse = new Bremse(5, 60 * 60_000)
const funnelBremse = new Bremse(80, 60 * 60_000)

async function funnelSpeichern(schritt: FunnelSchritt, kanal?: unknown, kampagne?: unknown) {
  try {
    await exklusiv(async () => {
      const aktuell = await jsonLesen<FunnelDatei>(FUNNEL, { tage: {} })
      await jsonSchreiben(FUNNEL, funnelBuchen(aktuell, { schritt, kanal, kampagne }))
    })
  } catch { /* Statistik blockiert niemals Buchung oder Seitenaufruf */ }
}

/** POST: cookie-freier Conversion-Schritt der Landingpage (204). */
async function funnelEndpunkt(req: IncomingMessage, res: ServerResponse) {
  res.setHeader('Cache-Control', 'no-store')
  if (req.method !== 'POST' || !eigeneSeite(req)) { res.statusCode = 405; res.end(); return }
  if (funnelBremse.gesperrt(ip(req))) { res.statusCode = 429; res.end(); return }
  const roh = JSON.parse(await lesenBody(req, 2_000)) as { schritt?: unknown; kanal?: unknown; kampagne?: unknown }
  if (!istFunnelSchritt(roh.schritt) || roh.schritt === 'buchung_ok') {
    res.statusCode = 400; res.end(); return
  }
  funnelBremse.fehler(ip(req))
  await funnelSpeichern(roh.schritt, roh.kanal, roh.kampagne)
  res.statusCode = 204
  res.end()
}

/** GET: Conversion-Bericht für das Superuser-Dashboard. */
async function funnelBerichtEndpunkt(req: IncomingMessage, res: ServerResponse) {
  res.setHeader('Cache-Control', 'no-store')
  if (req.method !== 'GET') return json(res, 405, { ok: false })
  const wer = await betreiberDerProbe(req)
  if (!('konto' in wer)) return json(res, wer.status, { ok: false })
  const daten = await jsonLesen<FunnelDatei>(FUNNEL, { tage: {} })
  json(res, 200, { ok: true, ...funnelAuswerten(daten) })
}

/** POST: Buchung von der Startseite – speichern, Info-Mail an Pickadoc, Bestätigung an die Praxis. Ohne Anmeldung. */
async function buchungEndpunkt(req: IncomingMessage, res: ServerResponse) {
  res.setHeader('Cache-Control', 'no-store')
  if (req.method !== 'POST' || !eigeneSeite(req)) return json(res, 405, { ok: false })
  if (buchungBremse.gesperrt(ip(req))) return json(res, 429, { ok: false, meldung: 'Zu viele Buchungen von diesem Anschluss. Bitte rufen Sie uns an: 0211 3029 3035.' })
  const roh = JSON.parse(await lesenBody(req, 30_000)) as Record<string, unknown>
  // Unsichtbares Feld: füllen nur Bots aus
  if (String(roh.firma2 ?? '')) return json(res, 200, { ok: true, id: 'B-0' })
  const r = buchungPruefen(roh)
  if (!r.ok) return json(res, 400, { ok: false, fehler: r.fehler, meldung: 'Bitte die markierten Angaben prüfen.' })
  buchungBremse.fehler(ip(req))
  const b = { ...r.buchung, konto: await kontoAnlegen(r.buchung, r.passwort) }
  await exklusiv(async () => {
    const alle = await jsonLesen<Buchung[]>(BUCHUNGEN, [])
    const { liste } = testaboAbschliessen(Array.isArray(alle) ? alle : [])
    // Dieselbe Adresse hatte schon eine Buchung ohne Praxis (Konto existierte in Pickadoc). Die neue Anlage trägt die Kennung nach.
    const fund = b.konto.clientId ? { clientId: b.konto.clientId, ...(b.konto.uid ? { uid: b.konto.uid } : {}) } : null
    const basis = fund ? (kontoMerken(liste, b.inhaber.email, fund) ?? liste) : liste
    await jsonSchreiben(BUCHUNGEN, [...basis, b])
  })
  void funnelSpeichern('buchung_ok', roh.funnelKanal, roh.funnelKampagne)
  const glaeubiger = process.env.PLANR_GLAEUBIGER_ID?.trim() ?? ''
  const info = infoMail(b, glaeubiger)
  const kunde = kundenMail(b, glaeubiger)
  const [infoOk, kundeOk] = await Promise.all([
    mailSenden(ORDNER, { an: infoAdresse(), betreff: info.betreff, text: info.text, antwortAn: b.inhaber.email }),
    mailSenden(ORDNER, { an: b.inhaber.email, betreff: kunde.betreff, text: kunde.text, antwortAn: infoAdresse() }),
  ])
  if (!infoOk) console.error('[planr] Buchung', b.id, 'gespeichert, Info-Mail fehlt – data/buchungen.json prüfen')
  await geloeschteSchreiben(geloeschtFreigeben(await geloeschteLesen(), { email: b.inhaber.email, clientIds: b.konto.clientId ? [b.konto.clientId] : [] }))
  let angemeldet = false
  if (b.konto.status === 'angelegt' && b.konto.clientId) {
    // Praxissystem aus der Buchung übernehmen und gleich anmelden: Die Bestätigungsseite lädt die Bridge direkt.
    const mandant = mandantVon(await zugaengeLesen(), { clientId: b.konto.clientId })
    await exklusiv(async () => {
      const alle = await jsonLesen<Record<string, unknown>>(EINSTELLUNGEN, {})
      if (!alle[mandant]) await jsonSchreiben(EINSTELLUNGEN, { ...alle, [mandant]: { ...einstellungenPruefen({ pvs: b.pvs.id, bridge: true }), geaendert: new Date().toISOString() } })
    }).catch(() => undefined)
    const a = await einloggen(b.inhaber.email, r.passwort).catch(() => null)
    if (a?.ok && a.wert.konto.clientId === b.konto.clientId) {
      await sitzungStarten(req, res, a.wert.konto, a.wert.erneuern)
      angemeldet = true
    }
  }
  json(res, 200, { angemeldet, ok: true, id: b.id, paket: b.paket, pvs: b.pvs.id, email: b.inhaber.email, bestaetigt: kundeOk, konto: b.konto.status, testabo: b.testabo ?? null })
}

/** Aus einem laufenden Testabo das reguläre Abo machen: SEPA auf die vorhandene Buchung, Vermerk, kein Plan-Deckel mehr. */
async function testaboAbschlussEndpunkt(req: IncomingMessage, res: ServerResponse) {
  res.setHeader('Cache-Control', 'no-store')
  if (req.method !== 'POST' || !eigeneSeite(req)) return json(res, 405, { ok: false })
  const w = await werIst(req)
  if (!w) return json(res, 401, { ok: false, meldung: 'Bitte anmelden.' })
  const roh = JSON.parse(await lesenBody(req, 20_000)) as Record<string, unknown>
  const z = await zugaengeLesen()
  const ergebnis = await exklusiv(async () => {
    const liste = await buchungenStand()
    const b = buchungAusListe(liste, z, w.konto.clientId)
    if (!b) return { status: 404 as const, body: { ok: false, meldung: 'Zu dieser Praxis liegt keine Buchung.' } }
    const geprueft = aboAbschlussPruefen(b, roh)
    if (!geprueft.ok) return { status: 400 as const, body: { ok: false, fehler: geprueft.fehler, meldung: 'Bitte die markierten Angaben prüfen.' } }
    await jsonSchreiben(BUCHUNGEN, liste.map((x) => x.id === b.id ? geprueft.buchung : x))
    return { status: 200 as const, buchung: geprueft.buchung }
  })
  if (ergebnis.status !== 200 || !('buchung' in ergebnis)) return json(res, ergebnis.status, ergebnis.body)
  const b = ergebnis.buchung
  berechtigungen.delete(w.konto.clientId)
  const frei = await masPlanr(w, '/testabo-freigeben', { method: 'POST', body: { mandatsreferenz: b.sepa.mandatsreferenz } })
  if (!frei.ok) console.error('[planr] Testabo', b.id, 'abgeschlossen, Freigabe in MAS fehlt:', frei.status)
  const glaeubiger = process.env.PLANR_GLAEUBIGER_ID?.trim() ?? ''
  const info = infoMail(b, glaeubiger)
  const kunde = kundenMail(b, glaeubiger)
  await Promise.all([
    mailSenden(ORDNER, { an: infoAdresse(), betreff: info.betreff, text: info.text, antwortAn: b.inhaber.email }),
    mailSenden(ORDNER, { an: b.inhaber.email, betreff: kunde.betreff, text: kunde.text, antwortAn: infoAdresse() }),
  ])
  json(res, 200, { ok: true })
}

/** Bestehende Praxis zur E-Mail, nur gelesen. Legt nichts an und ändert das Pickadoc-Konto nicht. */
async function praxisFinden(email: string): Promise<{ clientId: string; uid?: string } | null> {
  try {
    const r = await fetch(`${MAS}/konto`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-PlanR-Key': masSchluessel() },
      body: JSON.stringify({ email }),
      signal: AbortSignal.timeout(8_000),
    })
    const d = await r.json().catch(() => ({})) as { ok?: boolean; clientId?: string; uid?: string }
    if (!r.ok || !d.clientId) return null
    return { clientId: d.clientId, ...(d.uid ? { uid: d.uid } : {}) }
  } catch {
    return null
  }
}

/** Praxis und Admin-Konto in Pickadoc anlegen (über MAS). Es gibt keine Uhr: die Buchung wartet, bis die Anlage antwortet. */
async function kontoAnlegen(b: Buchung, passwort: string): Promise<NonNullable<Buchung['konto']>> {
  try {
    const r = await fetch(`${MAS}/registrieren`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-PlanR-Key': masSchluessel() },
      body: JSON.stringify({
        email: b.inhaber.email, passwort, titel: b.inhaber.titel, vorname: b.inhaber.vorname, nachname: b.inhaber.nachname,
        praxis: { name: b.praxis.name, strasse: b.praxis.strasse, plz: b.praxis.plz, ort: b.praxis.ort },
        paket: b.paket, sprachsteuerung: PAKETE[b.paket].sprachsteuerung, doku: b.doku === true, buchung: b.id, mandatsreferenz: b.sepa.mandatsreferenz,
        testaboBis: b.testabo?.bis ?? '',
      }),
    })
    const d = await r.json().catch(() => ({})) as { ok?: boolean; clientId?: string; uid?: string; error?: string }
    if (r.ok && d.ok && d.clientId) return { status: 'angelegt', clientId: d.clientId, ...(d.uid ? { uid: d.uid } : {}) }
    if (r.status === 409) return { status: 'vorhanden' }
    console.error('[planr] Konto für Buchung', b.id, 'nicht angelegt:', r.status, d.error ?? '')
  } catch (e) {
    console.error('[planr] Konto für Buchung', b.id, 'nicht angelegt:', e instanceof Error ? e.message : e)
  }
  return { status: 'manuell' }
}

/**
 * Bridge-Schlüssel der eigenen Praxis (Einrichtungsassistent). GET: Stand · POST: neuen Schlüssel erzeugen (nur Admin).
 * Der Schlüssel wird nur jetzt angezeigt; PlanR speichert den Hash. Ein neuer Schlüssel trennt eine laufende Bridge.
 */
async function bridgeSchluessel(req: IncomingMessage, res: ServerResponse, w: Wer) {
  res.setHeader('Cache-Control', 'no-store')
  const m = w.mandant
  if (req.method === 'GET') {
    const bridge = await bridgeFuer(m)
    const alt = !!bridge
    const stand = bridge?.stand ?? null
    const geprueft = !stand && Date.now() - (bridgeGeprueft.get(m) ?? 0) < GEPRUEFT_MS
    const s = bridgeSetup.get(m)
    const setup = s && Date.now() - s.am < SETUP_MS
      ? { schritt: s.schritt, gesamt: s.gesamt, text: s.text, fehler: s.fehler, fertig: s.fertig, details: s.details, hinweis: s.hinweis, vor: Math.round((Date.now() - s.am) / 1000) }
      : undefined
    return json(res, 200, { ok: true, mandant: m, eingerichtet: !!alt, verbunden: !!stand, geprueft, setup, pvs: stand?.pvs, version: stand?.version, status: stand?.status })
  }
  if (req.method !== 'POST' || !eigeneSeite(req)) return json(res, 405, { ok: false })
  if (!w.konto.admin) return json(res, 403, { ok: false, meldung: 'Den Bridge-Schlüssel erzeugen dürfen nur Praxis-Admins.' })
  const b = JSON.parse(await lesenBody(req, 1000) || '{}') as { neu?: unknown }
  const schluesselNeu = neuerSchluessel()
  const ergebnis = await exklusiv(async () => {
    const liste = await agentenLesen()
    const alt = liste[m]
    if (alt && b.neu !== true) return 'vorhanden' as const
    liste[m] = { ...alt, hash: schluesselHash(schluesselNeu), frueher: [], emails: alt?.emails ?? [], geraete: alt?.geraete ?? [], angelegt: new Date().toISOString() }
    await jsonSchreiben(AGENTEN, liste)
    return 'neu' as const
  })
  if (ergebnis === 'vorhanden') return json(res, 409, { ok: false, meldung: 'Für Ihre Praxis gibt es schon einen Bridge-Schlüssel. Ein neuer trennt die laufende Bridge.' })
  json(res, 200, { ok: true, mandant: m, schluessel: schluesselNeu })
}

/**
 * POST: persönliches Bridge-Paket (nur Admin). Erzeugt einen neuen Schlüssel und legt ihn mit Mandant als
 * einrichtung.json ins ZIP – die Installation braucht so keine Eingaben. Schlüssel früherer Pakete bleiben eine Weile gültig.
 */
async function bridgePaket(req: IncomingMessage, res: ServerResponse, w: Wer) {
  res.setHeader('Cache-Control', 'no-store')
  if (req.method !== 'POST' || !eigeneSeite(req)) return json(res, 405, { ok: false })
  if (!BRIDGE_DOWNLOAD_FREI) return json(res, 403, { ok: false, meldung: BRIDGE_DOWNLOAD_SPERRE })
  if (!w.konto.admin) return json(res, 403, { ok: false, meldung: 'Die Bridge-Datei startet ohne Anmeldung unter planr.pickadoc.de/download.' })
  const basis = await readFile(AGENT_PAKET).catch(() => null)
  if (!basis || basis.length < 30 || basis.readUInt32LE(0) !== 0x04034b50) {
    return json(res, 503, { ok: false, meldung: 'Das Bridge-Paket ist gerade nicht verfügbar. Bitte rufen Sie uns an: 0211 3029 3035.' })
  }
  const erster = basis.subarray(30, 30 + basis.readUInt16LE(26)).toString('utf8')
  const trenner = erster.includes('\\') ? '\\' : '/'
  const wurzel = erster.split(/[\\/]/)[0] || 'PlanR-Bridge'
  const m = w.mandant
  const schluesselNeu = neuerSchluessel()
  await exklusiv(async () => {
    const liste = await agentenLesen()
    liste[m] = paketSchluesselSetzen(liste[m], schluesselHash(schluesselNeu))
    await jsonSchreiben(AGENTEN, liste)
  })
  const z = await zugaengeLesen()
  const praxis = z.mandanten[w.konto.clientId]?.praxen?.[0]?.name ?? ''
  const einrichtung = { planr: `https://${req.headers.host ?? 'planr.pickadoc.de'}`, mandant: m, schluessel: schluesselNeu, praxis }
  const daten = zipMitDatei(basis, [wurzel, 'programm', 'agent', 'einrichtung.json'].join(trenner), Buffer.from(JSON.stringify(einrichtung, null, 2)))
  console.log('[planr] Bridge-Paket für', m, 'von', w.konto.email)
  res.setHeader('Content-Type', 'application/zip')
  res.setHeader('Content-Disposition', 'attachment; filename="PlanR-Bridge.zip"')
  res.setHeader('Content-Length', String(daten.length))
  res.end(daten)
}

/**
 * POST: Bridge-Setup für die eigene Praxis (nur Admin). Die Datei ist für alle gleich (und bleibt so signierbar);
 * der Einrichtungscode steht im Dateinamen, das Setup tauscht ihn bei /api/bridge-setup/einloesen gegen den Zugang.
 */
async function bridgeSetupLaden(req: IncomingMessage, res: ServerResponse, w: Wer, lokal = false) {
  res.setHeader('Cache-Control', 'no-store')
  if (req.method !== 'POST' || !eigeneSeite(req)) return json(res, 405, { ok: false })
  if (!BRIDGE_DOWNLOAD_FREI) return json(res, 403, { ok: false, meldung: BRIDGE_DOWNLOAD_SPERRE })
  if (!w.konto.admin) return json(res, 403, { ok: false, meldung: 'Die Bridge-Datei startet ohne Anmeldung unter planr.pickadoc.de/download.' })
  const daten = await readFile(AGENT_SETUP).catch(() => null)
  if (!daten || daten.length < 1024 || daten.toString('latin1', 0, 2) !== 'MZ') {
    return json(res, 503, { ok: false, meldung: 'Das Bridge-Setup ist gerade nicht verfügbar. Bitte rufen Sie uns an: 0211 3029 3035.' })
  }
  const m = w.mandant
  const praxis = (await zugaengeLesen()).mandanten[w.konto.clientId]?.praxen?.[0]?.name ?? ''
  const code = neuerSetupCode()
  await exklusiv(async () => {
    const liste = await agentenLesen()
    liste[m] = setupCodeSetzen(liste[m], code, praxis, Date.now(), lokal)
    await jsonSchreiben(AGENTEN, liste)
  })
  console.log('[planr] Bridge-Setup für', m, 'von', w.konto.email)
  res.setHeader('Content-Type', 'application/vnd.microsoft.portable-executable')
  res.setHeader('Content-Disposition', `attachment; filename="PlanR-Bridge-Setup-${code}.exe"`)
  res.setHeader('X-PlanR-Code', code)
  res.setHeader('Content-Length', String(daten.length))
  res.end(daten)
}

const setupBremse = new Bremse(10, 15 * 60_000)

/** POST {code} vom Setup, ohne Anmeldung: neuer Bridge-Schlüssel für die Praxis des Codes. */
async function bridgeSetupEinloesen(req: IncomingMessage, res: ServerResponse) {
  res.setHeader('Cache-Control', 'no-store')
  if (req.method !== 'POST') return json(res, 405, { ok: false })
  if (setupBremse.gesperrt(ip(req))) return json(res, 429, { ok: false, meldung: 'Zu viele falsche Einrichtungscodes. Bitte in 15 Minuten noch einmal versuchen oder uns anrufen: 0211 3029 3035.' })
  const b = JSON.parse(await lesenBody(req, 1000) || '{}') as { code?: unknown }
  const schluesselNeu = neuerSchluessel()
  const treffer = await exklusiv(async () => {
    const liste = await agentenLesen()
    const t = setupCodeFinden(liste, String(b.code ?? ''))
    if (!t) return null
    if (t.lokal) {
      // Jeder PC bekommt seine eigene Bridge-Kennung: dieselbe Datei läuft auf mehreren PCs, ohne dass sie sich Aufträge wegnehmen.
      const ort = neueOrtKennung()
      liste[ort] = { hash: schluesselHash(schluesselNeu), emails: [], geraete: [], lokalVon: t.mandant, name: t.praxis, angelegt: new Date().toISOString() }
      await jsonSchreiben(AGENTEN, liste)
      return { ...t, mandant: ort }
    }
    liste[t.mandant] = paketSchluesselSetzen(liste[t.mandant], schluesselHash(schluesselNeu))
    await jsonSchreiben(AGENTEN, liste)
    return t
  })
  if (!treffer) {
    setupBremse.fehler(ip(req))
    return json(res, 404, { ok: false, meldung: 'Dieser Einrichtungscode ist ungültig oder abgelaufen. Bitte die Bridge in PlanR unter „Einrichtung“ neu herunterladen und die neue Datei öffnen.' })
  }
  const pvs = treffer.lokal ? '' : einstellungenPruefen((await jsonLesen<Record<string, unknown>>(EINSTELLUNGEN, {}))[treffer.mandant] ?? LEER).pvs
  const host = /^[a-z0-9.-]+(:\d+)?$/i.test(req.headers.host ?? '') ? req.headers.host! : 'planr.pickadoc.de'
  const planr = `${/^(127\.0\.0\.1|localhost)(:\d+)?$/.test(host) ? 'http' : 'https'}://${host}`
  console.log('[planr] Bridge-Setup eingelöst für', treffer.mandant, `(${pvs || 'PVS offen'})`)
  json(res, 200, { ok: true, planr, mandant: treffer.mandant, schluessel: schluesselNeu, praxis: treffer.praxis, pvs })
}

/**
 * HKP-Clara (nur PlanR ohne MAS): GET Stand + Ruf-Name · PUT {assistantName} (Admins) · POST kopplung → QR fürs Handy.
 * Clara-Sitzungen laufen unter der Pickadoc-Praxis des Kontos, daher nicht über w.register.
 * Bei gekoppelten Konten entscheidet MAS, wessen Clara gilt: Stand und Handy-Kopplung kommen von diesem Konto.
 */
async function claraEndpunkt(req: IncomingMessage, res: ServerResponse, url: string, w: Wer) {
  res.setHeader('Cache-Control', 'no-store')
  const praxis: Wer = { ...w, register: w.konto.clientId }
  const weiter = (r: Awaited<ReturnType<typeof masPlanr>>) => json(res, r.status, r.daten)
  if (url === '/api/clara' && req.method === 'GET') return weiter(await masPlanr(praxis, '/clara'))
  if (!eigeneSeite(req)) return json(res, 403, { ok: false })
  if (url === '/api/clara' && req.method === 'PUT') {
    if (!w.konto.admin) return json(res, 403, { ok: false, meldung: 'Den Namen der Assistentin ändern dürfen nur Praxis-Admins.' })
    const b = JSON.parse(await lesenBody(req, 1000) || '{}') as { assistantName?: unknown }
    return weiter(await masPlanr(praxis, '/clara', { method: 'PUT', body: { assistantName: String(b.assistantName ?? '') } }))
  }
  if (url === '/api/clara/kopplung' && req.method === 'POST') {
    return weiter(await masPlanr(praxis, '/clara/kopplung', { method: 'POST', body: { name: w.konto.name || w.konto.email, nutzer: w.konto.uid, role: w.konto.role } }))
  }
  json(res, 405, { ok: false })
}

/** Dieselbe Clara wie am Telefon, nur geschrieben. Die Praxis kommt aus der Anmeldung. */
async function claraText(req: IncomingMessage, res: ServerResponse, w: Wer) {
  if (req.method !== 'POST' || !eigeneSeite(req)) return json(res, 403, { ok: false })
  let daten: { text?: unknown; sitzung?: unknown; plan?: unknown; uebersicht?: unknown }
  try {
    daten = JSON.parse(await lesenBody(req, 8000) || '{}')
  } catch {
    return json(res, 400, { ok: false })
  }
  const text = String(daten.text ?? '').trim().slice(0, 2000)
  const sitzung = String(daten.sitzung ?? '')
  if (!text || !/^[A-Za-z0-9_-]{6,40}$/.test(sitzung)) return json(res, 400, { ok: false })
  // Wer im Chat schreibt, arbeitet gerade an diesem Browser: Claras Rückfragen ans PVS gehen an dessen Praxisprogramm.
  anwesenheit.melden(w.mandant, `chat-${sitzung}`, w.ort ?? '', true)
  const roh = daten.plan && typeof daten.plan === 'object' ? daten.plan as Record<string, unknown> : null
  const plan = roh ? {
    patient: String(roh.patient ?? '').slice(0, 80),
    nummer: String(roh.nummer ?? '').slice(0, 40),
    modul: String(roh.modul ?? '').slice(0, 20),
  } : undefined
  // Zahlen der Übersicht für Fragen zur Liste: nur ohne offenen Plan, aus den erlaubten Feldern neu aufgebaut.
  // Passt ein Wert nicht, geht der Block nicht mit; der Satz selbst geht trotzdem an Clara.
  const uebersicht = plan ? null : uebersichtPruefen(daten.uebersicht)
  // Gekoppelte Konten: geschrieben wird mit der Clara des Kontos, das MAS dafür meldet.
  const verbund = claraImVerbund(await zugaengeLesen(), w.konto.clientId, (await berechtigung(w.konto.clientId))?.claraVerbund)
  const ziel = process.env.CLARA_TEXT_URL?.trim() || 'http://127.0.0.1:8124/zug'
  const schreiben = (zeile: string) => {
    if (!res.headersSent) res.writeHead(200, { 'Content-Type': 'application/x-ndjson; charset=utf-8', 'Cache-Control': 'no-store' })
    res.write(zeile.endsWith('\n') ? zeile : `${zeile}\n`)
  }
  try {
    const antwort = await fetch(ziel, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ clientId: verbund?.praxis ?? w.konto.clientId, sitzung, text, plan, ...(uebersicht ? { uebersicht } : {}) }),
      signal: AbortSignal.timeout(120000),
    })
    if (!antwort.ok || !antwort.body) {
      schreiben(JSON.stringify({ type: 'fehler', text: 'Clara ist gerade nicht erreichbar.' }))
      res.end()
      return
    }
    if (!res.headersSent) res.writeHead(200, { 'Content-Type': 'application/x-ndjson; charset=utf-8', 'Cache-Control': 'no-store' })
    const reader = antwort.body.getReader()
    const dec = new TextDecoder()
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      res.write(dec.decode(value, { stream: true }))
    }
    res.end()
  } catch {
    schreiben(JSON.stringify({ type: 'fehler', text: 'Clara ist gerade nicht erreichbar.' }))
    if (!res.writableEnded) res.end()
  }
}

/**
 * Kostenvoranschlag per Mail: GET Versandweg (MAS-Praxis → Nadine, sonst Mailprogramm) · POST kontakt {vorname, name, geburtsdatum}
 * → E-Mail aus der Pickadoc-Kartei · POST senden {to, subject, text, pdf} → Nadine sendet. Immer das Postfach der eigenen Praxis.
 */
async function versandEndpunkt(req: IncomingMessage, res: ServerResponse, url: string, w: Wer) {
  res.setHeader('Cache-Control', 'no-store')
  const praxis: Wer = { ...w, register: w.konto.clientId }
  const nadine = (await berechtigung(w.konto.clientId))?.mas === true
  if (url === '/api/versand' && req.method === 'GET') return json(res, 200, { ok: true, weg: nadine ? 'nadine' : 'mailprogramm' })
  if (req.method !== 'POST' || !(eigeneSeite(req) || herkunft(req))) return json(res, 403, { ok: false })
  if (url === '/api/versand/vermerk') {
    const b = JSON.parse(await lesenBody(req, 2000) || '{}') as Record<string, unknown>
    const nummer = String(b.nummer ?? '').slice(0, 80)
    const an = String(b.an ?? '').trim().slice(0, 200)
    const weg = b.weg === 'nadine' ? 'nadine' : 'mailprogramm'
    const modul = String(b.modul ?? '')
    return exklusiv(async () => {
      const k = (await dateiLesen(w.mandant)).find((x) => MIT_VERSAND.has(x.modul) && x.nummer === nummer && sichtbar(w, x))
      const ziel = k ? schluessel(k.modul, k.nummer) : modul === 'hkp' && nummer ? schluessel('hkp', nummer) : ''
      if (!ziel) return json(res, 404, { ok: false })
      const vermerk: VersandVermerk = { am: new Date().toISOString(), an, weg }
      await jsonSchreiben(ABLAGE(w.mandant, 'versendet'), { ...await versendetLesen(w.mandant), [ziel]: vermerk })
      json(res, 200, { ok: true })
    })
  }
  if (!nadine) return json(res, 409, { ok: false, meldung: 'Versand über Nadine gibt es nur mit Pickadoc MAS.' })
  if (url === '/api/versand/pdf') {
    // Der Planer legt nach dem Speichern das PDF des offenen Plans ab; Clara holt es über /api/intern/plan/pdf.
    const b = JSON.parse(await lesenBody(req, 20_000_000) || '{}') as Record<string, unknown>
    const nummer = String(b.nummer ?? '').slice(0, 80)
    const base64 = String(b.base64 ?? '')
    if (!nummer || !/^[A-Za-z0-9+/=]{100,15000000}$/.test(base64) || !Buffer.from(base64.slice(0, 8), 'base64').toString('latin1').startsWith('%PDF')) {
      return json(res, 400, { ok: false })
    }
    return exklusiv(async () => {
      const k = (await dateiLesen(w.mandant)).find((x) => MIT_VERSAND.has(x.modul) && x.nummer === nummer && sichtbar(w, x))
      if (!k) return json(res, 404, { ok: false })
      const stand = (await inhalteLesen(w.mandant))[schluessel(k.modul, k.nummer)]?.geaendert ?? k.geaendert
      const dateiname = String(b.dateiname ?? '').replace(/[^\w .()-]/g, '_').slice(0, 120) || `${k.nummer}.pdf`
      await pdfAblegen(w.mandant, k.modul, k.nummer, stand, dateiname.endsWith('.pdf') ? dateiname : `${dateiname}.pdf`, Buffer.from(base64, 'base64'))
      json(res, 200, { ok: true, stand })
    })
  }
  const weiter = (r: Awaited<ReturnType<typeof masPlanr>>) => json(res, r.status, r.daten)
  if (url === '/api/versand/kontakt') {
    const b = JSON.parse(await lesenBody(req, 2000) || '{}') as Record<string, unknown>
    const t = (k: string) => String(b[k] ?? '').slice(0, 80)
    return weiter(await masPlanr(praxis, '/kva/kontakt', { method: 'POST', body: { vorname: t('vorname'), name: t('name'), geburtsdatum: t('geburtsdatum') } }))
  }
  if (url === '/api/versand/senden') {
    const b = JSON.parse(await lesenBody(req, 20_000_000) || '{}') as Record<string, unknown>
    const body = { to: b.to, subject: b.subject, text: b.text, pdf: b.pdf, wer: w.konto.name || w.konto.email }
    const r = await masPlanr(praxis, '/kva/senden', { method: 'POST', body, ms: 60_000 })
    if (r.ok) console.log('[planr] Kostenvoranschlag über Nadine gesendet', w.konto.clientId)
    return weiter(r)
  }
  json(res, 404, { ok: false })
}

// ---------- Praxis-Verbund (verbund.ts) ----------

const VERBUND_CODES = `${ORDNER}/verbund-codes.json`
const verbundBremse = new Bremse(8, 15 * 60_000)
const codesLesen = async () => {
  const roh = await jsonLesen<unknown>(VERBUND_CODES, [])
  return (Array.isArray(roh) ? roh.filter((c) => c && typeof c.hash === 'string' && typeof c.haupt === 'string') : []) as VerbundCode[]
}
/** MAS führt dieselbe Zuordnung, damit Clara/Eva in der Sprach-App ins gemeinsame HKP-Register schreiben */
const masVerbund = (gast: string, method: 'POST' | 'DELETE', body?: unknown) =>
  masPlanr({ register: gast } as Wer, '/verbund', { method, body }).catch(() => ({ ok: false, status: 502, daten: {} as Record<string, unknown> }))
const masMeldung = (r: { daten: Record<string, unknown> }, sonst: string) => (typeof r.daten.message === 'string' && r.daten.message) || sonst

/**
 * Zwei Pickadoc-Praxen teilen sich PlanR. GET: Stand · POST code: Kopplungscode erzeugen (Haupt-Praxis) ·
 * POST beitreten {code, bestaetigt}: erst Vorschau, dann koppeln (Gast-Praxis) · DELETE {gast?}: entkoppeln. Nur Admins.
 */
async function verbundEndpunkt(req: IncomingMessage, res: ServerResponse, url: string, w: Wer) {
  res.setHeader('Cache-Control', 'no-store')
  const ich = w.konto.clientId
  if (url === '/api/verbund' && req.method === 'GET') {
    const z = await zugaengeLesen()
    const v = verbundVon(z, ich)
    return json(res, 200, {
      ok: true, admin: w.konto.admin,
      gast: v ? { haupt: v.haupt, name: v.hauptName, seit: v.seit, von: v.von } : null,
      gaeste: gaesteVon(z, ich).map(([clientId, g]) => ({ clientId, name: g.gastName, seit: g.seit, von: g.von })),
    })
  }
  if (!eigeneSeite(req)) return json(res, 403, { ok: false })
  if (!w.konto.admin) return json(res, 403, { ok: false, meldung: 'Praxen koppeln und entkoppeln dürfen nur Praxis-Admins.' })

  if (url === '/api/verbund/code' && req.method === 'POST') {
    if (verbundVon(await zugaengeLesen(), ich)) return json(res, 409, { ok: false, meldung: 'Ihre Praxis ist selbst an eine andere gekoppelt. Den Code erzeugt die andere Praxis.' })
    const code = neuerVerbundCode()
    await exklusiv(async () => jsonSchreiben(VERBUND_CODES, codeSetzen(await codesLesen(), code, ich, w.konto.email)))
    console.log('[planr] Verbund-Code für', ich, 'von', w.konto.email)
    return json(res, 200, { ok: true, code, minuten: CODE_MINUTEN })
  }

  if (url === '/api/verbund/beitreten' && req.method === 'POST') {
    if (verbundBremse.gesperrt(ip(req))) return json(res, 429, { ok: false, meldung: 'Zu viele falsche Codes. Bitte in 15 Minuten noch einmal versuchen.' })
    const b = JSON.parse(await lesenBody(req, 1000) || '{}') as { code?: unknown; bestaetigt?: unknown }
    const code = String(b.code ?? '')
    const c = codeFinden(await codesLesen(), code)
    if (!c) {
      verbundBremse.fehler(ip(req))
      return json(res, 404, { ok: false, meldung: 'Dieser Code ist ungültig oder abgelaufen. Bitte in der anderen Praxis einen neuen erzeugen.' })
    }
    const z = await zugaengeLesen()
    const grund = koppelnPruefen(z, ich, c.haupt)
    if (grund) return json(res, 409, { ok: false, meldung: grund })
    if (b.bestaetigt !== true) {
      const eigene = (await dateiLesen(mandantVon(z, w.konto))).length
      const praxen = (z.mandanten[c.haupt]?.praxen ?? []).map((p) => p.name ?? `Praxis ${p.nummer}`)
      return json(res, 200, { ok: true, vorschau: { von: c.von, praxen, eigenePlaene: eigene } })
    }
    const frei = await exklusiv(async () => {
      const liste = await codesLesen()
      const noch = codeFinden(liste, code)
      if (noch) await jsonSchreiben(VERBUND_CODES, codeVerbrauchen(liste, noch))
      return !!noch
    })
    if (!frei) return json(res, 404, { ok: false, meldung: 'Dieser Code wurde eben schon verwendet. Bitte einen neuen erzeugen.' })
    const m = await masVerbund(ich, 'POST', { haupt: c.haupt, register: registerVon(z, { clientId: c.haupt }) })
    if (!m.ok) return json(res, m.status === 409 ? 409 : 502, { ok: false, meldung: masMeldung(m, 'Das HKP-Register (MAS) ist gerade nicht erreichbar. Bitte gleich noch einmal versuchen.') })
    try {
      await sitzungExklusiv(async () => {
        const neu = koppeln(await zugaengeLesen(), {
          gast: ich, haupt: c.haupt, hauptName: String(m.daten.hauptName ?? ''), gastName: String(m.daten.gastName ?? ''), von: w.konto.email, uid: w.konto.uid,
        })
        await jsonSchreiben(ZUGAENGE, neu)
      })
    } catch (e) {
      await masVerbund(ich, 'DELETE')
      return json(res, 409, { ok: false, meldung: e instanceof Error ? e.message : 'Koppeln hat nicht geklappt.' })
    }
    kopplungVergessen(await zugaengeLesen(), ich, c.haupt) // wessen Clara gilt, ändert sich ab sofort – für alle Konten der Kopplung
    console.log('[planr] Verbund:', ich, '→', c.haupt, 'von', w.konto.email)
    return json(res, 200, { ok: true })
  }

  if (url === '/api/verbund' && req.method === 'DELETE') {
    const b = JSON.parse(await lesenBody(req, 1000) || '{}') as { gast?: unknown }
    const z = await zugaengeLesen()
    const gast = typeof b.gast === 'string' && b.gast ? b.gast : ich
    const v = verbundVon(z, gast)
    if (!v || (gast !== ich && v.haupt !== ich)) return json(res, 404, { ok: false, meldung: 'Diese Kopplung gibt es nicht (mehr).' })
    const m = await masVerbund(gast, 'DELETE')
    if (!m.ok) return json(res, 502, { ok: false, meldung: masMeldung(m, 'Das HKP-Register (MAS) ist gerade nicht erreichbar. Bitte gleich noch einmal versuchen.') })
    try {
      await sitzungExklusiv(async () => jsonSchreiben(ZUGAENGE, entkoppeln(await zugaengeLesen(), gast)))
    } catch (e) {
      await masVerbund(gast, 'POST', { haupt: v.haupt, register: registerVon(z, { clientId: gast }) })
      return json(res, 409, { ok: false, meldung: e instanceof Error ? e.message : 'Entkoppeln hat nicht geklappt.' })
    }
    kopplungVergessen(z, gast, v.haupt)
    console.log('[planr] Verbund gelöst:', gast, 'von', v.haupt, 'durch', w.konto.email)
    return json(res, 200, { ok: true })
  }
  json(res, 405, { ok: false })
}

// ---------- Rechnungen (PlanR-Kunden ohne MAS, rechnung.ts) ----------

const ZAEHLWERK = (m: string) => `${ORDNER}/mandanten/${m}/zaehlwerk.json`
const RECHNUNGEN = (m: string) => `${ORDNER}/mandanten/${m}/rechnungen.json`
const RECHNUNGSLAUF = `${ORDNER}/rechnungsnummern.json`

let rechnungKette: Promise<unknown> = Promise.resolve()
function rechnungExklusiv<T>(fn: () => Promise<T>): Promise<T> {
  const lauf = rechnungKette.then(fn, fn)
  rechnungKette = lauf.then(() => undefined, () => undefined)
  return lauf
}

function aussteller(): Aussteller {
  const e = (k: string) => process.env[k]?.trim() ?? ''
  return {
    name: 'Pickadoc GmbH',
    anschrift: (e('PLANR_RECHNUNG_ANSCHRIFT') || 'Medical Center · c/o Dr. Petsas|Luise-Rainer-Str. 6–10|40235 Düsseldorf').split('|').map((s) => s.trim()).filter(Boolean),
    ustId: e('PLANR_RECHNUNG_USTID'),
    steuernummer: e('PLANR_RECHNUNG_STEUERNR'),
    register: 'Geschäftsführer: Dr. Michael Petsas · Amtsgericht Düsseldorf, HRB 99537',
    glaeubigerId: e('PLANR_GLAEUBIGER_ID'),
    email: 'info@pickadoc.de',
    telefon: '0211 3029 3035',
  }
}

const TESTABO_VOLL = `Im Testabo sind ${TESTABO_PLAENE} Pläne enthalten. Für weitere Pläne schließen Sie das reguläre Abo ab.`

function buchungAusListe(liste: Buchung[], z: Zugaenge, clientId: string): Buchung | null {
  const fest = (z.mandanten[clientId] as { buchung?: unknown } | undefined)?.buchung
  if (typeof fest === 'string' && fest) return liste.find((b) => b.id === fest) ?? null
  const mails = new Set(Object.values(z.benutzer).filter((b) => b.clientId === clientId).map((b) => b.email.toLowerCase()))
  const passend = liste.filter((b) => mails.has(String(b.pickadocKonto ?? '').toLowerCase()) || mails.has(String(b.inhaber?.email ?? '').toLowerCase()))
  return passend.sort((a, b) => b.eingang.localeCompare(a.eingang))[0] ?? null
}

/** Liest die Buchungen und schreibt abgelaufene Testabos um. Nicht selbst sperren – der Aufrufer hält die Sperre oder ist allein. */
async function buchungenStand(): Promise<Buchung[]> {
  const alle = await jsonLesen<Buchung[]>(BUCHUNGEN, [])
  const fertig = testaboAbschliessen(Array.isArray(alle) ? alle : [])
  if (fertig.geaendert) await jsonSchreiben(BUCHUNGEN, fertig.liste)
  return fertig.liste
}

/** Buchung der Praxis: fest zugeordnet (zugaenge.json mandanten[clientId].buchung), sonst über die E-Mail eines ihrer Konten */
async function buchungFuer(z: Zugaenge, clientId: string): Promise<Buchung | null> {
  return buchungAusListe(await exklusiv(() => buchungenStand()), z, clientId)
}

/** true = anlegen erlaubt (oder kein Testabo). false = die 5 Pläne sind voll. */
async function testaboMerken(clientId: string, n: number): Promise<boolean> {
  const z = await zugaengeLesen()
  const liste = await buchungenStand()
  const b = buchungAusListe(liste, z, clientId)
  if (!b?.testabo || b.testabo.status !== 'laeuft') return true
  if (n > 0 && (b.testabo.erstellt ?? 0) + n > TESTABO_PLAENE) return false
  await jsonSchreiben(BUCHUNGEN, liste.map((x) => x.id === b.id ? testaboDazu(b, n) : x))
  return true
}

async function testaboInfo(clientId: string): Promise<{ erstellt: number; max: number; bis: string; voll: boolean; probe: boolean } | null> {
  const z = await zugaengeLesen()
  const b = await buchungFuer(z, clientId)
  if (!b?.testabo || b.testabo.status !== 'laeuft') return null
  const erstellt = b.testabo.erstellt ?? 0
  return { erstellt, max: TESTABO_PLAENE, bis: b.testabo.bis, voll: erstellt >= TESTABO_PLAENE, probe: b.quelle === 'probe' }
}

const empfaengerAus = (b: Buchung): Empfaenger => ({
  praxis: b.praxis.name,
  zuHaenden: [b.inhaber.anrede, b.inhaber.titel, b.inhaber.vorname, b.inhaber.nachname].filter(Boolean).join(' '),
  strasse: b.praxis.strasse,
  plzOrt: `${b.praxis.plz} ${b.praxis.ort}`,
  ustId: b.praxis.ustId,
  email: b.praxis.email,
  mandatsreferenz: b.sepa.mandatsreferenz,
  iban: ibanVerdeckt(b.sepa.iban),
})

/** Alle Pläne des Mandanten (alle Praxen) fürs Zählwerk; HKPs nur, wenn MAS antwortet */
async function planeFuerZaehlwerk(m: string, register: string): Promise<Gesehen[] | null> {
  const lokal = (await dateiLesen(m)).filter((k) => k.modul !== 'hkp').map((k) => ({ modul: k.modul, kuerzel: k.kuerzel, art: k.art, nummer: k.nummer, datum: k.geaendert }))
  const r = await masPlanr({ register } as Wer, '/hkp').catch(() => null)
  if (!r?.ok || !Array.isArray(r.daten.hkps)) return null
  const hkps = (r.daten.hkps as { id?: unknown; status?: unknown; erstellt?: unknown; aktualisiert?: unknown }[])
    .filter((h) => typeof h.id === 'string' && h.id)
    .map((h) => ({ modul: 'hkp', kuerzel: 'HKP', art: 'Kasse', nummer: String(h.id), datum: String(h.erstellt ?? h.aktualisiert ?? ''), verworfen: h.status === 'verworfen' }))
  return [...lokal, ...hkps]
}

interface RechnungStand { aktiv: boolean; z?: Zaehlwerk; paket?: Paket; rechnungen?: Rechnung[]; hinweise?: string[] }

/** Zählwerk nachführen und abgelaufene Monate abrechnen. Nur PlanR-Abo ohne MAS. */
async function abrechnungPflegen(clientId: string, jetzt = new Date()): Promise<RechnungStand> {
  const b = await berechtigung(clientId)
  if (!b || !b.planr || b.mas) return { aktiv: false }
  const paket: Paket = b.clara === 'planr' ? 'planr_clara' : 'planr'
  return rechnungExklusiv(async () => {
    const zg = await zugaengeLesen()
    const m = eigenerMandant(zg, clientId)
    const roh = await jsonLesen<Zaehlwerk | null>(ZAEHLWERK(m), null)
    const neu = !roh?.seit
    const z: Zaehlwerk = neu ? leeresZaehlwerk(jetzt) : { seit: roh.seit, plaene: roh.plaene ?? {}, monate: roh.monate ?? {} }
    const hinweise: string[] = []
    const gesehen = await planeFuerZaehlwerk(m, eigenesRegister(zg, clientId))
    if (!gesehen) hinweise.push('Das HKP-Register war gerade nicht erreichbar – neue HKPs werden beim nächsten Abgleich gezählt.')
    let geaendert = gesehen ? zaehlwerkAktualisieren(z, gesehen, jetzt, neu) : false
    geaendert = monatMerken(z, monatVon(jetzt.toISOString()), paket, b.doku) || geaendert || neu
    if (geaendert && (gesehen || !neu)) await jsonSchreiben(ZAEHLWERK(m), z)

    const rechnungen = await jsonLesen<Rechnung[]>(RECHNUNGEN(m), [])
    const offen = Object.keys(z.monate).filter((mo) => mo < monatVon(jetzt.toISOString()) && !rechnungen.some((r) => r.monat === mo)).sort()
    if (offen.length && process.env.PLANR_RECHNUNGEN === '1') {
      const a = aussteller()
      const buchung = await buchungFuer(zg, clientId)
      if (!ausstellerVollstaendig(a)) hinweise.push('Rechnungen werden erstellt, sobald die Steuernummer der Pickadoc GmbH hinterlegt ist.')
      else if (!buchung) hinweise.push('Ihre Buchung ist noch keiner Praxis zugeordnet – wir melden uns.')
      else if (buchung.testabo && buchung.testabo.status !== 'abo') hinweise.push(buchung.testabo.vermerk)
      else {
        for (const mo of offen) {
          const lauf = await jsonLesen<Record<string, number>>(RECHNUNGSLAUF, {})
          const n = naechsteNummer(lauf, String(jetzt.getFullYear()))
          await jsonSchreiben(RECHNUNGSLAUF, n.lauf)
          const r = rechnungErstellen(abrechnen(z, mo, z.monate[mo].paket), { nummer: n.nummer, jetzt, mandant: m, clientId, buchung: buchung.id, aussteller: a, empfaenger: empfaengerAus(buchung) })
          rechnungen.push(r)
          await jsonSchreiben(RECHNUNGEN(m), rechnungen)
          void rechnungMelden(r)
        }
      }
    }
    return { aktiv: true, z, paket, rechnungen, hinweise }
  })
}

async function rechnungMelden(r: Rechnung) {
  const text = [
    `Guten Tag${r.empfaenger.zuHaenden ? ` ${r.empfaenger.zuHaenden}` : ''},`, '',
    `Ihre PlanR-Rechnung ${r.nummer} für ${monatsname(r.monat)} über ${euroText(r.bruttoCent)} (inkl. ${UST_SATZ} % USt.) liegt in PlanR unter „Rechnungen“ bereit:`,
    'https://planr.pickadoc.de/#rechnungen', '',
    `Den Betrag ziehen wir am ${r.einzug.split('-').reverse().join('.')} per SEPA-Lastschrift ein (Mandatsreferenz ${r.empfaenger.mandatsreferenz}). Diese Nachricht ist zugleich die Vorabankündigung.`, '',
    'Ihr PlanR-Team der Pickadoc GmbH', '0211 3029 3035 · info@pickadoc.de',
  ].join('\n')
  const betreff = `PlanR-Rechnung ${r.nummer} – ${monatsname(r.monat)}`
  await Promise.all([
    r.empfaenger.email ? mailSenden(ORDNER, { an: r.empfaenger.email, betreff, text, antwortAn: infoAdresse() }) : Promise.resolve(false),
    mailSenden(ORDNER, { an: infoAdresse(), betreff: `[Kopie] ${betreff} · ${r.empfaenger.praxis}`, text }),
  ]).catch((e) => console.error('[planr] Rechnung', r.nummer, 'Mail', e))
}

/** GET /api/rechnungen: laufender Monat + alle Rechnungen · GET /api/rechnungen/<nummer>: Druckansicht. Nur Praxis-Admins. */
async function rechnungenEndpunkt(req: IncomingMessage, res: ServerResponse, url: string, w: Wer) {
  res.setHeader('Cache-Control', 'no-store')
  if (req.method !== 'GET') return json(res, 405, { ok: false })
  if (!w.konto.admin) return json(res, 403, { ok: false, meldung: 'Rechnungen sehen nur Praxis-Admins.' })
  const s = await abrechnungPflegen(w.konto.clientId)
  if (!s.aktiv || !s.z || !s.paket) return json(res, 200, { ok: true, aktiv: false })
  const nummer = decodeURIComponent(url.slice('/api/rechnungen/'.length))
  if (url.startsWith('/api/rechnungen/')) {
    const r = s.rechnungen?.find((x) => x.nummer === nummer)
    if (!r) return json(res, 404, { ok: false })
    res.statusCode = 200
    res.setHeader('Content-Type', 'text/html; charset=utf-8')
    res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'")
    return void res.end(rechnungHtml(r))
  }
  const monat = monatVon(new Date().toISOString())
  json(res, 200, {
    ok: true, aktiv: true, hinweise: s.hinweise ?? [],
    laufend: abrechnen(s.z, monat, s.paket),
    seit: s.z.seit,
    rechnungen: (s.rechnungen ?? []).map((r) => ({ nummer: r.nummer, monat: r.monat, datum: r.datum, einzug: r.einzug, bruttoCent: r.bruttoCent, plaene: r.plaene.length })).reverse(),
  })
}

// Monatslauf nur auf dem Server, der die Kunden betreut (Strato: PLANR_RECHNUNGEN=1), nie zusätzlich am Praxis-PC
if (process.env.PLANR_RECHNUNGEN === '1') {
  const lauf = async () => {
    const z = await zugaengeLesen()
    const ids = new Set([...Object.keys(z.mandanten), ...Object.values(z.benutzer).map((b) => b.clientId)].filter(Boolean))
    for (const id of ids) await abrechnungPflegen(id).catch((e) => console.error('[planr] Abrechnung', id, e))
  }
  setTimeout(() => void lauf(), 60_000).unref()
  setInterval(() => void lauf(), 15 * 60_000).unref()
}

/**
 * GET /api/intern/pvs/patienten?clientId=&q= · /api/intern/pvs/patient?clientId=&patient=
 * Für Clara (MAS) bei PlanR-Praxen ohne MAS: Patienten aus dem PVS der Praxis, nur über ihre verbundene Bridge.
 * GET /api/intern/praxiskatalog?clientId=: Preise & Positionen, die PlanR aus dem PVS übernommen hat (für Claras HKP).
 * GET /api/intern/pvs/hkp-zaehlung?clientId=: Anzahl je Kassenstand und Feldbelegung in DS-Win (internHkpZaehlung).
 * Schlüssel wie MAS→PlanR-Gegenrichtung (PLANR_HKP_KEY), nie mit Sitzungs-Cookie.
 */
async function internPvs(req: IncomingMessage, res: ServerResponse, url: string, query: string) {
  res.setHeader('Cache-Control', 'no-store')
  const soll = Buffer.from(masSchluessel())
  const ist = Buffer.from(String(req.headers['x-planr-key'] ?? ''))
  if (!soll.length || soll.length !== ist.length || !timingSafeEqual(soll, ist)) return json(res, 401, { ok: false })
  const nurPost = url === '/api/intern/pvs/doku' || url.startsWith('/api/intern/befund/')
  const schreibt = url === '/api/intern/pvs/befund' || nurPost
  if (req.method !== 'GET' && !(req.method === 'POST' && schreibt)) return json(res, 405, { ok: false })
  if (req.method === 'GET' && nurPost) return json(res, 405, { ok: false })
  const q = new URLSearchParams(query)
  const w = await werFuerClient(q.get('clientId') ?? '')
  if (!w) return json(res, 404, { ok: false, meldung: 'Praxis unbekannt.' })
  if (url === '/api/intern/praxiskatalog') {
    const a = await katalogLesen(w.mandant, pvsOrt(w))
    return json(res, 200, { ok: true, katalog: a?.katalog ?? null })
  }
  if (url === '/api/intern/pvs/patienten') return internPatienten(req, w, q, res)
  if (url === '/api/intern/pvs/befund') return internBefund(req, w, q, res)
  if (url === '/api/intern/pvs/leistungen') return internLeistungen(req, w, q, res)
  if (url === '/api/intern/pvs/kartei') return internKartei(req, w, q, res)
  if (url === '/api/intern/pvs/ablage') return internAblage(req, w, res)
  if (url === '/api/intern/pvs/dokumente' || url === '/api/intern/pvs/dokument') return internDokumente(req, w, q, res, url.endsWith('/dokument'))
  if (url === '/api/intern/pvs/hkp-zaehlung') return internHkpZaehlung(req, w, q, res)
  if (url === '/api/intern/pvs/doku') return internDoku(req, w, res)
  if (url.startsWith('/api/intern/befund/')) return internBefundAendern(req, w, url, res)
  await pvsLesen(req, w, url.slice('/api/intern/pvs/'.length), q, res)
}

/**
 * Pläne der Planer für Clara (MAS), Schlüssel wie internPvs. Der Kassen-HKP liegt in MAS selbst und kommt hier nicht vor.
 * GET  /api/intern/plaene?clientId=                 Köpfe aller Pläne der Praxis
 * GET  /api/intern/plan?clientId=&modul=&nummer=    Kopf, Inhalt und Einstellungen des Planers
 * POST /api/intern/plan?clientId= { modul, nummer, plan, betrag, pvs?, basis }   geänderter Plan; basis = Stand, auf dem die Änderung fußt
 * POST /api/intern/plan/loeschen · /api/intern/plan/zurueck { modul, nummer }
 * POST /api/intern/plan/freigeben { modul, nummer, basis }   Entwurf freigeben (Clara, auf das Ja des Arztes)
 */
/** So lange wartet /api/intern/plan/pdf auf den Bau; MAS selbst wartet 20 Sekunden auf die Antwort. */
const PDF_WARTEN_MS = Math.max(0, Number(process.env.PLANR_PDF_WARTEN_MS ?? '') || 15_000)
type PdfErgebnis = { ok: true } | { ok: false; meldung: string; summe?: { pdf: number; plan: number; stand: string } }
/**
 * Zuletzt gebaute Blätter, deren Summe nicht zum Plan passte (je Mandant und Plan): das Blatt rechnet mit den heutigen
 * Preisen der Praxis, der Plan steht noch mit den alten. Auf das Ja des Arztes setzt Clara den Plan genau auf diese
 * Summe (/api/intern/plan/preise) – auf keine andere.
 */
const pdfSummeAnders = new Map<string, { stand: string; pdf: number }>()
/** Je Plan läuft höchstens ein Browser; alle Läufe nacheinander, damit der Server nicht mehrere Browser zugleich trägt. */
const pdfLaeufe = new Map<string, Promise<PdfErgebnis>>()
let pdfKette: Promise<unknown> = Promise.resolve()

/**
 * PDF eines Plans auf dem Server bauen (pdfRender.ts) und ablegen. null = hier nicht eingerichtet oder kein Planer
 * mit „Versenden“: dann bleibt alles wie bisher.
 */
function pdfErzeugen(w: Wer, modul: string, nummer: string): Promise<PdfErgebnis> | null {
  const e = pdfEinstellung()
  if (!e || !MIT_VERSAND.has(modul) || !planerAdresse(e, modul, nummer)) return null
  const key = `${w.mandant}|${schluessel(modul, nummer)}`
  const laeuft = pdfLaeufe.get(key)
  if (laeuft) return laeuft
  const lauf = pdfKette.then(() => pdfLauf(e, w, modul, nummer)).catch((err): PdfErgebnis => {
    console.log(`[pdf] ${modul} ${nummer}: ${err instanceof Error ? err.message : String(err)}`)
    return { ok: false, meldung: '' }
  })
  pdfKette = lauf
  pdfLaeufe.set(key, lauf)
  void lauf.finally(() => { if (pdfLaeufe.get(key) === lauf) pdfLaeufe.delete(key) })
  return lauf
}

const planStand = async (m: string, k: PlanKarte) => (await inhalteLesen(m))[schluessel(k.modul, k.nummer)]?.geaendert ?? k.geaendert

async function pdfLauf(e: PdfEinstellung, w: Wer, modul: string, nummer: string): Promise<PdfErgebnis> {
  const m = w.mandant
  const karte = (await dateiLesen(m)).find((k) => k.modul === modul && k.nummer === nummer && k.status !== 'verworfen')
  if (!karte) return { ok: false, meldung: 'Plan nicht gefunden.' }
  const stand = await planStand(m, karte)
  // Inzwischen aktuell: ein früherer Lauf oder der Planer der Praxis war schneller.
  // Fehlt noch die DS-Win-Fassung (per Sprache angelegt, nie im Planer offen), läuft der Planer trotzdem: er rechnet sie.
  const ohneFassung = karte.status === 'freigegeben' && !!PVS_PLANER[modul] && !pvsFassung((await inhalteLesen(m))[schluessel(modul, nummer)]?.pvs)
  if (!ohneFassung && (await pdfVermerkeLesen(m))[schluessel(modul, nummer)]?.stand === stand) return { ok: true }
  const { auftrag, meldung } = pdfAuftraege.neu({ clientId: w.konto.clientId, mandant: m, modul, nummer, stand, betrag: Number(karte.betrag) || 0, ...(karte.praxis === undefined ? {} : { praxis: karte.praxis }) })
  const beginn = Date.now()
  let antwort: PdfMeldung | null = null
  const browser = await browserStarten(e, `${e.adresse}/api/pdf-render?t=${auftrag.token}`)
  try {
    antwort = await Promise.race([
      meldung,
      new Promise<null>((r) => setTimeout(() => r(null), Math.min(PDF_FRIST_MS, PDF_GILT_MS))),
      // Bricht der Browser ab, startet er nicht oder endet er, nachdem er die Seite geholt hat, kommt nichts mehr;
      // eine eben abgeschickte Meldung hat noch einen Moment. Endet der gestartete Prozess ohne Fehler, BEVOR jemand
      // die Seite geholt hat, kann ein zweiter übernommen haben (Edge unter Windows): Holt der die Seite bald, wird
      // weiter auf das Blatt gewartet.
      browser.ende.then((wie) => new Promise<null>((r) => {
        if (wie === 'fehler' || auftrag.geoeffnet) return void setTimeout(() => r(null), 500)
        setTimeout(() => { if (!auftrag.geoeffnet) r(null) }, PDF_ANLAUF_MS)
      })),
    ])
  } finally {
    pdfAuftraege.schliessen(auftrag.token)
    // Aufräumen läuft nebenher: Das Blatt ist da, die Antwort wartet nicht auf das Ende des Browsers.
    void browser.beenden().catch(() => undefined)
  }
  const p = pdfPruefen(auftrag, antwort)
  if (!p.ok) {
    console.log(`[pdf] ${modul} ${nummer}: nicht übernommen (${antwort ? p.grund : 'keine Meldung'}${antwort?.fehler ? `: ${String(antwort.fehler).slice(0, 200)}` : ''}${p.grund === 'abgleich' ? `: ${String(antwort?.abgleich)}` : ''}${p.grund === 'summe' ? `: ${String(antwort?.betrag)} statt ${auftrag.betrag}` : ''})`)
    if (p.grund === 'summe' && Number.isFinite(Number(antwort?.betrag))) {
      const pdf = Math.round(Number(antwort?.betrag) * 100) / 100
      pdfSummeAnders.set(`${m}|${schluessel(modul, nummer)}`, { stand, pdf })
      return { ok: false, meldung: p.meldung, summe: { pdf, plan: auftrag.betrag, stand } }
    }
    return { ok: false, meldung: p.meldung }
  }
  return exklusiv(async (): Promise<PdfErgebnis> => {
    // Das Blatt gilt nur für den Stand, mit dem der Lauf begann.
    const jetzt = (await dateiLesen(m)).find((k) => k.modul === modul && k.nummer === nummer && k.status !== 'verworfen')
    if (!jetzt || await planStand(m, jetzt) !== stand) return { ok: false, meldung: 'Der Plan wurde eben noch geändert. Bitte gleich noch einmal.' }
    await pdfAblegen(m, modul, nummer, stand, p.dateiname, p.inhalt)
    console.log(`[pdf] ${modul} ${nummer}: auf dem Server erstellt (${Math.round(p.inhalt.length / 1024)} kB, ${((Date.now() - beginn) / 1000).toFixed(1)} s)`)
    return { ok: true }
  })
}

/**
 * Für den Browser ohne Fenster. GET ?t=<Auftrag>: die Seite mit dem Planer im Rahmen (je Auftrag einmal), der
 * Auftrag geht als Cookie mit. POST fertig: das Blatt aus dem Planer.
 */
async function pdfRenderEndpunkt(req: IncomingMessage, res: ServerResponse, url: string, query: string) {
  res.setHeader('Cache-Control', 'no-store')
  if (url === '/api/pdf-render') {
    const a = req.method === 'GET' ? pdfAuftraege.oeffnen(new URLSearchParams(query).get('t') ?? '') : null
    const e = pdfEinstellung()
    const planer = a && e ? planerAdresse(e, a.modul, a.nummer) : null
    if (!a || !planer) return json(res, 404, { ok: false })
    res.statusCode = 200
    res.setHeader('Content-Type', 'text/html; charset=utf-8')
    res.setHeader('Referrer-Policy', 'no-referrer')
    res.setHeader('Set-Cookie', `${PDF_COOKIE}=${a.token}; Path=/; Max-Age=${Math.ceil(PDF_GILT_MS / 1000)}; HttpOnly; SameSite=Lax${sicher(req)}`)
    return void res.end(pdfSeite(planer))
  }
  if (req.method !== 'POST' || !eigeneSeite(req)) return json(res, 403, { ok: false })
  const token = cookieWert(req.headers.cookie, PDF_COOKIE)
  if (!pdfAuftraege.finden(token)) return json(res, 404, { ok: false })
  let b: PdfMeldung
  try { b = JSON.parse(await lesenBody(req, 25_000_000)) as PdfMeldung } catch { return json(res, 400, { ok: false }) }
  if (!b || typeof b !== 'object' || Array.isArray(b)) return json(res, 400, { ok: false })
  const ok = pdfAuftraege.melden(token, b)
  json(res, ok ? 200 : 409, { ok })
}

async function internPlaene(req: IncomingMessage, res: ServerResponse, url: string, query: string) {
  res.setHeader('Cache-Control', 'no-store')
  const soll = Buffer.from(masSchluessel())
  const ist = Buffer.from(String(req.headers['x-planr-key'] ?? ''))
  if (!soll.length || soll.length !== ist.length || !timingSafeEqual(soll, ist)) return json(res, 401, { ok: false })
  const q = new URLSearchParams(query)
  const w = await werFuerClient(q.get('clientId') ?? '')
  if (!w) return json(res, 404, { ok: false, meldung: 'Praxis unbekannt.' })
  const m = w.mandant
  if (req.method === 'GET' && url === '/api/intern/plaene') {
    const [karten, inhalte] = await Promise.all([dateiLesen(m), inhalteLesen(m)])
    return json(res, 200, {
      ok: true,
      plaene: karten.filter((k) => k.modul !== 'hkp' && k.status !== 'verworfen').map((k) => ({
        modul: k.modul, nummer: k.nummer, patient: k.patient, betrag: k.betrag, status: k.status, geaendert: k.geaendert,
        inhalt: !!inhalte[schluessel(k.modul, k.nummer)],
      })),
    })
  }
  if (req.method === 'GET' && url === '/api/intern/plan/pdf') {
    // PDF eines Plans für Clara/Nadine. aktuell=false: der Plan wurde nach dem PDF noch geändert.
    const modul = q.get('modul') ?? ''
    const nummer = q.get('nummer') ?? ''
    const karte = (await dateiLesen(m)).find((k) => k.modul === modul && k.nummer === nummer && k.status !== 'verworfen')
    if (!karte) return json(res, 404, { ok: false, meldung: 'Plan nicht gefunden.' })
    let v = (await pdfVermerkeLesen(m))[schluessel(modul, nummer)]
    let stand = await planStand(m, karte)
    if (v?.stand !== stand) {
      // Kein PDF oder älter als der Plan (Clara hat ihn geändert, kein Browser war offen): PlanR baut es selbst.
      // MAS wartet 20 Sekunden auf die Antwort; dauert es länger, läuft der Bau weiter und die nächste Frage trifft das fertige PDF.
      const lauf = pdfErzeugen(w, modul, nummer)
      if (lauf) {
        const r = await Promise.race([lauf, new Promise<null>((fertig) => setTimeout(() => fertig(null), PDF_WARTEN_MS))])
        if (!r) return json(res, 409, { ok: false, laeuft: true, meldung: 'Das PDF wird gerade erstellt. Bitte in einem Moment noch einmal.' })
        if (!r.ok && r.meldung) return json(res, 409, { ok: false, meldung: r.meldung, ...(r.summe ? { summe: r.summe } : {}) })
        v = (await pdfVermerkeLesen(m))[schluessel(modul, nummer)]
        const jetzt = (await dateiLesen(m)).find((k) => k.modul === modul && k.nummer === nummer && k.status !== 'verworfen')
        if (jetzt) stand = await planStand(m, jetzt)
      }
    }
    if (!v) return json(res, 409, { ok: false, meldung: 'Von diesem Plan liegt noch kein PDF vor. Bitte den Plan einmal in PlanR öffnen.' })
    const aktuell = v.stand === stand
    if (q.get('nur') === 'stand' || !aktuell) return json(res, 200, { ok: true, dateiname: v.dateiname, stand: v.stand, aktuell })
    const inhalt = await readFile(PDF_DATEI(m, modul, nummer)).catch(() => null)
    if (!inhalt) return json(res, 409, { ok: false, meldung: 'Das PDF dieses Plans fehlt. Bitte den Plan einmal in PlanR öffnen.' })
    return json(res, 200, { ok: true, dateiname: v.dateiname, stand: v.stand, aktuell, base64: inhalt.toString('base64') })
  }
  if (req.method === 'GET' && url === '/api/intern/plan') {
    const modul = q.get('modul') ?? ''
    const nummer = q.get('nummer') ?? ''
    const karte = (await dateiLesen(m)).find((k) => k.modul === modul && k.nummer === nummer)
    if (!karte) return json(res, 404, { ok: false, meldung: 'Plan nicht gefunden.' })
    const inhalt = (await inhalteLesen(m))[schluessel(modul, nummer)]
    if (!inhalt) return json(res, 409, { ok: false, meldung: 'Den Inhalt dieses Plans kennt PlanR noch nicht – den Planer einmal öffnen.' })
    return json(res, 200, { ok: true, karte, plan: inhalt.plan, stand: inhalt.geaendert, einst: (await einstLesen(m))[modul] ?? null })
  }
  if (req.method !== 'POST') return json(res, 405, { ok: false })
  let body: { modul?: unknown; nummer?: unknown; plan?: unknown; betrag?: unknown; pvs?: unknown; basis?: unknown }
  try { body = JSON.parse(await lesenBody(req)) } catch { return json(res, 400, { ok: false }) }
  const modul = String(body.modul ?? '')
  const nummer = String(body.nummer ?? '')
  if (!MODUL_RE.test(modul) || modul === 'hkp' || !nummer) return json(res, 400, { ok: false })
  if (url === '/api/intern/plan/loeschen') return exklusiv(() => loeschen(w, modul, nummer, res))
  if (url === '/api/intern/plan/zurueck') return exklusiv(() => zurueckholen(w, modul, nummer, res))
  if (url === '/api/intern/plan/preise') return exklusiv(() => preiseVonHeute(w, modul, nummer, body, res))
  if (url === '/api/intern/plan/freigeben') return exklusiv(() => freigebenIntern(w, modul, nummer, body, res))
  if (url !== '/api/intern/plan') return json(res, 404, { ok: false })
  const plan = body.plan
  if (!plan || typeof plan !== 'object' || Array.isArray(plan) || JSON.stringify(plan).length > 2_000_000) return json(res, 400, { ok: false })
  return exklusiv(async () => {
    const karte = (await dateiLesen(m)).find((k) => k.modul === modul && k.nummer === nummer)
    if (!karte) return json(res, 404, { ok: false, meldung: 'Plan nicht gefunden.' })
    if (karte.status === 'freigegeben') return json(res, 409, { ok: false, gesperrt: true, meldung: 'Der Plan ist freigegeben und damit gesperrt.' })
    const stand = (await inhalteLesen(m))[schluessel(modul, nummer)]?.geaendert ?? karte.geaendert
    if (String(body.basis ?? '') !== stand) return json(res, 409, { ok: false, veraltet: true, meldung: 'Der Plan wurde inzwischen an anderer Stelle geändert.' })
    // Immer neuer als der Stand im Browser, auch wenn dessen Uhr vorgeht.
    const jetzt = new Date(Math.max(Date.now(), new Date(stand).getTime() + 1000)).toISOString()
    const neu: PlanKarte = { ...karte, betrag: Number.isFinite(Number(body.betrag)) ? Number(body.betrag) : karte.betrag, status: 'entwurf', geaendert: jetzt }
    await inDenEingang(m, neu, plan as Record<string, unknown>)
    const pvs = PVS_PLANER[modul] ? pvsFassung(body.pvs) : undefined
    if (pvs) {
      const inhalte = await inhalteLesen(m)
      inhalte[schluessel(modul, nummer)] = { geaendert: jetzt, plan: plan as Record<string, unknown>, pvs }
      await jsonSchreiben(ABLAGE(m, 'inhalte'), inhalte)
    }
    console.log(`[plaene] Clara hat ${modul} ${nummer} geändert`)
    json(res, 200, { ok: true, stand: jetzt })
    // Das PDF ist jetzt älter als der Plan: gleich neu bauen, dann liegt es bereit, wenn Clara den Plan verschickt.
    void pdfErzeugen(w, modul, nummer)?.catch(() => undefined)
  })
}

/**
 * Plan auf die heutigen Preise der Praxis setzen (Michael 09.12.2026, Variante A): Das Blatt vom Server rechnete mit
 * den heutigen Preisen eine andere Summe als der Plan. Clara nennt beide Beträge; auf das Ja des Arztes bekommt der
 * Plan genau die Summe dieses Blatts. Der Inhalt des Plans und sein Status bleiben, auch bei einem freigegebenen
 * Plan; nur die Summe und der Stand ändern sich, danach baut PlanR das PDF neu. Andere Beträge lehnt PlanR ab.
 */
async function preiseVonHeute(w: Wer, modul: string, nummer: string, body: { betrag?: unknown; basis?: unknown }, res: ServerResponse) {
  const m = w.mandant
  const datei = await dateiLesen(m)
  const karte = datei.find((k) => k.modul === modul && k.nummer === nummer && k.status !== 'verworfen')
  if (!karte) return json(res, 404, { ok: false, meldung: 'Plan nicht gefunden.' })
  const inhalte = await inhalteLesen(m)
  const stand = inhalte[schluessel(modul, nummer)]?.geaendert ?? karte.geaendert
  if (String(body.basis ?? '') !== stand) return json(res, 409, { ok: false, veraltet: true, meldung: 'Der Plan wurde inzwischen an anderer Stelle geändert.' })
  const anders = pdfSummeAnders.get(`${m}|${schluessel(modul, nummer)}`)
  const betrag = Number(body.betrag)
  if (!anders || anders.stand !== stand || !Number.isFinite(betrag) || Math.round(betrag * 100) !== Math.round(anders.pdf * 100)) {
    return json(res, 409, { ok: false, meldung: 'Die Summe mit den heutigen Preisen ist nicht mehr aktuell. Bitte den Plan einmal in PlanR öffnen.' })
  }
  const jetzt = new Date(Math.max(Date.now(), new Date(stand).getTime() + 1000)).toISOString()
  await dateiSchreiben(m, datei.map((k) => (k === karte ? { ...k, betrag: anders.pdf, geaendert: jetzt } : k)))
  const eintrag = inhalte[schluessel(modul, nummer)]
  if (eintrag) {
    inhalte[schluessel(modul, nummer)] = { ...eintrag, geaendert: jetzt }
    await jsonSchreiben(ABLAGE(m, 'inhalte'), inhalte)
  }
  pdfSummeAnders.delete(`${m}|${schluessel(modul, nummer)}`)
  console.log(`[plaene] Clara hat ${modul} ${nummer} auf die heutigen Preise gesetzt: ${karte.betrag} -> ${anders.pdf}`)
  json(res, 200, { ok: true, stand: jetzt, betrag: anders.pdf, vorher: karte.betrag })
  void pdfErzeugen(w, modul, nummer)?.catch(() => undefined)
}

/**
 * DS-Win-Fassung aus dem unsichtbaren Planer (pdfFassung): derselbe Planer-Code wie am PC rechnet sie, hier wird nur sie
 * an den gespeicherten Inhalt gehängt. Plan, Betrag, Status bleiben; ohne gespeicherten Inhalt geschieht nichts.
 */
async function pvsNachtragen(w: Wer, body: unknown, res: ServerResponse) {
  const fassung = w.pdfPlan ? pdfFassung(w.pdfPlan, body) : null
  if (!w.pdfPlan || !fassung) return json(res, 200, { ok: true, nichts: true })
  const m = w.mandant
  const key = schluessel(w.pdfPlan.modul, w.pdfPlan.nummer)
  const inhalte = await inhalteLesen(m)
  if (!inhalte[key] || JSON.stringify(inhalte[key].pvs ?? null) === JSON.stringify(fassung)) return json(res, 200, { ok: true, nichts: true })
  inhalte[key] = { ...inhalte[key], pvs: fassung }
  await jsonSchreiben(ABLAGE(m, 'inhalte'), inhalte)
  console.log(`[plaene] DS-Win-Fassung fuer ${w.pdfPlan.modul} ${w.pdfPlan.nummer} vom Server-Planer nachgetragen`)
  json(res, 200, { ok: true })
}

/**
 * Entwurf freigeben (Michael 10.12.2026: "Clara muss hinweisen, dass das nur Entwürfe sind, und ob sie sie zum Versand
 * freigeben soll; dann gibt sie sie an Nadine zum Versand"). Nur aus dem Status entwurf und nur auf dem Stand, den
 * Clara vorgelesen hat (basis); der Inhalt bleibt, wie er ist. Freigegeben ist der Plan danach gesperrt wie im Planer.
 */
async function freigebenIntern(w: Wer, modul: string, nummer: string, body: { basis?: unknown }, res: ServerResponse) {
  const m = w.mandant
  const datei = await dateiLesen(m)
  const karte = datei.find((k) => k.modul === modul && k.nummer === nummer && k.status !== 'verworfen')
  if (!karte) return json(res, 404, { ok: false, meldung: 'Plan nicht gefunden.' })
  if (karte.status === 'freigegeben') return json(res, 200, { ok: true, schon: true })
  const stand = await planStand(m, karte)
  if (String(body.basis ?? '') !== stand) return json(res, 409, { ok: false, veraltet: true, meldung: 'Der Plan wurde inzwischen an anderer Stelle geändert.' })
  await dateiSchreiben(m, datei.map((k) => (k === karte ? { ...k, status: 'freigegeben' as const } : k)))
  console.log(`[plaene] Clara hat ${modul} ${nummer} auf Anweisung freigegeben`)
  json(res, 200, { ok: true, stand })
  // Wie am PC: der Planer rechnet die DS-Win-Fassung (im unsichtbaren Rahmen, zusammen mit dem PDF).
  void pdfErzeugen(w, modul, nummer)?.catch(() => undefined)
}

/** Praxis, die nicht per Sitzung kommt (MAS-Schlüssel, Handy-Link) – null, wenn PlanR sie nicht kennt */
async function werFuerClient(clientId: string): Promise<Wer | null> {
  const z = await zugaengeLesen()
  if (!/^[A-Za-z0-9_-]{2,64}$/.test(clientId) || !(clientId in z.mandanten || Object.values(z.benutzer).some((b) => b.clientId === clientId))) return null
  const konto = { clientId } as Konto
  // MAS und Clara haben keinen Browser. Sie arbeiten immer mit dem fest eingestellten Praxisprogramm der Praxis und
  // deren Bridge – nie mit der Bridge eines PCs, an dem zuletzt ein Browser benutzt wurde (kein `ort`). Ist die
  // Bridge der Praxis nicht verbunden, meldet pvsConnector das; ausgewichen wird nicht.
  return { konto, mandant: mandantVon(z, konto), register: registerVon(z, konto), praxen: null, haupt: hauptpraxis(z, konto) }
}

/**
 * GET: aktueller Zahnstatus des Patienten im PVS, Kürzel genau wie dort. POST { kiefer, zaehne }: neuer Befund
 * ersetzt den alten in den genannten Kiefern (DS-Win hebt den alten als Historie auf). Patient per Nummer oder
 * Vorname, Name und Geburtsdatum – nur ein eindeutiger Treffer.
 */
async function internBefund(req: IncomingMessage, w: Wer, q: URLSearchParams, res: ServerResponse) {
  let body: Record<string, unknown> = {}
  if (req.method === 'POST') {
    try {
      body = JSON.parse(await lesenBody(req, 64_000)) as Record<string, unknown>
    } catch {
      return json(res, 400, { ok: false, meldung: 'Ungültiger Befund.' })
    }
  }
  const l = await pvsBefundLesen(req, w, (k) => String(body[k] ?? q.get(k) ?? '').trim())
  if (!istBefundGelesen(l)) return json(res, l.status, l.daten)
  if (req.method === 'GET') {
    // Offene Änderungen aus dem Gespräch gehören zum aktuellen Befund (nächster Plan, Freigabe)
    const b = befundAnsicht(await befundGelesen(w, l))
    return json(res, 200, { ok: true, pvs: l.c.name, patient: l.nummer, datum: l.befund.datum, zaehne: b.zaehne, offen: b.offen, offenWer: b.offenWer, stand: b.stand, geschrieben: b.geschrieben })
  }
  // MAS schreibt nur nach dem Ja im Gespräch
  const s = await befundSchreiben(w, l, Array.isArray(body.kiefer) ? body.kiefer : [], (body.zaehne ?? {}) as Record<string, unknown>, 'Gespräch')
  if (!('geschrieben' in s)) return json(res, s.status, s.daten)
  return json(res, 200, { ok: true, pvs: l.c.name, patient: l.nummer, geschrieben: s.geschrieben })
}

/** Praxen, für die die Leseabfrage der abgerechneten Leistungen freigegeben ist (Freigabe je Praxis, nur lesen). */
const LEISTUNGEN_PRAXEN = new Set((process.env.PLANR_LEISTUNGEN_PRAXEN ?? 'MEe4ZQHEzOPzLcexyhdT').split(',').map((s) => s.trim()).filter(Boolean))

/**
 * GET /api/intern/pvs/leistungen?clientId=&vorname=&name=&geburt=[&nummer=]: abgerechnete Leistungen des Patienten aus
 * der Karteikarte in DS-Win (Datum, Gebührennummer, Text aus dem Leistungsverzeichnis, Zahn, Anzahl) – nur lesen, nur
 * für freigegebene Praxen, nur bei genau einem Treffer nach der Leseregel (patientFuerLesen). `nummer` ist die
 * Patientennummer in DS-Win, wenn die Akte in Pickadoc von dort übernommen wurde.
 */
async function internLeistungen(req: IncomingMessage, w: Wer, q: URLSearchParams, res: ServerResponse) {
  if (req.method !== 'GET') return json(res, 405, { ok: false })
  if (!LEISTUNGEN_PRAXEN.has(q.get('clientId') ?? '')) return json(res, 403, { ok: false, meldung: 'Für diese Praxis ist die Abfrage nicht freigegeben.' })
  const c = await pvsConnector(req, w, 'suche')
  if (!c.rufen) return wegFehler(res, c)
  if (!PVS_LEISTUNGEN.has(c.id ?? '')) return json(res, 501, { ok: false, pvs: c.name, meldung: `Abgerechnete Leistungen liest PlanR aus ${c.name} noch nicht.` })
  const p: PlanPatient = { vorname: (q.get('vorname') ?? '').trim(), name: (q.get('name') ?? '').trim(), geburtsdatum: (q.get('geburt') ?? '').trim() }
  if (!p.name || !p.geburtsdatum) return json(res, 400, { ok: false, pvs: c.name, meldung: `Ohne Name und Geburtsdatum finde ich den Patienten in ${c.name} nicht sicher.` })
  const nummer = (q.get('nummer') ?? '').trim().replace(/^0+(?=\d)/, '')
  if (nummer && !/^\d{1,9}$/.test(nummer)) return json(res, 400, { ok: false, pvs: c.name, meldung: 'Die Patientennummer besteht nur aus Ziffern.' })
  try {
    let treffer: { id: string; firstName?: string; lastName?: string; birthDate?: string }[]
    if (nummer) {
      const z = await c.rufen<PvsZeile>(`/patients/${nummer}`, { ms: 30_000 })
      if (!z.ok && z.status !== 404) return json(res, 502, { ok: false, pvs: c.name, meldung: `${c.name}: ${z.daten.error ?? `HTTP ${z.status}`}` })
      treffer = z.ok ? [{ ...z.daten, id: String(z.daten.id ?? z.daten.patientNumber ?? '').trim().replace(/^0+(?=\d)/, '') }] : []
    } else {
      const s = await c.rufen<{ items?: PvsZeile[] }>(`/patients?${new URLSearchParams({ q: suchwort(p.name), limit: '100' })}`, { ms: 30_000 })
      if (!s.ok) return json(res, 502, { ok: false, pvs: c.name, meldung: `${c.name}: ${s.daten.error ?? `HTTP ${s.status}`}` })
      treffer = (s.daten.items ?? []).map((t) => ({ ...t, id: String(t.id ?? t.patientNumber ?? '') }))
    }
    const wahl = patientFuerLesen(treffer, p, c.name!, nummer)
    if (!wahl.id) return json(res, 409, { ok: false, pvs: c.name, meldung: wahl.fehler })
    const r = await c.rufen<{ entries?: Record<string, unknown>[] }>(`/patients/${wahl.id}/leistungen`, { ms: 30_000 })
    if (!r.ok) {
      const alt = r.status === 403 || r.status === 404
      return json(res, 502, { ok: false, pvs: c.name, meldung: alt ? 'Die PlanR-Bridge in der Praxis kennt diese Abfrage noch nicht (Update nötig).' : `${c.name}: ${r.daten.error ?? `HTTP ${r.status}`}` })
    }
    const leistungen = (r.daten.entries ?? []).slice(0, 60).map((e) => ({
      date: String(e.date ?? ''), kind: String(e.kind ?? ''), nr: String(e.nr ?? '').slice(0, 12), text: String(e.text ?? '').slice(0, 120),
      zahn: String(e.zahn ?? '').slice(0, 2), anzahl: Number(e.anzahl) || 0,
    }))
    return json(res, 200, { ok: true, pvs: c.name, leistungen })
  } catch (e) {
    return json(res, 503, { ok: false, pvs: c.name, meldung: stumm(c, e) })
  }
}

/**
 * GET /api/intern/pvs/kartei?clientId=&patient=<PVS-Nummer> – Karteikarte nur lesen (für ReplyR):
 * Notizen mit Text und abgerechnete Leistungen aus DS-Win oder DENS über die Bridge der Praxis.
 * Ältere Bridges kennen die Pfade noch nicht (403/404) – dann bleibt der jeweilige Teil leer mit Hinweis.
 */
async function internKartei(req: IncomingMessage, w: Wer, q: URLSearchParams, res: ServerResponse) {
  if (req.method !== 'GET') return json(res, 405, { ok: false })
  const c = await pvsConnector(req, w, 'suche')
  if (!c.rufen) return wegFehler(res, c)
  const id = q.get('patient') ?? ''
  if (!/^\d{1,9}$/.test(id)) return json(res, 400, { ok: false, meldung: 'Patientennummer fehlt.' })
  try {
    const hinweise: string[] = []
    const teil = async (pfad: string) => {
      const r = await c.rufen!<{ entries?: Record<string, unknown>[] }>(`/patients/${id}/${pfad}`, { ms: 60_000 })
      if (r.ok) return r.daten.entries ?? []
      if (r.status === 403 || r.status === 404) hinweise.push(`Die PlanR-Bridge an ${c.name} kennt „${pfad}“ noch nicht (Update nötig).`)
      else hinweise.push(`${c.name}: ${String(r.daten.error ?? `HTTP ${r.status}`)}`)
      return []
    }
    const [notizen, leistungen] = [await teil('notizen'), await teil('leistungen')]
    return json(res, 200, {
      ok: true, pvs: c.name, hinweise,
      notizen: notizen.slice(0, 300).map((e) => ({ date: String(e.date ?? ''), time: String(e.time ?? ''), text: String(e.text ?? '').slice(0, 4000) })),
      leistungen: leistungen.slice(0, 300).map((e) => ({ date: String(e.date ?? ''), nr: String(e.nr ?? '').slice(0, 12), text: String(e.text ?? '').slice(0, 120), zahn: String(e.zahn ?? '').slice(0, 41), anzahl: Number(e.anzahl) || 0 })),
    })
  } catch (e) {
    return json(res, 503, { ok: false, pvs: c.name, meldung: stumm(c, e) })
  }
}

/**
 * GET /api/intern/pvs/ablage: Wo das Praxisprogramm Bilder und Dokumente ablegt (für ReplyR-Anlagen).
 * Die Bridge liefert nur Metadaten (Ordner mit Dateianzahl je Endung, Tabellen- und Spaltennamen, Ablage-Einträge aus
 * Ini-Dateien ohne Kennwörter), keine Inhalte und keine Patientendaten. Nur mit dem MAS-Schlüssel.
 */
async function internAblage(req: IncomingMessage, w: Wer, res: ServerResponse) {
  if (req.method !== 'GET') return json(res, 405, { ok: false })
  const c = await pvsConnector(req, w, 'suche')
  if (!c.rufen) return wegFehler(res, c)
  try {
    const r = await c.rufen<Record<string, unknown>>('/ablage', { ms: 60_000 })
    const alt = r.status === 403 || r.status === 404
    if (!r.ok) return json(res, alt ? 501 : 502, { ok: false, pvs: c.name, meldung: alt ? `Die PlanR-Bridge an ${c.name} kennt „ablage“ noch nicht (Update nötig).` : String(r.daten.error ?? `HTTP ${r.status}`) })
    return json(res, 200, { ok: true, pvs: c.name, ablage: r.daten })
  } catch (e) {
    return json(res, 503, { ok: false, pvs: c.name, meldung: stumm(c, e) })
  }
}

/**
 * GET /api/intern/pvs/dokumente?patient=: Dokumente des Patienten aus dem PVS (Datum, Titel, Typ) für ReplyR-Anlagen.
 * GET /api/intern/pvs/dokument?patient=&nr=: eine Datei (nur PDF/Bild, höchstens 15 MB) als Base64. Nur lesen, MAS-Schlüssel.
 */
async function internDokumente(req: IncomingMessage, w: Wer, q: URLSearchParams, res: ServerResponse, eine: boolean) {
  if (req.method !== 'GET') return json(res, 405, { ok: false })
  const id = q.get('patient') ?? ''
  const nr = q.get('nr') ?? ''
  if (!/^\d{1,9}$/.test(id) || (eine && !/^\d{1,9}$/.test(nr))) return json(res, 400, { ok: false, meldung: 'Patient bzw. Dokument fehlt.' })
  const c = await pvsConnector(req, w, 'suche')
  if (!c.rufen) return wegFehler(res, c)
  try {
    const r = await c.rufen<Record<string, unknown>>(`/patients/${id}/dokumente${eine ? `/${nr}` : ''}`, { ms: 60_000 })
    const alt = r.status === 403 || (r.status === 404 && !eine)
    if (!r.ok) return json(res, alt ? 501 : r.status === 404 ? 404 : 502, { ok: false, pvs: c.name, meldung: alt ? `Die PlanR-Bridge an ${c.name} kennt „dokumente“ noch nicht (Update nötig).` : String(r.daten.error ?? `HTTP ${r.status}`) })
    if (eine) return json(res, 200, { ok: true, pvs: c.name, dokument: r.daten })
    return json(res, 200, { ok: true, pvs: c.name, items: Array.isArray(r.daten.items) ? r.daten.items : [] })
  } catch (e) {
    return json(res, 503, { ok: false, pvs: c.name, meldung: stumm(c, e) })
  }
}

/** Praxen, für die die Zählabfrage der Kassenstände freigegeben ist: nur das Medical Center. */
const ZAEHLUNG_PRAXEN = new Set(['MEe4ZQHEzOPzLcexyhdT'])

/**
 * GET /api/intern/pvs/hkp-zaehlung?clientId=: Wie DS-Win die Kassenstände der Pläne und die e-health-Dokumente
 * speichert, als Anzahl je Stand und je Feldbelegung. Nur lesen, nur für freigegebene Praxen, nur mit dem MAS-Schlüssel.
 * Die Antwort der Bridge geht nur weiter, wenn sie nichts als Anzahlen und Kennzeichen enthält (zaehlungSicher): kein
 * Name, keine Nummer, kein Datum. Die Bridge liest dafür drei Tabellen ohne Anhänge und bricht nach 20 Sekunden ab.
 */
async function internHkpZaehlung(req: IncomingMessage, w: Wer, q: URLSearchParams, res: ServerResponse) {
  if (req.method !== 'GET') return json(res, 405, { ok: false })
  if (!ZAEHLUNG_PRAXEN.has(q.get('clientId') ?? '')) return json(res, 403, { ok: false, meldung: 'Für diese Praxis ist die Abfrage nicht freigegeben.' })
  const c = await pvsConnector(req, w, 'suche')
  if (!c.rufen) return wegFehler(res, c)
  if (c.id !== 'dampsoft') return json(res, 501, { ok: false, pvs: c.name, meldung: `Die Kassenstände zählt PlanR in ${c.name} noch nicht.` })
  try {
    const r = await c.rufen<Record<string, unknown>>('/hkps/zaehlung/ehealth', { ms: 60_000 })
    if (!r.ok) {
      const alt = r.status === 403 || r.status === 404
      return json(res, 502, { ok: false, pvs: c.name, meldung: alt ? 'Die PlanR-Bridge in der Praxis kennt diese Abfrage noch nicht (Update nötig).' : `${c.name}: HTTP ${r.status}` })
    }
    if (!zaehlungSicher(r.daten)) return json(res, 502, { ok: false, pvs: c.name, meldung: 'Die Antwort der Bridge enthält mehr als Anzahlen und Kennzeichen. PlanR gibt sie nicht weiter.' })
    return json(res, 200, { ok: true, pvs: c.name, zaehlung: r.daten })
  } catch (e) {
    return json(res, 503, { ok: false, pvs: c.name, meldung: stumm(c, e) })
  }
}

/**
 * POST /api/intern/pvs/doku { patient | vorname, name, geburt; text; wer }: Freitext in die Karteikarte des Patienten
 * im eingestellten Praxisprogramm (Memo aus dem Gespräch oder dem Chat). MAS ruft erst nach dem Ja.
 */
async function internDoku(req: IncomingMessage, w: Wer, res: ServerResponse) {
  let body: Record<string, unknown>
  try {
    body = JSON.parse(await lesenBody(req, 16_000)) as Record<string, unknown>
  } catch {
    return json(res, 400, { ok: false, meldung: 'Ungültiger Karteieintrag.' })
  }
  const angabe = (k: string) => String(body[k] ?? '').trim()
  const text = angabe('text').replace(/\s+/g, ' ')
  if (!text) return json(res, 400, { ok: false, meldung: 'Der Karteieintrag ist leer.' })
  const c = await pvsConnector(req, w, 'suche')
  if (!c.rufen) return json(res, c.status ?? 409, { ok: false, pvs: c.name, meldung: c.fehler })
  try {
    let nummer = angabe('patient'), label = ''
    if (nummer && !/^\d{1,9}$/.test(nummer)) return json(res, 400, { ok: false, meldung: 'Die Patientennummer besteht nur aus Ziffern.' })
    if (!nummer) {
      const p: PlanPatient = { vorname: angabe('vorname'), name: angabe('name'), geburtsdatum: angabe('geburt') }
      const s = await c.rufen<{ items?: PvsZeile[] }>(`/patients?${new URLSearchParams({ q: p.name || p.vorname || '', limit: '100' })}`, { ms: 30_000 })
      if (!s.ok) { const f = pvsFehlt(c, s); return json(res, f.status, f.daten) }
      const treffer = (s.daten.items ?? []).map((t) => ({ ...t, id: String(t.id ?? t.patientNumber ?? '') }))
      const wahl = patientWaehlen(treffer, p, c.name!)
      if (!wahl.id) return json(res, 409, { ok: false, pvs: c.name, meldung: (wahl.fehler ?? '').replace(/im Plan/g, 'dazu') })
      nummer = wahl.id
      const t = treffer.find((x) => x.id === nummer)
      label = [t?.lastName, t?.firstName].filter(Boolean).join(', ')
    }
    const s = await c.rufen<Record<string, unknown>>(`/patients/${nummer}/dokumentation`, { method: 'POST', body: { text }, headers: { 'X-DSWIN-EDIT': '1' }, ms: 60_000 })
    if (!s.ok) { const f = pvsFehlt(c, s); return json(res, f.status, f.daten) }
    await pvsAblegen(w, c, 'doku', nummer, { text }, s.daten, angabe('wer') || 'Gespräch')
    console.log('[planr] Karteieintrag ins PVS geschrieben', w.mandant, `${text.length} Zeichen`)
    return json(res, 200, { ok: true, pvs: c.name, patient: nummer, label, text })
  } catch (e) {
    return json(res, 503, { ok: false, pvs: c.name, meldung: stumm(c, e) })
  }
}

// ---------- Aktueller 01-Befund je Patient (befund01.ts) ----------

type BefundFehler = { status: number; daten: Record<string, unknown>; nummer?: string }
interface BefundGelesen { c: PvsWeg; rufen: Rufer; nummer: string; befund: PvsBefund; label: string; geburt: string }
const istBefundGelesen = (x: BefundGelesen | BefundFehler): x is BefundGelesen => 'befund' in x
/** Ohne neues Lesen gilt der gemerkte Stand aus dem Praxisprogramm so lange als frisch */
const BEFUND_FRISCH_MS = 10 * 60_000

/** Bridge vor 1.4 kennt die Befund-Aufrufe nicht (403); die Assistentin liest die Meldung vor */
const BRIDGE_ZU_ALT = /führt die PlanR-Bridge nicht aus/
const pvsFehlt = (c: PvsWeg, r: { status: number; daten: { error?: string } }): BefundFehler =>
  ({ status: r.status === 404 ? 404 : r.status === 400 ? 422 : 502, daten: { ok: false, pvs: c.name, meldung: r.status === 403 && BRIDGE_ZU_ALT.test(r.daten.error ?? '')
    ? 'Die PlanR-Bridge in der Praxis braucht ein Update.'
    : `${c.name}: ${r.daten.error ?? `HTTP ${r.status}`}` } })

/** Patient per Nummer oder Vorname, Name und Geburtsdatum (nur ein eindeutiger Treffer) und sein 01 aus dem PVS */
async function pvsBefundLesen(req: IncomingMessage, w: Wer, angabe: (k: string) => string): Promise<BefundGelesen | BefundFehler> {
  const c = await pvsConnector(req, w, 'suche')
  if (!c.rufen) return { status: c.status ?? 409, daten: { ok: false, pvs: c.name, meldung: c.fehler } }
  if (!PVS_BEFUND.has(c.id ?? '')) return { status: 501, daten: { ok: false, pvs: c.name, meldung: `Den Befund aus ${c.name} kann PlanR noch nicht lesen.` } }
  const rufen = c.rufen
  try {
    let nummer = angabe('patient'), label = '', geburt = ''
    if (nummer && !/^\d{1,9}$/.test(nummer)) return { status: 400, daten: { ok: false, meldung: 'Die Patientennummer besteht nur aus Ziffern.' } }
    if (!nummer) {
      const p: PlanPatient = { vorname: angabe('vorname'), name: angabe('name'), geburtsdatum: angabe('geburt') }
      if (!p.geburtsdatum) return { status: 400, daten: { ok: false, pvs: c.name, meldung: `Ohne Geburtsdatum finde ich den Patienten in ${c.name} nicht sicher.` } }
      const s = await rufen<{ items?: PvsZeile[] }>(`/patients?${new URLSearchParams({ q: suchwort(p.name || p.vorname || ''), limit: '100' })}`, { ms: 30_000 })
      if (!s.ok) return pvsFehlt(c, s)
      const treffer = (s.daten.items ?? []).map((t) => ({ ...t, id: String(t.id ?? t.patientNumber ?? '') }))
      const wahl = patientWaehlen(treffer, p, c.name!)
      if (!wahl.id) return { status: 409, daten: { ok: false, pvs: c.name, meldung: wahl.fehler } }
      nummer = wahl.id
      const t = treffer.find((x) => x.id === nummer)
      label = [t?.lastName, t?.firstName].filter(Boolean).join(', ')
      geburt = isoDatum(String(t?.birthDate ?? ''))
    }
    const r = await rufen<Record<string, unknown>>(`/patients/${nummer}/befunde/01`, { ms: 30_000 })
    if (!r.ok) return { ...pvsFehlt(c, r), nummer }
    const befund = befundAusPvs(r.daten)
    if (!befund) return { status: 502, daten: { ok: false, pvs: c.name, meldung: `${c.name} hat keinen lesbaren Befund geliefert.` } }
    return { c, rufen, nummer, befund, label, geburt }
  } catch (e) {
    return { status: 503, daten: { ok: false, pvs: c.name, meldung: stumm(c, e) } }
  }
}

const befundeLesen = (mandant: string) => jsonLesen<Record<string, Befund01>>(ABLAGE(mandant, 'befunde'), {})
const befundKette = new Map<string, Promise<unknown>>()

/** Befund eines Patienten ändern – je Praxis nacheinander; jede Änderung geht sofort an die offenen Fenster. */
function befundAendern(mandant: string, patient: string, f: (alt: Befund01 | undefined) => Befund01 | undefined): Promise<Befund01 | undefined> {
  const lauf = (befundKette.get(mandant) ?? Promise.resolve()).then(async () => {
    const a = await befundeLesen(mandant)
    const neu = f(a[patient])
    if (!neu || neu === a[patient]) return a[patient]
    await jsonSchreiben(ABLAGE(mandant, 'befunde'), ablageKuerzen({ ...a, [patient]: neu }))
    befundMelden(mandant, neu)
    return neu
  })
  befundKette.set(mandant, lauf.catch(() => undefined))
  return lauf
}

/** Gelesenen 01 merken; ohne bekannten Namen einmal die Stammdaten holen */
async function befundGelesen(w: Wer, l: BefundGelesen): Promise<Befund01> {
  let { label, geburt } = l
  if (!label) {
    const gemerkt = (await befundeLesen(w.mandant))[l.nummer]
    const alt = gleichesPvs(gemerkt, l.c.name ?? '') ? gemerkt : undefined
    label = alt?.label ?? ''
    geburt = alt?.geburt ?? ''
    if (!label) {
      const z = await l.rufen<Record<string, unknown>>(`/patients/${l.nummer}`).catch(() => null)
      if (z?.ok) {
        const s = stammdatenAusPvs(z.daten)
        label = [s.name, s.vorname].filter(Boolean).join(', ')
        geburt = s.geburtsdatum
      }
    }
  }
  const lesen = { patient: l.nummer, label, geburt, pvs: l.c.name ?? '', zaehne: l.befund.zaehne, datum: l.befund.datum }
  return (await befundAendern(w.mandant, l.nummer, (alt) => nachLesen(alt, lesen)))!
}

/** Kiefer ins PVS (DS-Win hebt den alten Befund als Historie auf); danach stehen sie so im aktuellen Befund. */
async function befundSchreiben(w: Wer, l: BefundGelesen, kiefer: unknown[], zaehne: Record<string, unknown>, wo: string): Promise<{ geschrieben: string[]; befund: Befund01 } | BefundFehler> {
  const teeth = befundAuftrag(zaehne, kiefer, l.c.id)
  if (!Object.keys(teeth).length) return { status: 400, daten: { ok: false, meldung: 'Im Befund steht kein Zahn der genannten Kiefer.' } }
  const { c, rufen, nummer } = l
  const schreiben = (version: string) => rufen<{ selectedTeeth?: string[]; message?: string }>(`/patients/${nummer}/befunde/01`, {
    method: 'POST', body: { version, teeth }, headers: { 'X-DSWIN-EDIT': '1' }, ms: SCHREIB_MS,
  })
  try {
    let s = await schreiben(l.befund.version)
    if (s.status === 409) {
      // Zwischen Lesen und Schreiben geändert oder DS-Win speichert gerade: einmal frisch lesen und erneut versuchen.
      const neu = await rufen<Record<string, unknown>>(`/patients/${nummer}/befunde/01`, { ms: 30_000 })
      const v = neu.ok ? befundAusPvs(neu.daten) : null
      if (v) s = await schreiben(v.version)
    }
    if (!s.ok) return pvsFehlt(c, s)
    await pvsAblegen(w, c, 'befund', nummer, { kiefer, teeth, vorher: l.befund.zaehne }, s.daten, wo)
    console.log('[planr] Befund ins PVS geschrieben', w.mandant, `${(s.daten.selectedTeeth ?? []).length} Zähne`)
    const k = kiefer.map(String)
    const lesen = { patient: nummer, label: l.label, geburt: l.geburt, pvs: c.name ?? '', zaehne: l.befund.zaehne, datum: l.befund.datum }
    const befund = (await befundAendern(w.mandant, nummer, (alt) => befundFreigeben(nachSchreiben(alt ?? nachLesen(undefined, lesen), k, zaehne), wo)))!
    return { geschrieben: s.daten.selectedTeeth ?? [], befund }
  } catch (e) {
    return { status: 503, daten: { ok: false, pvs: c.name, meldung: stumm(c, e) } }
  }
}

/** Einzelne Zähne ändern (Gespräch oder PlanR); Grundlage ist der Stand im PVS, bei Bedarf frisch gelesen. */
async function befundAenderungAnwenden(req: IncomingMessage, w: Wer, angabe: (k: string) => string, zaehne: Record<string, unknown>, wer: string): Promise<Befund01 | BefundFehler> {
  const nummer = angabe('patient')
  const alt = /^\d{1,9}$/.test(nummer) ? (await befundeLesen(w.mandant))[nummer] : undefined
  let basis = alt && Date.now() - Date.parse(alt.gelesen) < BEFUND_FRISCH_MS ? alt : undefined
  if (!basis) {
    const l = await pvsBefundLesen(req, w, angabe)
    if (!istBefundGelesen(l) && !alt) return l
    // Praxisprogramm nicht lesbar: auf dem gemerkten Stand weiter (er zeigt seinen Lesestand selbst)
    basis = istBefundGelesen(l) ? await befundGelesen(w, l) : alt!
  }
  const b = basis
  return (await befundAendern(w.mandant, b.patient, (a) => nachAenderung(a ?? b, zaehne, wer)))!
}

const befundZaehne = (x: unknown): Record<string, unknown> | null =>
  x && typeof x === 'object' && !Array.isArray(x) && Object.keys(x).length ? x as Record<string, unknown> : null

/** POST /api/intern/befund/aenderung { patient | vorname, name, geburt; zaehne; wer } · /api/intern/befund/verwerfen { patient } */
async function internBefundAendern(req: IncomingMessage, w: Wer, url: string, res: ServerResponse) {
  let body: Record<string, unknown>
  try {
    body = JSON.parse(await lesenBody(req, 64_000)) as Record<string, unknown>
  } catch {
    return json(res, 400, { ok: false, meldung: 'Ungültige Änderung.' })
  }
  const angabe = (k: string) => String(body[k] ?? '').trim()
  if (url === '/api/intern/befund/vorgang') {
    // Ohne gemerkten Befund kein Vorgang – außer MAS nennt den Patienten (Praxisprogramm nicht lesbar, Befund aus dem Gespräch)
    const nummer = angabe('patient')
    if (!/^\d{1,9}$/.test(nummer)) return json(res, 400, { ok: false, meldung: 'Patientennummer fehlt.' })
    const teil = {
      modul: angabe('modul'), phase: angabe('phase'), hkpId: angabe('hkpId'), neu: angabe('neu') === '1',
      ...('auftrag' in body ? { auftrag: angabe('auftrag') } : {}),
      ...('plan' in body ? { plan: body.plan } : {}),
      ...('meldung' in body ? { meldung: angabe('meldung') } : {}),
    }
    const neu = angabe('label') ? befundOhnePvs({ patient: nummer, label: angabe('label').slice(0, 120), geburt: isoDatum(angabe('geburt')), pvs: angabe('pvs').slice(0, 40) }) : undefined
    const b = await befundAendern(w.mandant, nummer, (a) => (a ?? neu) && vorgangMelden((a ?? neu)!, teil))
    return b?.vorgang ? json(res, 200, { ok: true, vorgang: b.vorgang }) : json(res, 404, { ok: false, meldung: 'Zu diesem Patienten liegt noch kein Befund vor.' })
  }
  if (url === '/api/intern/befund/verwerfen') {
    const nummer = angabe('patient')
    const b = /^\d{1,9}$/.test(nummer) ? await befundAendern(w.mandant, nummer, (a) => a && verwerfen(a)) : undefined
    return b ? json(res, 200, { ok: true, befund: befundAnsicht(b) }) : json(res, 404, { ok: false, meldung: 'Zu diesem Patienten liegt kein Befund vor.' })
  }
  if (url !== '/api/intern/befund/aenderung') return json(res, 404, { ok: false })
  const zaehne = befundZaehne(body.zaehne)
  if (!zaehne) return json(res, 400, { ok: false, meldung: 'Keine Zähne genannt.' })
  const b = await befundAenderungAnwenden(req, w, angabe, zaehne, angabe('wer').slice(0, 60) || 'Assistentin')
  return 'patient' in b ? json(res, 200, { ok: true, befund: befundAnsicht(b) }) : json(res, b.status, b.daten)
}

/**
 * Befundseite und HKP-Planer: GET /api/befund?patient= (bzw. vorname, name, geburt) liest frisch aus dem PVS,
 * /api/befund/live meldet jede Änderung, /api/befund/liste die zuletzt geänderten. POST aenderung | verwerfen |
 * schreiben { patient } – Schreiben überträgt die offenen Kiefer ins PVS.
 */
async function befundEndpunkt(req: IncomingMessage, res: ServerResponse, url: string, q: URLSearchParams, w: Wer) {
  res.setHeader('Cache-Control', 'no-store')
  if (w.praxen?.length === 0) return json(res, 403, { ok: false, meldung: 'Sie sind noch keiner Praxis zugeordnet.' })
  const m = w.mandant
  if (req.method === 'GET' && url === '/api/befund/live') return befundLive(m, res, (fertig) => req.on('close', fertig))
  if (req.method === 'GET' && url === '/api/befund/liste') {
    const alle = Object.values(await befundeLesen(m)).sort((a, b) => b.stand.localeCompare(a.stand)).slice(0, 30)
    return json(res, 200, { ok: true, befunde: alle.map(befundAnsicht) })
  }
  if (req.method === 'GET' && url === '/api/befund') {
    const l = await pvsBefundLesen(req, w, (k) => (q.get(k) ?? '').trim())
    if (istBefundGelesen(l)) return json(res, 200, { ok: true, befund: befundAnsicht(await befundGelesen(w, l)) })
    // PVS gerade nicht erreichbar: der gemerkte Stand mit Hinweis
    const gemerkt = l.nummer || (q.get('patient') ?? '')
    const alt = /^\d{1,9}$/.test(gemerkt) ? (await befundeLesen(m))[gemerkt] : undefined
    return alt ? json(res, 200, { ok: true, befund: befundAnsicht(alt), meldung: String(l.daten.meldung ?? '') }) : json(res, l.status, l.daten)
  }
  if (req.method !== 'POST') return json(res, 404, { ok: false })
  let body: Record<string, unknown>
  try {
    body = JSON.parse((await lesenBody(req, 64_000)) || '{}') as Record<string, unknown>
  } catch {
    return json(res, 400, { ok: false })
  }
  const nummer = String(body.patient ?? '')
  if (!/^\d{1,9}$/.test(nummer)) return json(res, 400, { ok: false, meldung: 'Patientennummer fehlt.' })
  const angabe = (k: string) => (k === 'patient' ? nummer : '')
  if (url === '/api/befund/aenderung') {
    const zaehne = befundZaehne(body.zaehne)
    if (!zaehne) return json(res, 400, { ok: false, meldung: 'Keine Zähne genannt.' })
    const b = await befundAenderungAnwenden(req, w, angabe, zaehne, w.konto.email ?? 'PlanR')
    return 'patient' in b ? json(res, 200, { ok: true, befund: befundAnsicht(b) }) : json(res, b.status, b.daten)
  }
  if (url === '/api/befund/verwerfen') {
    const b = await befundAendern(m, nummer, (a) => a && verwerfen(a))
    return b ? json(res, 200, { ok: true, befund: befundAnsicht(b) }) : json(res, 404, { ok: false })
  }
  if (url === '/api/befund/schreiben') return befundFreigabe(req, w, nummer, 'PlanR', res)
  if (url === '/api/befund/vorgang-ende') {
    const b = await befundAendern(m, nummer, (a) => a && vorgangBeenden(a))
    return b ? json(res, 200, { ok: true, befund: befundAnsicht(b) }) : json(res, 404, { ok: false })
  }
  json(res, 404, { ok: false })
}

/**
 * Freigabe des Befunds (PC oder Handy): offene Kiefer gehen ins PVS, ein unveränderter Befund gilt als bestätigt.
 * Erst danach steht der Vorgang auf „in Planung“; klappt das Schreiben nicht, bleibt er beim Befund.
 */
async function befundFreigabe(req: IncomingMessage, w: Wer, nummer: string, wo: string, res: ServerResponse) {
  const l = await pvsBefundLesen(req, w, (k) => (k === 'patient' ? nummer : ''))
  if (!istBefundGelesen(l)) return json(res, l.status, l.daten)
  const frisch = await befundGelesen(w, l)
  const kiefer = offeneKiefer(frisch)
  if (!kiefer.length) {
    const b = (await befundAendern(w.mandant, nummer, (a) => a && befundFreigeben(a, wo))) ?? frisch
    return json(res, 200, { ok: true, befund: befundAnsicht(b), meldung: b.vorgang?.freigegeben ? 'Befund bestätigt – es kann geplant werden.' : `Der Befund steht schon so in ${l.c.name}.` })
  }
  const s = await befundSchreiben(w, l, kiefer, zaehneAktuell(frisch), wo)
  if (!('geschrieben' in s)) {
    const meldung = `Nicht in ${l.c.name} übernommen: ${String(s.daten.meldung ?? '')}`.slice(0, 300)
    await befundAendern(w.mandant, nummer, (a) => (a && vorgangLaeuft(a) ? vorgangMelden(a, { meldung }) : a))
    return json(res, s.status, s.daten)
  }
  return json(res, 200, { ok: true, befund: befundAnsicht(s.befund), meldung: `In ${l.c.name} übernommen.${s.befund.vorgang?.phase === 'planung' ? ' Es kann geplant werden.' : ''}` })
}

/** GET /api/befund/link · /link/live, POST /link/aenderung { zaehne } · /link/freigeben – ohne PlanR-Sitzung, nur mit Link */
async function befundLinkEndpunkt(req: IncomingMessage, res: ServerResponse, url: string, query: string) {
  res.setHeader('Cache-Control', 'no-store')
  const zugang = befundLinkPruefen(new URLSearchParams(query), masSchluessel())
  if (!zugang) return json(res, 401, { ok: false, meldung: 'Der Link ist abgelaufen. Bitte die Assistentin noch einmal nach dem Befund fragen.' })
  const w = await werFuerClient(zugang.clientId)
  if (!w) return json(res, 404, { ok: false, meldung: 'Praxis unbekannt.' })
  const { nummer } = zugang
  const angabe = (k: string) => (k === 'patient' ? nummer : '')
  if (req.method === 'GET' && url === '/api/befund/link/live') return befundLive(w.mandant, res, (fertig) => req.on('close', fertig), nummer)
  if (req.method === 'GET' && url === '/api/befund/link') {
    const alt = (await befundeLesen(w.mandant))[nummer]
    if (alt && Date.now() - Date.parse(alt.gelesen) < BEFUND_FRISCH_MS) return json(res, 200, { ok: true, befund: befundAnsicht(alt) })
    const l = await pvsBefundLesen(req, w, angabe)
    if (istBefundGelesen(l)) return json(res, 200, { ok: true, befund: befundAnsicht(await befundGelesen(w, l)) })
    return alt ? json(res, 200, { ok: true, befund: befundAnsicht(alt), meldung: String(l.daten.meldung ?? '') }) : json(res, l.status, l.daten)
  }
  if (req.method !== 'POST') return json(res, 404, { ok: false })
  let body: Record<string, unknown>
  try {
    body = JSON.parse((await lesenBody(req, 64_000)) || '{}') as Record<string, unknown>
  } catch {
    return json(res, 400, { ok: false })
  }
  if (url === '/api/befund/link/aenderung') {
    const zaehne = befundZaehne(body.zaehne)
    if (!zaehne) return json(res, 400, { ok: false, meldung: 'Keine Zähne genannt.' })
    const b = await befundAenderungAnwenden(req, w, angabe, zaehne, 'Handy')
    return 'patient' in b ? json(res, 200, { ok: true, befund: befundAnsicht(b) }) : json(res, b.status, b.daten)
  }
  if (url === '/api/befund/link/freigeben') return befundFreigabe(req, w, nummer, 'Handy', res)
  json(res, 404, { ok: false })
}

/**
 * Patienten für Clara: per Nummer (genau), per Name und/oder Geburtsdatum (q, geburt=JJJJ-MM-TT).
 * Name + Datum: Namenstreffer mit diesem Datum, sonst alle mit dem Datum (Connector durchsucht das Geburtsdatum).
 */
async function internPatienten(req: IncomingMessage, w: Wer, q: URLSearchParams, res: ServerResponse) {
  const c = await pvsConnector(req, w, 'suche')
  if (!c.rufen) return wegFehler(res, c)
  const rufen = c.rufen
  const nummer = (q.get('nummer') ?? '').trim()
  const geburt = (q.get('geburt') ?? '').trim()
  const woerter = (q.get('q') ?? '').trim().toLocaleLowerCase('de').split(/\s+/).filter(Boolean).slice(0, 4)
  if (nummer && !/^\d{1,9}$/.test(nummer)) return json(res, 400, { ok: false, meldung: 'Die Patientennummer besteht nur aus Ziffern.' })
  if (geburt && !/^\d{4}-\d{2}-\d{2}$/.test(geburt)) return json(res, 400, { ok: false, meldung: 'Geburtsdatum bitte als JJJJ-MM-TT.' })
  if (!nummer && !geburt && !woerter.length) return json(res, 400, { ok: false, meldung: 'Name, Patientennummer oder Geburtsdatum fehlt.' })
  const zeile = (p: PvsZeile) => ({
    id: String(p.id ?? p.patientNumber ?? ''), vorname: p.firstName ?? '', name: p.lastName ?? '',
    geburtsdatum: isoDatum(String(p.birthDate ?? '')), ort: p.city ?? p.postalCodeAndCity ?? '',
    ...((p as { versicherung?: string; insurance?: string }).versicherung || (p as { insurance?: string }).insurance
      ? { versicherung: String((p as { versicherung?: string; insurance?: string }).versicherung || (p as { insurance?: string }).insurance) } : {}),
    ...((p as { privateInsurance?: boolean }).privateInsurance === true ? { versicherung: 'privat', privateInsurance: true } : {}),
    ...((p as { privateInsurance?: boolean }).privateInsurance === false ? { versicherung: 'kasse', privateInsurance: false } : {}),
    ...((p as { bonus?: string; bonusheft?: string }).bonus || (p as { bonusheft?: string }).bonusheft
      ? { bonus: String((p as { bonus?: string; bonusheft?: string }).bonus || (p as { bonusheft?: string }).bonusheft) } : {}),
  })
  const suche = async (text: string) => {
    const r = await rufen<{ items?: PvsZeile[] }>(`/patients?${new URLSearchParams({ q: text, ...(c.id === 'dampsoft' ? { limit: '100' } : {}) })}`)
    if (!r.ok) throw new Error(`${c.name}: ${r.daten.error ?? `HTTP ${r.status}`}`)
    return (r.daten.items ?? []).map(zeile).filter((p) => p.id)
  }
  try {
    if (nummer) {
      // Gesprochen "123", in DS-Win "00123" – oder ältere Bridge ohne Einzelabruf: die Suche durchsucht auch die Nummer
      const treffer = await patientPerNummer(nummer, async (n) => {
        const z = await rufen<PvsZeile>(`/patients/${n}`)
        return z.ok ? zeile({ ...z.daten, id: z.daten.id ?? n }) : null
      }, suche)
      return json(res, 200, { ok: true, pvs: c.name, patienten: treffer })
    }
    let patienten: ReturnType<typeof zeile>[] = []
    if (woerter.length) {
      patienten = (await suche(woerter.reduce((a, b) => (b.length > a.length ? b : a))))
        .filter((p) => woerter.every((x) => `${p.vorname} ${p.name}`.toLocaleLowerCase('de').includes(x)))
      if (geburt) patienten = patienten.filter((p) => p.geburtsdatum === geburt)
    }
    if (geburt && !patienten.length) patienten = (await suche(geburt)).filter((p) => p.geburtsdatum === geburt)
    return json(res, 200, { ok: true, pvs: c.name, patienten })
  } catch (e) {
    return e instanceof Error && e.message.startsWith(`${c.name}:`) ? json(res, 502, { ok: false, meldung: e.message }) : json(res, 503, { ok: false, meldung: stumm(c, e) })
  }
}

const ID_RE = /^[A-Za-z0-9_-]{1,128}$/

const anredeAus = (gender: string) => {
  const g = geschlecht(gender)
  return g === 'f' ? 'Frau' : g === 'm' ? 'Herr' : ''
}

async function pickadocAkten(clientId: string, orte: string[], nachname: string): Promise<Akte[] | null> {
  const gesehen = new Map<string, Akte>()
  for (const locationId of [...new Set(orte)].slice(0, 4)) {
    try {
      const r = await fetch('https://europe-west3-docgenda.cloudfunctions.net/masSearchPatients', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ clientId, locationId, query: nachname }),
        signal: AbortSignal.timeout(20_000),
      })
      const d = await r.json().catch(() => null) as { status?: string; patients?: Record<string, unknown>[] } | null
      if (!r.ok || d?.status !== 'success' || !Array.isArray(d.patients)) return null
      for (const p of d.patients) {
        const id = String(p.id ?? '')
        if (!id || gesehen.has(id)) continue
        const telefon = String(p.mobilePhoneNumber ?? '').trim()
        gesehen.set(id, {
          vorname: String(p.firstName ?? ''), nachname: String(p.lastName ?? ''),
          geburt: String(p.birthDate ?? '').slice(0, 10),
          telefone: telefon ? [telefon] : [], anrede: anredeAus(String(p.gender ?? '')),
          email: String(p.email ?? ''),
        })
      }
    } catch {
      return null
    }
  }
  return [...gesehen.values()]
}

/** Akten aus dem gewählten Praxisprogramm für den Terminabgleich; undefined = kein angebundenes PVS, null = nicht erreichbar */
async function pvsAkten(req: IncomingMessage, w: Wer, nachname: string): Promise<{ akten: Akte[] | null | undefined; name: string }> {
  const c = await pvsConnector(req, w, 'suche')
  const name = c.name ?? 'Praxisprogramm'
  return { akten: await pvsAktenLesen(c, nachname), name }
}

async function pvsAktenLesen(c: PvsWeg, nachname: string): Promise<Akte[] | null | undefined> {
  if (!c.id || !PVS_SUCHE[c.id]) return undefined
  if (!c.rufen) return null
  try {
    const r = await c.rufen<{ items?: Record<string, unknown>[] }>(`/patients?${new URLSearchParams({ q: nachname, limit: '100' })}`, { ms: 45_000 })
    if (!r.ok) return null
    return (r.daten.items ?? []).map((p) => ({
      vorname: String(p.firstName ?? ''), nachname: String(p.lastName ?? ''),
      geburt: String(p.birthDate ?? '').slice(0, 10),
      telefone: [p.mobile, p.phone, p.phone2].map((x) => String(x ?? '').trim()).filter(Boolean),
      anrede: '', email: String(p.email ?? ''),
    }))
  } catch {
    return null
  }
}

async function stammVonPlan(w: Wer, modul: string, nummer: string): Promise<Stamm | null> {
  if (modul === 'hkp') {
    const h = await hkpHolen(w, nummer)
    if (!h) return null
    let patient: unknown
    try { patient = (JSON.parse(h.planJson || '{}') as { patient?: unknown }).patient } catch { patient = undefined }
    return stammAus(patient)
  }
  const karte = (await dateiLesen(w.mandant)).find((k) => k.modul === modul && k.nummer === nummer && sichtbar(w, k))
  if (!karte) return null
  const inhalt = (await inhalteLesen(w.mandant))[schluessel(modul, nummer)]
  return stammAus((inhalt?.plan as { patient?: unknown } | undefined)?.patient, karte.patient)
}

async function termineEndpunkt(req: IncomingMessage, res: ServerResponse, url: string, query: string, w: Wer) {
  const recht = await berechtigung(w.konto.clientId)
  const frei = kalenderErlaubt(recht?.mas ? 'mas' : recht?.planr ? 'planr' : '', recht?.clara)
  const q = new URLSearchParams(query)
  const modulAus = (modul: string, nummer: string) => MODUL_RE.test(modul) && nummer.length > 0 && nummer.length <= 80
  if (req.method === 'GET' && url === '/api/termine') {
    const modul = q.get('modul') ?? ''
    const nummer = q.get('nummer') ?? ''
    if (!modulAus(modul, nummer)) return json(res, 400, { ok: false })
    const roh = await stammVonPlan(w, modul, nummer)
    if (!roh) return json(res, 404, { ok: false, meldung: 'Plan nicht gefunden.' })
    if (!frei) return json(res, 200, { ok: true, kalender: false, stamm: roh })
    const stand = await kalenderStand(w.konto.clientId)
    const behandler = eigeneKalender(stand.behandler, w.konto.uid, w.konto.name)
    const motive = motiveDerKalender(stand.motive, behandler)
    if (!behandler.length) return json(res, 200, { ok: true, kalender: true, stamm: roh, behandler, motive, meldung: 'Für Ihr Konto ist kein eigener Kalender hinterlegt.' })
    const dort = await pvsAkten(req, w, roh.nachname)
    const ab = patientAbgleichen(roh, await pickadocAkten(w.konto.clientId, behandler.map((k) => k.locationId), roh.nachname), dort.akten, dort.name)
    console.log('[planr] Termin', roh.nachname, ab.meldung || 'daten vollständig')
    return json(res, 200, { ok: true, kalender: true, stamm: ab.stamm, behandler, motive, ...(ab.meldung ? { meldung: ab.meldung } : {}) })
  }
  const body = async () => JSON.parse(await lesenBody(req, 4000)) as Record<string, unknown>
  if (!frei) return json(res, 403, { ok: false, kalender: false, meldung: 'Terminvergabe gibt es mit CalendR.' })
  if (req.method === 'POST' && url === '/api/termine/slots') {
    const b = await body()
    const locationId = String(b.locationId ?? '')
    const calendarId = String(b.calendarId ?? '')
    const visitMotiveId = String(b.visitMotiveId ?? '')
    if (![locationId, calendarId, visitMotiveId].every((id) => ID_RE.test(id))) return json(res, 400, { ok: false })
    const stand = await kalenderStand(w.konto.clientId)
    const behandler = eigeneKalender(stand.behandler, w.konto.uid, w.konto.name)
    const motiv = motiveDerKalender(stand.motive, behandler).find((m) => m.id === visitMotiveId && m.locationId === locationId)
    if (!behandler.some((k) => k.locationId === locationId && k.id === calendarId) || !motiv) return json(res, 404, { ok: false, meldung: 'Diesen Kalender gibt es nicht.' })
    if (motiv.calendarIds.length && !motiv.calendarIds.includes(calendarId)) return json(res, 404, { ok: false, meldung: 'Diesen Besuchsgrund gibt es in dem Kalender nicht.' })
    const slots = await freieSlots(w.konto.clientId, locationId, calendarId, visitMotiveId)
    if (!slots) return json(res, 502, { ok: false, meldung: 'Die freien Termine lassen sich gerade nicht aus CalendR lesen.' })
    return json(res, 200, { ok: true, minuten: motiv.dauer, slots })
  }
  if (req.method === 'POST' && url === '/api/termine/buchen') {
    const b = await body()
    const modul = String(b.modul ?? '')
    const nummer = String(b.nummer ?? '')
    const locationId = String(b.locationId ?? '')
    const calendarId = String(b.calendarId ?? '')
    const visitMotiveId = String(b.visitMotiveId ?? '')
    const iso = String(b.iso ?? '')
    if (!modulAus(modul, nummer) || ![locationId, calendarId, visitMotiveId].every((id) => ID_RE.test(id)) || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(iso)) {
      return json(res, 400, { ok: false, meldung: 'Der Termin ist unvollständig.' })
    }
    const roh = await stammVonPlan(w, modul, nummer)
    const stand = await kalenderStand(w.konto.clientId)
    const behandler = eigeneKalender(stand.behandler, w.konto.uid, w.konto.name)
    const kalender = behandler.find((k) => k.locationId === locationId && k.id === calendarId)
    const motiv = motiveDerKalender(stand.motive, behandler).find((m) => m.id === visitMotiveId && m.locationId === locationId)
    if (!roh || !kalender || !motiv || (motiv.calendarIds.length && !motiv.calendarIds.includes(calendarId))) {
      return json(res, 404, { ok: false, meldung: 'Plan oder Kalender nicht gefunden.' })
    }
    const dort = await pvsAkten(req, w, roh.nachname)
    const ab = patientAbgleichen(roh, await pickadocAkten(w.konto.clientId, [locationId], roh.nachname), dort.akten, dort.name)
    if (ab.meldung) return json(res, 409, { ok: false, meldung: ab.meldung })
    const stamm = ab.stamm
    const gender = geschlecht(stamm.anrede)
    if (!gender) return json(res, 409, { ok: false, meldung: 'Weder der Plan noch Pickadoc nennt die Anrede dieses Patienten.' })
    const gebucht = await terminEintragen({
      clientId: w.konto.clientId, locationId, calendarId, visitMotiveId, appointmentStartDate: iso,
      patientGender: gender, patientFirstName: stamm.vorname, patientLastName: stamm.nachname, patientMobilePhoneNumber: stamm.telefon,
    })
    if (!gebucht.ok) return json(res, 502, { ok: false, meldung: 'Der Termin ließ sich in CalendR nicht eintragen.' })
    await exklusiv(async () => {
      const alle = await termineLesen(w.mandant)
      alle[schluessel(modul, nummer)] = {
        iso, behandler: kalender.name, grund: motiv.grund, minuten: motiv.dauer, am: new Date().toISOString(),
        appointmentId: gebucht.appointmentId, locationId,
      }
      await jsonSchreiben(ABLAGE(w.mandant, 'termine'), alle)
    })
    return json(res, 200, { ok: true, termin: iso })
  }
  return json(res, 405, { ok: false })
}

const fehler500 = (res: ServerResponse) => (e: unknown) => {
  console.error('[planr]', e instanceof Error ? e.stack : e)
  if (!res.headersSent) json(res, 500, { ok: false, meldung: 'Das hat gerade nicht geklappt.' })
}

/**
 * Alle /api-Wege außer Anmeldung, Bridge (eigener Schlüssel) und Download verlangen eine PlanR-Sitzung.
 * Mandant und Praxen kommen allein aus ihr – Angaben in Adresse oder Anfrage zählen nicht.
 */
const GOZ_DATEI = `${ORDNER}/goz-zuordnung.json`

/** Geprüfte GOZ-Ziffern je Behandlung. Nur Praxis-Admins. Ohne Datei gilt der Engine-Stand im Browser. */
async function gozZuordnung(req: IncomingMessage, res: ServerResponse, w: Wer) {
  if (!w.konto.admin) return json(res, 403, { ok: false, meldung: 'Die Zuordnung prüfen dürfen nur Praxis-Admins.' })
  if (req.method === 'GET') {
    const wahl = await jsonLesen<Record<string, unknown>>(GOZ_DATEI, {})
    return json(res, 200, { ok: true, wahl })
  }
  if (req.method !== 'POST') return json(res, 405, { ok: false })
  const roh = JSON.parse(await lesenBody(req, 200_000)) as { wahl?: unknown }
  const wahl: Record<string, string[]> = {}
  if (!roh.wahl || typeof roh.wahl !== 'object') return json(res, 400, { ok: false, meldung: 'Die Zuordnung ist unvollständig.' })
  for (const [id, liste] of Object.entries(roh.wahl as Record<string, unknown>)) {
    if (!GOZ_KLASSEN_IDS.has(id) || !Array.isArray(liste)) continue
    wahl[id] = [...new Set(liste.map((n) => String(n).trim()).filter((n) => /^\d{4}$/.test(n)))]
  }
  await jsonSchreiben(GOZ_DATEI, wahl)
  return json(res, 200, { ok: true })
}

/** Öffentliche Probe: Foto oder Text an Qwen, ohne Speicherung. Der Schlüssel bleibt auf dem Server. */
async function probeLesen(req: IncomingMessage, res: ServerResponse) {
  if (req.method !== 'POST') return json(res, 405, { ok: false })
  const key = masSchluessel()
  if (!key) return json(res, 503, { ok: false, message: 'Das Lesen ist gerade nicht erreichbar.' })
  const roh = JSON.parse(await lesenBody(req, 12_000_000)) as { text?: unknown; bild?: unknown; bilder?: unknown; typ?: unknown }
  const bilder = Array.isArray(roh.bilder) ? roh.bilder.slice(0, 3).map((eintrag) => String(eintrag || '').slice(0, 5_500_000)) : []
  const r = await fetch(`${MAS}/probe-lesen?clientId=probe`, {
    method: 'POST',
    headers: { 'X-PlanR-Key': key, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      text: String(roh.text || '').slice(0, 20000),
      bild: String(roh.bild || '').slice(0, 5_500_000),
      bilder,
      typ: String(roh.typ || '').slice(0, 40),
    }),
    signal: AbortSignal.timeout(180_000),
  })
  const daten = await r.json().catch(() => ({ ok: false, message: 'Das Lesen hat nicht geantwortet.' }))
  return json(res, 200, daten)
}

/** Öffentliche Probe: Welcher Plan ist diese Datei? Das eigene Modell entscheidet am gelesenen Text, nichts wird gespeichert. */
async function probeEinordnen(req: IncomingMessage, res: ServerResponse) {
  if (req.method !== 'POST') return json(res, 405, { ok: false })
  const key = masSchluessel()
  if (!key) return json(res, 200, { ok: false })
  const roh = JSON.parse(await lesenBody(req, 100_000)) as { text?: unknown; name?: unknown }
  try {
    const r = await fetch(`${MAS}/probe-einordnen?clientId=probe`, {
      method: 'POST',
      headers: { 'X-PlanR-Key': key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: String(roh.text || '').slice(0, 9000), name: String(roh.name || '').slice(0, 160) }),
      signal: AbortSignal.timeout(45_000),
    })
    return json(res, 200, await r.json().catch(() => ({ ok: false })))
  } catch {
    // Modell nicht erreichbar: die Seite sortiert dann nach ihren festen Wörtern.
    return json(res, 200, { ok: false })
  }
}

/** Hilfe-Zeile im Einrichtungsassistenten: Frage samt Lage des Assistenten an das eigene Modell (MAS). Kein Patient dabei. */
async function einrichtungKi(req: IncomingMessage, res: ServerResponse) {
  if (req.method !== 'POST' || !eigeneSeite(req)) return json(res, 403, { ok: false })
  const key = masSchluessel()
  if (!key) return json(res, 200, { ok: false, message: 'Die Hilfe ist hier nicht eingerichtet.' })
  let roh: { text?: unknown; lage?: unknown; verlauf?: unknown }
  try {
    roh = JSON.parse(await lesenBody(req, 60_000) || '{}')
  } catch {
    return json(res, 400, { ok: false })
  }
  const text = String(roh.text ?? '').trim().slice(0, 800)
  if (!text) return json(res, 400, { ok: false })
  const verlauf = (Array.isArray(roh.verlauf) ? roh.verlauf : []).slice(-8)
    .map((z) => ({ wer: (z as { wer?: unknown })?.wer === 'ki' ? 'ki' : 'ich', text: String((z as { text?: unknown })?.text ?? '').slice(0, 500) }))
  try {
    const r = await fetch(`${MAS}/einrichtung-ki`, {
      method: 'POST',
      headers: { 'X-PlanR-Key': key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, lage: roh.lage && typeof roh.lage === 'object' ? roh.lage : {}, verlauf }),
      signal: AbortSignal.timeout(60_000),
    })
    return json(res, 200, await r.json().catch(() => ({ ok: false })))
  } catch {
    return json(res, 200, { ok: false, message: 'Die Hilfe antwortet gerade nicht.' })
  }
}

/** KI-Zeile im offenen Plan: Satz samt Planstand an das eigene Modell (MAS). Der Stand trägt keinen Patienten. */
async function planKi(req: IncomingMessage, res: ServerResponse) {
  if (req.method !== 'POST' || !eigeneSeite(req)) return json(res, 403, { ok: false })
  const key = masSchluessel()
  if (!key) return json(res, 200, { ok: false, message: 'Die KI-Zeile ist hier nicht eingerichtet.' })
  let roh: { text?: unknown; blick?: unknown; verlauf?: unknown; nachlauf?: unknown }
  try {
    roh = JSON.parse(await lesenBody(req, 400_000) || '{}')
  } catch {
    return json(res, 400, { ok: false })
  }
  const text = String(roh.text ?? '').trim().slice(0, 1200)
  if (!text || !roh.blick || typeof roh.blick !== 'object') return json(res, 400, { ok: false })
  const verlauf = (Array.isArray(roh.verlauf) ? roh.verlauf : []).slice(-6)
    .map((z) => ({ wer: (z as { wer?: unknown })?.wer === 'clara' ? 'clara' : 'ich', text: String((z as { text?: unknown })?.text ?? '').slice(0, 400) }))
  // Zweite und dritte Runde eines Korrekturauftrags: was der Plan aus der Runde davor gemeldet hat.
  const nl = roh.nachlauf && typeof roh.nachlauf === 'object' ? (roh.nachlauf as { runde?: unknown; getan?: unknown; nicht?: unknown }) : null
  const saetze = (x: unknown) => (Array.isArray(x) ? x : []).slice(0, 60).map((t) => String(t ?? '').slice(0, 300))
  const nachlauf = nl ? { runde: Number(nl.runde) || 2, getan: saetze(nl.getan), nicht: saetze(nl.nicht) } : undefined
  try {
    const r = await fetch(`${MAS}/plan-ki`, {
      method: 'POST',
      headers: { 'X-PlanR-Key': key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, blick: roh.blick, verlauf, ...(nachlauf ? { nachlauf } : {}) }),
      signal: AbortSignal.timeout(60_000),
    })
    return json(res, 200, await r.json().catch(() => ({ ok: false })))
  } catch {
    return json(res, 200, { ok: false, message: 'Die KI-Zeile ist gerade nicht erreichbar. Der Plan ist unverändert.' })
  }
}

/** Prüfmodul der Planer: Ausschlüsse zwischen den Positionen (nur Ebene, Nummer, Zahn). */
async function planPruefen(req: IncomingMessage, res: ServerResponse) {
  if (req.method !== 'POST') return json(res, 405, { ok: false })
  const key = masSchluessel()
  if (!key) return json(res, 200, { ok: false, meldungen: [] })
  let roh: { positionen?: unknown }
  try {
    roh = JSON.parse(await lesenBody(req, 200_000) || '{}')
  } catch {
    return json(res, 400, { ok: false })
  }
  const positionen = (Array.isArray(roh.positionen) ? roh.positionen : []).slice(0, 400).map((x) => {
    const q = x as { ebene?: unknown; nr?: unknown; zahn?: unknown }
    return { ebene: String(q?.ebene ?? '').slice(0, 8), nr: String(q?.nr ?? '').slice(0, 24), zahn: String(q?.zahn ?? '').slice(0, 60) }
  })
  try {
    const r = await fetch(`${MAS}/plan-pruefen`, {
      method: 'POST',
      headers: { 'X-PlanR-Key': key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ positionen }),
      signal: AbortSignal.timeout(15_000),
    })
    return json(res, 200, await r.json().catch(() => ({ ok: false, meldungen: [] })))
  } catch {
    return json(res, 200, { ok: false, meldungen: [] })
  }
}

/** Einlese-Dienst (tools/einlesen, Docling + PaddleOCR). Adresse und Schlüssel aus der Umgebung, lokal aus data/planr-einlesen.env. */
function einlesenZugang(): { url: string; token: string } {
  const env: Record<string, string | undefined> = { ...process.env }
  if (!env.PLANR_EINLESEN_TOKEN) {
    try {
      for (const zeile of readFileSync(`${ORDNER}/planr-einlesen.env`, 'utf8').split('\n')) {
        const i = zeile.indexOf('=')
        if (i > 0 && !zeile.trim().startsWith('#')) env[zeile.slice(0, i).trim()] ??= zeile.slice(i + 1).trim()
      }
    } catch { /* keine Datei: Dienst nicht eingerichtet */ }
  }
  let url = env.PLANR_EINLESEN_URL?.trim() || 'http://pickadoc1.tail22c4dd.ts.net:8214'
  while (url.endsWith('/')) url = url.slice(0, -1)
  return { url, token: env.PLANR_EINLESEN_TOKEN?.trim() ?? '' }
}

const EINLESEN_ARTEN: Record<string, string> = {
  'application/pdf': 'pdf', 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp',
}
let einlesenLaeuft = 0

/**
 * Öffentliche Probe: PDF oder Foto an den Einlese-Dienst, ohne Speicherung.
 * Zurück gehen nur die gelesenen Textstücke mit ihrer Lage; der Schlüssel bleibt auf dem Server.
 */
async function probeEinlesen(req: IncomingMessage, res: ServerResponse) {
  if (req.method !== 'POST') return json(res, 405, { ok: false })
  const endung = EINLESEN_ARTEN[String(req.headers['content-type'] ?? '').split(';')[0].trim().toLowerCase()]
  if (!endung) return json(res, 415, { ok: false, message: 'Nur PDF, JPG, PNG oder WebP.' })
  const { url, token } = einlesenZugang()
  if (!token) return json(res, 503, { ok: false, message: 'Das Einlesen ist nicht eingerichtet.' })
  if (einlesenLaeuft >= 2) return json(res, 429, { ok: false, message: 'Gerade wird schon gelesen. Bitte gleich noch einmal.' })
  let roh: Buffer
  try { roh = await lesenBytes(req, 12_000_000) } catch { return json(res, 413, { ok: false, message: 'Die Datei ist zu groß.' }) }
  if (!roh.length) return json(res, 400, { ok: false, message: 'Die Datei ist leer.' })
  einlesenLaeuft++
  try {
    const form = new FormData()
    form.append('datei', new Blob([new Uint8Array(roh)]), `blatt.${endung}`)
    const r = await fetch(`${url}/einlesen?ergaenzung=immer`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: form,
      signal: AbortSignal.timeout(170_000),
    })
    const daten = await r.json().catch(() => null) as { ergaenzung?: { seiten?: unknown[]; fehler?: string } | null } | null
    const seiten = daten?.ergaenzung?.seiten
    if (!r.ok || !Array.isArray(seiten)) return json(res, 502, { ok: false, message: 'Das Einlesen hat nicht geantwortet.' })
    return json(res, 200, { ok: true, ergaenzung: { seiten } })
  } catch {
    return json(res, 502, { ok: false, message: 'Das Einlesen ist gerade nicht erreichbar.' })
  } finally {
    einlesenLaeuft--
  }
}

const probeBremse = new Bremse(30, 15 * 60_000)

function probeHinweis(karte: ProbeKarte) {
  const k = karte.kontakt
  const zeilen = [
    'Neuer Plan in der PlanR-Probe.',
    '',
    `Datei: ${karte.dateiname}`,
    k.name ? `Zahnarzt: ${k.name}` : '',
    k.praxis && k.praxis !== k.name ? `Praxis: ${k.praxis}` : '',
    k.telefon ? `Telefon: ${k.telefon}` : '',
    k.email ? `E-Mail: ${k.email}` : '',
    k.anschrift ? `Anschrift: ${k.anschrift}` : '',
    k.name || k.telefon || k.email ? '' : 'Im HKP war kein Praxisstempel lesbar.',
    '',
    'Alle Pläne: https://planr.pickadoc.de/#probe-eingang',
  ]
  return mailSenden(ORDNER, { an: 'dr.petsas@pickadoc.de', betreff: 'Neuer HKP in der PlanR-Probe', text: zeilen.filter((z) => z !== '').join('\n') })
}

async function probeAblegen(req: IncomingMessage, res: ServerResponse) {
  if (req.method !== 'POST') return json(res, 405, { ok: false })
  const wer = ip(req)
  if (probeBremse.gesperrt(wer)) return json(res, 429, { ok: false, message: 'Gerade kommen zu viele Pläne an. Bitte gleich noch einmal.' })
  const art = String(req.headers['content-type'] ?? '').split(';')[0].trim().toLowerCase()
  if (!artErlaubt(art)) return json(res, 415, { ok: false, message: 'Nur PDF, JPG, PNG, WebP oder Text.' })
  let name = 'plan'
  try { name = dateinameSicher(decodeURIComponent(String(req.headers['x-datei-name'] ?? ''))) } catch { name = 'plan' }
  let bytes: Buffer
  try { bytes = await lesenBytes(req, 12_000_000) } catch { return json(res, 413, { ok: false, message: 'Die Datei ist zu groß.' }) }
  if (!bytes.length) return json(res, 400, { ok: false, message: 'Die Datei ist leer.' })
  probeBremse.fehler(wer)
  const text = art === 'text/plain' ? bytes.toString('utf8').slice(0, 40_000) : ''
  const karte = await eingangAnlegen(ORDNER, { name, art, bytes, text })
  // Angemeldete Praxis: Der Plan liegt gleich als Import in ihrem PlanR.
  const w = await werIst(req).catch(() => null)
  const zugeordnet = !!w && w.konto.email !== BETREIBER && await eingangZuordnen(ORDNER, [karte.id], w.mandant, w.konto.email) > 0
  return json(res, 200, { ok: true, id: karte.id, zugeordnet })
}

const zugangBremse = new Bremse(4, 60 * 60_000)

/**
 * Zugang aus der Probe: E-Mail-Adresse genügt. PlanR legt Praxis und Konto als Testabo an, erzeugt das Passwort,
 * meldet den Browser an und hängt die eben abgelegten Pläne als Importe an die Praxis.
 * Das Passwort geht einmal an den Browser und an die Kontoanlage, gespeichert wird es nicht.
 */
async function probeZugang(req: IncomingMessage, res: ServerResponse) {
  res.setHeader('Cache-Control', 'no-store')
  if (req.method !== 'POST' || !eigeneSeite(req)) return json(res, 405, { ok: false })
  if (zugangBremse.gesperrt(ip(req))) return json(res, 429, { ok: false, meldung: 'Zu viele Zugänge von diesem Anschluss. Bitte rufen Sie uns an: 0211 3029 3035.' })
  const roh = JSON.parse(await lesenBody(req, 4000)) as { email?: unknown; passwort?: unknown; ids?: unknown; zustimmung?: unknown; firma2?: unknown; fall?: unknown }
  if (String(roh.firma2 ?? '')) return json(res, 200, { ok: true })
  if (roh.zustimmung !== true) return json(res, 400, { ok: false, meldung: 'Bitte AGB, Datenschutzhinweisen und Auftragsverarbeitung zustimmen.' })
  // Über den Link des Betreibers: die Pläne des Falls, auch wenn der Upload länger her ist.
  const fall = roh.fall ? await fallFinden(ORDNER, String(roh.fall)) : null
  const ids = fall ? fall.ids : (Array.isArray(roh.ids) ? roh.ids : []).map((x) => String(x)).filter(idGueltig).slice(0, 30)
  const karten = (await eingangListe(ORDNER)).filter((k) => ids.includes(k.id) && !k.mandant)
  if (!karten.length) return json(res, 400, { ok: false, meldung: 'Bitte zuerst einen Plan ablegen.' })
  const email = String(roh.email ?? '').trim().toLowerCase().slice(0, 200)
  const stempel = karten.find((k) => k.kontakt?.name || k.kontakt?.praxis)?.kontakt ?? karten[0].kontakt
  const b0 = probeBuchung(email, zugangNamen(stempel ?? {}, email), stempel ?? {})
  if (!b0) return json(res, 400, { ok: false, meldung: 'Bitte eine gültige E-Mail-Adresse angeben.' })
  const passwort = String(roh.passwort ?? '')
  if (passwort.length < 8 || passwort.length > 200) return json(res, 400, { ok: false, meldung: 'Bitte ein Passwort mit mindestens 8 Zeichen wählen.' })
  zugangBremse.fehler(ip(req))
  const konto = await kontoAnlegen(b0, passwort)
  if (konto.status === 'vorhanden') {
    // Die Adresse hat schon einen Zugang: Mit dem richtigen Passwort ist das die Anmeldung, die Pläne kommen dazu.
    const a = await einloggen(email, passwort).catch(() => null)
    if (!a?.ok) return json(res, 409, { ok: false, vorhanden: true, meldung: 'Für diese Adresse gibt es schon einen Zugang. Bitte das Passwort dieses Zugangs eingeben.' })
    if (await planrKontoWeg(a.wert.konto)) return json(res, 403, { ok: false, meldung: KONTO_GELOESCHT })
    const gestartet = await sitzungStarten(req, res, a.wert.konto, a.wert.erneuern)
    const uebernommen = await eingangZuordnen(ORDNER, ids, mandantVon(gestartet.z, a.wert.konto), email, Date.now(), !!fall)
    return json(res, 200, { ok: true, email, angemeldet: true, uebernommen, vorhanden: true })
  }
  if (konto.status !== 'angelegt' || !konto.clientId) {
    return json(res, 502, { ok: false, meldung: 'Der Zugang ließ sich gerade nicht anlegen. Bitte gleich noch einmal, oder rufen Sie uns an: 0211 3029 3035.' })
  }
  const b: Buchung = { ...b0, konto }
  await exklusiv(async () => {
    const alle = await jsonLesen<Buchung[]>(BUCHUNGEN, [])
    const { liste } = testaboAbschliessen(Array.isArray(alle) ? alle : [])
    await jsonSchreiben(BUCHUNGEN, [...liste, b])
  })
  const mandant = mandantVon(await zugaengeLesen(), { clientId: konto.clientId })
  const uebernommen = await eingangZuordnen(ORDNER, ids, mandant, email, Date.now(), !!fall)
  let angemeldet = false
  await geloeschteSchreiben(geloeschtFreigeben(await geloeschteLesen(), { email, clientIds: konto.clientId ? [konto.clientId] : [] }))
  const a = await einloggen(email, passwort).catch(() => null)
  if (a?.ok && a.wert.konto.clientId === konto.clientId) {
    await sitzungStarten(req, res, a.wert.konto, a.wert.erneuern)
    angemeldet = true
  }
  const info = infoMail(b, '')
  const text = [
    'Guten Tag,', '',
    `Ihr PlanR-Zugang ist angelegt. Anmeldung: https://planr.pickadoc.de mit ${email}.`,
    'Das Passwort haben Sie selbst gewählt. Ist es nicht mehr zur Hand: auf der Anmeldeseite „Passwort vergessen“.', '',
    'Ihr hochgeladener Plan liegt in PlanR unter „Importe“. Dort öffnen Sie ihn im Planer und laden weitere Pläne hoch.',
    'Einrichtung, Zuordnung, KI-Training und Patientensuche gehören zum Abo. In der Probe gibt es keine Lastschrift.', '',
    'Fragen? Antworten Sie einfach auf diese E-Mail oder rufen Sie uns an: 0211 3029 3035.', '',
    'Ihr PlanR-Team der Pickadoc GmbH',
  ].join('\n')
  void Promise.all([
    mailSenden(ORDNER, { an: infoAdresse(), betreff: `PlanR-Zugang aus der Probe: ${b.praxis.name} (${b.id})`, text: info.text, antwortAn: email }),
    mailSenden(ORDNER, { an: email, betreff: 'Ihr PlanR-Zugang', text, antwortAn: infoAdresse() }),
  ]).catch(() => undefined)
  return json(res, 200, { ok: true, email, angemeldet, uebernommen })
}

const importKurz = (k: ProbeKarte) => ({ id: k.id, zeit: k.zeit, dateiname: k.dateiname, stand: k.stand ?? null })

/** GET /api/importe: Pläne, die diese Praxis über die Probe oder „Plan importieren“ abgelegt hat · GET /api/importe/<id>: das Original */
async function importeEndpunkt(req: IncomingMessage, res: ServerResponse, url: string, w: Wer) {
  res.setHeader('Cache-Control', 'no-store')
  if (url === '/api/importe/fall') {
    if (req.method !== 'POST' || !eigeneSeite(req)) return json(res, 405, { ok: false })
    const roh = JSON.parse(await lesenBody(req, 4000) || '{}') as { ids?: unknown }
    const eigene = (await eingangFuerMandant(ORDNER, w.mandant)).map((k) => k.id)
    const gewollt = (Array.isArray(roh.ids) ? roh.ids : []).map((x) => String(x))
    const fall = await fallAnlegen(ORDNER, gewollt.length ? eigene.filter((id) => gewollt.includes(id)) : eigene, w.konto.name || w.konto.email)
    if (!fall) return json(res, 404, { ok: false, meldung: 'Zu diesen Plänen liegt keine Datei.' })
    return json(res, 200, { ok: true, token: fall.token })
  }
  if (url === '/api/importe/stand') {
    if (req.method !== 'POST' || !eigeneSeite(req)) return json(res, 405, { ok: false })
    const roh = JSON.parse(await lesenBody(req, 8000) || '{}') as { modul?: unknown; nummer?: unknown; regler?: unknown; nachher?: unknown }
    const modul = String(roh.modul ?? '')
    const nummer = String(roh.nummer ?? '')
    if (!MODUL_RE.test(modul) || !nummer || nummer.length > 40) return json(res, 400, { ok: false })
    const karten = await eingangFuerMandant(ORDNER, w.mandant)
    const art = modul === 'privat-impl' ? 'privat-impl' : modul === 'privat-kv' ? 'privat-ze' : modul === 'hkp' ? 'hkp' : ''
    const gleiche = karten.filter((k) => k.stand?.planart === art)
    const ziel = gleiche.find((k) => k.stand?.nummer === nummer) ?? (gleiche.length === 1 ? gleiche[0] : null)
    if (!ziel?.stand) return json(res, 200, { ok: true })
    const regler = (roh.regler && typeof roh.regler === 'object' ? roh.regler : {}) as Record<string, unknown>
    const nachher = (roh.nachher && typeof roh.nachher === 'object' ? roh.nachher : {}) as Record<string, unknown>
    const stand = standPruefen({
      ...ziel.stand,
      nummer,
      regler: { ...ziel.stand.regler, ...regler },
      nachher: { ...ziel.stand.nachher, ...nachher },
    })
    if (!stand) return json(res, 400, { ok: false })
    await eingangStand(ORDNER, ziel.id, stand)
    return json(res, 200, { ok: true })
  }
  if (req.method !== 'GET') return json(res, 405, { ok: false })
  if (url === '/api/importe') {
    const karten = await importeMitPlan(await eingangFuerMandant(ORDNER, w.mandant))
    const namen = new Map(karten.map((k) => [k.id, k.dateiname]))
    const faelle = (await faelleAus(ORDNER, karten.map((k) => k.id))).map((f) => ({ token: f.token, zeit: f.zeit, dateien: f.ids.map((id) => namen.get(id) ?? '') }))
    return json(res, 200, { ok: true, importe: karten.map(importKurz), faelle })
  }
  const fund = await eingangDatei(ORDNER, url.slice('/api/importe/'.length))
  if (!fund || fund.karte.mandant !== w.mandant) return json(res, 404, { ok: false, meldung: 'Der Plan liegt hier nicht.' })
  dateiAusliefern(res, fund)
}

/** POST /api/probe/eingang/fall {ids}: Der Betreiber holt den Link, unter dem der Zahnarzt Dateien und Ergebnis sieht. */
async function probeFallLink(req: IncomingMessage, res: ServerResponse) {
  res.setHeader('Cache-Control', 'no-store')
  if (req.method !== 'POST') return json(res, 405, { ok: false })
  const wer = await betreiberDerProbe(req)
  if (!('konto' in wer)) return json(res, wer.status, { ok: false })
  const roh = JSON.parse(await lesenBody(req, 4000)) as { ids?: unknown; name?: unknown }
  const ids = (Array.isArray(roh.ids) ? roh.ids : []).map((x) => String(x))
  const fall = await fallAnlegen(ORDNER, ids, String(roh.name ?? ''))
  if (!fall) return json(res, 404, { ok: false, meldung: 'Zu diesen Plänen liegt keine Datei.' })
  return json(res, 200, { ok: true, token: fall.token })
}

const fallBremse = new Bremse(120, 15 * 60_000)

/**
 * GET  /api/probe/fall/<token>        Dateien des Falls und das gelesene Ergebnis
 * POST /api/probe/fall/<token>        gelesenes Ergebnis ablegen: der Betreiber immer, sonst nur das erste
 * GET  /api/probe/fall/<token>/<id>   eine Datei des Falls
 * Der Link ist der Schlüssel. Wer ihn nicht hat, kommt an nichts.
 */
async function probeFall(req: IncomingMessage, res: ServerResponse, rest: string) {
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('Referrer-Policy', 'no-referrer')
  const [token, id = ''] = rest.split('/')
  const wer = ip(req)
  if (fallBremse.gesperrt(wer)) return json(res, 429, { ok: false })
  const fall = await fallFinden(ORDNER, token)
  if (!fall) {
    fallBremse.fehler(wer)
    return json(res, 404, { ok: false, meldung: 'Dieser Link gilt nicht mehr.' })
  }
  if (id) {
    if (req.method !== 'GET') return json(res, 405, { ok: false })
    const fund = fall.ids.includes(id) ? await eingangDatei(ORDNER, id) : null
    if (!fund) return json(res, 404, { ok: false, meldung: 'Die Datei liegt hier nicht.' })
    return dateiAusliefern(res, fund)
  }
  const betreiber = 'konto' in await betreiberDerProbe(req)
  if (req.method === 'POST') {
    const stand = String((JSON.parse(await lesenBody(req, 700_000)) as { stand?: unknown }).stand ?? '')
    let gut = false
    try { gut = !!stand && Array.isArray((JSON.parse(stand) as { teile?: unknown }).teile) } catch { gut = false }
    if (!gut) return json(res, 400, { ok: false })
    // Wer den Link hat, stellt die Regler und speichert: Betreiber wie Zahnarzt. Der letzte Stand gilt.
    return json(res, 200, { ok: await fallTeile(ORDNER, token, stand, false) })
  }
  if (req.method !== 'GET') return json(res, 405, { ok: false })
  const karten = (await eingangListe(ORDNER)).filter((k) => fall.ids.includes(k.id))
  // Der Zahnarzt öffnet seine eigenen Importe: Er hat den Zugang schon.
  const w = betreiber ? null : await werIst(req)
  const eigen = !!w && karten.length > 0 && karten.every((k) => k.mandant === w.mandant)
  return json(res, 200, {
    ok: true, name: fall.name, betreiber, eigen,
    dateien: karten.map((k) => ({ id: k.id, name: k.dateiname, art: k.art, zeit: k.zeit })),
    stand: fall.teile ?? null,
  })
}

function dateiAusliefern(res: ServerResponse, fund: { karte: ProbeKarte; bytes: Buffer }) {
  const art = fund.karte.art || 'application/octet-stream'
  const ansehen = art === 'application/pdf' || art === 'text/plain' || art.startsWith('image/')
  res.statusCode = 200
  res.setHeader('Content-Type', art)
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('Content-Disposition', `${ansehen ? 'inline' : 'attachment'}; filename="${fund.karte.dateiname.replace(/"/g, '')}"; filename*=UTF-8''${encodeURIComponent(fund.karte.dateiname)}`)
  res.end(fund.bytes)
}

async function probeNachtragen(req: IncomingMessage, res: ServerResponse, id: string) {
  if (req.method !== 'POST') return json(res, 405, { ok: false })
  const roh = JSON.parse(await lesenBody(req, 80_000)) as { text?: unknown; ergebnis?: unknown }
  const text = String(roh.text ?? '').slice(0, 40_000)
  const stand = standPruefen(roh.ergebnis)
  if (!text && !stand) return json(res, 400, { ok: false })
  let email = ''
  if (text) {
    const karte = await eingangText(ORDNER, id, text)
  if (!karte) return json(res, 404, { ok: false })
    // Adresse aus dem Praxisstempel: füllt auf der Probe-Seite das Feld für den Zugang vor.
    email = karte.kontakt?.email ?? ''
  const meldung = await eingangEinmalMelden(ORDNER, id)
  if (meldung) await probeHinweis({ ...meldung, kontakt: karte.kontakt }).catch(() => undefined)
  }
  if (stand) {
    const karte = await eingangStand(ORDNER, id, stand)
    if (!karte) return json(res, 404, { ok: false })
  }
  return json(res, 200, { ok: true, email })
}

function betreiberHash(): string {
  const env = process.env.PLANR_BETREIBER_HASH?.trim()
  if (env) return env
  try {
    for (const zeile of readFileSync(`${ORDNER}/.env.betreiber`, 'utf8').split('\n')) {
      const i = zeile.indexOf('=')
      if (i > 0 && zeile.slice(0, i).trim() === 'PLANR_BETREIBER_HASH') return zeile.slice(i + 1).trim()
    }
  } catch { /* ohne Datei bleibt der Eingang zu */ }
  return ''
}

const betreiberKonto = (): Konto => ({ uid: 'betreiber', email: BETREIBER, name: 'Superuser', clientId: 'betreiber', role: 'superuser', admin: true })

/** Sitzung ohne Pickadoc-Konto. Gilt für den Eingang und für die Anmeldung auf der Hauptseite. */
async function betreiberSitzung(req: IncomingMessage, res: ServerResponse, konto: Konto) {
  const token = neuesToken()
  const jetzt = Date.now()
  await sitzungExklusiv((liste) => sitzungenSpeichern([...liste, {
    hash: sitzungHash(token), konto, erneuern: '', seit: new Date(jetzt).toISOString(), geprueft: jetzt, zuletzt: jetzt,
  }]))
  res.setHeader('Set-Cookie', `${SITZUNG_COOKIE}=${token}; Path=/; Max-Age=${8 * 3600}; HttpOnly; SameSite=Lax${sicher(req)}`)
}

/** Nur superuser@pickadoc.de. Praxis-Konten bekommen hier keine Sitzung. */
async function probeAnmeldung(req: IncomingMessage, res: ServerResponse) {
  res.setHeader('Cache-Control', 'no-store')
  if (req.method === 'DELETE') {
    const token = cookieWert(req.headers.cookie, SITZUNG_COOKIE)
    if (token) await sitzungExklusiv((liste) => sitzungenSpeichern(liste.filter((x) => x.hash !== sitzungHash(token))))
    res.setHeader('Set-Cookie', sitzungWeg(req))
    return json(res, 200, { ok: true })
  }
  if (req.method !== 'POST') return json(res, 405, { ok: false })
  const b = JSON.parse(await lesenBody(req, 800)) as { email?: unknown; passwort?: unknown }
  const email = String(b.email ?? '').trim().toLowerCase()
  const passwort = String(b.passwort ?? '')
  const hash = betreiberHash()
  if (email !== BETREIBER || !hash || !passwortPasst(passwort, hash)) {
    return json(res, 401, { ok: false, meldung: 'Anmeldung hat nicht geklappt.' })
  }
  await betreiberSitzung(req, res, betreiberKonto())
  return json(res, 200, { ok: true })
}

/** Betreiber öffnet ein Kundenkonto, das sich schon einmal angemeldet hat. Die eigene Sitzung bleibt. */
async function probeSudo(req: IncomingMessage, res: ServerResponse) {
  res.setHeader('Cache-Control', 'no-store')
  if (req.method === 'DELETE') {
    res.setHeader('Set-Cookie', `${SUDO_COOKIE}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax${sicher(req)}`)
    return json(res, 200, { ok: true })
  }
  if (req.method !== 'POST') return json(res, 405, { ok: false })
  const wer = await betreiberDerProbe(req)
  if (!('konto' in wer)) return json(res, wer.status, { ok: false, meldung: 'Nur der Betreiber kann ein Kundenkonto öffnen.' })
  const email = String((JSON.parse(await lesenBody(req, 500)) as { email?: unknown }).email ?? '').trim().toLowerCase().slice(0, 200)
  if (!email.includes('@')) return json(res, 400, { ok: false, meldung: 'Bitte die E-Mail-Adresse des Kundenkontos.' })
  // Auch ohne ersten Login der Praxis: die Buchung kennt die Pickadoc-Praxis, das reicht für den Zugang.
  let [z, buchungen] = await Promise.all([zugaengeLesen(), exklusiv(() => buchungenStand())])
  let konto = sudoKonto(buchungen, z, email)
  // Die Buchung kennt die Praxis nicht: einmal nur nachlesen, ob das Konto doch existiert. Nichts anlegen, nichts ändern.
  if (!konto) {
    const fund = await praxisFinden(email)
    if (fund) {
      buchungen = await exklusiv(async () => {
        const alle = await buchungenStand()
        const neu = kontoMerken(alle, email, fund)
        if (neu) await jsonSchreiben(BUCHUNGEN, neu)
        return neu ?? alle
      })
      konto = sudoKonto(buchungen, z, email)
    }
  }
  if (!konto) return json(res, 404, { ok: false, meldung: 'Zu dieser Adresse kennt PlanR keine Pickadoc-Praxis: Das Konto wurde nicht über PlanR angelegt und hat sich noch nie angemeldet.' })
  // Die Praxis hat das Programm schon bei der Buchung genannt. Ohne diesen Eintrag fragt der Assistent beim Betreten noch einmal.
  await exklusiv(async () => {
    const alle = await jsonLesen<Record<string, unknown>>(EINSTELLUNGEN, {})
    const vormerk = pvsVormerken(buchungen, z, email, einstellungenPruefen(alle[mandantVon(z, konto)] ?? {}).pvs)
    if (!vormerk) return
    await jsonSchreiben(EINSTELLUNGEN, { ...alle, [vormerk.mandant]: { ...einstellungenPruefen({ pvs: vormerk.pvs, bridge: true }), geaendert: new Date().toISOString() } })
  }).catch(() => undefined)
  const token = neuesToken()
  const jetzt = Date.now()
  await sitzungExklusiv((liste) => sitzungenSpeichern([...liste, {
    hash: sitzungHash(token), konto, erneuern: '', seit: new Date(jetzt).toISOString(), geprueft: jetzt, zuletzt: jetzt, sudo: wer.konto.email,
  }]))
  res.setHeader('Set-Cookie', `${SUDO_COOKIE}=${token}; Path=/; Max-Age=${8 * 3600}; HttpOnly; SameSite=Lax${sicher(req)}`)
  return json(res, 200, { ok: true })
}

const kontoAdresse = async (req: IncomingMessage) =>
  JSON.parse(await lesenBody(req, 500) || '{}') as { email?: unknown; gesperrt?: unknown }

/**
 * Superuser sperrt ein PlanR-Konto oder gibt es wieder frei: POST {email, gesperrt}.
 * Nur PlanR: Die Praxis kommt hier nicht mehr hinein, ihr Pickadoc-Konto und ihre Daten bleiben unberührt.
 */
async function kontoSperren(req: IncomingMessage, res: ServerResponse) {
  res.setHeader('Cache-Control', 'no-store')
  if (req.method !== 'POST' || !eigeneSeite(req)) return json(res, 405, { ok: false })
  const wer = await betreiberDerProbe(req)
  if (!('konto' in wer)) return json(res, wer.status, { ok: false, meldung: 'Nur der Betreiber kann ein Konto sperren.' })
  const roh = await kontoAdresse(req)
  const email = String(roh.email ?? '').trim().toLowerCase().slice(0, 200)
  if (!email.includes('@')) return json(res, 400, { ok: false, meldung: 'Bitte die E-Mail-Adresse des Kundenkontos.' })
  if (email === BETREIBER) return json(res, 400, { ok: false, meldung: 'Das Superuser-Konto lässt sich nicht sperren.' })
  const [z, buchungen] = await Promise.all([zugaengeLesen(), exklusiv(() => buchungenStand())])
  const umfang = kontoUmfang(buchungen, z, email)
  if (!umfang.buchungen.length && !umfang.uids.length) return json(res, 404, { ok: false, meldung: 'Zu dieser Adresse gibt es in PlanR kein Konto.' })
  const gesperrt = roh.gesperrt !== false
  await exklusiv(async () => {
    const liste = await sperrenLesen()
    sperren = gesperrt ? sperreSetzen(liste, umfang, wer.konto.email) : sperreLoesen(liste, umfang)
    await jsonSchreiben(GESPERRT, sperren)
  })
  // Die Praxis fliegt sofort raus; eine Sitzung des Superusers in diesem Konto bleibt.
  if (gesperrt) {
    await sitzungExklusiv((liste) => sitzungenSpeichern(liste.filter((s) => s.sudo || !istGesperrt(sperren ?? [], s.konto))))
  }
  return json(res, 200, { ok: true, gesperrt })
}

/**
 * Superuser löscht ein PlanR-Konto: POST {email}.
 * Buchung, Zugang, Sitzungen, Bridge-Schlüssel, Einstellungen und die Ablage der Praxis verschwinden aus PlanR.
 * Dieselben Zugangsdaten öffnen PlanR nicht wieder, bis eine neue Buchung die Adresse freigibt.
 * Das Pickadoc-Konto wird nicht angefasst.
 * Die Ablage wandert nach data/geloeschte-konten/ (Rechnungen müssen aufbewahrt werden); PlanR liest dort nichts mehr.
 */
async function kontoLoeschen(req: IncomingMessage, res: ServerResponse) {
  res.setHeader('Cache-Control', 'no-store')
  if (req.method !== 'POST' || !eigeneSeite(req)) return json(res, 405, { ok: false })
  const wer = await betreiberDerProbe(req)
  if (!('konto' in wer)) return json(res, wer.status, { ok: false, meldung: 'Nur der Betreiber kann ein Konto löschen.' })
  const email = String((await kontoAdresse(req)).email ?? '').trim().toLowerCase().slice(0, 200)
  const ergebnis = await exklusiv(async () => {
    const buchungen = await buchungenStand()
    const plan = await sitzungExklusiv(async (liste) => {
      const p = loeschPlan(buchungen, await zugaengeLesen(), email)
      if ('fehler' in p) return p
      await jsonSchreiben(ZUGAENGE, p.zugaenge)
      const praxen = new Set(p.umfang.clientIds), uids = new Set(p.umfang.uids)
      await sitzungenSpeichern(liste.filter((s) => !praxen.has(s.konto.clientId) && !uids.has(s.konto.uid) && s.konto.email.toLowerCase() !== email))
      return p
    })
    if ('fehler' in plan) return plan
    await jsonSchreiben(BUCHUNGEN, plan.buchungen)
    const ziel = `${ORDNER}/geloeschte-konten/${new Date().toISOString().replace(/[:.]/g, '-')}-${plan.umfang.clientIds[0] ?? 'ohne-praxis'}`
    await mkdir(ziel, { recursive: true })
    await jsonSchreiben(`${ziel}/konto.json`, { geloescht: new Date().toISOString(), von: wer.konto.email, email, clientIds: plan.umfang.clientIds, buchungen: plan.entfernt })
    const weg = async (von: string, nach: string) => {
      if (!existsSync(von)) return
      await mkdir(dirname(`${ziel}/${nach}`), { recursive: true })
      await rename(von, `${ziel}/${nach}`).catch(() => rm(von, { recursive: true, force: true }).catch(() => undefined))
    }
    const einst = await jsonLesen<Record<string, unknown>>(EINSTELLUNGEN, {})
    const agenten = await agentenLesen()
    for (const m of plan.mandanten) {
      if (!MANDANT_RE.test(m)) continue
      await weg(`${ORDNER}/mandanten/${m}`, `mandanten/${m}`)
      await weg(`${ORDNER}/pvs-ablage/${m}`, `pvs-ablage/${m}`)
      await weg(fallDatei(m), `fallkatalog/${m}.json`)
      for (const datei of await readdir(`${ORDNER}/praxiskatalog`).catch(() => [] as string[])) {
        if (datei.startsWith(`${m}.`)) await weg(`${ORDNER}/praxiskatalog/${datei}`, `praxiskatalog/${datei}`)
      }
      delete einst[m]
      // Bridge-Schlüssel der Praxis und ihrer Einzelplätze: eine noch laufende Bridge wird nicht mehr angenommen.
      for (const [ort, a] of Object.entries(agenten)) if (ort === m || a.lokalVon === m) { delete agenten[ort]; delete einst[ort] }
    }
    if (plan.mandanten.length) {
      await jsonSchreiben(EINSTELLUNGEN, einst)
      await jsonSchreiben(AGENTEN, agenten)
    }
    for (const uid of plan.umfang.uids) {
      const foto = profilPfad(uid)
      if (foto) await rm(foto, { force: true }).catch(() => undefined)
    }
    sperren = sperreLoesen(await sperrenLesen(), plan.umfang)
    await jsonSchreiben(GESPERRT, sperren)
    await geloeschteSchreiben(geloeschtMerken(await geloeschteLesen(), plan.umfang, wer.konto.email))
    for (const id of plan.umfang.clientIds) berechtigungen.delete(id)
    return plan
  })
  if ('fehler' in ergebnis) return json(res, 400, { ok: false, meldung: ergebnis.fehler })
  // Uploads aus der Probe gehören zum Konto: Sonst stünde die Praxis gleich wieder als Interessent in der Liste.
  const ablagen = new Set(ergebnis.mandanten)
  await eingangEntfernen(ORDNER, (k) => (k.login ?? '').trim().toLowerCase() === email || (!!k.mandant && ablagen.has(k.mandant)))
  console.log('[planr] Konto gelöscht:', email, 'Praxen', ergebnis.umfang.clientIds.join(',') || '-', 'durch', wer.konto.email)
  return json(res, 200, { ok: true })
}

/** Superuser entfernt einen Probe-Interessenten: Uploads und die Probe-Buchung. Ein Kundenkonto bleibt. Das Pickadoc-Konto bleibt. */
async function probeInteressentLoeschen(req: IncomingMessage, res: ServerResponse) {
  res.setHeader('Cache-Control', 'no-store')
  if (req.method !== 'POST' || !eigeneSeite(req)) return json(res, 405, { ok: false })
  const wer = await betreiberDerProbe(req)
  if (!('konto' in wer)) return json(res, wer.status, { ok: false, meldung: 'Nur der Betreiber kann einen Probe-Interessenten löschen.' })
  const id = String((JSON.parse(await lesenBody(req, 500) || '{}') as { id?: unknown }).id ?? '').trim().slice(0, 80)
  if (!id) return json(res, 400, { ok: false, meldung: 'Der Interessent fehlt.' })
  const karten = await eingangListe(ORDNER)
  const kurz: ProbeKurz[] = karten.map((k) => ({ id: k.id, zeit: k.zeit, dateiname: k.dateiname, kontakt: k.kontakt, stand: k.stand, login: k.login }))
  const [buchungen, z] = await Promise.all([buchungenStand(), zugaengeLesen()])
  const ziel = probeLoeschen(buchungen, kurz, id)
  if (!ziel) return json(res, 404, { ok: false, meldung: 'Diesen Probe-Interessenten gibt es nicht mehr.' })
  if (ziel.buchungIds.length && ziel.email.includes('@')) {
    const versuch = loeschPlan(buchungen, z, ziel.email)
    if (!('fehler' in versuch) && versuch.entfernt.every((b) => b.quelle === 'probe' && b.testabo?.status !== 'abo')) {
      const weg = await exklusiv(async () => {
        const aktuell = await buchungenStand()
        const plan = await sitzungExklusiv(async (liste) => {
          const p = loeschPlan(aktuell, await zugaengeLesen(), ziel.email)
          if ('fehler' in p) return p
          if (p.entfernt.some((b) => b.quelle !== 'probe' || b.testabo?.status === 'abo')) return { fehler: 'Daraus ist schon ein Kundenkonto geworden.' }
          await jsonSchreiben(ZUGAENGE, p.zugaenge)
          const praxen = new Set(p.umfang.clientIds), uids = new Set(p.umfang.uids)
          await sitzungenSpeichern(liste.filter((s) => !praxen.has(s.konto.clientId) && !uids.has(s.konto.uid) && s.konto.email.toLowerCase() !== ziel.email))
          return p
        })
        if ('fehler' in plan) return plan
        await jsonSchreiben(BUCHUNGEN, plan.buchungen)
        return plan
      })
      if ('fehler' in weg) return json(res, 400, { ok: false, meldung: weg.fehler })
    } else if ('fehler' in versuch) {
      await exklusiv(async () => {
        const alle = await buchungenStand()
        await jsonSchreiben(BUCHUNGEN, alle.filter((b) => !ziel.buchungIds.includes(b.id)))
      })
    } else {
      return json(res, 400, { ok: false, meldung: 'Daraus ist schon ein Kundenkonto geworden.' })
    }
  }
  const planIds = new Set(ziel.planIds)
  await eingangEntfernen(ORDNER, (k) => planIds.has(k.id))
  if (ziel.email.includes('@')) {
    const clientIds = buchungen.filter((b) => ziel.buchungIds.includes(b.id)).map((b) => b.konto?.clientId ?? '').filter(Boolean)
    await geloeschteSchreiben(geloeschtMerken(await geloeschteLesen(), { email: ziel.email, clientIds }, wer.konto.email))
  }
  console.log('[planr] Probe-Interessent gelöscht:', id, ziel.email || '-', 'durch', wer.konto.email)
  return json(res, 200, { ok: true })
}

/** Sitzung des Betreibers, auch wenn die Praxis selbst kein PlanR gebucht hat. Kunden kommen hier nicht durch. */
async function betreiberDerProbe(req: IncomingMessage): Promise<{ konto: Konto } | { status: 401 | 403 }> {
  const token = cookieWert(req.headers.cookie, SITZUNG_COOKIE)
  const w = await werIst(req)
  if (w) return darfEingangSehen(w.konto.email, w.konto.role) ? { konto: w.konto } : { status: 403 }
  if (!token) return { status: 401 }
  const s = await sitzungExklusiv(async (liste) => sitzungFinden(liste, token))
  if (!s) return { status: 401 }
  return darfEingangSehen(s.konto.email, s.konto.role) ? { konto: s.konto } : { status: 403 }
}

/** Superuser legt für einen Probe-Interessenten den Demo-Account an und kann sich danach als diese Praxis anmelden. */
async function probeLoginAnlegen(req: IncomingMessage, res: ServerResponse) {
  res.setHeader('Cache-Control', 'no-store')
  if (req.method !== 'POST' || !eigeneSeite(req)) return json(res, 405, { ok: false })
  const wer = await betreiberDerProbe(req)
  if (!('konto' in wer)) return json(res, wer.status, { ok: false })
  const roh = JSON.parse(await lesenBody(req, 4000) || '{}') as { name?: unknown; ids?: unknown }
  const name = String(roh.name ?? '').replace(/\s+/g, ' ').trim().slice(0, 160)
  const ids = (Array.isArray(roh.ids) ? roh.ids : []).map((x) => String(x)).filter(idGueltig).slice(0, 30)
  if (!name) return json(res, 400, { ok: false, meldung: 'Der Name des Interessenten fehlt.' })
  const email = probeEmail(name)
  const werNamen = zugangNamen({ name, praxis: '', telefon: '', email: '', anschrift: '' }, email)
  const b0 = probeBuchung(email, werNamen, {})
  if (!b0) return json(res, 400, { ok: false, meldung: 'Aus dem Namen wird keine E-Mail-Adresse.' })
  const reg = await fetch(`${MAS}/registrieren`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-PlanR-Key': masSchluessel() },
    body: JSON.stringify({
      email, passwort: PROBE_PASSWORT, titel: werNamen.titel, vorname: werNamen.vorname, nachname: werNamen.nachname,
      praxis: { name: b0.praxis.name, strasse: b0.praxis.strasse, plz: b0.praxis.plz, ort: b0.praxis.ort },
      paket: b0.paket, sprachsteuerung: true, doku: false, buchung: b0.id, mandatsreferenz: '',
      testaboBis: b0.testabo?.bis ?? '',
    }),
    signal: AbortSignal.timeout(20_000),
  }).then(async (r) => ({ ok: r.ok, status: r.status, daten: await r.json().catch(() => ({})) as { ok?: boolean; clientId?: string; uid?: string; error?: string } })).catch(() => null)
  let konto: Konto | null = null
  if (reg?.ok && reg.daten.ok && reg.daten.clientId && reg.daten.uid) {
    konto = { uid: reg.daten.uid, email, name: `${werNamen.vorname} ${werNamen.nachname}`.trim(), clientId: reg.daten.clientId, role: 'admin', admin: true }
  } else if (reg?.status === 409) {
    const a = await einloggen(email, PROBE_PASSWORT).catch(() => null)
    if (!a?.ok) return json(res, 409, { ok: false, meldung: `Für ${email} gibt es schon ein Konto mit einem anderen Passwort.` })
    konto = a.wert.konto
  } else {
    return json(res, 502, { ok: false, meldung: 'Der Demo-Account ließ sich gerade nicht anlegen. Bitte gleich noch einmal.' })
  }
  const mandant = mandantVon(await zugaengeLesen(), konto)
  await exklusiv(async () => {
    const neu = benutzerVermerken(await zugaengeLesen(), konto)
    await jsonSchreiben(ZUGAENGE, neu)
    const alle = await buchungenStand()
    if (!alle.some((b) => b.inhaber?.email?.toLowerCase() === email)) {
      await jsonSchreiben(BUCHUNGEN, [...alle, { ...b0, konto: { status: 'angelegt' as const, clientId: konto.clientId } }])
    }
  })
  if (ids.length) await eingangZuordnen(ORDNER, ids, mandant, email, Date.now(), true)
  return json(res, 200, { ok: true, email })
}

/** Dieselbe Liste, die der PlanR-Superuser sieht. Der Pickadoc-Superuser liest sie über den Schlüssel. */
async function superuserKunden() {
  const liste = await importeMitPlan(await eingangListe(ORDNER))
  const [z, buchungen] = await Promise.all([zugaengeLesen(), buchungenStand()])
  const monat = monatVon(new Date().toISOString())
  const zahlen: Record<string, KundeZahlen> = {}
  await Promise.all(buchungen.map(async (b) => {
    const clientId = b.konto?.clientId
    if (!clientId) return
    // Nur lesen: Das Zählwerk führt die Abrechnung beim Arbeiten der Praxis selbst nach.
    const zw = await jsonLesen<Zaehlwerk | null>(ZAEHLWERK(mandantVon(z, { clientId })), null).catch(() => null)
    if (!zw?.plaene) return
    const probezeit = !!b.testabo && b.testabo.status !== 'abo'
    zahlen[b.id] = {
      plaene: Math.max(Object.values(zw.plaene).filter((p) => !p.verworfen).length, b.testabo?.erstellt ?? 0),
      umsatzCent: probezeit ? 0 : abrechnen(zw, monat, b.paket).nettoCent,
    }
  }))
  const gesperrt = await sperrenLesen()
  const kunden = [
    ...kundenBauen(buchungen, liste, Object.values(z.benutzer).map((b) => b.email), zahlen)
      .map((k) => ({ ...k, konto: kontoStand(buchungen, z, gesperrt, k.id) })),
    ...masKonten(buchungen, Object.values(z.benutzer), gesperrt),
  ]
  return { kunden, monat: monatsname(monat) }
}

async function probeEingangJson(req: IncomingMessage, res: ServerResponse) {
  if (req.method !== 'GET') return json(res, 405, { ok: false })
  const wer = await betreiberDerProbe(req)
  if (!('konto' in wer)) return json(res, wer.status, { ok: false })
  return json(res, 200, { ok: true, ...(await superuserKunden()) })
}

const PICKADOC_APP = /^https:\/\/(docgenda\.(web\.app|firebaseapp\.com)|([a-z0-9-]+\.)?pickadoc\.de)$|^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/

/** GET /api/intern/kunden — dieselbe Liste. Schlüssel oder Pickadoc-Superuser-Token. */
async function internKunden(req: IncomingMessage, res: ServerResponse) {
  const her = String(req.headers.origin ?? '')
  if (PICKADOC_APP.test(her)) {
    res.setHeader('Access-Control-Allow-Origin', her)
    res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type, X-PlanR-Key')
    res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS')
    res.setHeader('Vary', 'Origin')
  }
  res.setHeader('Cache-Control', 'no-store')
  if (req.method === 'OPTIONS') { res.statusCode = 204; res.end(); return }
  if (req.method !== 'GET') return json(res, 405, { ok: false })
  const soll = Buffer.from(masSchluessel())
  const ist = Buffer.from(String(req.headers['x-planr-key'] ?? ''))
  const schluessel = soll.length > 0 && soll.length === ist.length && timingSafeEqual(soll, ist)
  if (!schluessel) {
    const token = /^Bearer\s+(\S+)/i.exec(String(req.headers.authorization ?? ''))?.[1] ?? ''
    const konto = token ? await tokenPruefen(token, googleSchluessel, Date.now(), FIREBASE.projekt, true).catch(() => null) : null
    if (konto?.role !== 'superuser') return json(res, 401, { ok: false })
  }
  return json(res, 200, { ok: true, ...(await superuserKunden()) })
}

async function probeEingangSeite(req: IncomingMessage, res: ServerResponse, id = '') {
  if (req.method !== 'GET') return json(res, 405, { ok: false })
  if (!id) {
    res.statusCode = 302
    res.setHeader('Location', '/#probe-eingang')
    res.end()
    return
  }
  const wer = await betreiberDerProbe(req)
  if (!('konto' in wer)) {
    res.statusCode = wer.status
    res.setHeader('Content-Type', 'text/html; charset=utf-8')
    const text = wer.status === 401
      ? 'Bitte mit Benutzername und Passwort anmelden.'
      : 'Dieser Eingang ist nur für den Betreiber der Probe.'
    res.end(`<!DOCTYPE html><meta charset="utf-8"><title>PlanR Eingang</title><p>${text}</p><p><a href="/#probe-eingang">Zum Eingang</a></p>`)
    return
  }
  const fund = await eingangDatei(ORDNER, id)
  if (!fund) return json(res, 404, { ok: false, message: 'Der Plan liegt hier nicht.' })
  const art = fund.karte.art || 'application/octet-stream'
  const ansehen = art === 'application/pdf' || art === 'text/plain' || art.startsWith('image/')
  res.statusCode = 200
  res.setHeader('Content-Type', art)
  res.setHeader('Content-Disposition', `${ansehen ? 'inline' : 'attachment'}; filename="${fund.karte.dateiname.replace(/"/g, '')}"; filename*=UTF-8''${encodeURIComponent(fund.karte.dateiname)}`)
  res.end(fund.bytes)
}

export function plaeneMiddleware(req: IncomingMessage, res: ServerResponse, next: () => void) {
  const [url, query = ''] = String(req.url ?? '').split('?')
  if (url === '/api/pvs-agent/auftrag' || url === '/api/pvs-agent/antwort' || url === '/api/pvs-agent/setup' ||
    url === '/api/pvs-agent/update' || url === '/api/pvs-agent/update/paket') return agentEndpunkt(req, res, url, query)
  if (url === '/api/bridge-setup/einloesen') return void bridgeSetupEinloesen(req, res).catch(() => { if (!res.headersSent) json(res, 400, { ok: false, meldung: 'Der Einrichtungscode kam nicht an.' }) })
  if (url === '/download' || url === '/download/' || url === '/download/PlanR-Agent.zip' || url === '/download/PlanR-Bridge.zip' || url === '/download/PlanR-Bridge-Setup.exe' || setupCodeAusUrl(url)) return download(req, res, url, query)
  if (url === '/api/anmeldung') return void anmeldungEndpunkt(req, res).catch(() => { if (!res.headersSent) json(res, 400, { ok: false, meldung: 'Anmeldung hat nicht geklappt.' }) })
  if (url === '/api/passwort-vergessen') return void passwortEndpunkt(req, res).catch(fehler500(res))
  if (url === '/api/buchung') return void buchungEndpunkt(req, res).catch(fehler500(res))
  if (url === '/api/funnel') return void funnelEndpunkt(req, res).catch(() => { if (!res.headersSent) { res.statusCode = 400; res.end() } })
  if (url === '/api/testabo/abschluss') return void testaboAbschlussEndpunkt(req, res).catch(fehler500(res))
  if (url === '/api/probe/lesen') return void probeLesen(req, res).catch(fehler500(res))
  if (url === '/api/probe/einordnen') return void probeEinordnen(req, res).catch(fehler500(res))
  if (url === '/api/probe/einlesen') return void probeEinlesen(req, res).catch(fehler500(res))
  if (url === '/api/probe/ablegen') return void probeAblegen(req, res).catch(fehler500(res))
  if (url.startsWith('/api/probe/ablegen/')) return void probeNachtragen(req, res, url.slice('/api/probe/ablegen/'.length)).catch(fehler500(res))
  if (url === '/api/probe/zugang') return void probeZugang(req, res).catch(fehler500(res))
  if (url === '/api/probe/anmeldung') return void probeAnmeldung(req, res).catch(fehler500(res))
  if (url === '/api/probe/sudo') return void probeSudo(req, res).catch(fehler500(res))
  if (url === '/api/probe/eingang/fall') return void probeFallLink(req, res).catch(fehler500(res))
  if (url.startsWith('/api/probe/fall/')) return void probeFall(req, res, url.slice('/api/probe/fall/'.length)).catch(fehler500(res))
  if (url === '/api/probe/eingang/login') return void probeLoginAnlegen(req, res).catch(fehler500(res))
  if (url === '/api/probe/eingang/sperren') return void kontoSperren(req, res).catch(fehler500(res))
  if (url === '/api/probe/eingang/loeschen') return void kontoLoeschen(req, res).catch(fehler500(res))
  if (url === '/api/probe/eingang/probe-loeschen') return void probeInteressentLoeschen(req, res).catch(fehler500(res))
  if (url === '/api/probe/funnel') return void funnelBerichtEndpunkt(req, res).catch(fehler500(res))
  if (url === '/api/probe/eingang') return void probeEingangJson(req, res).catch(fehler500(res))
  if (url === '/probe-eingang') return void probeEingangSeite(req, res).catch(fehler500(res))
  if (url.startsWith('/probe-eingang/')) return void probeEingangSeite(req, res, url.slice('/probe-eingang/'.length)).catch(fehler500(res))
  if (url === '/api/intern/pvs/patienten' || url === '/api/intern/pvs/patient' || url === '/api/intern/pvs/befund' || url === '/api/intern/pvs/leistungen' || url === '/api/intern/praxiskatalog'
    || url === '/api/intern/pvs/hkp-zaehlung' || url === '/api/intern/pvs/doku'
    // Für ReplyR (nur lesen): Pläne aus dem PVS, Karteikarte, Ablageorte für Bilder/Dokumente
    || url === '/api/intern/pvs/hkps' || url === '/api/intern/pvs/kartei' || url === '/api/intern/pvs/ablage'
    || url === '/api/intern/pvs/dokumente' || url === '/api/intern/pvs/dokument' || url === '/api/intern/befund/aenderung' || url === '/api/intern/befund/verwerfen' || url === '/api/intern/befund/vorgang') {
    return void internPvs(req, res, url, query).catch(fehler500(res))
  }
  if (url === '/api/intern/plaene' || url === '/api/intern/plan' || url === '/api/intern/plan/pdf' || url === '/api/intern/plan/loeschen' || url === '/api/intern/plan/zurueck' || url === '/api/intern/plan/preise' || url === '/api/intern/plan/freigeben') {
    return void internPlaene(req, res, url, query).catch(fehler500(res))
  }
  if (url === '/api/intern/kunden') return void internKunden(req, res).catch(fehler500(res))
  if (url === '/api/pdf-render' || url === '/api/pdf-render/fertig') return void pdfRenderEndpunkt(req, res, url, query).catch(fehler500(res))
  if (url === '/api/befund/link' || url.startsWith('/api/befund/link/')) return void befundLinkEndpunkt(req, res, url, query).catch(fehler500(res))
  if (url === '/plan-handy' && req.method === 'GET') return void planHandyLink(res, query).catch(fehler500(res))
  if (!url.startsWith('/api/')) return next()
  kopf(res, herkunft(req))
  if (req.method === 'OPTIONS') {
    res.statusCode = 204
    res.end()
    return
  }
  werIst(req).then((w) => {
    if (!w) return json(res, 401, { ok: false, anmelden: true, meldung: gesperrteAnfrage.has(req) ? KONTO_GESPERRT : geloeschteAnfrage.has(req) ? KONTO_GELOESCHT : abgelehnt.has(req) ? NICHT_GEBUCHT : 'Bitte mit Benutzername und Passwort anmelden.' })
    return angemeldet(req, res, url, query, w, next)
  }).catch(fehler500(res))
}

function angemeldet(req: IncomingMessage, res: ServerResponse, url: string, query: string, w: Wer, next: () => void) {
  if (!probeGesperrt(req.method ?? 'GET', url) || w.sudo) return angemeldetWeiter(req, res, url, query, w, next)
  testaboInfo(w.konto.clientId).then((t) => t?.probe
    ? json(res, 403, { ok: false, probe: true, meldung: 'Das gehört zum Abo. Im Probe-Zugang können Sie Pläne importieren und im Planer ansehen.' })
    : angemeldetWeiter(req, res, url, query, w, next)).catch(fehler500(res))
}

function angemeldetWeiter(req: IncomingMessage, res: ServerResponse, url: string, query: string, w: Wer, next: () => void) {
  const m = w.mandant
  // Ein Planer nennt die Praxis, deren Daten er im Browser führt. Ist ein anderes Konto angemeldet, darf nichts
  // davon in dessen Ablage laufen (und nichts von dort in die fremde Browser-Ablage).
  const planerMandant = new URLSearchParams(query).get('pm')
  if (planerMandant !== null && planerMandant !== m) return json(res, 409, { ok: false, falscherMandant: true, mandant: m })
  if (url === '/api/profil/foto') return void profilFoto(req, res, w).catch(fehler500(res))
  if (url === '/api/einstellungen') return einstellungen(req, res, w)
  if (url === '/api/bridge-schluessel') return void bridgeSchluessel(req, res, w).catch(fehler500(res))
  if (url === '/api/bridge-paket') return void bridgePaket(req, res, w).catch(fehler500(res))
  if (url === '/api/bridge-setup') return void bridgeSetupLaden(req, res, w, new URLSearchParams(query).get('lokal') === '1').catch(fehler500(res))
  if (url === '/api/ort') return void ortEndpunkt(req, res, w).catch(() => { if (!res.headersSent) json(res, 400, { ok: false }) })
  if (url === '/api/planer-einstellungen') return void planerEinst(req, res, query, w).catch(() => { if (!res.headersSent) json(res, 400, { ok: false }) })
  if (url === '/api/praxiskatalog') return praxiskatalog(req, res, query, w)
  if (url === '/api/fallkatalog') return fallkatalog(req, res, w)
  if (url === '/api/praxisdaten' && req.method === 'GET') return void praxisdaten(res, w).catch(fehler500(res))
  if (url === '/api/benutzer') return void benutzerEndpunkt(req, res, w).catch(fehler500(res))
  if (url === '/api/importe' || url.startsWith('/api/importe/')) return void importeEndpunkt(req, res, url, w).catch(fehler500(res))
  if (url === '/api/clara/text') return void claraText(req, res, w).catch(fehler500(res))
  if (url === '/api/plan/ki') return void planKi(req, res).catch(fehler500(res))
  if (url === '/api/einrichtung-ki') return void einrichtungKi(req, res).catch(fehler500(res))
  if (url === '/api/plan/pruefen') return void planPruefen(req, res).catch(fehler500(res))
  if (url === '/api/clara' || url === '/api/clara/kopplung') return void claraEndpunkt(req, res, url, w).catch(fehler500(res))
  if (url === '/api/versand' || url === '/api/versand/kontakt' || url === '/api/versand/senden' || url === '/api/versand/vermerk' || url === '/api/versand/pdf') return void versandEndpunkt(req, res, url, w).catch(fehler500(res))
  if (url === '/api/termine' || url === '/api/termine/slots' || url === '/api/termine/buchen') return void termineEndpunkt(req, res, url, query, w).catch(fehler500(res))
  if (url === '/api/verbund' || url === '/api/verbund/code' || url === '/api/verbund/beitreten') return void verbundEndpunkt(req, res, url, w).catch(fehler500(res))
  if (url === '/api/rechnungen' || /^\/api\/rechnungen\/PR-\d{4}-\d{4}$/.test(url)) return void rechnungenEndpunkt(req, res, url, w).catch(fehler500(res))
  if (url === '/api/goz-zuordnung') return void gozZuordnung(req, res, w).catch(fehler500(res))
  if (url === '/api/register' || url.startsWith('/api/register/')) return void registerEndpunkt(req, res, url, w).catch(fehler500(res))
  if (url === '/api/befund' || url.startsWith('/api/befund/')) return void befundEndpunkt(req, res, url, new URLSearchParams(query), w).catch(fehler500(res))
  if (url === '/api/pvs/patienten' || url === '/api/pvs/hkps' || url === '/api/pvs/patient' || url === '/api/pvs/hkps-offen') {
    if (req.method !== 'GET' || !eigeneSeite(req)) return json(res, 403, { ok: false })
    return void pvsLesen(req, w, url.slice('/api/pvs/'.length), new URLSearchParams(query), res).catch(fehler500(res))
  }
  const aktion = url.startsWith('/api/plaene/') ? url.slice('/api/plaene/'.length) as Aktion : null
  if (url !== '/api/plaene' && !(aktion && AKTIONEN.includes(aktion))) return next()
  if (aktion) {
    // Nur die Übersicht selbst – kein Planer, keine andere Seite.
    if (req.method !== 'POST' || !eigeneSeite(req)) return json(res, 403, { ok: false })
    if (aktion === 'pvs-import') {
      lesenBody(req, 2000).then((text) => {
        const b = JSON.parse(text) as { patient?: unknown; plan?: unknown }
        const patient = String(b.patient ?? '')
        const planNr = String(b.plan ?? '')
        if (!/^\d{1,9}$/.test(patient) || !/^\d{1,5}$/.test(planNr)) return json(res, 400, { ok: false })
        return ausPvs(req, w, patient, planNr, res)
      }).catch(fehler500(res))
      return
    }
    if (aktion === 'pvs') {
      // Schreiben im PVS dauert Sekunden – nicht in der Warteschlange, sonst hängt die Liste so lange
      lesenBody(req, 2000).then((text) => {
        const b = JSON.parse(text) as { modul?: unknown; nummer?: unknown }
        const modul = String(b.modul ?? '')
        const nummer = String(b.nummer ?? '')
        if (!MODUL_RE.test(modul) || !nummer || nummer.length > 80) return json(res, 400, { ok: false })
        return insPvs(req, w, modul, nummer, res)
      }).catch(fehler500(res))
      return
    }
    if (aktion === 'sicherung') {
      // Die HKPs aus dem Register dauern – nicht in der Warteschlange, sonst hängt die Liste so lange
      sichern(w, res).catch(fehler500(res))
      return
    }
    lesenBody(req).then((text) => exklusiv(async () => {
      const b = JSON.parse(text) as { modul?: unknown; nummer?: unknown; datei?: unknown; kopie?: unknown; ziel?: { modul?: unknown; nummer?: unknown } }
      if (aktion === 'import') {
        let ziel: PlanKarte | null = null
        if (b.ziel) {
          const zm = String(b.ziel.modul ?? '')
          const zn = String(b.ziel.nummer ?? '')
          const liste = zm === 'hkp' ? (await hkpsAusMas(w)) ?? [] : (await dateiLesen(m)).filter((k) => sichtbar(w, k))
          ziel = liste.find((k) => k.modul === zm && k.nummer === zn) ?? null
          if (!ziel) return json(res, 404, { ok: false, meldung: 'Der Plan dieser Zeile ist nicht mehr da – Seite neu laden.' })
        }
        return importieren(w, b.datei, ziel, res, b.kopie === true && !ziel)
      }
      const modul = String(b.modul ?? '')
      if (aktion === 'nummer') {
        if (!MODUL_RE.test(modul) || modul === 'hkp') return json(res, 400, { ok: false })
        return nummerVergeben(w, modul, res)
      }
      const nummer = String(b.nummer ?? '')
      if (!MODUL_RE.test(modul) || !nummer || nummer.length > 80) return json(res, 400, { ok: false })
      if (aktion === 'loeschen') return loeschen(w, modul, nummer, res)
      if (aktion === 'zurueck') return zurueckholen(w, modul, nummer, res)
      if (aktion === 'befund') return befundLaden(w, modul, nummer, res)
      return exportieren(w, modul, nummer, res)
    })).catch(fehler500(res))
    return
  }
  const q = new URLSearchParams(query)
  if (req.method === 'GET' && q.get('nur') === 'inhalt') {
    // Ein Plan aus der Übersicht für den Planer – auch wenn ihn ein anderer Browser gespeichert hat
    const modul = q.get('modul') ?? ''
    const nummer = q.get('nummer') ?? ''
    if (!MODUL_RE.test(modul) || modul === 'hkp' || !nummer || nummer.length > 80) return json(res, 400, { ok: false })
    Promise.all([dateiLesen(m), inhalteLesen(m)]).then(([datei, inhalte]) => {
      const k = datei.find((x) => x.modul === modul && x.nummer === nummer && sichtbar(w, x))
      const i = k ? inhalte[schluessel(modul, nummer)] : undefined
      if (!k || !i?.plan) return json(res, 404, { ok: false })
      json(res, 200, { ok: true, nummer, patient: k.patient, betrag: k.betrag, status: k.status, geaendert: i.geaendert || k.geaendert, plan: i.plan, ...(k.marke ? { marke: k.marke } : {}) })
    }).catch(() => json(res, 500, { ok: false }))
    return
  }
  if (req.method === 'GET' && q.get('nur') === 'schritte') {
    // Behandlungsschritte eines Plans für die Übersicht: aus der zuletzt gespeicherten Fassung, also immer zum Stand des Plans
    const modul = q.get('modul') ?? ''
    const nummer = q.get('nummer') ?? ''
    if (!MODUL_RE.test(modul) || !nummer || nummer.length > 80) return json(res, 400, { ok: false })
    if (modul === 'hkp') {
      hkpSchritte(w, nummer).then((schritte) => {
        if (!schritte) return json(res, 404, { ok: false })
        json(res, 200, { ok: true, schritte })
      }).catch(() => json(res, 500, { ok: false }))
      return
    }
    Promise.all([dateiLesen(m), inhalteLesen(m)]).then(([datei, inhalte]) => {
      const k = datei.find((x) => x.modul === modul && x.nummer === nummer && sichtbar(w, x))
      if (!k) return json(res, 404, { ok: false })
      const i = inhalte[schluessel(modul, nummer)]
      json(res, 200, { ok: true, geaendert: i?.geaendert || k.geaendert, schritte: behandlungsschritte(positionenAusFassung(i?.pvs), modul === 'privat-impl') })
    }).catch(() => json(res, 500, { ok: false }))
    return
  }
  if (req.method === 'GET' && (q.get('nur') === 'abgleich' || q.get('nur') === 'geloescht')) {
    // Abgleich für einen Planer: gelöschte Pläne und importierte Pläne seines Moduls
    const modul = q.get('modul') ?? ''
    exklusiv(async () => {
      // Der Browser ohne Fenster (PDF) liest nur: Entwürfe holt erst ein Arbeitsplatz der Praxis ab.
      if (ENTWURF_PLANER[modul] && !w.pdf && !w.handy) await entwuerfeAbholen(w)
      const [graeber, eingang] = await Promise.all([graeberLesen(m), eingangLesen(m)])
      // Nächster freier Lauf der Praxis: Der Planer beginnt damit, statt mit dem Zähler seines Browsers.
      const lauf = MODUL_RE.test(modul) && modul !== 'hkp' ? (await freierLauf(m, modul, undefined, graeber, eingang)).lauf : undefined
      return { graeber, eingang, lauf }
    }).then(({ graeber, eingang, lauf }) => json(res, 200, {
      geloescht: graeber.filter((g) => g.modul !== 'hkp' && (!modul || g.modul === modul) && sichtbar(w, g.karte))
        .map(({ modul: gm, nummer, geaendert }) => ({ modul: gm, nummer, geaendert })),
      eingang: modul ? eingang.filter((e) => e.modul === modul && sichtbar(w, e)) : [],
      ...(lauf ? { lauf } : {}),
    })).catch(() => json(res, 500, { geloescht: [], eingang: [] }))
    return
  }
  if (req.method === 'GET') {
    exklusiv(async () => {
      await entwuerfeAbholen(w)
      const datei = (await dateiLesen(m)).filter((k) => sichtbar(w, k))
      const hkps = await hkpsAusMas(w)
      const plaeneListe = hkps ? modulErsetzen(datei.filter((k) => k.modul !== 'hkp'), 'hkp', hkps) : datei
      const vorgaenge = w.praxen?.length === 0 ? [] : vorgangKarten(await befundeLesen(m))
      const liste = [...vorgaenge, ...plaeneListe].sort((a, b) => b.geaendert.localeCompare(a.geaendert))
      const namen = await behandlerLesen(m)
      for (const k of liste) if (!k.behandler && namen[k.modul]) k.behandler = namen[k.modul]
      const vermerke = await vermerkeLesen()
      const versendet = await versendetLesen(m)
      const termine = await termineLesen(m)
      const inhalte = await inhalteLesen(m)
      for (const k of liste) {
        const v = vermerke[schluessel(k.modul, k.nummer)]
        if (v) k.imPvs = vermerkText(v, pvsVon(v.pvs)?.name ?? v.pvs)
        const vs = versendet[schluessel(k.modul, k.nummer)]
        if (vs) k.versendet = versandText(vs)
        const termin = termine[schluessel(k.modul, k.nummer)]
        if (termin?.iso) k.termin = termin.iso
        if (k.modul !== 'hkp') {
          const anzahl = schritteAnzahl(behandlungsschritte(positionenAusFassung(inhalte[schluessel(k.modul, k.nummer)]?.pvs), k.modul === 'privat-impl'))
          if (anzahl) k.schritte = anzahl
        }
        if (!k.kennung) {
          const kennung = kennungVon((inhalte[schluessel(k.modul, k.nummer)]?.plan as { patient?: unknown } | undefined)?.patient)
          if (kennung) k.kennung = kennung
        }
      }
      await Promise.all(liste.filter((k) => k.modul === 'hkp').map(async (k) => {
        try {
          const schritte = await hkpSchritte(w, k.nummer, k.geaendert)
          const anzahl = schritte ? schritteAnzahl(schritte) : 0
          if (anzahl) k.schritte = anzahl
        } catch { /* Register gerade nicht erreichbar: die Zeile bleibt ohne Schritte-Knopf */ }
      }))
      return { liste, termine }
    }).then(async ({ liste, termine }) => {
      const abgeglichen = await termineAbgleichen(req, w, liste, termine)
      if (abgeglichen) {
        for (const k of liste) {
          const termin = abgeglichen[schluessel(k.modul, k.nummer)]
          if (termin?.iso) k.termin = termin.iso
          else delete k.termin
        }
        await exklusiv(() => jsonSchreiben(ABLAGE(w.mandant, 'termine'), abgeglichen))
      }
      json(res, 200, { plaene: liste, testabo: await testaboInfo(w.konto.clientId) })
    }).catch(() => json(res, 500, { plaene: [] }))
    return
  }
  if (req.method === 'PUT') {
    lesenBody(req, 20_000_000).then((text) => exklusiv(async () => {
      if (w.pdf) return pvsNachtragen(w, JSON.parse(text), res)
      if (!w.handy) return melden(w, JSON.parse(text), res, !q.has('pm'))
      // Handy-Schlüssel: nur dieser eine Plan, kein Löschen, keine Einstellungen (planHandy.ts)
      const nur = planHandyMeldung(w.handy, JSON.parse(text))
      return nur ? melden(w, nur, res) : json(res, 403, { ok: false })
    }))
      .catch(() => { if (!res.headersSent) json(res, 400, { ok: false }) })
    return
  }
  res.statusCode = 405
  res.end()
}
