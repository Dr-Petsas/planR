import type {
  BebEintrag, BelEintrag, BemaEintrag, FestzuschussEintrag, GozEintrag, HkpPlan, Komplex, Labor, Position, Preisliste, Versorgungsart,
} from '../types'
import { kombinationenPruefen } from './kombinationen'
import { zusatzleistungen } from './zusatzleistungen'
import { andersartig, teleskopeGleichartig } from './therapie'
import { befundFehler, regelOptionen, unversorgteLuecken } from './regeln'
import { ALLE_ZAEHNE, OBERKIEFER, UNTERKIEFER, kieferVon } from './zahnschema'
import { standardBegruendung } from './begruendung'
import { implantatZaehne, supraAlsRegelversorgung } from './implantat'
import { eigenFinden, type EigenPosition, type FindenKontext } from './eigenlabor'
import { mitDigital } from './digital'
import { kronenEinheiten, materialErmitteln, werkstoffVon } from './material'
import { DIGITAL_BEB, FUNKTIONSABFORMUNG, GIPSMODELL, KRONE, PROTHESE } from './abformung'
import { katalogZuordnen, rolleFinden, type Rolle, ROLLEN } from './zuordnung'
import { ohneRegelInTp } from './regelInTp'
import { hatStandardpreis, istProthesenzahn, rollenBedarf, rollenPreis, standardHinweis } from './rollenmaterial'
import { implantatsystem } from '../data/implantatsysteme'

export interface Listen {
  bema?: Preisliste<'bema'>
  goz?: Preisliste<'goz'>
  bel?: Preisliste<'bel2'>
  beb?: Preisliste<'beb'>
  fz?: Preisliste<'festzuschuss'>
  /** praxiseigene Laborpositionen */
  eigen?: EigenPosition[]
  /** Preisliste des Fremdlabors (eigene Nummern, zugeordnet wie die Praxispositionen) */
  fremd?: EigenPosition[]
  /** Leistungskomplexe der Praxis aus dem PVS */
  komplexe?: Komplex[]
  /** BEL-Preise des Praxislabors aus dem PVS (Nr → €): unteres Ende des Kassen-Schiebereglers */
  belPraxis?: Record<string, number>
  /** Hinweise der Listenauswahl (KZV-Bereich, Stichtag, veraltete Listen) */
  hinweise?: Hinweis[]
}

export interface BerechnetePosition extends Position {
  bezeichnung: string
  einzelpreis: number
  betrag: number
  punkte?: number
  /** BEMA: Euro je Punkt, mit dem der Einzelpreis gerechnet wurde */
  punktwert?: number
  /** Höchstpreis bzw. Listenpreis, an dem sich der Einzelpreis orientiert */
  listenpreis?: number
  /** Begründung einer Zusatzleistung */
  begruendung?: string
  /** Nummer der praxiseigenen Laborposition, die Preis und Text liefert */
  eigen?: string
  /** Nummer der Position aus der Preisliste des Fremdlabors, die Preis und Text liefert */
  fremd?: string
  /** Preis stammt aus einer BEB-Standardposition, die die Praxis noch nicht bepreist hat */
  richtpreis?: boolean
  /** Standardpreis: der Betrag stammt nicht aus dem Katalog der Praxis bzw. der Preisliste des Fremdlabors */
  standardpreis?: boolean
  fehler?: string
}

/** Herstellendes Labor einer Position; Praxismaterial (MAT ohne Labor) liefert undefined. */
export function laborVon(p: Position, plan: HkpPlan): Labor | undefined {
  if (p.ebene === 'BEL' || p.ebene === 'BEB') return p.labor ?? (plan.einstellungen.labor === 'praxis' ? 'eigen' : 'fremd')
  if (p.ebene === 'MAT') return p.labor
  return undefined
}

export interface BerechneterBefund {
  id: string
  nr: string
  zahnGebiet: string
  anzahl: number
  text: string
  einzelbetrag: number
  betrag: number
  betrag100: number
  auto?: boolean
  fakultativ?: boolean
  nachtraeglich?: boolean
  fehler?: string
}

/** Formularzeile in Abschnitt II: gleiche Befund-Nr. an Einzelzähnen in einer Zeile */
export interface BefundZeile extends BerechneterBefund {
  ids: string[]
}

export function befundeZusammenfassen(befunde: BerechneterBefund[]): BefundZeile[] {
  const zeilen: BefundZeile[] = []
  const gruppe = new Map<string, BefundZeile>()
  for (const b of befunde) {
    const einzelzahn = ALLE_ZAEHNE.includes(b.zahnGebiet.trim())
    const key = `${b.nr}|${b.fakultativ ? 1 : 0}|${b.nachtraeglich ? 1 : 0}`
    const z = einzelzahn ? gruppe.get(key) : undefined
    if (!z) {
      const neu = { ...b, ids: [b.id] }
      zeilen.push(neu)
      if (einzelzahn) gruppe.set(key, neu)
      continue
    }
    const zaehne = [...z.zahnGebiet.split(','), b.zahnGebiet.trim()].sort((x, y) => ALLE_ZAEHNE.indexOf(x) - ALLE_ZAEHNE.indexOf(y))
    Object.assign(z, {
      zahnGebiet: zaehne.join(','), anzahl: z.anzahl + b.anzahl, ids: [...z.ids, b.id],
      betrag: runden(z.betrag + b.betrag), betrag100: runden(z.betrag100 + b.betrag100), fehler: z.fehler ?? b.fehler,
    })
  }
  return zeilen
}

export interface Hinweis {
  stufe: 'fehler' | 'warnung' | 'info'
  text: string
  /** Positionen, an denen der Hinweis hängt (für die KI-Zeile; an der Rechnung ändert das nichts) */
  ids?: string[]
  /** gesetzt, wenn die Zeilenprüfung dasselbe meldet oder die Positionen einander ausschließen */
  art?: 'faktor_ueber_35' | 'faktor_unter_1' | 'ausschluss'
}

