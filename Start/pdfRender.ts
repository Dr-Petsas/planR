/**
 * PDF eines Plans auf dem Server (Michael 08.12.2026): Bisher baute nur der Browser des Planers das PDF und legte es
 * nach dem Speichern ab. Hat Clara den Plan danach geändert oder war nie ein Browser offen, fehlte es beim Versenden.
 * Jetzt öffnet der PlanR-Server selbst einen Browser ohne Fenster: Der zeigt eine kleine Seite von PlanR, die den
 * Planer mit `?plan=<nummer>&pdf=1&server=1` in einem Rahmen lädt – derselbe Weg wie „PDF“ in der Übersicht, also
 * dasselbe Blatt. Der Planer gibt das PDF an die Seite, die Seite gibt es an PlanR.
 *
 * Sicherungen:
 * - Der Browser bekommt keinen Praxis-Zugang, nur einen Auftrag für genau einen Plan (zwei Minuten gültig). Damit
 *   darf er lesen, was der Planer zum Zeichnen braucht (pdfDarfLesen), und sonst nichts; schreiben kann er nichts.
 * - PlanR nimmt das Blatt nur an, wenn es mit den Zahlen der Praxis gerechnet wurde (Abgleiche durch) und seine
 *   Summe auf den Cent zur Summe des Plans passt (pdfPruefen). Sonst bleibt es bei „einmal in PlanR öffnen“.
 * - Ohne eingestellten Browser (PLANR_PDF_BROWSER, PLANR_PDF_ADRESSE) ändert sich nichts.
 *
 * Einrichten auf dem Server:
 * - PLANR_PDF_BROWSER: Programmdatei von Chromium, Chrome oder Edge (mit `--headless=new`, also kein altes
 *   „headless shell“).
 * - PLANR_PDF_ADRESSE: Adresse, unter der dieser Browser PlanR samt Planern erreicht, z. B. https://planr.pickadoc.de
 * - PLANR_PDF_ARGUMENTE (optional): weitere Startargumente als Wörter oder JSON-Liste, z. B. --no-sandbox, wenn der
 *   Dienst als root läuft.
 * - PLANR_PDF_PLANER (optional): wo die Planer liegen, wenn nicht unter <Adresse>/planer/.
 * - PLANR_PDF_WARTEN_MS (optional): So lange wartet eine Anfrage von MAS auf das Blatt (sonst 15 s).
 * - Schrift: Die Planer zeichnen mit der Schrift des Rechners ('Segoe UI', sonst die Systemschrift). Liegt auf dem
 *   Server keine passende Schrift, sieht das Blatt anders aus als in der Praxis – die Zahlen bleiben gleich.
 * - Der Auftrag steht in der Befehlszeile des Browsers: Auf dem Server sollen keine fremden Nutzer Prozesse lesen können.
 */
import { spawn } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { basename, join } from 'node:path'
import { adresse, planerZuModul } from './src/planer.ts'

/** Cookie des Browsers ohne Fenster: der Auftrag, kein Praxis-Zugang */
export const PDF_COOKIE = 'planr_pdf'
/** So lange gilt ein Auftrag */
export const PDF_GILT_MS = 120_000
/** So lange wartet PlanR auf das Blatt */
export const PDF_FRIST_MS = 45_000
/** Endet der gestartete Prozess gleich wieder ohne Fehler: So lange darf ein zweiter Prozess brauchen, bis er die Seite holt */
export const PDF_ANLAUF_MS = 10_000

export interface PdfEinstellung {
  /** Programmdatei von Chromium, Chrome oder Edge */
  browser: string
  /** Adresse, unter der dieser Browser PlanR erreicht, z. B. https://planr.pickadoc.de */
  adresse: string
  /** Zusätzliche Startargumente, z. B. --no-sandbox */
  argumente: string[]
  /** Wo die Planer liegen, wenn nicht wie in adresse() üblich: z. B. http://127.0.0.1:5999/planer/ */
  planer: string
}

