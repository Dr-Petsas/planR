import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { EMAIL, emlEntwurf, mailEntwurf, mailfensterOeffnen, pdfDateiname, versandAdresse, type Anschreiben } from '../versand'
import { herunterladen, pdfAusVorschau } from '../pdf'
import { abgleichLage } from '../abgleichStand'

const FENSTER: CSSProperties = {
  width: 'min(480px, 94vw)', padding: 0, border: '1px solid #ddd', borderRadius: 12,
  boxShadow: '0 18px 50px rgba(0,0,0,.18)',
}
const KOPF: CSSProperties = { display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, padding: '12px 16px', borderBottom: '1px solid #eee' }

/** `?versand=1` aus der PlanR-Übersicht: senden, sobald der Plan aus `?plan=` offen ist ('' = sofort) */
let versandWunsch: string | null = (() => {
  if (typeof location === 'undefined') return null
  const q = new URLSearchParams(location.search)
  return q.get('versand') === '1' ? (q.get('plan') ?? '').trim() : null
})()

/** `?pdf=1` aus der PlanR-Übersicht: PDF bauen, sobald der Plan offen ist, und als Datei ans PlanR-Fenster geben */
let pdfWunsch: string | null = (() => {
  if (typeof location === 'undefined') return null
  const q = new URLSearchParams(location.search)
  return q.get('pdf') === '1' ? (q.get('plan') ?? '').trim() : null
})()

/**
 * Versand über Nadine (Pickadoc MAS): nach dem Speichern legt der Planer das PDF des offenen Plans bei PlanR ab,
 * damit Clara es am Telefon mitschicken kann (Michael 04.12.2026). Nur in MAS-Praxen; einmal je Sitzung gefragt.
 */
/** Ereignis der Ablage (ablage.ts ABLAGE_GEMELDET); als Text, weil nicht jeder Planer mit Versand die Ablage teilt */
const ABLAGE_GEMELDET = 'planr-ablage-gemeldet'
let nadineWeg: Promise<boolean> | null = null
const nadinePraxis = () => (nadineWeg ??= fetch(versandAdresse(), { credentials: 'include', cache: 'no-store' })
  .then(async (r) => r.ok && ((await r.json()) as { weg?: string }).weg === 'nadine')
  .catch(() => false))
const PDF_RUHE_MS = 6000
/** So lange wartet das PDF im unsichtbaren Rahmen höchstens auf Praxiskopf, Einstellungen der Praxis und den Plan */
const PDF_ABGLEICH_MS = 12_000

async function vermerk(nummer: string, modul: string, an: string) {
  await fetch(versandAdresse('/vermerk'), {
    method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ nummer, an, weg: 'mailprogramm', modul }),
  }).catch(() => undefined)
}

/** E-Mail-Adresse des Patienten: aus dem Plan, sonst aus dem Praxis-Kontakt (höchstens 4 s warten). '' = unbekannt. */
async function empfaenger(p: Anschreiben['patient']): Promise<string> {
  const imPlan = p.email?.trim() ?? ''
  if (EMAIL.test(imPlan)) return imPlan
  if (!p.name.trim()) return ''
  try {
    const r = await fetch(versandAdresse('/kontakt'), {
      method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(4000),
      body: JSON.stringify({ vorname: p.vorname, name: p.name, geburtsdatum: p.geburtsdatum }),
    })
    const gefunden = String(((await r.json()) as { email?: unknown }).email ?? '').trim()
    return r.ok && EMAIL.test(gefunden) ? gefunden : ''
  } catch {
    return ''
  }
}

/**
 * „Versenden“: öffnet eine neue E-Mail mit dem Kostenvoranschlag als Anhang.
 * Empfänger (soweit bekannt), Betreff und Text stehen schon drin.
 */
