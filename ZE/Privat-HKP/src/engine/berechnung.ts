import gozMitgeliefert from '../data/goz-2012.json'
import bebMitgeliefert from '../data/beb-itz-2024.json'
import { aktuell } from '../daten'
import type { GenutzteListe } from '../components/Listen'
import type { Anpassung, Einstellungen, Labor, ListenEintrag, Plan, Position } from '../types'
import { planen } from './planung'
import { standardBegruendung } from './begruendung'
import { LABOR_AUFSCHLAG_MAX, LABOR_AUFSCHLAG_MIN, zusatzleistungen } from './zusatz'
import { eigenFinden, type EigenPosition } from './eigenlabor'
import { DIGITAL_BEB, mitDigital } from './digital'
import { kronenEinheiten, materialErmitteln, werkstoffVon } from './material'
import { bebErgaenzen } from './beb-standard'
import { katalogZuordnen } from './zuordnung'
import { hatStandardpreis, istProthesenzahn, rollenBedarf, rollenPreis, standardHinweis, type Kiefer } from './rollenmaterial'
import { kieferVon } from './zahnschema'

const gozDaten = aktuell('goz-2012.json', gozMitgeliefert)
const bebDaten = aktuell('beb-itz-2024.json', bebMitgeliefert)

/** Listen, die "Preislisten aktualisieren" erneuert. */
export const GENUTZTE_LISTEN: GenutzteListe[] = [
  { datei: 'goz-2012.json', name: 'GOZ (Privathonorar)', mitgeliefert: gozMitgeliefert, aktuell: gozDaten },
  { datei: 'beb-itz-2024.json', name: 'BEB (Privat-Labor)', mitgeliefert: bebMitgeliefert, aktuell: bebDaten },
]

export const GOZ_PUNKTWERT = gozDaten.punktwert
export const GOZ: Map<string, ListenEintrag> = new Map((gozDaten.eintraege as ListenEintrag[]).map((e) => [e.nr, e]))
export const BEB: Map<string, ListenEintrag> = new Map(
  bebErgaenzen({ eintraege: bebDaten.eintraege as { nr: string; text: string; preis: number }[] }).eintraege.map((e) => [e.nr, e]),
)
export const BEB_NAME = bebDaten.name

const LEER: readonly EigenPosition[] = []
const zugeordnet = new WeakMap<readonly EigenPosition[], EigenPosition[]>()
/** Eigenlabor der Praxis mit den digitalen Schritten, jede Position ihrem Leistungsschritt zugeordnet (wie im HKP) */
export function eigenKatalog(k: readonly EigenPosition[] = LEER): EigenPosition[] {
  let z = zugeordnet.get(k)
  if (!z) zugeordnet.set(k, (z = katalogZuordnen(mitDigital(k))))
  return z
}

export const SCHWELLENWERT = 2.3
const GOAE_PUNKTWERT = 0.0582873
const GOAE_B: Record<string, { punkte: number; text: string }> = {
  '1': { punkte: 80, text: 'Beratung – auch mittels Fernsprecher' },
  '3': { punkte: 150, text: 'Eingehende, das gewöhnliche Maß übersteigende Beratung – auch mittels Fernsprecher –, mindestens 10 Minuten' },
  '5': { punkte: 80, text: 'Symptombezogene Untersuchung' },
  '6': { punkte: 100, text: 'Vollständige Untersuchung mindestens eines Organsystems (Kauorgan)' },
  '34': { punkte: 300, text: 'Erörterung der Auswirkungen einer Erkrankung auf die Lebensgestaltung, mindestens 20 Minuten (Aufklärungsgespräch)' },
}
export const HOECHSTSATZ = 3.5

export interface Zeile extends Position {
  text: string
  einzel: number
  betrag: number
  faktor?: number
  punkte?: number
  /** Nummer der praxiseigenen Laborposition, die Preis und Text liefert */
  eigen?: string
  /** Nummer der Position aus der Preisliste des Fremdlabors, die Preis und Text liefert */
  fremd?: string
  /** Standardpreis: der Betrag stammt nicht aus dem Katalog der Praxis bzw. der Preisliste des Fremdlabors */
  standardpreis?: boolean
}