export interface Ergebnis {
  versorgungsart: Versorgungsart
  /** Festzuschuss wird von der Kasse an den Versicherten ausgezahlt („Weitere Angaben“ im HKP) */
  direktabrechnung: boolean
  positionen: BerechnetePosition[]
  befunde: BerechneterBefund[]
  summen: {
    bemaPunkte: number
    bemaHonorar: number
    gozHonorar: number
    belNetto: number
    bebNetto: number
    /** Eigenlabor (Praxislabor): Kasse = BEL II, privat = BEB */
    eigenBel: number
    eigenBeb: number
    /** Legierungen und Rohlinge aus dem Eigenlabor */
    eigenMat: number
    eigenNetto: number
    eigenMwst: number
    /** Fremdlabor (gewerblich): BEL, BEB/NBL und Material/Edelmetall aus der Laborrechnung */
    fremdBel: number
    fremdBeb: number
    fremdMat: number
    fremdNetto: number
    fremdMwst: number
    laborMwst: number
    /** Praxismaterial (z. B. Implantatteile) netto */
    material: number
    materialMwst: number
    materialUndLabor: number
    gesamt: number
    festzuschuss: number
    festzuschuss100: number
    kassenanteil: number
    eigenanteil: number
    /** Teil 2: Eigenanteil, der bei Wahl der Regelversorgung anfiele */
    eigenanteilRegel: number
  }
  hinweise: Hinweis[]
  /** Zusatzleistungen der gewählten Stufe, die mangels Indikation nicht angesetzt wurden */
  zusatzNichtAngesetzt: string[]
}

/** § 5 Abs. 1 GOZ: Gebührenrahmen 1,0- bis 3,5-fach; darüber nur mit Vereinbarung nach § 2 */
export const GOZ_HOECHSTSATZ = 3.5
export const GOZ_SCHWELLENWERT = 2.3
export const BEB_AUFSCHLAG_MAX = 100

export const runden = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100

export const belNrNorm = (nr: string) => nr.replace(/\s/g, '')
export const belNrAnzeige = (nr: string) => {
  const n = belNrNorm(nr)
  return n.length === 4 ? `${n.slice(0, 3)} ${n[3]}` : n
}

/**
 * Kassen-BEL im Praxislabor. Ohne Praxispreis: Höchstpreis × Regleranteil. Mit Praxispreis (aus dem PVS)
 * spannt der Regler von diesem Preis (50 %) bis zum KZV-Höchstpreis (100 %) – nie darüber.
 */
export function belEigen(hoechst: number | undefined, praxis: number | undefined, anteil: number): number {
  if (praxis === undefined || !(praxis > 0)) return runden(hoechst! * anteil)
  if (hoechst === undefined) return praxis
  const unten = Math.min(praxis, hoechst)
  const t = Math.min(Math.max((anteil - 0.5) / 0.5, 0), 1)
  return runden(unten + (hoechst - unten) * t)
}

function finden<T extends { nr: string }>(liste: { eintraege: T[] } | undefined, nr: string, norm = (s: string) => s.trim().toLowerCase()) {
  const n = norm(nr)
  return liste?.eintraege.find((e) => norm(e.nr) === n)
}

const nummer = (s: string) => s.trim().toLowerCase()

/**
 * Andere Leistung, nur nach § 6 wie diese GOZ-Nummer bewertet (PAR-Befundevaluation,
 * UPT). Sie trägt dieselbe Endung, ersetzt die GOZ-Leistung aber nicht.
 */
function nurBewertungsbezug(text: string): boolean {
  const t = text.toLowerCase()
  return t.includes('entsprechend goz') || t.includes('gemäß §') || t.includes('gemaess §')
}

/** Praxiseigene Analogposition zu einer GOZ-Nummer: analogZu, Endung a (2330a) oder Textanfang „2330 analog“. */
export function analogPosition(liste: Preisliste<'goz'> | undefined, nr: string): GozEintrag | undefined {
  const ziel = nummer(nr)
  if (!liste || !/^\d{4}$/.test(ziel)) return undefined
  const treffer = liste.eintraege.filter((e) => {
    if (nummer(e.nr) === ziel) return false
    let passt = !!(e.analogZu && nummer(e.analogZu) === ziel)
    if (!passt) {
      const endung = nummer(e.nr).match(/^(\d{4})a$/)
      passt = !!(endung && endung[1] === ziel)
    }
    if (!passt) {
      const text = e.text.trim().toLowerCase().match(/^(\d{4})\s+analog\b/)
      passt = !!(text && text[1] === ziel)
    }
    return passt && !nurBewertungsbezug(e.text)
  })
  return treffer.length === 1 ? treffer[0] : undefined
}

/** GOZ-Zeilen des Plans auf die Analogposition der Praxis umstellen, wenn es genau eine gibt. */
export function analogUebernehmen(plan: HkpPlan, listen: Listen): HkpPlan {
  let n = 0
  const positionen = plan.positionen.map((p) => {
    if (p.ebene !== 'GOZ') return p
    const a = analogPosition(listen.goz, p.nr)
    if (!a || nummer(a.nr) === nummer(p.nr)) return p
    n += 1
    return { ...p, nr: a.nr, text: p.text || a.text, faktor: p.faktor ?? a.faktor }
  })
  return n ? { ...plan, positionen } : plan
}

const bemaNorm = (s: string) => s.replace(/\s/g, '').toLowerCase()

/** Zähne einer Zahn-/Gebietsangabe wie „15-13“, „16,26“, „OK“ oder „UK links“ */
export function zaehneVon(gebiet: string): string[] {
  const t = gebiet.trim().toUpperCase()
  if (/^(OK|UK)\b/.test(t)) return ALLE_ZAEHNE.filter((z) => kieferVon(z) === t.slice(0, 2))
  const zaehne = new Set<string>()
  for (const teil of t.split(/[,;\s]+/)) {
    const [a, b] = teil.split('-')
    if (!ALLE_ZAEHNE.includes(a)) continue
    if (!b || !ALLE_ZAEHNE.includes(b) || kieferVon(a) !== kieferVon(b)) { zaehne.add(a); continue }
    const i = ALLE_ZAEHNE.indexOf(a), j = ALLE_ZAEHNE.indexOf(b)
    ALLE_ZAEHNE.slice(Math.min(i, j), Math.max(i, j) + 1).forEach((z) => zaehne.add(z))
  }
  return [...zaehne]
}