export function VersandKnopf({ anschreiben, vorher, seiten }: {
  anschreiben: Anschreiben
  vorher?: () => void
  /** Blätter fürs PDF. Ohne Angabe die Kostenvoranschlag-Vorschau. */
  seiten?: () => HTMLElement[]
}) {
  const fenster = useRef<HTMLDialogElement>(null)
  const [arbeit, setArbeit] = useState('')
  const [meldung, setMeldung] = useState('')
  const datei = pdfDateiname(anschreiben.nummer, anschreiben.patient)

  const blaetterHolen = () => seiten ? seiten() : [...document.querySelectorAll<HTMLElement>('.vorschau .kv-blatt')]

  /**
   * Aus der Übersicht (verstecktes Fenster in PlanR): PDF bauen und an PlanR geben, PlanR lädt es herunter.
   * Summe und Stand der Abgleiche gehen mit: Der PlanR-Server (PDF für Clara) nimmt das Blatt nur an, wenn es mit
   * den Zahlen der Praxis gerechnet ist und die Summe zum Plan passt.
   */
  const pdfFuerUebersicht = async () => {
    try {
      const abgleich = abgleichLage()
      vorher?.()
      const { blob } = await pdfAusVorschau(blaetterHolen())
      window.parent.postMessage({ type: 'planr-pdf-datei', nummer: anschreiben.nummer, name: datei, blob, betrag: anschreiben.betrag, abgleich }, '*')
    } catch (e) {
      window.parent.postMessage({ type: 'planr-pdf-datei', nummer: anschreiben.nummer, fehler: e instanceof Error ? e.message : String(e) }, '*')
    }
  }

  /** Kostenvoranschlag als PDF-Datei speichern, ohne E-Mail */
  const pdfSpeichern = async () => {
    setMeldung('')
    setArbeit('PDF wird erstellt …')
    fenster.current?.showModal()
    try {
      vorher?.()
      const { blob } = await pdfAusVorschau(blaetterHolen())
      herunterladen(blob, datei)
      fenster.current?.close()
      setArbeit('')
    } catch (e) {
      setMeldung(e instanceof Error ? e.message : String(e))
      setArbeit('')
    }
  }

  const senden = async () => {
    setMeldung('')
    setArbeit('Kostenvoranschlag wird in die E-Mail gelegt …')
    fenster.current?.showModal()
    try {
      vorher?.()
      const blaetter = blaetterHolen()
      const [{ blob, base64 }, an] = await Promise.all([pdfAusVorschau(blaetter), empfaenger(anschreiben.patient)])
      const brief = mailEntwurf(anschreiben)
      setArbeit('E-Mail wird geöffnet …')
      const eml = emlEntwurf({ an, betreff: brief.betreff, text: brief.text, pdfBase64: base64, dateiname: datei })
      const offen = await mailfensterOeffnen(eml)
      if (!offen) {
        herunterladen(blob, datei)
        setMeldung(`Das Mailprogramm auf diesem PC ist nicht erreichbar. Der Kostenvoranschlag wurde als PDF gespeichert (${datei}). Bitte an eine E-Mail anhängen.`)
        setArbeit('')
        return
      }
      void vermerk(anschreiben.nummer, anschreiben.modul || '', an).then(() => {
        if (window.parent !== window) window.parent.postMessage({ type: 'planr-versendet' }, '*')
      })
      fenster.current?.close()
    } catch (e) {
      setMeldung(e instanceof Error ? e.message : String(e))
      setArbeit('')
    }
  }

  const sendenAktuell = useRef(senden)
  sendenAktuell.current = senden
  const pdfAktuell = useRef(pdfSpeichern)
  pdfAktuell.current = pdfSpeichern
  useEffect(() => {
    const zu = () => { void sendenAktuell.current() }
    const pdf = () => { void pdfAktuell.current() }
    window.addEventListener('planr-versand', zu)
    window.addEventListener('planr-pdf', pdf)
    return () => {
      window.removeEventListener('planr-versand', zu)
      window.removeEventListener('planr-pdf', pdf)
    }
  }, [])

  useEffect(() => {
    if (versandWunsch === null || (versandWunsch && anschreiben.nummer !== versandWunsch)) return
    versandWunsch = null
    const u = new URL(location.href)
    u.searchParams.delete('versand')
    history.replaceState(history.state, '', u.toString())
    void sendenAktuell.current()
  }, [anschreiben.nummer])

  const uebersichtAktuell = useRef(pdfFuerUebersicht)
  uebersichtAktuell.current = pdfFuerUebersicht
  useEffect(() => {
    if (pdfWunsch === null || (pdfWunsch && anschreiben.nummer !== pdfWunsch)) return
    // Preise und Einstellungen treffen nach dem Öffnen ein: kurz warten, damit das PDF den fertigen Stand zeigt.
    // Im Rahmen zusätzlich, bis Praxiskopf, Einstellungen der Praxis und der Plan selbst da sind (abgleichStand.ts).
    const seit = Date.now()
    let t = 0
    let ruhig = false
    const los = () => {
      if (window.parent !== window && Date.now() - seit < PDF_ABGLEICH_MS) {
        // Ein eben fertiger Abgleich setzt oft noch Werte (Einstellungen, Laborpreise): erst bauen, wenn die Lage
        // zweimal nacheinander ruhig ist – dann sind sie auch gezeichnet.
        const jetztRuhig = abgleichLage() !== 'offen'
        if (!jetztRuhig || !ruhig) {
          ruhig = jetztRuhig
          t = window.setTimeout(los, 250)
          return
        }
      }
      pdfWunsch = null
      if (window.parent !== window) void uebersichtAktuell.current()
      else void pdfAktuell.current()
    }
    t = window.setTimeout(los, 1500)
    return () => window.clearTimeout(t)
  }, [anschreiben.nummer])

  // Nach dem Speichern (Ablage bei PlanR gemeldet) und einer Ruhepause: PDF für Clara ablegen. Ohne Vorschau,
  // im versteckten Fenster der Übersicht oder bei unbekanntem Plan (404) wird nichts gebaut.
  const pdfAblegenAktuell = useRef(async () => {})
  pdfAblegenAktuell.current = async () => {
    if (!anschreiben.nummer || document.visibilityState !== 'visible' || window.parent !== window) return
    if (!(await nadinePraxis())) return
    const blaetter = blaetterHolen()
    if (!blaetter.length) return
    try {
      const { base64 } = await pdfAusVorschau(blaetter)
      await fetch(versandAdresse('/pdf'), {
        method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nummer: anschreiben.nummer, dateiname: datei, base64 }),
      })
    } catch { /* Clara meldet dann, dass das PDF fehlt */ }
  }
  useEffect(() => {
    let t = 0
    const gespeichert = (ev: Event) => {
      if (!(ev as CustomEvent<{ ok?: boolean }>).detail?.ok) return
      window.clearTimeout(t)
      t = window.setTimeout(() => { void pdfAblegenAktuell.current() }, PDF_RUHE_MS)
    }
    window.addEventListener(ABLAGE_GEMELDET, gespeichert)
    return () => { window.clearTimeout(t); window.removeEventListener(ABLAGE_GEMELDET, gespeichert) }
  }, [])

  const zu = () => { if (!arbeit) fenster.current?.close() }
  return (
    <>
      <button className="sekundaer" style={window.parent !== window ? { display: 'none' } : undefined} title="Kostenvoranschlag als PDF-Datei speichern" onClick={() => void pdfSpeichern()}>PDF</button>
      <button className="sekundaer" style={window.parent !== window ? { display: 'none' } : undefined} title="Neue E-Mail mit dem Kostenvoranschlag als Anhang" onClick={() => void senden()}>Versenden</button>
      <dialog ref={fenster} style={FENSTER} onClick={(e) => e.target === fenster.current && zu()}>
        <div style={KOPF}>
          <b>Kostenvoranschlag</b>
          <button className="sekundaer klein-btn" onClick={zu} disabled={!!arbeit}>Schließen</button>
        </div>
        <div style={{ padding: 16, fontSize: 14 }}>
          {arbeit && <div>{arbeit}</div>}
          {meldung && <div style={{ marginTop: 8, padding: '8px 10px', borderRadius: 7, background: '#fdecec', color: '#8a1f1f' }}>{meldung}</div>}
        </div>
      </dialog>
    </>
  )
}