export interface Kalkulation {
  honorar: Zeile[]
  /** Laborleistungen und Labormaterial beider Labore; Zeilen des Fremdlabors tragen `labor: 'fremd'` */
  labor: Zeile[]
  material: Zeile[]
  summeHonorar: number
  /** Eigen- und Fremdlabor zusammen */
  summeLaborNetto: number
  /** Praxislabor netto und dessen MwSt. */
  eigenNetto: number
  eigenMwst: number
  /** gewerbliches Labor netto und dessen MwSt. (vorläufig, bis dessen Rechnung eingelesen ist) */
  fremdNetto: number
  fremdMwst: number
  /** MwSt. beider Labore */
  mwst: number
  /** MwSt.-Satz in Prozent auf das Labor (Praxismaterial ohne MwSt.) */
  mwstSatz: number
  summeMaterial: number
  gesamt: number
  hinweise: string[]
  nichtAngesetzt: string[]
}

export const runden = (x: number) => Math.round(x * 100) / 100

export function gozEinzel(nr: string, faktor: number) {
  return runden((GOZ.get(nr)?.punkte ?? 0) * GOZ_PUNKTWERT * faktor)
}

/** Laborleistung oder Labormaterial (mit MwSt.), im Unterschied zu Honorar und Praxismaterial */
export const imLabor = (p: Pick<Position, 'ebene' | 'material' | 'labor'>) => p.ebene === 'BEB' || (p.ebene === 'MAT' && (!!p.material || !!p.labor))

/** Herstellendes Labor: die Angabe an der Position, sonst die Laborwahl des Plans (ohne Wahl das Praxislabor) */
export function laborVon(p: Pick<Position, 'ebene' | 'material' | 'labor'>, plan: Pick<Plan, 'labor'>): Labor | undefined {
  if (!imLabor(p)) return undefined
  return p.labor ?? (plan.labor === 'gewerbe' ? 'fremd' : 'eigen')
}

/** GOZ der Prothese je Kiefer (5210 Modellguss, 5220/5230 Totalprothese), der Funktionsabformung und der präparierten Zähne */
const PROTHESE_GOZ = new Set(['5210', '5220', '5230'])
const FUNKTION_GOZ = new Set(['5180', '5190'])
const KRONE_GOZ = new Set(['2200', '2210', '2220', '5000', '5010', '5020', '5030', '5040'])
const KIEFER: readonly Kiefer[] = ['OK', 'UK']

/**
 * Material, das die Arbeit braucht (wie im HKP): Konfektionszähne je aufgestelltem Prothesenzahn – sie gehören dem Labor,
 * das die Prothese fertigt –, dazu als Material der Praxis Funktionsabformung, Präzisionsabformung, Registrat und Alginat.
 * Abformmaterial nur bei gewähltem Abdruck. Der Preis folgt in `kalkulieren` aus Katalog bzw. Preisliste, sonst gilt der
 * Standardpreis. Mit eingelesener Laborrechnung sind die Zähne des Fremdlabors deren Sache.
 */
function rollenMaterial(plan: Plan, ps: readonly Position[]): Position[] {
  const goz = ps.filter((p) => p.ebene === 'GOZ')
  const prothesen = KIEFER.filter((k) => goz.some((p) => p.zahn === k && PROTHESE_GOZ.has(p.nr))).map((k) => {
    const stueck = ps.find((p) => p.ebene === 'BEB' && p.zahn === k && !p.ausXml)
    return {
      kiefer: k,
      zaehne: Object.entries(plan.zaehne).filter(([z, v]) => kieferVon(z) === k && istProthesenzahn(v.TP)).map(([z]) => z),
      funktionsabformung: goz.some((p) => p.zahn === k && FUNKTION_GOZ.has(p.nr)),
      abdruck: (plan.abformungProthese || plan.abformung) === 'abdruck',
      labor: (stueck ? laborVon(stueck, plan) : undefined) ?? (plan.labor === 'gewerbe' ? 'fremd' as const : 'eigen' as const),
    }
  })
  const kronenKiefer = KIEFER.filter((k) => goz.some((p) => p.zahn.length === 2 && kieferVon(p.zahn) === k && KRONE_GOZ.has(p.nr)))
  return rollenBedarf({ prothesen, kronenKiefer, abdruck: plan.abformung === 'abdruck' })
    .filter((b) => !(b.labor === 'fremd' && plan.fremdlabor?.import))
    .map((b): Position => ({
      id: `rolle:${b.rolle}:${b.zahn}`, ebene: 'MAT', nr: '', zahn: b.zahn, anzahl: b.anzahl, rolle: b.rolle, auto: true,
      ...(b.labor ? { material: true, labor: b.labor } : {}),
    }))
}