/** Befunde einer erneuerungsbedürftigen Suprakonstruktion (Befundklasse 7) */
const SUPRA_FESTSITZEND = new Set(['skw', 'sbw'])
const SUPRA_PROTHESE = new Set(['sew', 'sow', 'stw'])

/**
 * Zähne, an denen eine Suprakonstruktion erneuert wird (Befunde 7.1, 7.2, 7.5). Das ist andersartig: Auf dem HKP
 * bleibt Zeile R leer, die Suprakonstruktion steht in Zeile TP (BMV-Z Anlage 14d). Ausgenommen sind die Ausnahmefälle
 * Nr. 36 ZE-Richtlinie: Befund 7.6 (atrophierter zahnloser Kiefer) und die von der Praxis gesetzte Einzelzahnlücke
 * (klinisch.supraRegel, Befund 7.1) – dort ist die Suprakonstruktion Regelversorgung.
 * Im Plan selbst trägt Zeile R das Kürzel weiter – als Rechengrundlage für Festzuschuss und Leistungen.
 */
export function supraErneuerung(plan: HkpPlan): string[] {
  return ALLE_ZAEHNE.filter((z) => {
    const v = plan.zaehne[z]
    if (!v || !(v.TP.trim() || v.R.trim()).toUpperCase().startsWith('S')) return false
    const b = v.B.trim().toLowerCase()
    if (SUPRA_FESTSITZEND.has(b)) return !supraAlsRegelversorgung(plan.zaehne, plan.klinisch, z)
    return SUPRA_PROTHESE.has(b) && !(kieferVon(z) === 'OK' ? plan.klinisch?.atrophieOK : plan.klinisch?.atrophieUK)
  })
}

/** Zähne, deren Planung andersartig gegenüber der Regelversorgung ist: abweichende Zeile TP oder erneuerte Suprakonstruktion */
function andersartigeZaehne(plan: HkpPlan): Set<string> {
  const eintraege = Object.entries(plan.zaehne)
  const prothesenKiefer = new Set(eintraege.filter(([, v]) => v.R === 'E').map(([z]) => kieferVon(z)))
  // Teleskope an Zähnen mit Kronenbefund bleiben gleichartig (Anlage 2 BMV-Z, siehe teleskopeGleichartig)
  const gleichTeleskop = new Set([OBERKIEFER, UNTERKIEFER].flatMap((reihe) => {
    const sitz = reihe.filter((z) => plan.zaehne[z] && plan.zaehne[z].B.trim() !== ')(')
    return [...teleskopeGleichartig(sitz, (z) => plan.zaehne[z].R, (z) => plan.zaehne[z].TP.trim() || plan.zaehne[z].R)]
  }))
  return new Set([
    ...eintraege.filter(([z, v]) => v.TP.trim() && !gleichTeleskop.has(z) && andersartig(v.R, v.TP, prothesenKiefer.has(kieferVon(z)))).map(([z]) => z),
    ...supraErneuerung(plan),
  ])
}

/**
 * Direktabrechnung (Festzuschuss von der Kasse an den Versicherten): bei andersartiger Versorgung;
 * im Mischfall nur, wenn mehr als 50 % des zahnärztlichen Honorars auf andersartige Leistungen entfallen (KZBV-Kompendium 7.1).
 */
function direktabrechnungErmitteln(plan: HkpPlan, versorgungsart: Versorgungsart, positionen: BerechnetePosition[]) {
  if (versorgungsart !== 'andersartig') return { direkt: false, anteil: 0 }
  const anders = andersartigeZaehne(plan)
  const honorar = positionen.filter((p) => p.ebene === 'BEMA' || p.ebene === 'GOZ')
  const gesamt = honorar.reduce((s, p) => s + p.betrag, 0)
  if (!anders.size || gesamt <= 0) return { direkt: true, anteil: 1 }
  const andersHonorar = honorar.filter((p) => zaehneVon(p.zahn).some((z) => anders.has(z))).reduce((s, p) => s + p.betrag, 0)
  const anteil = andersHonorar / gesamt
  return { direkt: anteil > 0.5, anteil }
}

/** Ermittelt Regel-, gleich- oder andersartige Versorgung aus Zeile R und TP. */
export function versorgungsartErmitteln(plan: HkpPlan): Versorgungsart {
  if (plan.versorgungsart !== 'auto') return plan.versorgungsart
  if (andersartigeZaehne(plan).size) return 'andersartig'
  const mehr = Object.values(plan.zaehne).some((v) => v.TP.trim() && v.TP.trim().toUpperCase() !== v.R)
  return mehr || plan.positionen.some((p) => p.ebene === 'GOZ' || p.ebene === 'BEB') ? 'gleichartig' : 'regel'
}

