import { useMemo, useRef, useState } from 'react'
import type { Einstellungen, Laborwahl, Plan, Regler } from '../types'
import { XML_VERSION, auftragsnummerErzeugen, fremdlaborVon, laborUmstellen, laborXmlErstellen, laborXmlLesen, laborXmlUebernehmen, rechnungVerwerfen } from '../engine/laborxml'
import { herunterladen } from '../pdf'
import { HOECHSTSATZ, SCHWELLENWERT, euro, kalkulieren, ohneRegler, type Kalkulation } from '../engine/berechnung'
import { GOZ_STUFEN, GOZ_STUFE_MAX, LABOR_AUFSCHLAG_MAX, LABOR_AUFSCHLAG_MIN, LABOR_STUFEN, LABOR_STUFE_MAX } from '../engine/zusatz'

interface Props {
  plan: Plan
  einst: Einstellungen
  kalk: Kalkulation
  onChange: (plan: Plan) => void
}

const delta = (n: number) => (n > 0.004 ? `+${euro(n)}` : n < -0.004 ? `−${euro(-n)}` : '±0,00 €')
const zahlDe = (n: number) => n.toLocaleString('de-DE', { maximumFractionDigits: 1, minimumFractionDigits: 1 })
export function Kostenleiste({ plan, einst, kalk, onChange }: Props) {
  const r = plan.regler
  const basis = useMemo(() => kalkulieren(ohneRegler(plan), einst), [plan, einst])
  const setzen = (teil: Partial<Regler>) => onChange({ ...plan, regler: { ...r, ...teil } })

  const min = Math.min(einst.gozFaktor, SCHWELLENWERT)
  const faktor = r.gozFaktor > min ? r.gozFaktor : Math.max(min, einst.gozFaktor)
  const xmlRef = useRef<HTMLInputElement>(null)
  const [meldungen, setMeldungen] = useState<string[]>([])
  const fl = fremdlaborVon(plan)
  const nEigen = kalk.labor.filter((z) => z.labor !== 'fremd').length
  const nFremd = kalk.labor.filter((z) => z.labor === 'fremd').length
  const nAuftrag = kalk.labor.filter((z) => z.labor === 'fremd' && !z.material).length
  const fremdGewaehlt = plan.labor === 'gewerbe'
  const laborWechseln = (labor: Laborwahl) => { setMeldungen([]); onChange(laborUmstellen(plan, labor)) }
  const fremdlaborSetzen = (teil: Partial<typeof fl>) => onChange({ ...plan, fremdlabor: { ...fl, ...teil } })

  function xmlErstellen() {
    const an = fl.auftragsnummer || auftragsnummerErzeugen(plan, einst)
    if (!fl.auftragsnummer) fremdlaborSetzen({ auftragsnummer: an })
    herunterladen(new Blob([laborXmlErstellen(plan, kalk, einst, an)], { type: 'application/xml' }), `${an}.xml`)
    setMeldungen([
      `Labor-Auftrag ${an}.xml erstellt (${nAuftrag} Positionen, Format Laborabrechnungsdaten ${XML_VERSION}). An das Labor senden; dessen Kostenvoranschlag/Rechnung als XML wieder einlesen.`,
      ...(!einst.praxis.zahnarztNr || !einst.praxis.plz ? ['Für die Standortnummer der Auftragsnummer fehlen Zahnarzt-Nr. und/oder Praxis-PLZ (Praxis & Preise) – es wurden Nullen verwendet.'] : []),
    ])
  }

  function xmlEinlesen(f: File | undefined) {
    if (!f) return
    f.text().then((t) => {
      const x = laborXmlLesen(t)
      if (x.fehler.length) {
        setMeldungen(['Labor-XML nicht übernommen:', ...x.fehler])
        return
      }
      const u = laborXmlUebernehmen(plan, x, f.name, einst)
      onChange(u.plan)
      setMeldungen(u.meldungen)
    })
    if (xmlRef.current) xmlRef.current.value = ''
  }

  const geaendert = r.gozStufe > 0 || r.gozFaktor > 0 || r.laborStufe > 0 || r.laborAufschlag !== 0 || r.aus.length > 0

  return (
    <div className="kostenleiste">
      <section className="kl-block kl-zahnarzt">
        <h4>Zahnärztliches Honorar <span>GOZ</span></h4>
        <label className="regler" title="Zusatzleistungen nur berechnen, wenn sie tatsächlich erbracht werden.">
          <span className="regler-kopf">Zusätzliche GOZ-Leistungen <b>Stufe {r.gozStufe}</b> <small>{GOZ_STUFEN[r.gozStufe].titel}</small></span>
          <input type="range" min={0} max={GOZ_STUFE_MAX} step={1} value={r.gozStufe} onChange={(ev) => setzen({ gozStufe: Number(ev.target.value) })} />
        </label>
        <label className="regler" title={faktor > SCHWELLENWERT ? 'Über 2,3: Begründung je Position (§ 10 GOZ); max. 3,5 ohne Vereinbarung (§ 2 GOZ).' : 'Bis 2,3 ohne Begründung. Einzeln angepasste Faktoren bleiben erhalten.'}>
          <span className="regler-kopf">GOZ-Faktor erhöhen <b>{zahlDe(faktor)}</b></span>
          <input type="range" min={min} max={HOECHSTSATZ} step={0.1} value={faktor} list="goz-marken"
            onChange={(ev) => { const v = Number(ev.target.value); setzen({ gozFaktor: v <= einst.gozFaktor ? 0 : v }) }} />
          <datalist id="goz-marken"><option value={SCHWELLENWERT} /><option value={HOECHSTSATZ} /></datalist>
        </label>
        <dl className="kl-werte">
          <dt>Honorar ({kalk.honorar.length})</dt><dd>{euro(kalk.summeHonorar)} <i>{delta(kalk.summeHonorar - basis.summeHonorar)}</i></dd>
        </dl>
      </section>

      <section className="kl-block kl-labor">
        <h4>Laborleistungen <span>BEB</span></h4>
        <div className="kl-laborwahl" title="Wer fertigt die Laborarbeiten? Einzelne Positionen lassen sich unter „Leistungen“ mit →E / →F verschieben.">
          <span>Laborarbeiten</span>
          <button className={!fremdGewaehlt && !nFremd ? 'aktiv' : ''} onClick={() => laborWechseln('praxis')}>Eigenlabor</button>
          <button className={fremdGewaehlt && !nEigen ? 'aktiv' : ''} onClick={() => laborWechseln('gewerbe')}>Fremdlabor</button>
          {nEigen > 0 && nFremd > 0 && <small>gemischt</small>}
        </div>
        <label className="regler">
          <span className="regler-kopf">Laborqualität <b>Stufe {r.laborStufe}</b> <small>{LABOR_STUFEN[r.laborStufe].titel}</small></span>
          <input type="range" min={0} max={LABOR_STUFE_MAX} step={1} value={r.laborStufe} onChange={(ev) => setzen({ laborStufe: Number(ev.target.value) })} />
        </label>
        <label className="regler" title="Einzeln eingetragene Preise werden vom Auf-/Abschlag nicht verändert.">
          <span className="regler-kopf">Preise BEB <b>{r.laborAufschlag > 0 ? '+' : ''}{r.laborAufschlag} %</b> <small>{r.laborAufschlag < 0 ? 'Abschlag' : 'Aufschlag'} auf die Preisliste</small></span>
          <input type="range" min={LABOR_AUFSCHLAG_MIN} max={LABOR_AUFSCHLAG_MAX} step={1} value={r.laborAufschlag} disabled={!kalk.labor.length}
            onChange={(ev) => setzen({ laborAufschlag: Number(ev.target.value) })} />
        </label>
        <dl className="kl-werte">
          <dt>Labor netto ({kalk.labor.length})</dt><dd>{euro(kalk.summeLaborNetto)} <i>{delta(kalk.summeLaborNetto - basis.summeLaborNetto)}</i></dd>
          <dt>MwSt. {einst.mwst} %</dt><dd>{euro(kalk.mwst)}</dd>
          {nEigen > 0 && nFremd > 0 && <><dt>davon Eigenlabor ({nEigen})</dt><dd>{euro(kalk.eigenNetto + kalk.eigenMwst)}</dd></>}
          {kalk.summeMaterial !== 0 && <><dt>Material</dt><dd>{euro(kalk.summeMaterial)}</dd></>}
        </dl>
      </section>

      {(nFremd > 0 || fremdGewaehlt || fl.import) && (
        <section className="kl-block kl-fremd">
          <h4>Fremdlabor <span>gewerblich · XML {XML_VERSION}</span></h4>
          <div className="kl-zeile">
            <input className="kl-name" placeholder="Name des Labors" value={fl.name} onChange={(ev) => fremdlaborSetzen({ name: ev.target.value })} />
          </div>
          <div className="kl-zeile kl-an" title="Auftragsnummer nach KZBV-Vorgabe (Standort-Pseudonym-ZE-Plan-lfd. Nr.-Prüfziffer)">
            Auftrag <code>{fl.auftragsnummer || '– noch nicht erstellt –'}</code>
          </div>
          <div className="kl-zeile">
            <button onClick={xmlErstellen} disabled={!nAuftrag}>⬇ Auftrag als XML</button>
            <input ref={xmlRef} type="file" accept=".xml" hidden onChange={(ev) => xmlEinlesen(ev.target.files?.[0])} />
            <button onClick={() => xmlRef.current?.click()} title="Kostenvoranschlag oder Rechnung des Fremdlabors (Laborabrechnungsdaten als XML) hochladen">⬆ Labor-XML einlesen</button>
          </div>
          <dl className="kl-werte">
            <dt>Fremdlabor netto ({nFremd})</dt><dd>{euro(kalk.fremdNetto)} <i>{delta(kalk.fremdNetto - basis.fremdNetto)}</i></dd>
            <dt>MwSt. {einst.mwst} %</dt><dd>{euro(kalk.fremdMwst)}</dd>
            <dt className="kl-summe">Fremdlabor</dt><dd className="kl-summe">{euro(kalk.fremdNetto + kalk.fremdMwst)}</dd>
          </dl>
          <p className={`regler-info ${fl.import ? 'ok' : nFremd ? 'begruendung' : ''}`}>
            {fl.import
              ? `✓ Preise aus Labor-XML: Rechnung ${fl.import.rechnungsnummer} vom ${fl.import.lieferdatum}${fl.import.software ? ` (${fl.import.software})` : ''}`
              : nFremd ? 'Vorläufig: Preisliste des Labors bzw. BEB-Liste – Kostenvoranschlag des Labors als XML einlesen.' : 'Keine Fremdlabor-Positionen.'}
          </p>
          {fl.import && (
            <button className="sekundaer klein-btn" title="Die Zeilen der Rechnung entfernen; die Planung rechnet die Laborleistungen wieder mit vorläufigen Preisen"
              onClick={() => { onChange(rechnungVerwerfen(plan)); setMeldungen([]) }}>Rechnung verwerfen</button>
          )}
          {meldungen.length > 0 && <ul className="kl-meldungen">{meldungen.map((m) => <li key={m}>{m}</li>)}</ul>}
        </section>
      )}

      <section className="kl-block kl-summenblock">
        <h4>Gesamt</h4>
        <dl className="kl-werte">
          <dt>Honorar</dt><dd>{euro(kalk.summeHonorar)}</dd>
          <dt>Labor + Material</dt><dd>{euro(kalk.summeLaborNetto + kalk.mwst + kalk.summeMaterial)}</dd>
          <dt className="kl-summe">Gesamt</dt><dd className="kl-summe">{euro(kalk.gesamt)} <i>{delta(kalk.gesamt - basis.gesamt)}</i></dd>
        </dl>
        {geaendert && <button className="sekundaer klein-btn" onClick={() => setzen({ gozStufe: 0, gozFaktor: 0, laborStufe: 0, laborAufschlag: 0, aus: [] })}>Regler zurücksetzen</button>}
      </section>
    </div>
  )
}
