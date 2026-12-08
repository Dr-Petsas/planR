import { useRef, useEffect, useMemo, useState } from 'react'
import { parKi, kiZeilen } from './kiPlan'
import { planKiHoeren } from './arbeitFenster'
import { Summenkopf } from './components/Summenkopf'
import { Pruefmodul } from './components/Pruefmodul'
import { euro, rechnen } from './engine/par'
import { neuerPlan, nummerFormat, planMigrieren, useEinstellungen, usePlan, usePlanAblage } from './store'
import { mitPatient, neuAusAdresse, neuLauf, patientName, type Patient as Anmeldung } from './stammdaten'
import { useDatenVersion } from './components/Listen'
import { ungespeichert } from './ablage'
import type { Plan } from './types'
import Patient from './components/Patient'
import Befund from './components/Befund'
import Leistungen from './components/Leistungen'
import Einstellungen from './components/Einstellungen'
import Regler from './components/Regler'
import Dokument from './components/Dokument'
import { AblageKnoepfe, Sperrhinweis } from './components/Ablage'
import { VersandKnopf } from './components/Versenden'
import { MandantKarte, MandantName } from './components/Mandant'
import { PlanrLeiste, PlanrZurueck } from './PlanrZurueck'
import { ReglerKlappe, Seitenleiste } from './components/Handy'

type Reiter = 'patient' | 'befund' | 'planung' | 'einstellungen'

const REITER: { id: Reiter; label: string }[] = [
  { id: 'patient', label: 'Patient' },
  { id: 'befund', label: 'Zahnschema' },
  { id: 'planung', label: 'Leistungen' },
  { id: 'einstellungen', label: 'Einstellungen' },
]

const hatInhalt = (p: Plan) => Boolean(patientName(p.patient) || p.diagnose || p.cpt.length || p.zusatz.length)

/** „Neuer Plan für …“ aus der PlanR-Übersicht (?neu=1#patient=…) */
let neuAuftrag = neuAusAdresse()

export default function App() {
  const [einst, setEinst] = useEinstellungen()
  const [plan, setPlan] = usePlan(einst)
  const ablage = usePlanAblage()
  const [reiter, setReiter] = useState<Reiter>('befund')
  const datenVersion = useDatenVersion()

  const rechnung = useMemo(() => rechnen(plan), [plan, datenVersion])
  const daten = { nummer: plan.nummer, patient: patientName(plan.patient), betrag: rechnung.gesamt, plan }
  const eintrag = ablage.eintrag(plan.nummer)
  const offen = ungespeichert(plan, eintrag)
  const gesperrt = eintrag?.status === 'freigegeben'

  const kiStand = useRef({ plan, gesperrt, einst })
  useEffect(() => { kiStand.current = { plan, gesperrt, einst } })
  useEffect(() => planKiHoeren(parKi(() => kiStand.current, (neu) => setPlan(neu))), [setPlan])
  const pruefZeilen = useMemo(() => kiZeilen(rechnung, plan), [rechnung, plan])

  const sichern = () => { if (offen && !gesperrt && hatInhalt(plan)) ablage.speichern(daten) }
  const neu = (patient?: Partial<Anmeldung> | null) => {
    sichern()
    const lauf = neuLauf(einst.naechsteNummer)
    setPlan(mitPatient(neuerPlan(nummerFormat(lauf), einst), patient))
    setEinst({ ...einst, naechsteNummer: lauf + 1 })
    setReiter('patient')
  }
  useEffect(() => {
    if (neuAuftrag === undefined) return
    const p = neuAuftrag
    neuAuftrag = undefined
    neu(p)
  }, [])
  const oeffnen = (p: Plan) => {
    sichern()
    setPlan(planMigrieren(p, einst))
    setReiter('planung')
  }

  return (
    <>
      <PlanrLeiste punkte={REITER.map((r) => ({ id: r.id, text: r.label }))} aktiv={reiter} onWahl={(id) => setReiter(id as Reiter)} versand />
      <div className="kopfbereich">
        <header className="kopfleiste">
          <div className="marke">
            <PlanrZurueck />
            <div className="logo">PA</div>
            <div>
              <div className="titel">Privat-PAR-Planer <MandantName /></div>
              <div className="sub">Parodontitistherapie nach GOZ mit Analogleistungen</div>
            </div>
          </div>
          <AblageKnoepfe ablage={ablage} daten={daten} eintrag={eintrag} offen={offen} onNeu={() => neu()} onNummer={(nummer) => setPlan({ ...plan, nummer })} neuText="Neuer Plan" onLaden={oeffnen}
            extra={<VersandKnopf anschreiben={{ patient: plan.patient, praxis: einst.praxis, nummer: plan.nummer, betrag: rechnung.gesamt, thema: 'Parodontitisbehandlung' }} vorher={sichern} />} />
        </header>
        <Summenkopf gesamt={rechnung.gesamt} honorar={rechnung.honorar} labor={rechnung.material} laborName="Material" euro={euro} />
        <Seitenleiste>
          <Pruefmodul positionen={pruefZeilen} eigene={rechnung.warnungen.map((text) => ({ stufe: 'warnung' as const, text }))} hinweise={rechnung.hinweise} begruendung />
          {(reiter === 'planung' || reiter === 'befund') && (
            <ReglerKlappe>
              <fieldset className="sperre" disabled={gesperrt}>
                <Regler plan={plan} setPlan={setPlan} einst={einst} setEinst={setEinst} rechnung={rechnung} />
              </fieldset>
            </ReglerKlappe>
          )}
        </Seitenleiste>
      </div>

      <div className="arbeitsflaeche">
        <div className="editor">
          <div className="reiter">
            {REITER.map((r, i) => (
              <button key={r.id} className={reiter === r.id ? 'aktiv' : ''} onClick={() => setReiter(r.id)}>
                <span className="schritt">{i + 1}</span>
                {r.label}
              </button>
            ))}
          </div>

          {reiter !== 'einstellungen' && <Sperrhinweis eintrag={eintrag} />}

          {reiter === 'patient' && (
            <>
              <fieldset className="sperre" disabled={gesperrt}>
                <Patient plan={plan} setPlan={setPlan} />
              </fieldset>
            </>
          )}

          {reiter === 'befund' && (
            <fieldset className="sperre" disabled={gesperrt}>
              <Befund plan={plan} setPlan={setPlan} />
            </fieldset>
          )}

          {reiter === 'planung' && (
            <fieldset className="sperre" disabled={gesperrt}>
              <Leistungen plan={plan} setPlan={setPlan} rechnung={rechnung} />
            </fieldset>
          )}

          {reiter === 'einstellungen' && <><MandantKarte /><Einstellungen einst={einst} setEinst={setEinst} /></>}
        </div>

        <div className="vorschau">
          <Dokument plan={plan} einst={einst} rechnung={rechnung} />
        </div>
      </div>
    </>
  )
}