export function positionBerechnen(roh: Position, listen: Listen, plan: HkpPlan): BerechnetePosition {
  const analog = roh.ebene === 'GOZ' ? analogPosition(listen.goz, roh.nr) : undefined
  const p = analog && nummer(analog.nr) !== nummer(roh.nr)
    ? { ...roh, nr: analog.nr, text: roh.text || analog.text, faktor: roh.faktor ?? analog.faktor }
    : roh
  const anzahl = p.anzahl || 0
  const basis = { ...p, bezeichnung: p.text ?? '', einzelpreis: 0, betrag: 0 }
  switch (p.ebene) {
    case 'BEMA': {
      const e = finden<BemaEintrag>(listen.bema, p.nr, bemaNorm)
      const pw = listen.bema?.punktwert ?? 0
      if (!e && p.preis === undefined) return { ...basis, fehler: `BEMA-Nr. ${p.nr} nicht in der Liste` }
      const einzel = p.preis ?? runden((e?.punkte ?? 0) * pw)
      return { ...basis, bezeichnung: p.text || e?.text || '', punkte: e?.punkte, punktwert: p.preis === undefined ? pw : undefined, einzelpreis: einzel, betrag: runden(einzel * anzahl) }
    }
    case 'GOZ': {
      const e = finden<GozEintrag>(listen.goz, p.nr)
      const pw = listen.goz?.punktwert ?? 0.0562421
      if (!e && p.preis === undefined) return { ...basis, fehler: `GOZ-Nr. ${p.nr} nicht in der Liste` }
      if (e?.betrag !== undefined && !e.punkte) {
        const einzel = p.preis ?? e.betrag
        return { ...basis, bezeichnung: p.text || e.text, einzelpreis: einzel, betrag: runden(einzel * anzahl) }
      }
      const eigen = p.faktor ?? (e?.faktor || plan.einstellungen.gozFaktor)
      const regler = Math.min(plan.einstellungen.honorarFaktor || 0, GOZ_HOECHSTSATZ)
      const faktor = Math.max(eigen, regler)
      // § 5 Abs. 1 GOZ: Rundung erst nach Multiplikation mit dem Steigerungsfaktor
      const nachFaktor = runden((e?.punkte ?? 0) * pw * faktor)
      // Preis vom Blatt: der Faktor-Regler hebt nur an, nie unter den Betrag des Blatts
      const hebt = p.preis !== undefined && !!p.reglerPreis && regler > 0 && nachFaktor > p.preis
      const einzel = p.preis === undefined || hebt ? nachFaktor : p.preis
      const faktorBegruendung = faktor > GOZ_SCHWELLENWERT ? p.faktorBegruendung?.trim() || standardBegruendung(p.nr) : undefined
      return { ...basis, faktor, faktorBegruendung, bezeichnung: p.text || e?.text || '', punkte: e?.punkte, einzelpreis: einzel, betrag: runden(einzel * anzahl) }
    }
    case 'BEL': {
      const labor = laborVon(p, plan)
      const e = finden<BelEintrag>(listen.bel, p.nr, belNrNorm)
      if (!e && p.preis === undefined) return { ...basis, labor, fehler: `BEL-Nr. ${belNrAnzeige(p.nr)} nicht in der Liste` }
      const hoechst = e ? (labor === 'eigen' ? e.praxis : e.gewerbe) : undefined
      const anteil = Math.min(Math.max(0, plan.einstellungen.eigenKasseProzent ?? 100), 100) / 100
      const einzel = p.preis ?? (labor === 'eigen' ? belEigen(hoechst, listen.belPraxis?.[belNrNorm(p.nr)], anteil) : hoechst!)
      const fehler = hoechst !== undefined && einzel > hoechst + 0.004
        ? `BEL ${belNrAnzeige(p.nr)} (${labor === 'eigen' ? 'Eigenlabor' : 'Fremdlabor'}): ${einzel.toFixed(2)} € über dem Höchstpreis ${hoechst.toFixed(2)} € der KZV-Liste`
        : undefined
      return { ...basis, labor, bezeichnung: p.text || e?.text || '', listenpreis: hoechst, einzelpreis: einzel, betrag: runden(einzel * anzahl), fehler }
    }
    case 'BEB': {
      const labor = laborVon(p, plan)
      const e = finden<BebEintrag>(listen.beb, p.nr, (s) => s.trim().padStart(4, '0'))
      const k = findenKontext(p, plan)
      const fremd = labor === 'fremd' ? fremdFinden(listen, plan, p.nr, k) : undefined
      if (fremd) {
        const einzel = p.preis ?? fremd.preis
        return { ...basis, labor, fremd: fremd.nr, bezeichnung: p.text || fremd.text, listenpreis: fremd.preis, einzelpreis: einzel, betrag: runden(einzel * anzahl) }
      }
      const eigen = labor === 'eigen' || !e ? eigenFinden(eigenKatalog(listen.eigen), p.nr, k) : undefined
      // Der Regler hebt nur an: der Preis der Praxis bzw. der BEB-Liste ist seine Untergrenze.
      const aufschlag = labor === 'eigen' ? Math.min(Math.max(0, plan.einstellungen.eigenPrivatAufschlag || 0), BEB_AUFSCHLAG_MAX) : 0
      const fest = p.preis === undefined ? undefined : p.reglerPreis ? runden(p.preis * (1 + aufschlag / 100)) : p.preis
      if (eigen) {
        const einzel = fest ?? runden(eigen.preis * (1 + aufschlag / 100))
        return { ...basis, labor, eigen: eigen.nr, bezeichnung: p.text || eigen.text, listenpreis: eigen.preis, einzelpreis: einzel, betrag: runden(einzel * anzahl) }
      }
      if (!e && p.preis === undefined) return { ...basis, labor, fehler: `BEB-Nr. ${p.nr} nicht in der Liste` }
      const einzel = fest ?? runden(e!.preis * (1 + aufschlag / 100))
      const richtpreis = p.preis === undefined && e?.richtpreis ? { richtpreis: true } : {}
      return { ...basis, labor, bezeichnung: p.text || e?.text || '', listenpreis: e?.preis, einzelpreis: einzel, betrag: runden(einzel * anzahl), ...richtpreis }
    }
    case 'MAT': {
      const r = p.auto && p.rolle && p.rolle in ROLLEN ? materialFinden(listen, plan, p.rolle as Rolle, p.labor) : undefined
      if (r) {
        const einzel = r.preis
        return { ...basis, labor: p.labor, ...(p.labor === 'fremd' ? { fremd: r.nr } : { eigen: r.nr }), bezeichnung: r.text, listenpreis: p.preis, einzelpreis: einzel, betrag: runden(einzel * anzahl) }
      }
      // Zähne, Abformmaterial und Registrat, die der Katalog nicht führt: Standardpreis, im Text gekennzeichnet
      if (p.auto && hatStandardpreis(p.rolle) && p.preis === undefined) {
        const s = rollenPreis(undefined, p.rolle, 'abdruck', p.labor)
        return { ...basis, labor: p.labor, bezeichnung: s.text, einzelpreis: s.preis, betrag: runden(s.preis * anzahl), standardpreis: true }
      }
      const einzel = p.preis ?? 0
      return { ...basis, labor: p.labor, bezeichnung: p.text || 'Material', einzelpreis: einzel, betrag: runden(einzel * anzahl) }
    }
  }
}