/**
 * Positionen aus Planung + Reglern + Anpassungen + manuellen Einträgen zusammenführen. Ist die Rechnung des
 * Fremdlabors eingelesen, stehen deren Zeilen im Plan; was die Planung dem Fremdlabor zurechnet (Leistungen und
 * Kronenmaterial), entfällt dann – wie im HKP ist es Sache der Rechnung.
 */
export function positionen(plan: Plan): { positionen: Position[]; hinweise: string[]; nichtAngesetzt: string[] } {
  const { positionen: auto, hinweise } = planen(plan.zaehne, plan.abformung, plan.implantat, plan.abformungProthese ?? '')
  const r = plan.regler
  const zusatz = zusatzleistungen({
    zaehne: plan.zaehne, abformung: plan.abformung, basis: [...auto, ...plan.manuell.filter((p) => !p.ausXml)],
    gozStufe: r.gozStufe, laborStufe: r.laborStufe, aus: r.aus,
  })
  const entfernt = new Set(plan.entfernt)
  const anpassen = (ps: Position[]) => ps.filter((p) => !entfernt.has(p.id)).map((p) => ({ ...p, ...(plan.anpassungen[p.id] as Anpassung | undefined) }))
  const ohneSintern = new Set(kronenEinheiten(auto.filter((p) => p.ebene === 'BEB'))
    .filter((e) => e.art === 'keramik' && werkstoffVon(e, plan.werkstoffe ?? {}).werkstoff !== 'zirkon').map((e) => e.zahn))
  const berechnet = !!plan.fremdlabor?.import
  const inRechnung = (p: Position) => berechnet && laborVon(p, plan) === 'fremd'
  const angepasst = anpassen([...auto, ...zusatz.positionen])
    .filter((p) => !(p.auto && p.ebene === 'BEB' && p.nr === DIGITAL_BEB.sintern && ohneSintern.has(p.zahn)))
    .filter((p) => !inRechnung(p))
  const einheiten = [...angepasst, ...plan.manuell].filter((p) => p.ebene === 'BEB' && !p.ausXml && !inRechnung(p))
  const mat = materialErmitteln(einheiten.map((p) => ({ zahn: p.zahn, ebene: p.ebene, nr: p.nr, labor: laborVon(p, plan) })), plan.werkstoffe ?? {})
  const material = anpassen(mat.zeilen.map((z): Position => ({
    id: `mat:${z.zahn}`, ebene: 'MAT', nr: '', zahn: z.zahn, anzahl: z.menge, preis: z.einzel, text: z.text, auto: true, material: true,
    ...(z.labor === 'fremd' ? { labor: 'fremd' as const } : {}),
  })))
  const rollen = anpassen(rollenMaterial(plan, [...angepasst, ...plan.manuell]))
  return { positionen: [...angepasst, ...plan.manuell, ...material, ...rollen], hinweise: [...hinweise, ...mat.hinweise], nichtAngesetzt: zusatz.nichtAngesetzt }
}

/** Plan ohne Reglerwirkung – Vergleichsbasis für die Differenzen in der Kostenleiste */
export const ohneRegler = (plan: Plan): Plan => ({ ...plan, regler: { gozStufe: 0, gozFaktor: 0, laborStufe: 0, laborAufschlag: 0, aus: [] } })

