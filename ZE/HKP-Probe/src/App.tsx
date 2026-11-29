import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { Einstellungen, HkpPlan, Preisliste } from '@kern/types'
import { usePlan, leererPlan, planNormalisieren, probeAktiv } from './store/plan'
import { planAusSchema, probeHoren, zuschussAbgleich } from './probeImport'
import { blattUebernehmen, ohneBlatt, originalErgebnis, planSchluessel, type BlattStand } from './probeOriginal'
import { AUTO, GENUTZTE_LISTEN, kzvBereich, LISTEN_ORDNER, stichtag, usePreislisten, TYP_NAMEN } from './store/preislisten'
import { getPraxis, usePraxis } from './store/praxis'
import type { Praxis } from './stammdaten'
import { PraxisFelder } from './components/Stammdaten'
import { ListenKarte } from './components/Listen'
import { KZVEN, kzvNachNr } from '@kern/data/kzv'
import { ListenStand } from './components/ListenStand'
import { berechnen, type Listen } from '@kern/engine/berechnung'
import { listenFuer, planMitKatalog } from '@kern/clara'
import { regelOptionen, regelversorgungErmitteln, therapieAnwenden } from '@kern/engine/regeln'
import { planungAmtlich } from '@kern/engine/tpAmtlich'
import { privatStufeAnwenden, regelUebernehmen } from '@kern/engine/aufwertung'
import { implantateErfasst } from '@kern/engine/implantat'
import { relevanzErmitteln } from '@kern/engine/relevanz'
import { AbformungFrage } from './components/ImplantatAngaben'
import { Teil1 } from './components/Teil1'
import { Teil2 } from './components/Teil2'
import { Anlage, Eigenlaborbeleg } from './components/Anlagen'
import { Positionen } from './components/Positionen'
import { Preislisten } from './components/Preislisten'
import { PreisRegler } from './components/PreisRegler'
import { euro } from './format'
import { EigenlaborKatalog } from './components/EigenlaborKatalog'
import { eigenlaborLesen, eigenlaborSpeichern, useEigenlabor } from './store/eigenlabor'
import { fremdlaborLesen, fremdlaborSpeichern, useFremdlabor } from './store/fremdlabor'
import { praxiskatalogAbgleichen, usePraxiskatalog, usePraxisKatalogVoll } from './store/praxiskatalog'
import { RegisterLeiste, RegisterSeite } from './components/Register'
import { useLinkAbgleich, useRegisterAbgleich, type LinkEintrag } from './store/registerAbgleich'
import { katalogeAnMas, MasVerbindung } from './components/MasVerbindung'
import { MandantKarte, MandantName } from './components/Mandant'
import { PlanrLeiste, PlanrZurueck } from './PlanrZurueck'
import { VersandKnopf } from './components/Versenden'
import { hkpAnmelden } from './arbeitPlan'
import { geloescht, RueckgaengigLeiste } from './rueckgaengig'
import { regelversorgungPlanen } from '@kern/engine/aufwertung'
import { aktivSetzen, hkpPerLink, planStand, registerStatusSetzen, useAktiv, verbindungBereit, verbunden, type HkpStatus, type LinkZugang } from './store/register'
import { LIVE_TITEL, PHASE_TEXT, liveAbonnieren, liveModus, liveSchritte, type LiveStand } from './store/live'
import { patientAusFragment } from './stammdaten'
import { AktuellerBefundLeiste } from './components/Befund01'

/** Gesamtdauer, in der ein Live-Schritt von Clara sichtbar eingetragen wird */
const LIVE_DAUER_MS = 5000

/** Breite des A4-Vordrucks (210 mm) in CSS-Pixeln */
const BLATT_BREITE_PX = 793.7

/** Was die Auswahl der Preislisten bestimmt (die Regler nicht) */
const listenWahl = (p: HkpPlan) => {
  const e = p.einstellungen
  return [JSON.stringify(kzvBereich(e)), stichtag(p), e.bemaListe, e.gozListe, e.belListe, e.bebListe, e.fzListe].join('|')
}

/** Neuer Plan mit den Einstellungen des bisherigen und den Nummern aus den Praxis-Stammdaten */
function neuerPlan(einstellungen: Einstellungen): HkpPlan {
  const leer = leererPlan()
  const { zahnarztNr, abrechnungsNr } = getPraxis()
  return { ...leer, einstellungen, verwaltung: { ...leer.verwaltung, zahnarztNr, abrechnungsNr } }
}

type Tab = 'teil1' | 'teil2' | 'anlage' | 'eigenlabor' | 'register' | 'preislisten' | 'einstellungen'

/** Bezeichnung in die PlanR-Kopfzeile, ohne die Speicher-Meldung. */
function bezeichnungSagen(text?: string) {
  const name = (text ?? '').trim().slice(0, 80)
  if (!name || window.parent === window) return
  window.parent.postMessage({ type: 'planr-bezeichnung', text: name }, '*')
}