const zugeordnet = new WeakMap<readonly EigenPosition[], EigenPosition[]>()
const KEINE: EigenPosition[] = []

/** Praxiskatalog mit den Schritten des digitalen Workflows und der Zuordnung zu den Leistungsschritten */
export function eigenKatalog(katalog: readonly EigenPosition[] | undefined): EigenPosition[] {
  const k = katalog ?? KEINE
  let z = zugeordnet.get(k)
  if (!z) zugeordnet.set(k, (z = katalogZuordnen(mitDigital(k))))
  return z
}

/** Ablauf des Plans (Intraoralscan / Abdruck) und ob die Planung die Position gesetzt hat */
function findenKontext(p: Position, plan: HkpPlan): FindenKontext {
  return { ablauf: plan.abformung === 'scan' ? 'scan' : 'abdruck', auto: !!p.auto }
}

/** Preisliste des Fremdlabors gilt, solange dessen Rechnung (Labor-XML) nicht eingelesen ist */
function fremdFinden(listen: Listen, plan: HkpPlan, nr: string, k: FindenKontext): EigenPosition | undefined {
  if (plan.fremdlabor.import || !listen.fremd?.length) return undefined
  return eigenFinden(katalogZuordnen(listen.fremd), nr, k)
}

/** Material über seine Rolle: Fremdlabor-Teile aus dessen Liste, sonst aus dem Praxiskatalog */
function materialFinden(listen: Listen, plan: HkpPlan, rolle: Rolle, labor: Labor | undefined): EigenPosition | undefined {
  if (labor === 'fremd' && plan.fremdlabor.import) return undefined
  const katalog = labor === 'fremd' ? listen.fremd : listen.eigen
  const hersteller = rolle.startsWith('implantat-') ? implantatsystem(plan.implantat.system).hersteller : ''
  return rolleFinden(katalog, rolle, plan.abformung === 'scan' ? 'scan' : 'abdruck', hersteller)
}

/**
 * Kronenmaterial als abgeleitete MAT-Positionen (Menge in g bzw. Einheiten). Edelmetall auf BEL-Einheiten
 * ersetzt dort den NEM-Verarbeitungsaufwand (L-Nr. 970 0). Mit eingelesener Laborrechnung bleibt das
 * Fremdlabor-Material deren Sache.
 */
export function kronenmaterial(plan: HkpPlan) {
  const labor = plan.positionen
    .filter((p) => p.ebene === 'BEL' || p.ebene === 'BEB')
    .map((p) => ({ zahn: p.zahn, ebene: p.ebene, nr: p.nr, labor: laborVon(p, plan) }))
    .filter((p) => !(plan.fremdlabor.import && p.labor === 'fremd'))
  const m = materialErmitteln(labor, plan.werkstoffe ?? {})
  let abzug = m.edelmetallBel
  const ohneSintern = new Set(kronenEinheiten(plan.positionen.filter((p) => p.ebene === 'BEL' || p.ebene === 'BEB'))
    .filter((e) => e.art === 'keramik' && werkstoffVon(e, plan.werkstoffe ?? {}).werkstoff !== 'zirkon').map((e) => e.zahn))
  const basis = plan.positionen.flatMap((p) => {
    if (p.auto && p.ebene === 'BEB' && p.nr === DIGITAL_BEB.sintern && ohneSintern.has(p.zahn)) return []
    // Versandkosten berechnet nur das gewerbliche Labor (KZBV-Prüfmodul: unzulässig im Eigenlabor)
    if (p.auto && p.ebene === 'BEL' && belNrNorm(p.nr) === '9330' && laborVon(p, plan) === 'eigen') return []
    if (!abzug || p.ebene !== 'BEL' || belNrNorm(p.nr) !== '9700') return [p]
    const weg = Math.min(abzug, p.anzahl)
    abzug -= weg
    return p.anzahl > weg ? [{ ...p, anzahl: p.anzahl - weg }] : []
  })
  const positionen = m.zeilen.map((z): Position => ({
    id: `mat-${z.zahn}`, ebene: 'MAT', nr: '', zahn: z.zahn, anzahl: z.menge, preis: z.einzel, text: z.text,
    labor: z.labor as Labor | undefined, auto: true, material: true,
    rolle: METALL.has(z.werkstoff) ? `legierung-${z.werkstoff}` : `rohling-${z.werkstoff}`,
  }))
  return { basis, positionen, hinweise: m.hinweise, edelmetallKasse: new Set(m.edelmetallKasse) }
}

const METALL = new Set(['nem', 'goldreduziert', 'hochgold'])

/**
 * Material, das die Arbeit braucht: Konfektionszähne je aufgestelltem Prothesenzahn (ersetzte Zähne, auch auf Implantaten
 * und am Steg), Funktionsabformung je Kiefer, Alginat (Situations-/Gegenkiefermodell), Präzisionsabformung und Registrat
 * nur bei Abdruck. Der Preis kommt aus dem Katalog der Praxis bzw. der Preisliste des Fremdlabors; führt der die Rolle
 * nicht, gilt der Standardpreis (rollenmaterial.ts). Mit eingelesener Laborrechnung sind die Zähne des Fremdlabors deren Sache.
 * Steht das Labor vollständig laut Beleg im Plan (laborLautBeleg), kommt nichts dazu.
 */