export function kalkulieren(plan: Plan, e: Einstellungen): Kalkulation {
  const { positionen: alle, hinweise, nichtAngesetzt } = positionen(plan)
  const standardFaktor = plan.regler.gozFaktor > 0 ? plan.regler.gozFaktor : e.gozFaktor
  const aufschlag = Math.min(Math.max(plan.regler.laborAufschlag, LABOR_AUFSCHLAG_MIN), LABOR_AUFSCHLAG_MAX)
  const honorar: Zeile[] = []
  const labor: Zeile[] = []
  const material: Zeile[] = []
  for (const p of alle) {
    if (p.ebene === 'GOZ') {
      const eintrag = GOZ.get(p.nr)
      const faktor = p.faktor ?? standardFaktor
      const einzel = gozEinzel(p.nr, faktor)
      if (!eintrag) hinweise.push(`GOZ ${p.nr} ist im Gebührenverzeichnis nicht vorhanden.`)
      if (faktor > HOECHSTSATZ) hinweise.push(`GOZ ${p.nr}: Faktor ${faktor.toFixed(1).replace('.', ',')} über 3,5 erfordert eine schriftliche Vereinbarung nach § 2 GOZ vor Behandlungsbeginn.`)
      honorar.push({
        ...p, faktor, einzel, punkte: eintrag?.punkte,
        text: p.text || eintrag?.text || '–',
        begruendung: faktor > SCHWELLENWERT ? p.begruendung || standardBegruendung(p.nr) : undefined,
        betrag: runden(einzel * p.anzahl),
      })
    } else if (p.ebene === 'GOAE') {
      const eintrag = GOAE_B[p.nr]
      const faktor = p.faktor ?? standardFaktor
      const einzel = runden((eintrag?.punkte ?? 0) * GOAE_PUNKTWERT * faktor)
      if (!eintrag) hinweise.push(`GOÄ ${p.nr} ist im Gebührenverzeichnis nicht vorhanden.`)
      if (faktor > HOECHSTSATZ) hinweise.push(`GOÄ ${p.nr}: Faktor ${faktor.toFixed(1).replace('.', ',')} über 3,5 erfordert eine schriftliche Vereinbarung nach § 2 GOÄ vor Behandlungsbeginn.`)
      honorar.push({
        ...p, faktor, einzel, punkte: eintrag?.punkte,
        text: p.text || eintrag?.text || '–',
        begruendung: faktor > SCHWELLENWERT ? p.begruendung : undefined,
        betrag: runden(einzel * p.anzahl),
      })
    } else if (p.ebene === 'BEB') {
      const lab = laborVon(p, plan)
      if (p.ausXml) {
        // Zeile der Laborrechnung: Preis und Text der Rechnung, keine Liste (eine BEL-Nummer ist keine BEB-Nummer)
        const einzel = runden(p.preis ?? 0)
        labor.push({ ...p, labor: lab, einzel, text: p.text || '–', betrag: runden(einzel * p.anzahl) })
        continue
      }
      const k = { ablauf: plan.abformung, auto: p.auto }
      const fremd = lab === 'fremd' ? fremdFinden(plan, e, p.nr, k) : undefined
      if (fremd) {
        const einzel = runden(p.preis ?? fremd.preis)
        labor.push({ ...p, labor: lab, fremd: fremd.nr, einzel, text: p.text || fremd.text, betrag: runden(einzel * p.anzahl) })
        continue
      }
      const eintrag = BEB.get(p.nr)
      const eigen = lab === 'eigen' || !eintrag ? eigenFinden(eigenKatalog(e.eigenlabor), p.nr, k) : undefined
      if (eigen) {
        const einzel = runden(p.preis ?? eigen.preis)
        labor.push({ ...p, labor: lab, eigen: eigen.nr, einzel, text: p.text || eigen.text, betrag: runden(einzel * p.anzahl) })
        continue
      }
      const einzel = runden(p.preis ?? (eintrag?.preis ?? 0) * (1 + aufschlag / 100))
      if (!eintrag && p.preis === undefined) hinweise.push(`BEB ${p.nr} ist in der Laborpreisliste nicht vorhanden – Preis bitte eintragen.`)
      labor.push({ ...p, labor: lab, einzel, text: p.text || eintrag?.text || '–', betrag: runden(einzel * p.anzahl) })
    } else if (p.auto && hatStandardpreis(p.rolle)) {
      // Zähne, Abformmaterial, Registrat: Katalog der Praxis bzw. Preisliste des Fremdlabors, sonst der Standardpreis
      const lab = laborVon(p, plan)
      const s = rollenPreis(lab === 'fremd' ? e.fremdlabor : e.eigenlabor, p.rolle, plan.abformung === 'scan' ? 'scan' : 'abdruck', lab)
      const einzel = runden(p.preis ?? s.preis)
      ;(lab ? labor : material).push({
        ...p, ...(lab ? { labor: lab } : {}), einzel, text: p.text || s.text, betrag: runden(einzel * p.anzahl),
        ...(s.nr ? (lab === 'fremd' ? { fremd: s.nr } : { eigen: s.nr }) : {}),
        ...(s.standard && p.preis === undefined ? { standardpreis: true } : {}),
      })
    } else {
      const einzel = runden(p.preis ?? 0)
      const lab = laborVon(p, plan)
      ;(lab ? labor : material).push({ ...p, ...(lab ? { labor: lab } : {}), einzel, text: p.text || 'Material', betrag: runden(einzel * p.anzahl) })
    }
  }
  const stoff = (z: Zeile) => Number(z.ebene === 'MAT')
  // Zeilen einer Laborrechnung stehen hinter der Planung und behalten die Reihenfolge der Rechnung
  const sortieren = (a: Zeile, b: Zeile) => Number(!!a.ausXml) - Number(!!b.ausXml) || (a.ausXml ? 0 : stoff(a) - stoff(b) || a.nr.localeCompare(b.nr) || a.zahn.localeCompare(b.zahn))
  honorar.sort(sortieren)
  labor.sort(sortieren)
  const summe = (z: Zeile[]) => runden(z.reduce((s, x) => s + x.betrag, 0))
  const summeHonorar = summe(honorar)
  const eigenNetto = summe(labor.filter((z) => z.labor !== 'fremd'))
  const fremdNetto = summe(labor.filter((z) => z.labor === 'fremd'))
  const summeLaborNetto = runden(eigenNetto + fremdNetto)
  const eigenMwst = runden(eigenNetto * e.mwst / 100)
  const fremdMwst = runden(fremdNetto * e.mwst / 100)
  const mwst = runden(eigenMwst + fremdMwst)
  const summeMaterial = summe(material)
  const standard = standardHinweis([...labor, ...material].filter((z) => z.standardpreis))
  if (standard) hinweise.push(standard)
  const rechnung = plan.fremdlabor?.import
  if (labor.some((z) => z.labor === 'fremd')) {
    if (!rechnung) hinweise.push('Fremdlabor: Preise sind vorläufig (Preisliste des Labors bzw. BEB-Liste) – Labor-XML (Kostenvoranschlag) einlesen.')
    else if (Math.abs(rechnung.netto - fremdNetto) > 0.01)
      hinweise.push(`Fremdlabor: Positionen (${fremdNetto.toFixed(2)} € netto) weichen von der eingelesenen Laborrechnung ${rechnung.rechnungsnummer} (${rechnung.netto.toFixed(2)} €) ab.`)
  }
  return {
    honorar, labor, material, summeHonorar, summeLaborNetto, eigenNetto, eigenMwst, fremdNetto, fremdMwst, mwst, mwstSatz: e.mwst, summeMaterial,
    gesamt: runden(summeHonorar + summeLaborNetto + mwst + summeMaterial),
    hinweise,
    nichtAngesetzt,
  }
}

const fremdZugeordnet = new WeakMap<readonly EigenPosition[], EigenPosition[]>()
/** Preisliste des Fremdlabors gilt, solange dessen Rechnung (Labor-XML) nicht eingelesen ist */
function fremdFinden(plan: Plan, e: Einstellungen, nr: string, k: { ablauf: Plan['abformung']; auto?: boolean }): EigenPosition | undefined {
  const liste = e.fremdlabor
  if (plan.fremdlabor?.import || !liste?.length) return undefined
  let z = fremdZugeordnet.get(liste)
  if (!z) fremdZugeordnet.set(liste, (z = katalogZuordnen(liste)))
  return eigenFinden(z, nr, k)
}

export const euro = (x: number) => x.toLocaleString('de-DE', { style: 'currency', currency: 'EUR' })
