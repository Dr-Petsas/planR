import { useEffect, useMemo, useRef, useState } from 'react'
import { Summenkopf } from './components/Summenkopf'
import { Zahnschema } from './components/Zahnschema'
import { Leistungen } from './components/Leistungen'
import { Kostenvoranschlag } from './components/Kostenvoranschlag'
import { Kostenleiste } from './components/Kostenleiste'
import { AbformungSchalter } from './components/AbformungFrage'
import { ImplantatFelder } from './components/ImplantatFelder'
import { ALLE_ZAEHNE } from './engine/zahnschema'
import { BEB, GENUTZTE_LISTEN, kalkulieren, euro, positionen } from './engine/berechnung'
import { pvsPlaene } from './engine/pvs'
import { PatientFelder, PraxisFelder } from './components/Stammdaten'
import { ListenKarte } from './components/Listen'
import { kronenEinheiten, werkstoffVon } from './engine/material'
import { KronenmaterialFelder } from './components/Kronenmaterial'
import { EigenlaborKatalog } from './components/EigenlaborKatalog'
import { zeKi, kiZeilen } from './kiPlan'
import { planKiHoeren } from './arbeitFenster'
import { Pruefmodul } from './components/Pruefmodul'
import { neuerPlan, planMigrieren, STANDARD_REGLER, useEinstellungen, usePlan, useZeAblage } from './store'
import { STANDARD_IMPLANTAT } from './engine/planung'
import { ungespeichert } from './ablage'
import { AblageKnoepfe, Sperrhinweis } from './components/Ablage'
import { VersandKnopf } from './components/Versenden'
import { MandantKarte, MandantName } from './components/Mandant'
import { PlanrLeiste, PlanrZurueck } from './PlanrZurueck'
import { ReglerKlappe, Seitenleiste } from './components/Handy'
import { privatAnmelden } from './arbeitPlan'
import { Befundleiste, useBefundMitPlan } from './components/Befundleiste'
import { befundZeile, datumDe } from './befund01'
import { eigenlaborMischen, praxiskatalogHolen } from './praxiskatalog'
import { fremdlaborSpeichern, useFremdlabor } from './fremdlaborListe'
import type { Einstellungen, Laborwahl, Plan } from './types'
import type { EigenPosition } from './engine/eigenlabor'
import { mitPatient, neuAusAdresse, neuLauf, patientName, type Patient } from './stammdaten'

const hatInhalt = (p: Plan) => Boolean(patientName(p.patient).trim() || Object.values(p.zaehne).some((z) => z.B || z.TP) || p.manuell.length)

type Reiter = 'patient' | 'planung' | 'leistungen' | 'praxis'

const REITER: [Reiter, string][] = [
  ['patient', 'Patient'],
  ['planung', 'Befund & Planung'],
  ['leistungen', 'Leistungen'],
  ['praxis', 'Praxis & Preise'],
]

/** „Neuer Plan für …“ aus der PlanR-Übersicht (?neu=1#patient=…) */
let neuAuftrag = neuAusAdresse()