export function rollenMaterial(plan: HkpPlan, positionen: Position[]): Position[] {
  if (plan.einstellungen.laborLautBeleg) return []
  const prothesenKiefer = (['OK', 'UK'] as const).filter((k) => positionen.some((p) => p.zahn === k && PROTHESE(p)))
  const prothesenAbdruck = (plan.abformungProthese || plan.abformung) !== 'scan'
  // Zeile TP ohne die Kopie der Regelversorgung (regelInTp): nur eine eigene Planung stellt einen Weisheitszahn auf
  const zeilen = ohneRegelInTp(plan.zaehne)
  const prothesen = prothesenKiefer.map((k) => {
    // Befundklasse 4: Ein fehlender Weisheitszahn trägt in Zeile R ein E, aufgestellt wird er nicht.
    const total = plan.befunde.some((b) => /^4\.[1-4]$/.test(b.nr) && b.zahnGebiet === k)
    const zaehne = Object.entries(zeilen)
      .filter(([z, v]) => kieferVon(z) === k && istProthesenzahn(v.TP.trim() || v.R) && !(total && z[1] === '8' && !v.TP.trim()))
      .map(([z]) => z)
    const laborPos = positionen.find((p) => p.zahn === k && (p.ebene === 'BEL' || p.ebene === 'BEB'))
    const labor: Labor = (laborPos ? laborVon(laborPos, plan) : undefined) ?? (plan.einstellungen.labor === 'praxis' ? 'eigen' : 'fremd')
    return { kiefer: k, zaehne, funktionsabformung: positionen.some((p) => p.zahn === k && FUNKTIONSABFORMUNG(p)), abdruck: prothesenAbdruck, labor }
  })
  const kronenKiefer = [...new Set(positionen.filter(KRONE).map((p) => kieferVon(p.zahn)))]
  return rollenBedarf({ prothesen, kronenKiefer, abdruck: plan.abformung !== 'scan' })
    .filter((b) => !(b.labor === 'fremd' && plan.fremdlabor.import))
    .map((b): Position => ({ id: `rolle-${b.rolle}-${b.zahn}`, ebene: 'MAT', nr: '', zahn: b.zahn, anzahl: b.anzahl, rolle: b.rolle, auto: true, material: true, ...(b.labor ? { labor: b.labor } : {}) }))
}