/** null = kein Browser eingestellt: PDFs kommen wie bisher nur aus dem Browser der Praxis */
export function pdfEinstellung(env: Record<string, string | undefined> = process.env): PdfEinstellung | null {
  const browser = env.PLANR_PDF_BROWSER?.trim() ?? ''
  const wo = (env.PLANR_PDF_ADRESSE?.trim() ?? '').replace(/\/+$/, '')
  if (!browser || !/^https?:\/\/[^\s/?#]+$/.test(wo)) return null
  const roh = env.PLANR_PDF_ARGUMENTE?.trim() ?? ''
  let argumente: string[] = []
  if (roh.startsWith('[')) {
    try {
      const liste = JSON.parse(roh) as unknown
      if (Array.isArray(liste)) argumente = liste.filter((x): x is string => typeof x === 'string' && !!x)
    } catch { /* unlesbar: ohne Zusatz */ }
  } else argumente = roh.split(/\s+/).filter(Boolean)
  const planer = env.PLANR_PDF_PLANER?.trim() ?? ''
  return { browser, adresse: wo, argumente, planer: /^https?:\/\/[^\s?#]+\/$/.test(planer) ? planer : '' }
}

/** Adresse des Planers für genau diesen Plan, im Rahmen der PDF-Seite */
export function planerAdresse(e: PdfEinstellung, modul: string, nummer: string): string | null {
  const p = planerZuModul(modul)
  if (!p?.host) return null
  const u = new URL(e.adresse)
  const basis = e.planer ? `${e.planer}${p.host}/` : adresse(p, { protocol: u.protocol, hostname: u.hostname, search: '' })
  if (!basis) return null
  return `${basis}?${new URLSearchParams({ plan: nummer, pdf: '1', server: '1' })}`
}

export interface PdfAuftrag {
  token: string
  clientId: string
  mandant: string
  modul: string
  nummer: string
  /** Stand des Plans beim Start: Nur dafür gilt das Blatt */
  stand: string
  /** Summe des Plans laut Übersicht */
  betrag: number
  /** Praxis des Plans (Praxisverbund): deren Kopf steht auf dem Blatt */
  praxis?: number
  bis: number
  /** Die PDF-Seite wurde schon geholt; ein zweites Mal gibt es sie nicht */
  geoeffnet: boolean
}

/** Was die PDF-Seite meldet (aus der Nachricht des Planers) */
export interface PdfMeldung { nummer?: unknown; dateiname?: unknown; base64?: unknown; betrag?: unknown; abgleich?: unknown; fehler?: unknown }

/** Laufende Aufträge, nur im Speicher: Nach einem Neustart gibt es keinen mehr. */
export class PdfAuftraege {
  private offen = new Map<string, { a: PdfAuftrag; fertig: (m: PdfMeldung) => void }>()

  neu(d: Omit<PdfAuftrag, 'token' | 'bis' | 'geoeffnet'>, jetzt = Date.now()): { auftrag: PdfAuftrag; meldung: Promise<PdfMeldung> } {
    this.aufraeumen(jetzt)
    const auftrag: PdfAuftrag = { ...d, token: randomBytes(32).toString('base64url'), bis: jetzt + PDF_GILT_MS, geoeffnet: false }
    let fertig: (m: PdfMeldung) => void = () => undefined
    const meldung = new Promise<PdfMeldung>((r) => { fertig = r })
    this.offen.set(auftrag.token, { a: auftrag, fertig })
    return { auftrag, meldung }
  }

  private aufraeumen(jetzt: number) {
    for (const [t, e] of this.offen) if (e.a.bis <= jetzt) this.offen.delete(t)
  }

  finden(token: string, jetzt = Date.now()): PdfAuftrag | null {
    const e = token ? this.offen.get(token) : undefined
    if (!e) return null
    if (e.a.bis <= jetzt) { this.offen.delete(token); return null }
    return e.a
  }

  /** Die PDF-Seite holen: je Auftrag genau einmal */
  oeffnen(token: string, jetzt = Date.now()): PdfAuftrag | null {
    const a = this.finden(token, jetzt)
    if (!a || a.geoeffnet) return null
    a.geoeffnet = true
    return a
  }

  /** Ergebnis der PDF-Seite: je Auftrag genau einmal, danach ist er verbraucht */
  melden(token: string, m: PdfMeldung, jetzt = Date.now()): boolean {
    const a = this.finden(token, jetzt)
    const e = a ? this.offen.get(token) : undefined
    if (!e) return false
    this.offen.delete(token)
    e.fertig(m)
    return true
  }

  schliessen(token: string) {
    this.offen.delete(token)
  }
}

/**
 * Was der Browser ohne Fenster mit seinem Auftrag lesen darf: nur holen, und nur, was der Planer zum Zeichnen
 * dieses einen Plans braucht – den Plan, die Einstellungen der Praxis für diesen Planer, den Praxiskopf und den
 * Abgleich der Ablage. Alles andere bleibt ihm verschlossen, auch jedes Schreiben.
 */
export function pdfDarfLesen(a: Pick<PdfAuftrag, 'modul' | 'nummer'>, method: string, url: string, q: URLSearchParams): boolean {
  // Die DS-Win-Fassung dieses Plans nachtragen (pdfFassung): sonst schreibt er nichts.
  if (method === 'PUT') return url === '/api/plaene'
  if (method !== 'GET') return false
  // Praxiskopf und die Laborpreise der Praxis: nichts über Patienten
  if (url === '/api/praxisdaten' || url === '/api/praxiskatalog') return true
  if (url === '/api/planer-einstellungen') return q.get('modul') === a.modul
  if (url !== '/api/plaene') return false
  if (q.get('nur') === 'abgleich') return q.get('modul') === a.modul
  return q.get('nur') === 'inhalt' && q.get('modul') === a.modul && q.get('nummer') === a.nummer
}

const cent = (n: unknown) => Math.round(Number(n) * 100)
const euro = (n: number) => n.toLocaleString('de-DE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
const OEFFNEN = 'Bitte den Plan einmal in PlanR öffnen.'

export type PdfPruefung =
  | { ok: true; inhalt: Buffer; dateiname: string }
  | { ok: false; grund: 'fehler' | 'nummer' | 'abgleich' | 'summe' | 'datei'; meldung: string }

/** Gilt das gemeldete Blatt für diesen Auftrag? Die Meldung ist für Clara am Telefon formuliert. */
export function pdfPruefen(a: Pick<PdfAuftrag, 'nummer' | 'betrag'>, m: PdfMeldung | null): PdfPruefung {
  const nicht = `Das PDF ließ sich nicht von selbst erstellen. ${OEFFNEN}`
  if (!m || m.fehler || typeof m.base64 !== 'string') return { ok: false, grund: 'fehler', meldung: nicht }
  if (String(m.nummer ?? '') !== a.nummer) return { ok: false, grund: 'nummer', meldung: nicht }
  // Praxiskopf, Einstellungen der Praxis und der Plan selbst müssen im Planer angekommen sein.
  if (m.abgleich !== 'ruhig') return { ok: false, grund: 'abgleich', meldung: nicht }
  if (!Number.isFinite(Number(m.betrag)) || cent(m.betrag) !== cent(a.betrag)) {
    return {
      ok: false, grund: 'summe',
      meldung: Number.isFinite(Number(m.betrag))
        ? `Im PDF steht eine andere Summe als im Plan: ${euro(Number(m.betrag))} Euro statt ${euro(a.betrag)} Euro. ${OEFFNEN}`
        : nicht,
    }
  }
  if (!/^[A-Za-z0-9+/=]{100,15000000}$/.test(m.base64) || !Buffer.from(m.base64.slice(0, 8), 'base64').toString('latin1').startsWith('%PDF')) {
    return { ok: false, grund: 'datei', meldung: nicht }
  }
  const name = String(m.dateiname ?? '').replace(/[^\w .()-]/g, '_').slice(0, 120) || `${a.nummer}.pdf`
  return { ok: true, inhalt: Buffer.from(m.base64, 'base64'), dateiname: name.endsWith('.pdf') ? name : `${name}.pdf` }
}

const imSkript = (x: unknown) => JSON.stringify(x).replace(/</g, '\\u003c').replace(/[\u2028\u2029]/g, '')

/**
 * Die Seite, die der Browser ohne Fenster öffnet: Planer im Rahmen (gleiche Größe wie in der Übersicht), das Blatt
 * aus seiner Nachricht geht an PlanR. Der Auftrag steckt im Cookie, die Seite selbst kennt ihn nicht.
 */
export function pdfSeite(planer: string): string {
  return `<!doctype html>
<html lang="de"><head><meta charset="utf-8"><meta name="robots" content="noindex"><title>PlanR PDF</title></head>
<body style="margin:0">
<iframe id="planer" style="width:1400px;height:1000px;border:0"></iframe>
<script>
(() => {
  const rahmen = document.getElementById('planer')
  let gemeldet = false
  const melden = (d) => {
    if (gemeldet) return
    gemeldet = true
    fetch('/api/pdf-render/fertig', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(d) }).catch(() => undefined)
  }
  addEventListener('message', (ev) => {
    if (ev.source !== rahmen.contentWindow) return
    const d = ev.data
    if (!d || d.type !== 'planr-pdf-datei') return
    if (!d.blob) return melden({ nummer: d.nummer, fehler: String(d.fehler || 'kein PDF') })
    const leser = new FileReader()
    leser.onload = () => melden({ nummer: d.nummer, dateiname: d.name, base64: String(leser.result).split(',')[1] || '', betrag: d.betrag, abgleich: d.abgleich })
    leser.onerror = () => melden({ nummer: d.nummer, fehler: 'PDF nicht lesbar' })
    leser.readAsDataURL(d.blob)
  })
  rahmen.src = ${imSkript(planer)}
})()
</script>
</body></html>
`
}

export function browserArgumente(e: PdfEinstellung, profil: string, url: string): string[] {
  return [
    ...e.argumente,
    '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--disable-extensions',
    '--disable-background-networking', '--disable-sync', '--disable-component-update', '--mute-audio', '--hide-scrollbars',
    '--window-size=1500,1100', `--user-data-dir=${profil}`, url,
  ]
}

export interface PdfBrowser {
  /**
   * Der gestartete Prozess ist vorbei. 'fehler': Er ließ sich nicht starten oder brach ab – es kommt nichts mehr.
   * 'still': Er endete ohne Fehler. Das heißt nicht, dass der Browser weg ist: Manche (Edge unter Windows) übergeben
   * gleich an einen zweiten Prozess und enden selbst.
   */
  ende: Promise<'fehler' | 'still'>
  /** Browser beenden und sein Profil wegräumen */
  beenden: () => Promise<void>
}

const warte = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))

/**
 * Windows: Hat der Browser an einen zweiten Prozess übergeben, kennt PlanR dessen Nummer nicht. Sein frisches Profil
 * steht aber in jeder Befehlszeile – daran werden die übrigen Prozesse gefunden und beendet.
 */
function windowsReste(profil: string): Promise<void> {
  const name = basename(profil)
  if (!/^planr-pdf-[A-Za-z0-9_-]+$/.test(name)) return Promise.resolve()
  return new Promise((r) => {
    const k = spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command',
      `Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -like '*${name}*' -and $_.ProcessId -ne $PID } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }`,
    ], { stdio: 'ignore', windowsHide: true })
    const t = setTimeout(() => { try { k.kill() } catch { /* schon weg */ } r() }, 10_000)
    const zu = () => { clearTimeout(t); r() }
    k.once('exit', zu)
    k.once('error', zu)
  })
}

/** Browser ohne Fenster mit frischem Profil auf diese Adresse starten */
export async function browserStarten(e: PdfEinstellung, url: string): Promise<PdfBrowser> {
  const profil = await mkdtemp(join(tmpdir(), 'planr-pdf-'))
  const windows = process.platform === 'win32'
  // Außerhalb von Windows als eigene Prozessgruppe: So endet beim Beenden auch, was ein Startskript abgezweigt hat.
  const kind = spawn(e.browser, browserArgumente(e, profil, url), { stdio: 'ignore', windowsHide: true, detached: !windows })
  let vorbei = false
  const ende = new Promise<'fehler' | 'still'>((r) => {
    kind.once('exit', (code) => { vorbei = true; r(code === 0 ? 'still' : 'fehler') })
    kind.once('error', () => { vorbei = true; r('fehler') })
  })
  return {
    ende,
    beenden: async () => {
      const selbstGeendet = vorbei
      try {
        if (!windows && kind.pid) process.kill(-kind.pid, 'SIGKILL')
        else if (!vorbei) kind.kill('SIGKILL')
      } catch { /* schon weg */ }
      if (!selbstGeendet) await Promise.race([ende, warte(3000)])
      else if (windows) await windowsReste(profil)
      // Der Browser gibt seine Dateien einen Moment später frei (Windows). Höchstens ein paar Sekunden darauf warten.
      await Promise.race([rm(profil, { recursive: true, force: true, maxRetries: 4, retryDelay: 200 }).catch(() => undefined), warte(8000)])
    },
  }
}

/**
 * Was der Planer im unsichtbaren Rahmen ablegen darf: nur die DS-Win-Fassung genau dieses Plans (Michael 10.12.2026:
 * "Freigaben per Sprache sollten nicht anders als Freigaben am PC laufen"). Plan, Betrag und Status bleiben.
 */
export function pdfFassung(a: Pick<PdfAuftrag, 'modul' | 'nummer'>, body: unknown): Record<string, unknown>[] | null {
  const b = body as { modul?: unknown; plaene?: unknown } | null
  if (!b || b.modul !== a.modul || !Array.isArray(b.plaene)) return null
  const p = b.plaene.find((x) => (x as { nummer?: unknown } | null)?.nummer === a.nummer) as { pvs?: unknown } | undefined
  const pvs = p?.pvs
  return Array.isArray(pvs) && pvs.length && pvs.every((x) => x && typeof x === 'object' && !Array.isArray(x)) ? pvs as Record<string, unknown>[] : null
}