export default function App() {
  const [gespeichert, setEinst] = useEinstellungen()
  // Preisliste des Fremdlabors: eine Liste je Praxis, dieselbe wie im HKP-Planer
  const fremdListe = useFremdlabor()
  const einst = useMemo(() => ({ ...gespeichert, fremdlabor: fremdListe }), [gespeichert, fremdListe])
  const [plan, setPlan] = usePlan(einst.naechsteNummer)
  const [reiter, setReiter] = useState<Reiter>('planung')
  const nummerRef = useRef(einst.naechsteNummer)
  const laborRef = useRef(einst.labor)
  useEffect(() => { nummerRef.current = einst.naechsteNummer; laborRef.current = einst.labor })
  useEffect(() => {
    const auf = (ev: MessageEvent) => {
      if (ev.origin !== location.origin) return
      const daten = ev.data as { type?: string; schema?: { B?: Record<string, string>; TP?: Record<string, string>; planart?: string }; positionen?: { ebene?: string; nr?: string; zahn?: string; anzahl?: number; faktor?: number }[] } | null
      if (!daten || daten.type !== 'planr-probe' || !daten.schema) return
      const zaehne: Plan['zaehne'] = {}
      for (const [zahn, befund] of Object.entries(daten.schema.B ?? {})) zaehne[zahn] = { B: befund, TP: daten.schema.TP?.[zahn] ?? '' }
      const manuell: Plan['manuell'] = []
      for (const [i, p] of (daten.positionen ?? []).entries()) {
        const ebene = p.ebene === 'BEB' || p.ebene === 'MAT' || p.ebene === 'GOZ' || p.ebene === 'GOAE' ? p.ebene : null
        if (!ebene) continue
        manuell.push({ id: `blatt-${i}`, ebene, nr: p.nr ?? '', zahn: p.zahn ?? '', anzahl: p.anzahl && p.anzahl > 0 ? p.anzahl : 1, ...(p.faktor ? { faktor: p.faktor } : {}), auto: false })
      }
      const implant = daten.schema.planart === 'privat-impl'
      setPlan({
        ...neuerPlan(nummerRef.current), ...(laborRef.current ? { labor: laborRef.current } : {}),
        zaehne,
        manuell,
        implantat: implant ? { ...STANDARD_IMPLANTAT, abutment: 'keramik' } : STANDARD_IMPLANTAT,
        regler: { ...STANDARD_REGLER, gozFaktor: 2.3, laborStufe: implant ? 2 : 1 },
      })
      setReiter('leistungen')
    }
    window.addEventListener('message', auf)
    if (window.parent !== window) window.parent.postMessage({ type: 'planr-probe-bereit' }, location.origin)
    return () => window.removeEventListener('message', auf)
  }, [setPlan])
  useEffect(() => {
    let aus = false
    praxiskatalogHolen().then((k) => {
      if (aus || !k) return
      setEinst((e) => {
        const stand = { pvs: k.pvs, stand: k.stand, anzahl: k.eigenlabor.length }
        if (e.praxiskatalog?.stand === stand.stand && e.praxiskatalog.anzahl === stand.anzahl) return e
        return { ...e, eigenlabor: eigenlaborMischen(e.eigenlabor ?? [], k), praxiskatalog: stand }
      })
    })
    return () => { aus = true }
  }, [setEinst])
  const kalk = useMemo(() => kalkulieren(plan, einst), [plan, einst])
  useEffect(() => {
    if (window.parent === window) return
    window.parent.postMessage({
      type: 'planr-probe-stand',
      stand: {
        regler: { privatStufe: plan.regler.laborStufe, gozFaktor: plan.regler.gozFaktor || einst.gozFaktor },
        nachher: {
          gesamt: kalk.gesamt, eigenanteil: kalk.gesamt, festzuschuss: 0,
          honorar: Math.round(kalk.summeHonorar * 100) / 100,
          material: Math.round((kalk.summeLaborNetto + kalk.mwst + kalk.summeMaterial) * 100) / 100,
        },
      },
    }, location.origin)
  }, [plan, kalk, einst.gozFaktor])
  const ablage = useZeAblage()
  const daten = { nummer: plan.nummer, patient: patientName(plan.patient), betrag: kalk.gesamt, plan, pvs: pvsPlaene(plan, kalk) }
  const eintrag = ablage.eintrag(plan.nummer)
  const offen = ungespeichert(plan, eintrag)
  const gesperrt = eintrag?.status === 'freigegeben'
  const planRef = useRef(plan)
  const sperreRef = useRef(gesperrt)
  useEffect(() => { planRef.current = plan; sperreRef.current = gesperrt })
  useEffect(() => privatAnmelden(
    () => ({ plan: planRef.current, gesperrt: sperreRef.current }),
    (neu) => setPlan(neu),
  ), [setPlan])
  const einstKi = useRef(einst)
  useEffect(() => { einstKi.current = einst })
  useEffect(() => planKiHoeren(zeKi(
    () => ({ plan: planRef.current, gesperrt: sperreRef.current, einst: einstKi.current }),
    (neu) => setPlan(neu),
  )), [setPlan])
  const pruefZeilen = useMemo(() => kiZeilen(kalk), [kalk])
  const sichern = () => { if (offen && !gesperrt && hatInhalt(plan)) ablage.speichern(daten) }
  useBefundMitPlan(!gesperrt)
  const neu = (patient?: Partial<Patient> | null) => {
    sichern()
    const nr = neuLauf(einst.naechsteNummer + 1)
    setEinst({ ...gespeichert, naechsteNummer: nr })
    setPlan(mitPatient({ ...neuerPlan(nr), ...(einst.labor ? { labor: einst.labor } : {}) }, patient))
    setReiter(patient?.name && patient.geburtsdatum ? 'planung' : 'patient')
  }
  useEffect(() => {
    if (neuAuftrag === undefined) return
    const p = neuAuftrag
    neuAuftrag = undefined
    neu(p)
  }, [])
  const oeffnen = (p: Plan) => {
    sichern()
    setPlan(planMigrieren(p))
    setReiter('planung')
  }
  const tp = (z: string) => (plan.zaehne[z]?.TP ?? '').trim().toUpperCase()
  const implantate = ALLE_ZAEHNE.filter((z) => /^S(K|T|O)/.test(tp(z)))
  const implantologieExport = () => {
    const daten = {
      app: 'privat-ze' as const,
      nummer: plan.nummer,
      datum: plan.datum,
      betrag: kalk.gesamt,
      zusammenfassung: `Implantatgetragene Suprakonstruktion: ${implantate.length} Pfeiler (${implantate.join(', ')}).`,
      implantate: implantate.map((z) => ({ zahn: z, art: tp(z) })),
    }
    const url = URL.createObjectURL(new Blob([JSON.stringify(daten, null, 2)], { type: 'application/json' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `${plan.nummer || 'ze-plan'}-implantologie.json`
    a.click()
    URL.revokeObjectURL(url)
  }
  const geplant = ALLE_ZAEHNE.some((z) => tp(z))
  const herausnehmbar = ALLE_ZAEHNE.some((z) => /^(S?EO?|SO|S?T)/.test(tp(z)))
  const einheiten = useMemo(() => kronenEinheiten(positionen(plan).positionen.filter((p) => p.ebene === 'BEB')), [plan])
  const werkstoffe = plan.werkstoffe ?? {}
  const materialOffen = einheiten.filter((e) => !werkstoffVon(e, werkstoffe).gewaehlt).length

  return (
    <div className="app">
      <PlanrLeiste punkte={REITER.map(([id, text]) => ({ id, text }))} aktiv={reiter} onWahl={(id) => setReiter(id as Reiter)} versand />
      <div className="kopfbereich">
        <header className="kopfleiste">
          <div className="marke">
            <PlanrZurueck />
            <span className="logo">ZE</span>
            <div>
              <div className="titel">Privat-ZE-Planer <MandantName /></div>
              <div className="sub">Kostenvoranschlag Zahnersatz · GOZ &amp; BEB</div>
            </div>
          </div>
          {implantate.length > 0 && <button className="sekundaer" onClick={implantologieExport} title="Implantatpositionen als Datei für den Implantologie-Planer exportieren">Für Implantologie exportieren</button>}
          <AblageKnoepfe ablage={ablage} daten={daten} eintrag={eintrag} offen={offen} onNeu={() => neu()} onNummer={(nummer) => setPlan((p) => ({ ...p, nummer }))} neuText="Neuer Kostenvoranschlag" onLaden={oeffnen}
            extra={<VersandKnopf anschreiben={{ patient: plan.patient, praxis: einst.praxis, nummer: plan.nummer, betrag: kalk.gesamt, thema: 'Zahnersatz' }} vorher={sichern} />} />
        </header>
        <Summenkopf gesamt={kalk.gesamt} honorar={kalk.summeHonorar} labor={kalk.summeLaborNetto + kalk.mwst + kalk.summeMaterial} euro={euro} />
        <Seitenleiste>
          <ReglerKlappe>
            <fieldset className="sperre" disabled={gesperrt}>
              <Kostenleiste plan={plan} einst={einst} kalk={kalk} onChange={setPlan} />
            </fieldset>
          </ReglerKlappe>
          <Pruefmodul positionen={pruefZeilen} hinweise={kalk.hinweise} begruendung />
        </Seitenleiste>
      </div>

      <main className="arbeitsflaeche">
        <section className="editor">
          <nav className="reiter">
            {REITER.map(([id, label], i) => (
              <button key={id} className={reiter === id ? 'aktiv' : ''} onClick={() => setReiter(id)}>
                <span className="schritt">{i + 1}</span>{label}
              </button>
            ))}
          </nav>

          {reiter !== 'praxis' && <Sperrhinweis eintrag={eintrag} />}

          {reiter === 'patient' && (
            <>
              <fieldset className="sperre" disabled={gesperrt}><PatientForm plan={plan} onChange={setPlan} /></fieldset>
            </>
          )}

          {reiter === 'planung' && (
            <fieldset className="sperre" disabled={gesperrt}>
            <div className="block">
              <h3>Befund und Planung</h3>
              <Befundleiste patient={plan.patient} zeile={plan.zaehne} planId={plan.nummer} auto={!gesperrt}
                hinweis="Befundzeile (B) durch den aktuellen 01 ersetzen – die Planung bleibt"
                onUebernehmen={(b) => setPlan((p) => ({ ...p, zaehne: befundZeile(p.zaehne, b, () => ({ B: '', TP: '' })) }))} />
              <p className="hilfe">Befund (Kleinbuchstaben) und Planung (Großbuchstaben) mit den bekannten Kürzeln eintragen – z. B. Befund <b>kw</b>, Planung <b>KM</b>; Lücke <b>f</b> mit <b>BM</b>; Implantat <b>SKM</b>. Der Befund kommt aus dem Praxisprogramm (01), sobald Name und Geburtsdatum stehen. Es gibt keine Regelversorgung: geplant und berechnet wird genau, was eingetragen ist.</p>
              <Zahnschema zaehne={plan.zaehne} onChange={(zaehne) => setPlan({ ...plan, zaehne })} />
              <div className="optionen">
                <button className="sekundaer klein-btn" onClick={() => confirm('Zahnschema leeren?') && setPlan({ ...plan, zaehne: {} })}>Zahnschema leeren</button>
              </div>
              {geplant && (
                <div className="abformung-block">
                  <h4>Abformung {!plan.abformung && <span className="offen-text">noch offen</span>} {herausnehmbar && <small>Kombinationsarbeit: zweimal – Zähne bzw. Primärkronen, danach Scan oder Überabdruck für den herausnehmbaren Teil</small>}</h4>
                  <AbformungSchalter wahl={plan} mitProthese={herausnehmbar} onChange={(wahl) => setPlan({ ...plan, ...wahl })} />
                </div>
              )}
              {einheiten.length > 0 && (
                <div className="km-block">
                  <h4>Kronenmaterial {materialOffen > 0 && <span className="offen-text">{materialOffen} offen</span>} <small>Legierung bzw. Keramik je Einheit – mit mittleren Marktpreisen berechnet</small></h4>
                  <KronenmaterialFelder einheiten={einheiten} wahl={werkstoffe} onChange={(w) => setPlan({ ...plan, werkstoffe: w })} />
                </div>
              )}
              {implantate.length > 0 && (
                <div className="impl-block">
                  <h4>Implantatprothetik <small>Implantat {implantate.join(', ')} – GOZ 9050 ×2, Abformung, Abutment und Implantatteile</small></h4>
                  <ImplantatFelder wert={plan.implantat} abformung={plan.abformung} onChange={(implantat) => setPlan({ ...plan, implantat })} />
                </div>
              )}
              <Hinweise liste={kalk.hinweise} />
            </div>
            </fieldset>
          )}

          {reiter === 'leistungen' && (
            <fieldset className="sperre" disabled={gesperrt}>
              <Hinweise liste={kalk.hinweise} />
              <Leistungen plan={plan} kalk={kalk} gozFaktor={einst.gozFaktor} eigenlabor={einst.eigenlabor ?? []} onChange={setPlan} />
              <div className="block">
                <h3>Bemerkung im Kostenvoranschlag</h3>
                <textarea rows={3} value={plan.bemerkung} onChange={(e) => setPlan({ ...plan, bemerkung: e.target.value })} placeholder="z. B. Farbe, Material, Behandlungsablauf …" />
              </div>
            </fieldset>
          )}

          {reiter === 'praxis' && <><MandantKarte /><PraxisForm einst={gespeichert} fremdlabor={fremdListe} onChange={setEinst} /></>}
        </section>

        <section className="vorschau">
          <Kostenvoranschlag plan={plan} einst={einst} kalk={kalk} />
        </section>
      </main>
    </div>
  )
}

function Hinweise({ liste }: { liste: string[] }) {
  if (!liste.length) return null
  return <ul className="hinweise">{liste.map((h) => <li key={h}>{h}</li>)}</ul>
}

function Feld({ label, wert, onChange, typ = 'text', breit }: { label: string; wert: string | number; onChange: (v: string) => void; typ?: string; breit?: boolean }) {
  return (
    <label className={`feld ${breit ? 'breit' : ''}`}>
      <span>{label}</span>
      <input type={typ} value={wert} step={typ === 'number' ? 'any' : undefined} onChange={(e) => onChange(e.target.value)} />
    </label>
  )
}

function PatientForm({ plan, onChange }: { plan: Plan; onChange: (p: Plan) => void }) {
  return (
    <div className="block">
      <h3>Patient</h3>
      <PatientFelder art="privat" patient={plan.patient} onChange={(patient) => onChange({ ...plan, patient })} />
      <h3>Kostenvoranschlag</h3>
      <div className="formular">
        <Feld label="Nummer" wert={plan.nummer} onChange={(v) => onChange({ ...plan, nummer: v })} />
        <Feld label="Datum" typ="date" wert={plan.datum} onChange={(v) => onChange({ ...plan, datum: v })} />
      </div>
    </div>
  )
}

function PraxisForm({ einst, fremdlabor, onChange }: { einst: Einstellungen; fremdlabor: EigenPosition[]; onChange: (e: Einstellungen) => void }) {
  return (
    <div className="block">
      <h3>Praxis (Briefkopf)</h3>
      <PraxisFelder art="privat" praxis={einst.praxis} onChange={(praxis) => onChange({ ...einst, praxis })} />
      <div style={{ marginTop: 14 }}><ListenKarte listen={GENUTZTE_LISTEN} /></div>
      {einst.praxiskatalog && (
        <p className="klein">
          Laborpositionen aus {einst.praxiskatalog.pvs} (Stand {datumDe(einst.praxiskatalog.stand)}): {einst.praxiskatalog.anzahl} Positionen mit
          Praxispreisen. PlanR ordnet sie den BEB-Leistungsschritten zu (nach Scan die gefräste, nach Abdruck die gegossene Variante);
          ohne passende Praxisposition gilt der BEB-Preis der Liste.
        </p>
      )}
      <EigenlaborKatalog
        katalog={einst.eigenlabor ?? []} onChange={(k) => onChange({ ...einst, eigenlabor: k })}
        bebText={(nr) => BEB.get(nr.trim().padStart(4, '0'))?.text}
      />
      <h3 style={{ marginTop: 18 }}>Labor</h3>
      <div className="formular">
        <label className="feld breit">
          <span>Laborarbeiten neuer Kostenvoranschläge</span>
          <select value={einst.labor ?? 'praxis'} onChange={(e) => onChange({ ...einst, labor: e.target.value as Laborwahl })}>
            <option value="praxis">Eigenlabor (Praxislabor)</option>
            <option value="gewerbe">Fremdlabor (gewerblich · Preise aus Preisliste bzw. Labor-XML)</option>
          </select>
        </label>
      </div>
      <p className="klein">Im Kostenvoranschlag lässt sich das Labor je Plan und je Position umstellen (Regler „Laborarbeiten“, →E / →F unter „Leistungen“).</p>
      <EigenlaborKatalog
        art="fremd" katalog={fremdlabor} onChange={fremdlaborSpeichern}
        bebText={(nr) => BEB.get(nr.trim().padStart(4, '0'))?.text}
      />
    </div>
  )
}