export function berechnen(plan: HkpPlan, listen: Listen): Ergebnis {
  const hinweise: Hinweis[] = []
  const zusatz = zusatzleistungen(plan)
  const mat = kronenmaterial(plan)
  const allePositionen = [...mat.basis, ...zusatz.positionen, ...mat.positionen, ...rollenMaterial(plan, mat.basis)]
  const versorgungsart = versorgungsartErmitteln({ ...plan, positionen: allePositionen })
  const positionen = allePositionen.map((p) => positionBerechnen(p, listen, plan))

  const summe = (f: (p: BerechnetePosition) => boolean) => runden(positionen.filter(f).reduce((s, p) => s + p.betrag, 0))
  // BMV-Z Anlage 14b, III Nr. 2: Summe der Bewertungszahlen mal Punktwert, einmal gerundet – nicht je Position.
  // Positionen mit eigenem Preis (ohne Punktwert) gehen mit ihrem Betrag ein.
  const nachPunkten = (p: BerechnetePosition) => p.ebene === 'BEMA' && p.punktwert !== undefined
  const bemaPunkte = positionen.filter((p) => p.ebene === 'BEMA').reduce((s, p) => s + (p.punkte ?? 0) * p.anzahl, 0)
  const bemaHonorar = runden(
    runden(positionen.filter(nachPunkten).reduce((s, p) => s + (p.punkte ?? 0) * p.anzahl, 0) * (listen.bema?.punktwert ?? 0))
    + summe((p) => p.ebene === 'BEMA' && !nachPunkten(p)),
  )
  const gozHonorar = summe((p) => p.ebene === 'GOZ')
  const belNetto = summe((p) => p.ebene === 'BEL')
  const bebNetto = summe((p) => p.ebene === 'BEB')
  const eigenBel = summe((p) => p.ebene === 'BEL' && p.labor === 'eigen')
  const eigenBeb = summe((p) => p.ebene === 'BEB' && p.labor === 'eigen')
  const fremdBel = summe((p) => p.ebene === 'BEL' && p.labor === 'fremd')
  const fremdBeb = summe((p) => p.ebene === 'BEB' && p.labor === 'fremd')
  const eigenMat = summe((p) => p.ebene === 'MAT' && p.labor === 'eigen')
  const fremdMat = summe((p) => p.ebene === 'MAT' && p.labor === 'fremd')
  const material = summe((p) => p.ebene === 'MAT' && !p.labor)
  const satz = plan.einstellungen.mwstLabor / 100
  const eigenNetto = runden(eigenBel + eigenBeb + eigenMat)
  const fremdNetto = runden(fremdBel + fremdBeb + fremdMat)
  const eigenMwst = runden(eigenNetto * satz)
  const fremdMwst = runden(fremdNetto * satz)
  // Praxismaterial (z. B. Implantatteile) trägt dieselbe MwSt. wie Laborleistungen
  const materialMwst = runden(material * satz)
  const laborMwst = runden(eigenMwst + fremdMwst + materialMwst)
  const materialUndLabor = runden(eigenNetto + fremdNetto + laborMwst + material)
  const gesamt = runden(bemaHonorar + gozHonorar + materialUndLabor)

  const stufe = plan.zuschuss.haertefall ? '100' : plan.zuschuss.bonus
  const befunde: BerechneterBefund[] = plan.befunde.map((b) => {
    const e = finden<FestzuschussEintrag>(listen.fz, b.nr)
    if (!e) return { ...b, text: '', einzelbetrag: 0, betrag: 0, betrag100: 0, fehler: `Befund ${b.nr} nicht in der Festzuschussliste` }
    return {
      ...b,
      text: e.text,
      einzelbetrag: e.betraege[stufe],
      betrag: runden(e.betraege[stufe] * b.anzahl),
      betrag100: runden(e.betraege['100'] * b.anzahl),
    }
  })
  const festzuschuss = runden(befunde.reduce((s, b) => s + b.betrag, 0))
  const festzuschuss100 = runden(befunde.reduce((s, b) => s + b.betrag100, 0))
  const festzuschussRegel = runden(
    befunde.reduce((s, b) => s + (finden<FestzuschussEintrag>(listen.fz, b.nr)?.betraege[plan.zuschuss.bonus] ?? 0) * b.anzahl, 0),
  )

  let kassenanteil: number
  if (plan.zuschuss.haertefall && versorgungsart === 'regel') {
    // Härtefall + Regelversorgung: Kasse trägt die tatsächlichen Kosten (bei NEM)
    const edelmetall = summe((p) => !!p.material && mat.edelmetallKasse.has(p.zahn))
    kassenanteil = runden(gesamt - edelmetall * (1 + satz))
    hinweise.push({ stufe: 'info', text: 'Härtefall mit Regelversorgung: Die Krankenkasse übernimmt die tatsächlichen Kosten (nur NEM-Legierung).' })
  } else {
    kassenanteil = Math.min(festzuschuss, gesamt)
  }
  const eigenanteil = runden(gesamt - kassenanteil)
  const eigenanteilRegel = plan.zuschuss.haertefall ? 0 : runden(festzuschuss100 - festzuschussRegel)

  // ---- Prüfungen ----
  hinweise.push(...(listen.hinweise ?? []))
  for (const text of mat.hinweise) hinweise.push({ stufe: text.startsWith('Kronenmaterial nicht') || text.startsWith('Lithium') ? 'warnung' : 'info', text })
  for (const p of positionen) if (p.fehler) hinweise.push({ stufe: 'fehler', text: p.fehler, ids: [p.id] })
  const standard = standardHinweis(positionen.filter((p) => p.standardpreis))
  if (standard) hinweise.push({ stufe: 'info', text: standard, ids: positionen.filter((p) => p.standardpreis).map((p) => p.id) })
  const richtpreise = [...new Set(positionen.filter((p) => p.richtpreis).map((p) => p.nr))].sort()
  if (richtpreise.length)
    hinweise.push({ stufe: 'info', text: `BEB ${richtpreise.join(', ')}: Richtpreis der Standardposition – Preis in der BEB-Liste (Preislisten) prüfen und eintragen.` })
  for (const b of befunde) if (b.fehler) hinweise.push({ stufe: 'fehler', text: b.fehler })
  // Befund, aus dem sich keine Regelversorgung sicher bestimmen lässt: als Fehler zeigen, nicht still übergehen
  for (const f of befundFehler(plan))
    hinweise.push({ stufe: 'fehler', text: `Keine Regelversorgung gesetzt – ${f} Bitte Zeile B prüfen.` })
  if (!plan.befunde.length) hinweise.push({ stufe: 'fehler', text: 'Ein Antrag ohne Befund-Nr. für Festzuschüsse ist nicht zulässig.' })
  // Teilplanung: Lücken, die dieser Plan ausdrücklich nicht versorgt – warnen, weil der Festzuschuss an der vollständigen Versorgung hängt
  for (const [kiefer, name] of [['OK', 'Oberkiefer'], ['UK', 'Unterkiefer']] as const) {
    const ohne = unversorgteLuecken(plan.zaehne, regelOptionen(plan)).filter((z) => kieferVon(z) === kiefer)
    if (!ohne.length) continue
    hinweise.push({ stufe: 'warnung', text: `Teilplanung ${name}: ${ohne.join(', ')} ${ohne.length > 1 ? 'bleiben' : 'bleibt'} in diesem Plan ohne Ersatz. Zeile R zeigt die vollständige Regelversorgung des Kiefers, Festzuschuss und Leistungen gelten nur dem geplanten Teil. Festzuschüsse werden gewährt, wenn die auslösenden Befunde so versorgt sind, dass keine weitere Versorgungsnotwendigkeit besteht (Festzuschuss-Richtlinie A Nr. 2) – bitte prüfen, ob der ganze Befund zu planen ist, gegebenenfalls in Therapieschritten. »Regelversorgung planen« plant den ganzen Befund.` })
  }
  if (zusatz.positionen.length)
    hinweise.push({ stufe: 'info', text: `Zusätzliche GOZ-Leistungen (${zusatz.positionen.length}): nur berechnen, wenn sie tatsächlich erbracht werden. Sie gehen über die Regelversorgung hinaus – die Versorgung wird gleichartig (Teil 2 ausfüllen, Patient aufklären).` })
  if (fremdNetto > 0) {
    const fl = plan.fremdlabor
    if (!fl.import) hinweise.push({ stufe: 'info', text: 'Fremdlabor: Preise sind vorläufig (BEL-Höchstpreis Gewerbe bzw. BEB-Liste) – Labor-XML (Kostenvoranschlag) einlesen.' })
    else if (Math.abs(fl.import.netto - fremdNetto) > 0.01)
      hinweise.push({ stufe: 'warnung', text: `Fremdlabor: Positionen (${fremdNetto.toFixed(2)} € netto) weichen von der eingelesenen Laborrechnung ${fl.import.rechnungsnummer} (${fl.import.netto.toFixed(2)} €) ab.` })
  }
  for (const text of kombinationenPruefen(plan.befunde)) hinweise.push({ stufe: text.includes('nicht') || text.includes('höchstens') ? 'warnung' : 'info', text })
  if (!Object.values(plan.zaehne).some((z) => z.B.trim()) && plan.verwaltung.art === 'HKP')
    hinweise.push({ stufe: 'warnung', text: 'Zeile B (Befund) ist leer – der Befund des gesamten Gebisses ist anzugeben.' })
  for (const p of positionen.filter((x) => x.ebene === 'GOZ')) {
    const f = p.faktor ?? 0
    if (f > 3.5) hinweise.push({ stufe: 'warnung', text: `GOZ ${p.nr} (Zahn ${p.zahn || '–'}): Faktor ${f} über 3,5 – schriftliche Vereinbarung nach § 2 GOZ vor Behandlung nötig.`, ids: [p.id], art: 'faktor_ueber_35' })
    if (f < 1) hinweise.push({ stufe: 'fehler', text: `GOZ ${p.nr}: Faktor unter 1,0 ist nicht zulässig.`, ids: [p.id], art: 'faktor_unter_1' })
  }
  const begruendet = positionen.filter((p) => p.ebene === 'GOZ' && p.faktorBegruendung)
  if (begruendet.length) {
    const eigene = begruendet.filter((p) => p.faktorBegruendung !== standardBegruendung(p.nr)).length
    hinweise.push({ stufe: 'info', text: `${begruendet.length} GOZ-Position(en) über dem 2,3-fachen Satz: Begründung nach § 10 Abs. 3 GOZ ist eingesetzt (${eigene ? `${eigene} eigene, ` : ''}${begruendet.length - eigene} Standardtext) – bitte patientenbezogen prüfen.` })
  }
  const je9050 = new Map<string, number>()
  for (const p of positionen) if (p.ebene === 'GOZ' && p.nr === '9050') for (const z of p.zahn.split(/[^0-9]+/).filter(Boolean)) je9050.set(z, (je9050.get(z) ?? 0) + p.anzahl)
  for (const [z, n] of je9050) if (n > 3) hinweise.push({ stufe: 'warnung', text: `GOZ 9050 an Implantat ${z}: ${n}× – höchstens dreimal je Implantat und einmal je Sitzung.`, ids: positionen.filter((p) => p.ebene === 'GOZ' && p.nr === '9050' && p.zahn.split(/[^0-9]+/).includes(z)).map((p) => p.id) })
  const ohne9050 = implantatZaehne(plan.zaehne).filter((z) => !je9050.has(z) && positionen.some((p) => p.ebene === 'GOZ' && p.zahn.split(/[^0-9]+/).includes(z)))
  if (ohne9050.length) hinweise.push({ stufe: 'info', text: `GOZ 9050 fehlt an Implantat ${ohne9050.join(', ')} – in der Regel 2× je Implantat (Abformung und Eingliederung).` })
  if (versorgungsart === 'regel' && (gozHonorar > 0 || bebNetto > 0))
    hinweise.push({ stufe: 'warnung', text: 'GOZ- oder BEB-Positionen bei Regelversorgung – Zeile TP ausfüllen oder Versorgungsart prüfen.' })
  if (versorgungsart !== 'regel' && gozHonorar === 0)
    hinweise.push({ stufe: 'warnung', text: 'Gleich-/andersartige Versorgung ohne GOZ-Positionen – Teil 2 ist verpflichtend auszufüllen.' })
  if (versorgungsart !== 'regel' && belNetto + bebNetto > 1000)
    hinweise.push({ stufe: 'info', text: 'Zahntechnische Leistungen über 1.000 €: Kostenvoranschlag nach § 9 GOZ auf Wunsch aushändigen.' })
  const direkt = direktabrechnungErmitteln(plan, versorgungsart, positionen)
  if (versorgungsart === 'andersartig')
    hinweise.push({
      stufe: 'info',
      text: direkt.direkt
        ? `Direktabrechnung: andersartige Versorgung${direkt.anteil < 1 ? ` (${Math.round(direkt.anteil * 100)} % des Honorars andersartig)` : ''} – der Patient erhält die Rechnung über die Gesamtkosten, die Kasse zahlt ihm den Festzuschuss (Vordruck 3e).`
        : `Mischfall: nur ${Math.round(direkt.anteil * 100)} % des Honorars andersartig (Grenze 50 %) – Abrechnung des Festzuschusses über die KZV, keine Direktabrechnung.`,
    })
  const supra = supraErneuerung(plan)
  if (supra.length && versorgungsart === 'andersartig')
    hinweise.push({ stufe: 'info', text: `Erneuerung der Suprakonstruktion (${supra.join(', ')}): andersartige Versorgung. Auf dem HKP bleibt Zeile R an diesen Zähnen leer, die Suprakonstruktion steht in Zeile TP (BMV-Z Anlage 14d) – so geht der Plan auch an das PVS. Regelversorgung ist sie nur im Ausnahmefall nach Nr. 36 ZE-Richtlinie.` })
  if (plan.zuschuss.haertefall && versorgungsart !== 'regel')
    hinweise.push({ stufe: 'info', text: 'Härtefall bei gleich-/andersartiger Versorgung: Zuschuss ist auf den Festzuschuss in Höhe von 100 % begrenzt.' })
  const gedruckt = (p: Position) => p.ebene === 'BEB' && p.nr === '0009'
  if (positionen.some(GIPSMODELL) && positionen.some(gedruckt))
    hinweise.push({ stufe: 'fehler', text: 'Gipsmodell und gedrucktes Modell (BEB 0009) zugleich – entweder klassische Abformung oder Intraoralscan, nie beide Modelle.', ids: positionen.filter((p) => GIPSMODELL(p) || gedruckt(p)).map((p) => p.id), art: 'ausschluss' })
  if (!plan.verwaltung.herstellungsort.trim())
    hinweise.push({ stufe: 'warnung', text: 'Herstellungsort bzw. -land des Zahnersatzes fehlt.' })

  return {
    versorgungsart,
    direktabrechnung: direkt.direkt,
    positionen,
    befunde,
    summen: {
      bemaPunkte, bemaHonorar, gozHonorar, belNetto, bebNetto, laborMwst, material, materialMwst, materialUndLabor,
      eigenBel, eigenBeb, eigenMat, eigenNetto, eigenMwst, fremdBel, fremdBeb, fremdMat, fremdNetto, fremdMwst,
      gesamt, festzuschuss, festzuschuss100, kassenanteil, eigenanteil, eigenanteilRegel,
    },
    hinweise,
    zusatzNichtAngesetzt: zusatz.nichtAngesetzt,
  }
}