export default function App() {
  const [plan, setPlan] = usePlan()
  const alle = usePreislisten()
  const [tab, setTab] = useState<Tab>('teil1')
  const [engineHinweise, setEngineHinweise] = useState<string[]>([])

  const e = plan.einstellungen
  const eigenlabor = useEigenlabor()
  const fremdlabor = useFremdlabor()
  usePraxiskatalog()
  const katalog = usePraxisKatalogVoll()
  const praxisListen = useMemo(
    () => ({ preislisten: alle, eigen: eigenlabor, fremd: fremdlabor, katalog: katalog ?? undefined }),
    [alle, eigenlabor, fremdlabor, katalog],
  )
  const lokaleListen: Listen = useMemo(
    () => listenFuer(plan, praxisListen),
    [plan.verwaltung, plan.einstellungen, praxisListen],
  )
  useEffect(() => {
    if (!katalog || probeAktiv()) return
    setPlan((p) => {
      const n = planMitKatalog(p, praxisListen)
      return n.einstellungen.labor === p.einstellungen.labor && n.positionen === p.positionen ? p : n
    })
  }, [katalog, praxisListen, setPlan])
  // Preise & Positionen aus dem PVS: beim Start und beim Zurückkehren in den Tab (höchstens jede Minute)
  useEffect(() => {
    let zuletzt = 0
    const holen = () => {
      if (document.visibilityState !== 'visible' || Date.now() - zuletzt < 60_000) return
      zuletzt = Date.now()
      void praxiskatalogAbgleichen()
    }
    holen()
    document.addEventListener('visibilitychange', holen)
    return () => document.removeEventListener('visibilitychange', holen)
  }, [])
  // Per Link geöffneter HKP: mit den Listen rechnen, mit denen MAS die Summen im Register gerechnet hat,
  // solange die Listenwahl des Plans gleich bleibt
  const [linkListen, setLinkListen] = useState<{ listen: Listen; wahl: string } | null>(null)
  const verknuepft = useAktiv()
  const [linkEintrag, setLinkEintrag] = useState<LinkEintrag | null>(null)
  useEffect(() => { if (verknuepft) { setLinkListen(null); setLinkEintrag(null) } }, [verknuepft])
  const listen = linkListen && !verknuepft && linkListen.wahl === listenWahl(plan) ? linkListen.listen : lokaleListen

  // Probe: Solange der hochgeladene Plan unverändert ist, stehen die Zahlen wie auf dem Blatt.
  const [original, setOriginal] = useState<BlattStand | null>(null)
  const imOriginal = useMemo(() => !!original && planSchluessel(plan) === original.schluessel, [plan, original])
  const ergebnis = useMemo(() => {
    const e = berechnen(plan, listen)
    return original && imOriginal ? originalErgebnis(e, original) : e
  }, [plan, listen, original, imOriginal])
  // Probe: Summen des hochgeladenen Plans, bleiben als Vergleich oben stehen.
  const blattSummen = useMemo(() => (original ? originalErgebnis(berechnen(original.plan, listen), original).summen : null), [original, listen])
  const vergleichRef = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const kopf = vergleichRef.current
    if (!kopf) return
    const passen = () => {
      const zeile = kopf.querySelector<HTMLElement>('.sv-zeile')
      if (!zeile) return
      zeile.style.transform = 'none'
      const stil = getComputedStyle(kopf)
      const frei = kopf.clientWidth - parseFloat(stil.paddingLeft) - parseFloat(stil.paddingRight)
      const braucht = zeile.offsetWidth
      const s = braucht > frei + 1 && frei > 0 ? frei / braucht : 1
      zeile.style.transform = s < 0.999 ? `scale(${s})` : ''
    }
    passen()
    const beobachter = new ResizeObserver(passen)
    beobachter.observe(kopf)
    return () => beobachter.disconnect()
  }, [blattSummen?.gesamt, blattSummen?.eigenanteil, ergebnis.summen.gesamt, ergebnis.summen.eigenanteil, imOriginal])
  const register = useRegisterAbgleich(plan, ergebnis, setPlan)
  const linkAbgleich = useLinkAbgleich(plan, linkEintrag, setLinkEintrag)
  const [linkHinweis, setLinkHinweis] = useState('')
  const [reglerOffen, setReglerOffen] = useState(() => typeof window === 'undefined' || !window.matchMedia('(max-width: 840px)').matches)

  // Leerer Plan; ein offener freier Plan wird nur nach Rückfrage verworfen
  function neuAnfangen(patient?: Partial<HkpPlan['patient']>) {
    const offen = !register.aktiv && !linkEintrag && Object.values(plan.zaehne).some((z) => z.B || z.TP)
    if (offen && !confirm('Neuen HKP anfangen? Der offene, nicht im Register gespeicherte Plan wird verworfen.')) return
    const alt = plan
    aktivSetzen(null)
    setLinkListen(null)
    setLinkEintrag(null)
    setLinkHinweis('')
    setPlan((p) => {
      const neu = neuerPlan(p.einstellungen)
      return patient ? { ...neu, patient: { ...neu.patient, ...patient } } : neu
    })
    setTab('teil1')
    if (offen) geloescht('Offener Plan verworfen', () => setPlan(alt))
  }

  // SMS-Link von Clara: ?hkp=<id>&t=<token> öffnet den HKP direkt. Mit MAS-Schlüssel verknüpft
  // (Änderungen landen im Register), sonst als freie Kopie zum Probieren mit den Reglern.
  const linkGelesen = useRef(false)
  useEffect(() => {
    if (linkGelesen.current) return
    linkGelesen.current = true
    const q = new URLSearchParams(window.location.search)
    // „Neuen Plan erstellen“ in PlanR
    if (q.get('neu') === '1') {
      const patient = patientAusFragment(window.location.hash)
      const u = new URL(window.location.href)
      u.searchParams.delete('neu')
      history.replaceState(history.state, '', u.pathname + u.search)
      neuAnfangen(patient ?? undefined)
      return
    }
    const id = q.get('hkp')
    if (!id) return
    // Adresse bleibt stehen: Zurück, Vor und Neuladen treffen denselben Plan.
    ;(async () => {
      try {
        await verbindungBereit
        if (verbunden()) {
          try {
            const h = await register.laden(id)
            bezeichnungSagen(h.versorgungText)
            setTab('teil1')
            return
          } catch { /* Schlüssel falsch o. ä. – weiter mit dem Link */ }
        }
        const zugang: LinkZugang = { id, t: q.get('t') ?? '', b: q.get('b') || undefined, c: q.get('c') ?? undefined }
        const d = await hkpPerLink(zugang)
        const h = d.hkp
        const p = planNormalisieren(JSON.parse(h.planJson || '{}'))
        aktivSetzen(null)
        setLinkListen(d.listen ? { listen: d.listen, wahl: listenWahl(p) } : null)
        setPlan(() => p)
        setLinkEintrag(zugang.b ? { zugang, version: h.version, stand: planStand(p) } : null)
        bezeichnungSagen(h.versorgungText)
        setTab('teil1')
      } catch (err) {
        const name = `${plan.patient.vorname} ${plan.patient.name}`.trim()
        setLinkHinweis(`⚠ Der HKP aus dem Link konnte nicht geladen werden (${err instanceof Error ? err.message : String(err)}). `
          + `Angezeigt wird weiter der zuletzt hier offene Plan${name ? ` (${name})` : ''} – nicht der aus der Übersicht. `
          + 'In der PlanR-Übersicht neu laden und erneut öffnen.')
      }
    })()
  }, [register, setPlan])

  // Clara plant live (?live=1): MAS meldet jeden Schritt beim Anlegen per Sprache, hier wird er
  // sichtbar eingetragen. Ein neuer Vorgang löst vorher die Register-Verknüpfung, damit kein
  // Zwischenstand in einen anderen HKP gespeichert wird; der angelegte HKP wird danach verknüpft geladen.
  const liveAn = useMemo(() => liveModus(), [])
  const [live, setLive] = useState<{ an: boolean; stand: LiveStand | null; spielt: boolean }>({ an: false, stand: null, spielt: false })
  const planRef = useRef(plan)
  const probeArt = useRef('hkp')
  const registerRef = useRef(register)
  const listenRef = useRef(listen)
  useEffect(() => {
    listenRef.current = listen
    planRef.current = plan
    registerRef.current = register
  })
  useEffect(() => {
    if (!probeAktiv() || window.parent === window) return
    const stufe = plan.einstellungen.eigenPrivatStufe ?? 0
    window.parent.postMessage({
      type: 'planr-probe-stand',
      stand: {
        regler: { privatStufe: stufe, gozFaktor: plan.einstellungen.honorarFaktor ?? 0 },
        nachher: {
          gesamt: ergebnis.summen.gesamt,
          eigenanteil: ergebnis.summen.eigenanteil,
          festzuschuss: ergebnis.summen.festzuschuss,
        },
        planart: probeArt.current,
      },
    }, location.origin)
  }, [plan, ergebnis])
  useEffect(() => {
    if (!probeAktiv()) return
    return probeHoren((schema, gebuehren, summen) => {
      const gelesen = planAusSchema(planRef.current.einstellungen, schema, gebuehren)
      const privat = schema.planart === 'privat-ze' || schema.planart === 'privat-impl' || schema.planart === 'privat'
      if (privat) {
        const stufe = schema.reglerStufe ?? (schema.planart === 'privat-impl' || schema.planart === 'privat' ? 3 : 2)
        const gehoben = schema.planart === 'privat-ze' ? privatStufeAnwenden(gelesen.plan, stufe) : null
        const plan = gehoben?.plan ?? { ...gelesen.plan, einstellungen: { ...gelesen.plan.einstellungen, eigenPrivatStufe: stufe } }
        probeArt.current = schema.planart ?? 'privat-ze'
        setOriginal(null)
        setPlan(() => plan)
        setEngineHinweise([...(gehoben?.hinweise ?? []), ...gelesen.hinweise])
        setReglerOffen(true)
        setTab('teil1')
        return
      }
      probeArt.current = schema.planart ?? 'hkp'
      const zuschuss = zuschussAbgleich(gelesen.plan, listenRef.current, summen)
      const blatt = blattUebernehmen(zuschuss.plan, listenRef.current, gebuehren, summen)
      setOriginal(blatt.original)
      setPlan(() => blatt.plan)
      setEngineHinweise([...blatt.hinweise, ...zuschuss.hinweise, ...gelesen.hinweise])
      if (schema.gozAnteil) setReglerOffen(true)
      setTab('teil1')
    })
  }, [setPlan])
  useEffect(() => hkpAnmelden(
    () => planRef.current,
    (neu, alt) => {
      setPlan(() => neu)
      geloescht('Plan angepasst', () => setPlan(() => alt))
    },
  ), [setPlan])
  useEffect(() => {
    if (!liveAn) return
    document.title = LIVE_TITEL
    let vorgang = ''
    let seq = 0
    let letzter: HkpPlan | null = null
    const schlange: { tun: HkpPlan | (() => void); ms: number }[] = []
    let uhr = 0
    const takt = () => {
      const n = schlange.shift()
      if (!n) {
        uhr = 0
        setLive((l) => ({ ...l, spielt: false }))
        return
      }
      if (typeof n.tun === 'function') n.tun()
      else { const p = n.tun; setPlan(() => p) }
      uhr = window.setTimeout(takt, n.ms)
    }
    const aus = liveAbonnieren((s) => {
      if (s.vorgang === vorgang && s.seq <= seq) return
      const neu = s.vorgang !== vorgang
      vorgang = s.vorgang
      seq = s.seq
      if (neu) {
        schlange.length = 0
        aktivSetzen(null)
        setLinkEintrag(null)
        setLinkListen(null)
        setLinkHinweis('')
        setTab('teil1')
        letzter = neuerPlan(planRef.current.einstellungen)
        schlange.push({ tun: letzter, ms: 300 })
      }
      const schritte = liveSchritte(letzter ?? planRef.current, s)
      if (schritte.length) letzter = schritte[schritte.length - 1]
      const ms = Math.min(300, Math.max(60, LIVE_DAUER_MS / Math.max(1, schritte.length)))
      schlange.push(...schritte.map((tun) => ({ tun, ms })))
      if (s.phase === 'angelegt' && s.hkpId) {
        const id = s.hkpId
        schlange.push({ tun: () => { registerRef.current.laden(id).catch(() => {}) }, ms: 0 })
      }
      setLive((l) => ({ ...l, stand: s, spielt: true }))
      if (!uhr) takt()
    }, (an) => setLive((l) => ({ ...l, an })))
    return () => {
      aus()
      window.clearTimeout(uhr)
    }
  }, [liveAn, setPlan])

  async function registerStatus(s: HkpStatus) {
    const a = register.aktiv
    if (!a) return
    if (register.geaendert) { alert('Die letzten Änderungen werden noch gespeichert – bitte einen Moment warten.'); return }
    try {
      const h = await registerStatusSetzen(a.id, a.version, s)
      aktivSetzen({ ...a, version: h.version, status: h.status })
      if (window.parent !== window) window.parent.postMessage({ type: 'planr-status', status: h.status }, '*')
    } catch (err) {
      alert(err instanceof Error ? err.message : String(err))
    }
  }

  function regelversorgungKlick() {
    const alt = plan
    const { plan: neu, hinweise } = regelversorgungPlanen(plan)
    setEngineHinweise(hinweise)
    if (neu === alt) return
    setPlan(() => neu)
    geloescht('Regelversorgung eingetragen', () => setPlan(() => alt))
  }

  function regelengine(aenderung: Partial<HkpPlan> = {}) {
    const grund = ohneBlatt(plan, original)
    const q = { ...grund, ...aenderung, zaehne: planungAmtlich({ ...grund.zaehne, ...aenderung.zaehne }) }
    const stufe = q.einstellungen.eigenPrivatStufe ?? 0
    const privat = stufe > 0 ? privatStufeAnwenden(q, stufe) : undefined
    const zaehne = privat?.plan.zaehne ?? q.zaehne
    const regel = therapieAnwenden(regelversorgungErmitteln(zaehne, regelOptionen(q)), zaehne, q)
    setPlan((roh) => {
      const p = ohneBlatt(roh, original)
      return stufe > 0 ? privatStufeAnwenden({ ...p, ...aenderung, zaehne: q.zaehne }, stufe).plan : regelUebernehmen({ ...p, ...aenderung, zaehne: q.zaehne }, regel)
    })
    setEngineHinweise([...regel.hinweise, ...(privat?.hinweise ?? [])])
  }

  const [abformungFrage, setAbformungFrage] = useState<{ implantate: string[]; mitProthese: boolean } | null>(null)
  function berechnenKlick() {
    const imp = implantateErfasst(plan.zaehne)
    if (!plan.abformung) setAbformungFrage({ implantate: imp, mitProthese: relevanzErmitteln(plan.zaehne).prothese.length > 0 })
    else regelengine()
  }

  const setEinstellung = <K extends keyof Einstellungen>(k: K, v: Einstellungen[K]) =>
    setPlan((p) => ({ ...p, einstellungen: { ...p.einstellungen, [k]: v } }))

  const probe = probeAktiv()
  const reiter = ([['teil1', 'HKP Teil 1'], ['teil2', 'HKP Teil 2'], ['anlage', 'Anlage'], ['eigenlabor', 'Eigenlabor'], ['register', 'Register'], ['preislisten', 'Preislisten'], ['einstellungen', 'Einstellungen']] as [Tab, string][])
    .filter(([id]) => !probe || (id !== 'register' && id !== 'preislisten' && id !== 'einstellungen'))
  const privatBlatt = engineHinweise.some((h) => h.startsWith('Privatplan:'))
  const pruefhinweise = privatBlatt
    ? ergebnis.hinweise.filter((h) => h.text !== 'Ein Antrag ohne Befund-Nr. für Festzuschüsse ist nicht zulässig.')
    : ergebnis.hinweise
  const fehler = pruefhinweise.filter((h) => h.stufe === 'fehler').length
  const hkpAnsicht = tab === 'teil1' || tab === 'teil2' || tab === 'anlage' || tab === 'eigenlabor'
  // Probe: Teil 1, Teil 2 und Eigenlaborbeleg stehen untereinander auf einer Seite, die Reiter springen hin.
  const blaetterZusammen = probe && (tab === 'teil1' || tab === 'teil2' || tab === 'eigenlabor')
  const ersterTab = useRef(true)
  useEffect(() => {
    if (ersterTab.current) { ersterTab.current = false; return }
    if (!blaetterZusammen) return
    document.getElementById(`blatt-${tab}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [tab, blaetterZusammen])
  const hatEigenlabor = ergebnis.positionen.some((p) => p.labor === 'eigen' && (p.ebene === 'BEL' || p.ebene === 'BEB'))

  const hauptRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = hauptRef.current
    if (!el) return
    const anpassen = () => {
      const schmal = window.matchMedia('(max-width: 840px)').matches
      const innen = Math.min(el.clientWidth, window.innerWidth)
      const roh = (innen - (schmal ? 8 : 48)) / BLATT_BREITE_PX
      const zoom = schmal ? Math.min(1, Math.max(0.32, roh)) : Math.min(1.28, Math.max(0.6, roh))
      el.style.setProperty('--blatt-zoom', zoom.toFixed(3))
    }
    anpassen()
    window.addEventListener('resize', anpassen)
    const ro = new ResizeObserver(anpassen)
    ro.observe(el)
    return () => { ro.disconnect(); window.removeEventListener('resize', anpassen) }
  }, [])

  return (
    <div className="app">
      <PlanrLeiste
        punkte={reiter.map(([id, text]) => ({ id, text }))}
        aktiv={tab}
        onWahl={(id) => setTab(id as Tab)}
        versand={!probe}
      />
      <header className="kopfleiste">
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
          <PlanrZurueck />
          <h1>HKP-Planer <span>Zahnersatz · BEMA · GOZ · BEL II · BEB</span><MandantName /></h1>
        </div>
        <nav>
          {reiter.map(([t, n]) => (
            <button key={t} className={tab === t ? 'aktiv' : ''} onClick={() => setTab(t)}>{n}</button>
          ))}
        </nav>
      </header>
      {probe ? null : <VersandKnopf
        anschreiben={{ patient: plan.patient, praxis: getPraxis(), nummer: new URLSearchParams(window.location.search).get('hkp') || '', betrag: ergebnis.summen.eigenanteil, thema: 'Heil- und Kostenplan', modul: 'hkp' }}
        seiten={() => [...document.querySelectorAll<HTMLElement>('.hkp-blatt')]}
      />}

      {liveAn && (
        <div className={`register-leiste live-leiste${live.an ? ' verbunden' : ''}${live.spielt ? ' spielt' : ''}`}>
          <span className="live-punkt" aria-hidden="true" />
          <span>
            <b>{LIVE_TITEL}</b>
            {!live.an ? ' – keine Verbindung zu MAS (geht nur direkt am Praxis-PC)'
              : live.stand ? ` · ${live.stand.patient?.label ?? ''} · ${PHASE_TEXT[live.stand.phase]}${live.stand.auftragText ? ` · Auftrag: ${live.stand.auftragText}` : ''}`
                : ' – wartet auf den nächsten HKP'}
            {live.an && live.stand?.meldung && <span className="live-meldung">„{live.stand.meldung}“</span>}
          </span>
        </div>
      )}
      {hkpAnsicht && !linkEintrag && !probe && <RegisterLeiste r={register} plan={plan} ergebnis={ergebnis} onStatus={registerStatus} onNeu={() => neuAnfangen()} />}
      {linkHinweis && (
        <div className="register-leiste">
          <span>{linkHinweis}</span>
          <button className="klein" onClick={() => setLinkHinweis('')}>✕</button>
        </div>
      )}
      {hkpAnsicht && linkEintrag && (
        <div className={`register-leiste ${linkAbgleich.abgleich.art === 'konflikt' ? 'konflikt' : ''}`}>
          <span className="klein">
            {linkAbgleich.abgleich.art === 'speichert' ? 'speichert …'
              : linkAbgleich.abgleich.art === 'fehler' ? `⚠ ${linkAbgleich.abgleich.text}`
                : linkAbgleich.abgleich.art === 'konflikt' ? `⚠ Im Register inzwischen geändert (${linkAbgleich.abgleich.aktuell.verlauf?.at(-1)?.wer ?? '?'}: ${linkAbgleich.abgleich.aktuell.verlauf?.at(-1)?.was ?? ''}) – Seite neu laden oder meinen Stand speichern.`
                  : linkAbgleich.geaendert ? 'Änderungen werden gespeichert …' : 'im Register gespeichert'}
          </span>
          {linkAbgleich.abgleich.art === 'konflikt' && <button onClick={linkAbgleich.ueberschreiben}>Meinen Stand speichern</button>}
        </div>
      )}
      {hkpAnsicht && original && (
        <div className="register-leiste">
          {imOriginal
            ? <span><b>Originalzustand:</b> alle Beträge stehen wie auf dem hochgeladenen Plan. PlanR rechnet erst neu, wenn Sie einen Regler bewegen oder etwas ändern.</span>
            : <span><b>Neu gerechnet</b> – die Beträge weichen jetzt vom hochgeladenen Plan ab.</span>}
        </div>
      )}
      {hkpAnsicht && (
        <AktuellerBefundLeiste plan={plan} setPlan={setPlan} frei={!register.aktiv && !linkEintrag && !liveAn} />
      )}

      {hkpAnsicht && blattSummen && (
        <div className="summenkopf sk-vergleich bildschirm" aria-live="polite" ref={vergleichRef}>
          <div className="sv-zeile">
          <div className="sv-block">
            <span>Ihr Plan (Original)</span>
            <p><small>Gesamt</small> <b>{euro(blattSummen.gesamt)}</b> <small>Eigenanteil</small> <b>{euro(blattSummen.eigenanteil)}</b></p>
          </div>
          <div className="sv-block sv-planr">
            <span>Mit PlanR</span>
            <p><small>Gesamt</small> <b>{euro(ergebnis.summen.gesamt)}</b> <small>Eigenanteil</small> <b>{euro(ergebnis.summen.eigenanteil)}</b></p>
          </div>
          <div className={`sv-block sv-diff${Math.abs(ergebnis.summen.gesamt - blattSummen.gesamt) < 0.005 ? ' sv-gleich' : ''}`}>
            <span>Unterschied</span>
            <p><b>{imOriginal || Math.abs(ergebnis.summen.gesamt - blattSummen.gesamt) < 0.005 ? '± 0,00 €' : `${ergebnis.summen.gesamt > blattSummen.gesamt ? '+' : '−'} ${euro(Math.abs(ergebnis.summen.gesamt - blattSummen.gesamt))}`}</b></p>
          </div>
          {!imOriginal && original && <button onClick={() => setPlan(() => original.plan)}>Original wiederherstellen</button>}
          </div>
        </div>
      )}
      {hkpAnsicht && !blattSummen && (
        <div className="summenkopf bildschirm" aria-live="polite">
          <div className="sk-haupt">
            <span>Gesamtkosten</span>
            <b>{euro(ergebnis.summen.gesamt)}</b>
          </div>
          <div className="sk-neben">
            <span>Festzuschuss</span>
            <b>{euro(ergebnis.summen.kassenanteil)}</b>
          </div>
          <div className="sk-neben sk-eigen">
            <span>Eigenanteil</span>
            <b>{euro(ergebnis.summen.eigenanteil)}</b>
          </div>
        </div>
      )}
      <div className={hkpAnsicht ? 'arbeitsflaeche' : ''}>
      {hkpAnsicht && (
        <button type="button" className="regler-knopf" onClick={() => setReglerOffen((an) => !an)}>
          {reglerOffen ? 'Regler schließen' : 'Regler'}
        </button>
      )}
      {hkpAnsicht && reglerOffen && (
        <PreisRegler plan={plan} setPlan={setPlan} ergebnis={ergebnis} listen={listen} setEinstellung={setEinstellung} onMeldungen={setEngineHinweise} onBerechnen={berechnenKlick} onNeuRechnen={regelengine} original={imOriginal} />
      )}

      <div className="hauptspalte" ref={hauptRef}>
      {hkpAnsicht && (engineHinweise.length > 0 || pruefhinweise.length > 0) && (
        <details className="hinweise">
          <summary>{fehler > 0 && <span className="hinweis-achtung" title="Fehler – bitte öffnen" aria-label="Fehler">!</span>}Prüfhinweise ({pruefhinweise.length + engineHinweise.length}{fehler ? `, davon ${fehler} Fehler` : ''})</summary>
          {engineHinweise.map((h) => <p key={h} className="hinweis info">{h}</p>)}
          {pruefhinweise.map((h, i) => <p key={i} className={`hinweis ${h.stufe}`}>{h.text}</p>)}
        </details>
      )}

      <main>
        <div id="blatt-teil1" className={tab === 'teil1' || blaetterZusammen ? '' : 'nur-druck'}>
          <Teil1 plan={plan} setPlan={setPlan} ergebnis={ergebnis} listen={listen}
            onAbformung={(wahl) => (plan.positionen.some((p) => p.auto) ? regelengine(wahl) : setPlan((p) => ({ ...p, ...wahl })))}
            onRegelversorgung={regelversorgungKlick} />
        </div>
        <div id="blatt-teil2" className={tab === 'teil2' || blaetterZusammen ? '' : 'nur-druck'}>
          {(tab === 'teil2' || blaetterZusammen || ergebnis.versorgungsart !== 'regel') && <Teil2 plan={plan} ergebnis={ergebnis} />}
        </div>
        <div className={tab === 'anlage' ? '' : 'nur-druck'}>
          <Anlage plan={plan} ergebnis={ergebnis} />
        </div>
        {tab === 'anlage' && (
          <section className="abschnitt bildschirm">
            <h3>Positionen bearbeiten (BEMA · GOZ · BEL II · BEB)</h3>
            <Positionen
              plan={plan}
              listen={listen}
              berechnet={ergebnis.positionen}
              setPositionen={(f) => setPlan((p) => ({ ...p, positionen: f(p.positionen) }))}
              zusatzAbwaehlen={(k, text) => {
                setPlan((p) => ({ ...p, einstellungen: { ...p.einstellungen, gozZusatzAus: [...p.einstellungen.gozZusatzAus, k] } }))
                geloescht(`Zusatzleistung abgewählt: ${text}`, () =>
                  setPlan((p) => ({ ...p, einstellungen: { ...p.einstellungen, gozZusatzAus: p.einstellungen.gozZusatzAus.filter((x) => x !== k) } })))
              }}
            />
          </section>
        )}
        <div id="blatt-eigenlabor" className={tab === 'eigenlabor' || blaetterZusammen ? '' : 'nur-druck'}>
          {(tab === 'eigenlabor' || blaetterZusammen || hatEigenlabor) && <Eigenlaborbeleg plan={plan} ergebnis={ergebnis} listen={listen} />}
        </div>
        {tab === 'preislisten' && (
          <>
            <ListenStand />
            <EigenlaborKatalog
              katalog={eigenlabor} lesen={eigenlaborLesen}
              onChange={(k) => { eigenlaborSpeichern(k); katalogeAnMas(k, fremdlaborLesen()) }}
              bebText={(nr) => listen.beb?.eintraege.find((x) => x.nr.padStart(4, '0') === nr.trim().padStart(4, '0'))?.text}
            />
            <EigenlaborKatalog
              art="fremd" katalog={fremdlabor} lesen={fremdlaborLesen}
              onChange={(k) => { fremdlaborSpeichern(k); katalogeAnMas(eigenlaborLesen(), k) }}
              bebText={(nr) => listen.beb?.eintraege.find((x) => x.nr.padStart(4, '0') === nr.trim().padStart(4, '0'))?.text}
              bebListen={alle.filter((l): l is Preisliste<'beb'> => l.typ === 'beb' && !l.standard)}
            />
            <Preislisten einstellungen={e} setAktiv={(feld, id) => setEinstellung(feld, id as never)}
              verwendet={[listen.bema, listen.goz, listen.bel, listen.beb, listen.fz].map((l) => l?.id ?? '')} />
          </>
        )}
        {tab === 'register' && (
          <RegisterSeite plan={plan} ergebnis={ergebnis} r={register} onGeoeffnet={() => setTab('teil1')} onEinstellungen={() => setTab('einstellungen')} />
        )}
        {tab === 'einstellungen' && (
          <div className="einstellungen es-seite">
            <MandantKarte />
            <EinstellungenSeite plan={plan} setEinstellung={setEinstellung} alle={alle} listen={listen} />
            <MasVerbindung alle={alle} eigen={eigenlabor} fremd={fremdlabor} einstellungen={e} />
          </div>
        )}
      </main>
      </div>
      </div>
      <RueckgaengigLeiste />
      {abformungFrage && (
        <AbformungFrage
          implantate={abformungFrage.implantate} mitProthese={abformungFrage.mitProthese} wahl={plan} implantat={plan.implantat} onAbbruch={() => setAbformungFrage(null)}
          onOk={(wahl, implantat) => { setAbformungFrage(null); regelengine({ ...wahl, implantat }) }}
        />
      )}
    </div>
  )
}

function EinstellungenSeite({ plan, setEinstellung, alle, listen }: {
  plan: HkpPlan
  setEinstellung: <K extends keyof Einstellungen>(k: K, v: Einstellungen[K]) => void
  alle: ReturnType<typeof usePreislisten>
  listen: Listen
}) {
  const e = plan.einstellungen
  const [praxis, setPraxis] = usePraxis()
  const bereich = kzvBereich(e)
  const kzvName = kzvNachNr(bereich.nr)?.name ?? bereich.nr
  const verwendet: Record<string, Listen[keyof Listen]> = {
    bemaListe: listen.bema, gozListe: listen.goz, belListe: listen.bel, bebListe: listen.beb, fzListe: listen.fz,
  }
  const listeKarte = (feld: keyof Einstellungen, typ: keyof typeof TYP_NAMEN) => {
    const aktiv = verwendet[feld] as { name: string } | undefined
    const auto = e[feld] === AUTO
    const [titel, unter] = TYP_NAMEN[typ].replace(/\)$/, '').split(' (')
    return (
      <div className="es-liste" key={feld}>
        <div className="es-liste-kopf">
          <b>{titel}</b>{unter && <small>{unter}</small>}
          <span className={`es-chip${auto ? ' auto' : ''}`}>{auto ? 'automatisch' : 'fest gewählt'}</span>
        </div>
        <div className="es-liste-name">{aktiv?.name ?? 'keine passende Liste'}</div>
        <select value={e[feld] as string} onChange={(ev) => setEinstellung(feld, ev.target.value as never)}>
          <option value={AUTO}>Automatisch nach {typ === 'bel2' ? 'KZV-Bereich und ' : ''}Stichtag</option>
          {alle.filter((l) => l.typ === typ).map((l) => <option key={l.id} value={l.id}>{l.name} (ab {l.gueltigAb.split('-').reverse().join('.')})</option>)}
        </select>
      </div>
    )
  }
  const LABORE = [
    ['praxis', 'Eigenlabor', 'Praxislabor · BEL II 5 % unter Gewerbe'],
    ['gewerbe', 'Fremdlabor', 'gewerblich · Preise aus der Labor-XML'],
  ] as const
  const praxisAnzeige = { ...praxis, plz: praxis.plz || e.praxisPlz, kzvNr: praxis.kzvNr || e.kzv }
  const praxisAendern = (p: Praxis) => {
    setPraxis(p)
    if (p.plz !== e.praxisPlz) setEinstellung('praxisPlz', p.plz)
  }
  const plzAendern = (plz: string) => {
    setEinstellung('praxisPlz', plz)
    setPraxis({ ...praxisAnzeige, plz })
  }
  const kzvAendern = (kzvNr: string) => {
    setEinstellung('kzv', kzvNr)
    setPraxis({ ...praxisAnzeige, kzvNr })
  }
  return (
    <>
      <section className="es-block">
        <header className="es-kopf">
          Praxis-Stammdaten
          <small>gleiche Angaben wie in allen Planern – Zahnarzt- und Abrechnungsnummer gehen in jeden neuen Plan (Teil 1)</small>
        </header>
        <PraxisFelder praxis={praxisAnzeige} onChange={praxisAendern} art="kasse" />
      </section>

      <section className="es-block">
        <header className="es-kopf">
          Praxis
          <small>Grundwerte für neue Pläne – nach der Freigabe unten rechnet Clara ihre HKP-Entwürfe ebenso</small>
        </header>
        <div className="es-kern">
          <div className="es-kachel es-labor">
            <span className="es-titel">Standard-Labor</span>
            <div className="es-wahl" role="radiogroup" aria-label="Standard-Labor">
              {LABORE.map(([id, titel, text]) => (
                <button key={id} role="radio" aria-checked={e.labor === id}
                  className={`es-option${e.labor === id ? ' aktiv' : ''}`} onClick={() => setEinstellung('labor', id)}>
                  <b>{titel}</b><small>{text}</small>
                </button>
              ))}
            </div>
            <span className="es-fuss">für neue Laborpositionen – jede Position lässt sich in der Positionsliste einzeln umstellen</span>
          </div>
          <label className="es-kachel">
            <span className="es-titel">Praxis-PLZ</span>
            <input className="es-gross" value={e.praxisPlz} maxLength={5} inputMode="numeric" placeholder="z. B. 40235"
              onChange={(ev) => plzAendern(ev.target.value)} />
            <span className={`es-folge${bereich.quelle === 'standard' ? ' warn' : ''}`}>
              {bereich.quelle === 'plz' ? `→ KZV ${kzvName}` : bereich.quelle === 'einstellung' ? `KZV fest: ${kzvName}` : 'fehlt → bayerische BEL-Preise'}
            </span>
          </label>
          <label className="es-kachel">
            <span className="es-titel">GOZ-Faktor</span>
            <input className="es-gross" type="number" step="0.1" min="1" max="3.5" value={e.gozFaktor}
              onChange={(ev) => setEinstellung('gozFaktor', Number(ev.target.value))} />
            <span className="es-fuss">Standard-Steigerung</span>
          </label>
          <label className="es-kachel">
            <span className="es-titel">MwSt. Labor</span>
            <span className="es-mit-einheit">
              <input className="es-gross" type="number" step="0.1" value={e.mwstLabor}
                onChange={(ev) => setEinstellung('mwstLabor', Number(ev.target.value))} /><i>%</i>
            </span>
            <span className="es-fuss">auf zahntechnische Leistungen</span>
          </label>
          <label className="es-kachel">
            <span className="es-titel">Totalprothese nach Scan</span>
            <select value={e.protheseDigital ?? 'voll'} onChange={(ev) => setEinstellung('protheseDigital', ev.target.value as 'voll' | 'abformung')}>
              <option value="voll">voll digital (CAD/CAM)</option>
              <option value="abformung">nur die Abformung digital</option>
            </select>
            <span className="es-fuss">{(e.protheseDigital ?? 'voll') === 'voll'
              ? 'CAD-Aufstellung, gedruckte Anprobe, gefräste Basis statt Meistermodell, Wachsaufstellung und Fertigstellung'
              : 'gedrucktes Modell statt Situationsmodell, sonst analog'}</span>
          </label>
        </div>
        <p className="es-info">
          Eigenlabor: BEL II zum Praxislabor-Höchstpreis (95 % der Gewerbepreise). Fremdlabor: Preise aus der Labor-XML
          (Laborabrechnungsdaten KZBV/VDZI/VDDS 4.5). Die PLZ bestimmt den KZV-Bereich und steht in der Labor-Auftragsnummer.
        </p>
      </section>

      <section className="es-block">
        <header className="es-kopf">
          Preislisten für diesen Plan
          <small>gewählt nach KZV-Bereich und Stichtag – fest wählen nur, wenn eine bestimmte Liste gelten soll</small>
        </header>
        <div className="es-listen">
          <div className={`es-liste${bereich.quelle === 'standard' ? ' es-warn' : ''}`}>
            <div className="es-liste-kopf">
              <b>KZV-Bereich</b><small>BEL-II-Höchstpreise</small>
              <span className={`es-chip${bereich.quelle === 'plz' ? ' auto' : ''}`}>
                {bereich.quelle === 'plz' ? `aus PLZ ${e.praxisPlz}` : bereich.quelle === 'einstellung' ? 'fest gewählt' : 'PLZ fehlt'}
              </span>
            </div>
            <div className="es-liste-name">{kzvName}</div>
            <select value={e.kzv} onChange={(ev) => kzvAendern(ev.target.value)}>
              <option value="">Aus der Praxis-PLZ</option>
              {KZVEN.map((k) => <option key={k.nr} value={k.nr}>{k.name} ({k.kurz}){k.login ? ' – Liste nur mit Login' : ''}</option>)}
            </select>
          </div>
          {listeKarte('belListe', 'bel2')}
          {listeKarte('bebListe', 'beb')}
          {listeKarte('bemaListe', 'bema')}
          {listeKarte('gozListe', 'goz')}
          {listeKarte('fzListe', 'festzuschuss')}
        </div>
        <p className="es-info">
          Stichtag ist das Eingliederungsdatum, vorher das Ausstellungsdatum des HKP. Festzuschüsse und ZE-Punktwert sind
          bundeseinheitlich, die BEL-II-Höchstpreise vereinbart jedes Land gesondert (bis ±5 % um den Bundesmittelpreis,
          Praxislabor 5 % darunter). BEMA-Punktwert (ZE 2026: 1,1844 €) und GOZ-Punktwert (5,62421 Cent) stehen in der jeweiligen Preisliste.
        </p>
      </section>

      <section className="es-block">
        <ListenKarte
          listen={GENUTZTE_LISTEN}
          neueOrdner={LISTEN_ORDNER}
          knopf="Punktwerte und Preislisten aktualisieren"
          hilfe="Der ZE-Punktwert steht in der BEMA-Liste des Jahres. Holt neue BEMA-, Festzuschuss- und BEL-II-Listen (auch neue Jahre) vom PlanR-Datendienst; eigene Änderungen bleiben erhalten."
        />
      </section>
    </>
  )
}
