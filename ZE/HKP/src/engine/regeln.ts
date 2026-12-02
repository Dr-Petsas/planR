import type { Ebene, FestzuschussBefund, HkpPlan, KlinischeAngaben, Position, Reparatur, ZahnZeilen } from '../types'
import { reparaturenAnwenden } from './reparaturen'
import { implantatPositionen, supraAlsRegelversorgung } from './implantat'
import { abformungAnwenden, implantatAbformung, interimScannen } from './abformung'
import { TP_ZUORDNUNG, therapieplanAnwenden } from './therapie'
import { modelleErgaenzen } from './modelle'
import { ADHAESIV_NICHT_ANGENOMMEN, adhaesivPlanung, type AdhaesivBruecke } from './adhaesiv'
import {
  FEHLEND, KRONE_NOETIG, OBERKIEFER, TEILKRONE_NOETIG, UNTERKIEFER, VERSORGUNG_NOETIG,
  imVerblendbereich, istFrontzahn, istWeisheitszahn, kieferVon,
} from './zahnschema'

export interface RegelErgebnis {
  R: Record<string, string>
  befunde: FestzuschussBefund[]
  positionen: Position[]
  hinweise: string[]
  /**
   * Gesetzt, wenn sich aus Zeile B keine Regelversorgung sicher bestimmen lässt (Befund in sich nicht schlüssig).
   * Dann sind R, befunde und positionen leer; die Gründe stehen hier und in den Hinweisen.
   */
  fehler?: string[]
  /**
   * Teilplanung (Option unversorgt): Zeile R der betroffenen Kiefer, wie sie auf dem HKP steht – die vollständige
   * Regelversorgung des Kiefers, je Zahn (auch leer). R, befunde und positionen gelten nur dem geplanten Teil.
   */
  zeileR?: Record<string, string>
}

let zaehler = 0
const id = () => `auto-${Date.now().toString(36)}-${(zaehler++).toString(36)}`

export { TP_ZUORDNUNG }

interface Luecke {
  zaehne: string[]
  vor: string
  nach: string
}

function pos(ebene: Ebene, nr: string, zahn: string, anzahl = 1): Position {
  return { id: id(), ebene, nr, zahn, anzahl, auto: true }
}

function befund(nr: string, zahnGebiet: string, anzahl = 1): FestzuschussBefund {
  return { id: id(), nr, zahnGebiet, anzahl, auto: true }
}

const kuerzel = (z: ZahnZeilen | undefined) => (z?.B ?? '').trim().toLowerCase()

/**
 * Zähne, die zu ersetzen sind: fehlend, nicht erhaltungswürdig oder mit unbrauchbarem Ersatz. Für i und ix
 * (Implantat ohne Krone, zu entfernendes Implantat) gilt der Befund vor der Implantation, also die Lücke
 * (laut DPF 3.2.3: fi und ix rechnen wie f).
 */
const ZU_ERSETZEN = new Set([...VERSORGUNG_NOETIG, 'i', 'ix'])
/** Vorhandener Ersatz, der bleibt: weder Lücke noch eigener Zahn. Er zählt nicht zu den fehlenden Zähnen (laut DPF 3.2.3). */
const ERSATZ_BLEIBT = new Set([...FEHLEND].filter((k) => !ZU_ERSETZEN.has(k) && k !== 'r' && k !== 'rw'))
const istSchneidezahn = (z: string) => z[1] === '1' || z[1] === '2'

/** Analysiert einen Kiefer: eigene Zähne, zu ersetzende Zähne, zahnbegrenzte Lücken, Freiend */
function kieferAnalyse(reihe: string[], zaehne: Record<string, ZahnZeilen>) {
  const sitz = reihe.filter((z) => kuerzel(zaehne[z]) !== ')(')
  const fehlt = (z: string) => ZU_ERSETZEN.has(kuerzel(zaehne[z]))
  const ersatz = (z: string) => ERSATZ_BLEIBT.has(kuerzel(zaehne[z]))
  // Wurzelstiftkappen (r, rw) sitzen auf einer eigenen Wurzel und zählen zum Restzahnbestand (laut DPF 3.2.3: Befund 4.1/4.3).
  const vorhanden = sitz.filter((z) => !fehlt(z) && !ersatz(z))
  const fehlendOhne8 = sitz.filter((z) => fehlt(z) && !istWeisheitszahn(z))

  // Zahnbegrenzte Lücken
  const luecken: Luecke[] = []
  let start = -1
  for (let i = 0; i < sitz.length; i++) {
    if (fehlt(sitz[i])) {
      if (start < 0) start = i
    } else {
      if (start > 0) luecken.push({ zaehne: sitz.slice(start, i), vor: sitz[start - 1], nach: sitz[i] })
      start = -1
    }
  }

  // Freiend: distale Zähne fehlen (Zahn 8 vorhanden gilt als Pfeiler). Fehlt nur der 7er (mit dem 8er), ist das für sich
  // kein Versorgungsbedarf – auch nicht bei x oder ew (laut DPF 3.2.3); er zählt aber zu den fehlenden Zähnen des Kiefers.
  const freiend: { zaehne: string[]; nur7: boolean }[] = []
  for (const seite of [sitz, [...sitz].reverse()]) {
    const distal: string[] = []
    for (const z of seite) {
      if (!fehlt(z)) break
      distal.push(z)
    }
    const ohne8 = distal.filter((z) => !istWeisheitszahn(z))
    if (ohne8.length) freiend.push({ zaehne: distal, nur7: ohne8.length === 1 })
  }
  return { sitz, vorhanden, fehlendOhne8, luecken, freiend, fehlt, ersatz }
}

/** Ketten unmittelbar benachbarter Lücken: die nächste Lücke beginnt am Pfeiler, an dem die vorige endet. */
function lueckenKetten(luecken: Luecke[]): Luecke[][] {
  const ketten: Luecke[][] = []
  for (const l of luecken) {
    const letzte = ketten[ketten.length - 1]
    if (letzte && letzte[letzte.length - 1].nach === l.vor) letzte.push(l)
    else ketten.push([l])
  }
  return ketten
}

/**
 * Endpfeiler einer bis zum Eckzahn oder ersten Prämolaren verkürzten oder unterbrochenen Zahnreihe
 * (mindestens zwei nebeneinander fehlende Zähne distal davon) – Voraussetzung für Befund 3.2.
 */
function endpfeiler32(seite: string[], fehlt: (z: string) => boolean): string | undefined {
  const anPosition = (p: number) => seite.find((z) => Number(z[1]) === p)
  const fehltPos = (p: number) => {
    const z = anPosition(p)
    return !z || fehlt(z)
  }
  for (const p of [4, 3]) {
    const z = anPosition(p)
    if (z && !fehlt(z) && fehltPos(p + 1) && fehltPos(p + 2)) return z
  }
  return undefined
}

/**
 * Klammerzähne der Interimsprothese (Vorgabe Chef 01.12.2026: je nach Befund, in der Regel zwei Klammern je Lücke):
 * die eigenen Zähne, die eine Lücke begrenzen. Ein Zahn zwischen zwei Lücken trägt eine Klammer. Am Freiendsattel steht
 * nur ein Zahn an der Lücke – die zweite Klammer sitzt dann am letzten Zahn der anderen Kieferhälfte (möglichst kein 8er).
 * Implantate tragen keine Klammer.
 */
function interimsKlammern(a: ReturnType<typeof kieferAnalyse>, ersetzt: Set<string>, implantat: (z: string) => boolean): string[] {
  const traegt = (z: string | undefined): z is string => !!z && a.vorhanden.includes(z) && !implantat(z)
  const rechts = (z: string) => z[0] === '1' || z[0] === '4'
  const klammern = new Set<string>()
  const gegenseite: boolean[] = []
  let i = 0
  while (i < a.sitz.length) {
    if (!a.fehlt(a.sitz[i])) { i++; continue }
    let j = i
    while (j < a.sitz.length && a.fehlt(a.sitz[j])) j++
    const lauf = a.sitz.slice(i, j)
    if (lauf.some((z) => ersetzt.has(z))) {
      const nachbarn = [a.sitz[i - 1], a.sitz[j]].filter(traegt)
      for (const z of nachbarn) klammern.add(z)
      // Freiend: die Seite merken, auf der der Sattel liegt
      if (nachbarn.length === 1 && (i === 0 || j === a.sitz.length)) gegenseite.push(!rechts(lauf[i === 0 ? 0 : lauf.length - 1]))
    }
    i = j
  }
  for (const seiteRechts of gegenseite) {
    if ([...klammern].some((z) => rechts(z) === seiteRechts)) continue
    // von distal nach mesial, der Weisheitszahn zuletzt
    const dort = a.sitz.filter((z) => rechts(z) === seiteRechts && traegt(z))
    const reihe = seiteRechts ? dort : [...dort].reverse()
    const ziel = reihe.find((z) => !istWeisheitszahn(z)) ?? reihe[0]
    if (ziel) klammern.add(ziel)
  }
  return a.sitz.filter((z) => klammern.has(z))
}

const IMPLANTAT_ERNEUERUNG = new Set(['skw', 'sbw'])
const IMPLANTAT_PROTHESE = new Set(['sew', 'sow', 'stw'])
const istImplantat = (k: string) => k.startsWith('s')

export interface RegelOptionen {
  /** endgültige Versorgung nicht sofort möglich – Interimsprothese (Befundklasse 5) */
  interimOK?: boolean
  interimUK?: boolean
  /** Nur diese Kiefer rechnen. Der andere Kiefer bleibt Befund, ohne Regelversorgung und ohne Positionen. */
  nurKiefer?: ('OK' | 'UK')[]
  /** Zähne aus dem Werkzeugfeld erhalten und Lücken außerhalb eines Auftrags auf einzelne Zähne: auch fehlende bleiben ohne Ersatz. */
  nichtErsetzen?: string[]
  /**
   * Teilplanung: fehlende Zähne, die in diesem Plan ohne Ersatz bleiben. Gerechnet wird wie mit nichtErsetzen; Zeile R zeigt
   * trotzdem die vollständige Regelversorgung des Kiefers (Ergebnisfeld zeileR), und ein Hinweis sagt es.
   */
  unversorgt?: string[]
  klinisch?: Partial<KlinischeAngaben>
  reparaturen?: Reparatur[]
}

/** Alle planbezogenen Eingaben der Regelengine außer dem Zahnschema */
export const regelOptionen = (plan: Pick<HkpPlan, 'weitere' | 'klinisch' | 'reparaturen'> & Partial<Pick<HkpPlan, 'unversorgt'>>): RegelOptionen =>
  ({ ...plan.weitere, klinisch: plan.klinisch, reparaturen: plan.reparaturen, ...(plan.unversorgt?.length ? { unversorgt: plan.unversorgt } : {}) })

const fehlerMerker = new Map<string, string[]>()
/**
 * Gründe, aus denen sich für diesen Befund keine Regelversorgung sicher bestimmen lässt (leer = bestimmbar).
 * Gemerkt je Befund, weil die Rechnung bei jedem Reglerschritt neu läuft.
 */
export function befundFehler(plan: Pick<HkpPlan, 'zaehne' | 'weitere' | 'klinisch' | 'reparaturen'> & Partial<Pick<HkpPlan, 'unversorgt'>>): string[] {
  const optionen = regelOptionen(plan)
  // Zeile TP gehört dazu: eine geplante Wurzelstiftkappe oder Adhäsivbrücke bestimmt die Regelversorgung mit
  const schluessel = JSON.stringify([Object.entries(plan.zaehne).map(([z, v]) => [z, v.B, v.TP]), optionen])
  let f = fehlerMerker.get(schluessel)
  if (!f) {
    f = regelversorgungErmitteln(plan.zaehne, optionen).fehler ?? []
    if (fehlerMerker.size > 200) fehlerMerker.clear()
    fehlerMerker.set(schluessel, f)
  }
  return f
}

const KRONE_R = /^(K|KV|KH|KVH|PK|T|TV|T2|T2V|R)$/

/** Zuschlagsbefunde aus klinischen Angaben (1.4, 1.5, 2.6, 4.5, 4.9, 7.6) */
function zuschlaegeAnsetzen(
  k: Partial<KlinischeAngaben>, R: Record<string, string>, anker: Set<string>,
  befunde: FestzuschussBefund[], positionen: Position[], hinweise: string[],
) {
  const hatKrone = (z: string) => KRONE_R.test(R[z] ?? '') || anker.has(z)
  const spaeter = new Set(k.stiftNachtraeglich ?? [])
  const stift = (nr: '1.4' | '1.5', z: string, ...ps: Position[]) => {
    const n = spaeter.has(z) ? { nachtraeglich: true } : {}
    befunde.push({ ...befund(nr, z), ...n })
    positionen.push(...ps.map((p) => ({ ...p, ...n })))
    if (!hatKrone(z)) hinweise.push(`Zahn ${z}: Stiftaufbau (${nr}) ohne geplante Krone – Befund nur zusammen mit einer Überkronung ansetzbar.`)
  }
  const gesehen = new Set<string>()
  for (const [liste, nr, ps] of [
    [k.stiftKonfektioniert, '1.4', (z: string) => [pos('BEMA', '18a', z)]],
    [k.stiftGegossen, '1.5', (z: string) => [pos('BEMA', '18b', z), pos('BEL', '1050', z)]],
    // Kompendium S. 35/113: adhäsiv befestigte bzw. nicht-metallische Stifte sind gleichartig
    [k.stiftAdhaesiv, '1.4', (z: string) => [pos('GOZ', '2180', z), pos('GOZ', '2195', z), pos('GOZ', '2197', z)]],
  ] as const) {
    for (const z of liste ?? []) {
      if (gesehen.has(z)) { hinweise.push(`Zahn ${z}: mehrere Stiftaufbauten angegeben – je Zahn nur ein Befund 1.4 oder 1.5.`); continue }
      gesehen.add(z)
      stift(nr, z, ...ps(z))
    }
  }
  for (const z of spaeter) if (!gesehen.has(z)) hinweise.push(`Zahn ${z}: als nachträglicher Stiftbefund markiert, aber kein Stiftaufbau angegeben.`)

  const disparallel = new Set(k.disparallel ?? [])
  const luecken = befunde.filter((b) => /^2\.[1-5]$/.test(b.nr))
  for (const z of disparallel) if (!anker.has(z)) hinweise.push(`Zahn ${z}: als disparallel markiert, ist aber kein Brückenanker (2.6 nur bei festsitzender Brücke).`)
  for (const l of luecken) {
    const pfeiler = l.zahnGebiet.split('-').find((z) => disparallel.has(z))
    if (!pfeiler) continue
    befunde.push(befund('2.6', l.zahnGebiet))
    positionen.push(pos('BEMA', '91e', pfeiler), pos('BEL', '1341', pfeiler))
  }

  // 4.5 und 4.9 gelten der Totalprothese und der schleimhautgetragenen Deckprothese (BEMA 97a/97b), nicht der Prothese mit
  // Modellgussbasis (FZ-RL B 4.5 und 4.9, Kompendium 9-20; laut DPF 3.2.3 nur dort wählbar).
  const total = (kiefer: 'OK' | 'UK') => befunde.some((b) => /^4\.[1-4]$/.test(b.nr) && b.zahnGebiet === kiefer) &&
    positionen.some((p) => p.ebene === 'BEMA' && /^97[ab]$/.test(p.nr) && p.zahn === kiefer)
  for (const kiefer of ['OK', 'UK'] as const) {
    if (!k[kiefer === 'OK' ? 'metallbasisOK' : 'metallbasisUK']) continue
    if (total(kiefer)) {
      befunde.push(befund('4.5', kiefer))
      positionen.push(pos('BEMA', '98e', kiefer), pos('BEL', '2010', kiefer))
    } else hinweise.push(`${kiefer}: Metallbasis (4.5) nur bei Total- oder schleimhautgetragener Deckprothese (Befund 4.1–4.4), nicht bei Modellguss. Bei Restzähnen dazu unter »Klinische Angaben« die Deckprothese wählen.`)
  }

  if (k.stuetzstift) {
    const kiefer = (['OK', 'UK'] as const).filter(total)
    if (kiefer.length) {
      befunde.push(befund('4.9', kiefer.join(',')))
      positionen.push(pos('BEMA', '98d', kiefer[0]), pos('BEL', '0214', kiefer[0]), pos('BEL', '0230', kiefer[0]))
    } else hinweise.push('Stützstiftregistrierung (4.9) nur bei Total- oder schleimhautgetragener Deckprothese (Befund 4.1–4.4), nicht bei einer Prothese mit Modellgussbasis.')
  }

  for (const kiefer of ['OK', 'UK'] as const) {
    if (!k[kiefer === 'OK' ? 'atrophieOK' : 'atrophieUK']) continue
    if (!befunde.some((b) => b.nr === '7.5' && b.zahnGebiet === kiefer)) {
      hinweise.push(`${kiefer}: atrophierter Kiefer (7.6) nur als Zuschlag zu Befund 7.5 (implantatgetragene Prothese).`)
      continue
    }
    const konnektoren = Object.entries(R).filter(([z, r]) => kieferVon(z) === kiefer && (r === 'SO' || r === 'ST')).length
    if (!konnektoren) {
      hinweise.push(`${kiefer}: 7.6 je implantatgetragenem Konnektor – im Zahnschema keine Konnektoren (sow/stw) eingetragen.`)
      continue
    }
    befunde.push(befund('7.6', kiefer, Math.min(konnektoren, 4)))
    if (konnektoren > 4) hinweise.push(`${kiefer}: 7.6 höchstens viermal je Kiefer (${konnektoren} Konnektoren).`)
    hinweise.push(`${kiefer}: Ausnahmefall Nr. 36 ZE-Richtlinie (atrophierter zahnloser Kiefer) – Regelversorgung nach BEMA mit Implantat-Kennzeichnung, bitte Leistungen prüfen.`)
  }
}

function lueckeErsetzen(z: string, optionen: RegelOptionen): boolean {
  return !optionen.nichtErsetzen?.includes(z)
}

/** Fehlende Zähne der Option unversorgt, die in einem gerechneten Kiefer liegen */
export function unversorgteLuecken(zaehne: Record<string, ZahnZeilen>, optionen: RegelOptionen): string[] {
  const dran = (z: string) => !optionen.nurKiefer?.length || optionen.nurKiefer.includes(kieferVon(z))
  const genannt = new Set(optionen.unversorgt ?? [])
  return [...OBERKIEFER, ...UNTERKIEFER].filter((z) => genannt.has(z) && dran(z) && FEHLEND.has(kuerzel(zaehne[z])))
}

/**
 * Regelversorgung aus Zeile B.
 *
 * Teilplanung (Option unversorgt, Entscheidung Michael 30.11.2026): Bleiben Lücken eines Kiefers in diesem Plan ohne Ersatz,
 * gelten Festzuschuss-Befunde und Leistungen nur dem geplanten Teil – »im Datenfeld ›Befunde für Festzuschüsse‹ diejenigen
 * Befund-Nrn., die für den geplanten Therapieschritt angesetzt werden können« (KZBV-Kompendium, Kapitel 3). Zeile R zeigt
 * trotzdem die vollständige Regelversorgung des Kiefers (Ergebnisfeld zeileR), damit sichtbar bleibt, was der Befund verlangt.
 */
export function regelversorgungErmitteln(zaehne: Record<string, ZahnZeilen>, optionen: RegelOptionen = {}): RegelErgebnis {
  const offen = unversorgteLuecken(zaehne, optionen)
  if (!offen.length) return regelRechnen(zaehne, optionen)
  const voll = regelRechnen(zaehne, { ...optionen, nichtErsetzen: (optionen.nichtErsetzen ?? []).filter((z) => !offen.includes(z)) })
  const teil = regelRechnen(zaehne, { ...optionen, nichtErsetzen: [...new Set([...(optionen.nichtErsetzen ?? []), ...offen])] })
  if (teil.fehler?.length || voll.fehler?.length) return teil
  const zeileR: Record<string, string> = {}
  const hinweise = [...teil.hinweise]
  for (const [kiefer, reihe] of [['OK', OBERKIEFER], ['UK', UNTERKIEFER]] as const) {
    const ohne = reihe.filter((z) => offen.includes(z))
    if (!ohne.length) continue
    for (const z of reihe) zeileR[z] = voll.R[z] ?? ''
    hinweise.push(`${kiefer === 'OK' ? 'Oberkiefer' : 'Unterkiefer'}: Teilplanung – ${ohne.join(', ')} ${ohne.length > 1 ? 'bleiben' : 'bleibt'} in diesem Plan ohne Ersatz. Zeile R zeigt die vollständige Regelversorgung des Kiefers; Festzuschuss und Leistungen gelten nur dem geplanten Teil.`)
  }
  return { ...teil, hinweise, zeileR }
}

function regelRechnen(zaehne: Record<string, ZahnZeilen>, optionen: RegelOptionen = {}): RegelErgebnis {
  zaehler = 0
  const R: Record<string, string> = {}
  const befunde: FestzuschussBefund[] = []
  const positionen: Position[] = []
  const hinweise: string[] = []
  const anker = new Set<string>()
  const glieder = new Set<string>()
  const teleskope = new Set<string>()
  /** Brückenglieder einer Adhäsivbrücke, die Regelversorgung ist */
  const adhGlieder = new Set<string>()
  /** Adhäsivbrücken aus Zeile TP, die im Kiefer noch keine belegte Stelle gefunden haben */
  const adhOffen: { kieferName: string; bruecke: AdhaesivBruecke }[] = []
  /** Adhäsivbrücken, die als Regelversorgung gesetzt sind */
  const adhGesetzt: { kieferName: string; bruecke: AdhaesivBruecke }[] = []
  /** Restzähne, die eine Wurzelstiftkappe bekommen (Befund 4.8) */
  const kappenZaehne = new Set<string>()
  const verblend27: string[] = []
  let festsitzend = false
  /** erneuerte Implantatkronen, die Regelversorgung sind (Ausnahmefall Nr. 36 a ZE-Richtlinie) */
  const supraRegel = new Set<string>()
  const prothesenKiefer: string[] = []
  /** Kiefer, in denen neuer Zahnersatz (Brücke oder Modellgussprothese) geplant wird */
  const ersatzKiefer: string[] = []

  const teleskopAnker = (z: string, nr: '3.2' | '4.6') => {
    teleskope.add(z)
    befunde.push(befund(nr, z))
    R[z] = imVerblendbereich(z) ? 'TV' : 'T'
    if (imVerblendbereich(z)) befunde.push(befund('4.7', z))
    positionen.push(pos('BEMA', '91d', z), pos('BEMA', '19', z), pos('BEL', '1200', z))
    if (imVerblendbereich(z)) positionen.push(pos('BEL', '1620', z))
  }

  /** Brücke über eine zahnbegrenzte Lücke. Anker mit Teilkronenbefund (pw, pkw) bleiben Teilkrone (laut DPF 3.2.3: PK, BEMA 91c). */
  const brueckeSetzen = (l: Luecke) => {
    for (const z of [l.vor, l.nach]) {
      anker.add(z)
      R[z] = TEILKRONE_NOETIG.has(kuerzel(zaehne[z])) ? 'PK' : imVerblendbereich(z) ? 'KV' : 'K'
    }
    for (const z of l.zaehne) {
      glieder.add(z)
      R[z] = imVerblendbereich(z) ? 'BV' : 'B'
    }
    positionen.push(pos('BEMA', '92', `${l.vor}-${l.nach}`))
  }

  /**
   * Adhäsivbrücke über eine Lücke aus ein oder zwei Schneidezähnen, wie sie in Zeile TP geplant ist (siehe adhaesiv.ts) –
   * laut DPF 3.2.3 Regelversorgung: Zeile R mit Flügel A und Glied ABV (auch beim Keramikgerüst, das dann gleichartig ist),
   * BEMA 93a mit einem, 93b mit zwei Flügeln. Der Flügelzahn ist kein Brückenanker: keine Ankerkrone, kein Provisorium (BEMA 19)
   * und kein Verblendzuschlag 2.7 (FZ-RL B 2.7: »nicht ansetzbar für Flügel einer Adhäsivbrücke«).
   */
  const adhaesivSetzen = (l: Luecke, x: AdhaesivBruecke) => {
    for (const z of x.fluegel) R[z] = 'A'
    for (const z of l.zaehne) {
      adhGlieder.add(z)
      R[z] = 'ABV'
    }
    positionen.push(pos('BEMA', x.fluegel.length === 2 ? '93b' : '93a', l.zaehne.length === 1 ? l.zaehne[0] : `${l.zaehne[0]}-${l.zaehne[l.zaehne.length - 1]}`))
    hinweise.push(`Adhäsivbrücke für Zahn ${l.zaehne.join(', ')} mit ${x.fluegel.length === 2 ? 'zwei Flügeln' : 'einem Flügel'} an ${x.fluegel.join(' und ')}: laut Planungshilfe der KZBV (DPF 3.2.3) ${x.keramik ? 'mit Keramikgerüst gleichartig (GOZ 5150)' : `Regelversorgung (BEMA ${x.fluegel.length === 2 ? '93b' : '93a'})`}, Festzuschuss 2.7 nur für das Brückenglied. Voraussetzung ist ausreichendes orales Schmelzangebot an den Pfeilerzähnen (ZE-Richtlinie Nr. 22).${!x.keramik && l.zaehne.length === 2 ? ' Das KZBV-Kompendium (5.5) führt die Adhäsivbrücke mit Metallgerüst für zwei nebeneinander fehlende Schneidezähne ab dem 21. Lebensjahr als gleichartig – bitte prüfen.' : ''}`)
  }

  /**
   * Befunde, aus denen sich keine Regelversorgung sicher bestimmen lässt. Dann setzt die Engine nichts –
   * keine Zeile R, keinen Festzuschuss – und sagt es im Klartext (die DPF 3.2.3 der KZBV meldet dieselben Lagen als Fehler).
   */
  const fehler: string[] = []
  /** Fehler, die nicht am Befund liegen, sondern an der Planung in Zeile TP */
  const ausPlanung = new Set<string>()

  const dran = (k: 'OK' | 'UK') => !optionen.nurKiefer?.length || optionen.nurKiefer.includes(k)
  for (const [kiefer, reihe] of [['OK', OBERKIEFER], ['UK', UNTERKIEFER]] as const) {
    if (!dran(kiefer)) continue
    const a = kieferAnalyse(reihe, zaehne)
    const kieferName = kiefer === 'OK' ? 'Oberkiefer' : 'Unterkiefer'
    const b = (z: string | undefined) => (z ? kuerzel(zaehne[z]) : '')
    const befundFehler = (text: string) => fehler.push(`${kieferName}: ${text}`)
    const planungsFehler = (text: string) => { befundFehler(text); ausPlanung.add(fehler[fehler.length - 1]) }
    const echtesFreiend = a.freiend.some((f) => !f.nur7)
    const neuVersorgung = a.luecken.length > 0 || echtesFreiend
    for (const z of a.sitz) if (b(z) === 'x' && lueckeErsetzen(z, optionen)) hinweise.push(`Zahn ${z} ist nicht erhaltungswürdig (x) und wird als fehlend geplant.`)

    // ---- Adhäsivbrücke in Zeile TP: nur, was die Planungshilfe annimmt ----
    const adh = adhaesivPlanung(a.sitz, b, (z) => zaehne[z]?.TP ?? '')
    if (adh.fehler.length) {
      for (const f of adh.fehler) planungsFehler(`${f}. ${ADHAESIV_NICHT_ANGENOMMEN}`)
      continue
    }
    const adhHier = adh.bruecken.map((bruecke) => ({ kieferName, bruecke }))
    adhOffen.push(...adhHier)
    const adhFuer = (l: Luecke) => adhHier.find((x) => x.bruecke.glieder.length === l.zaehne.length && x.bruecke.glieder.every((z) => l.zaehne.includes(z)))
    const adhErledigt = (x: { bruecke: AdhaesivBruecke }) => adhOffen.splice(adhOffen.findIndex((y) => y.bruecke === x.bruecke), 1)
    /** Brücke der Regelversorgung über die Lücke: üblich, oder als Adhäsivbrücke, wenn sie so geplant und angenommen ist */
    const lueckeUeberbruecken = (l: Luecke) => {
      const x = adhFuer(l)
      if (!x) return brueckeSetzen(l)
      adhaesivSetzen(l, x.bruecke)
      adhGesetzt.push(x)
      adhErledigt(x)
    }

    // ---- Befundklasse 5: Interimsversorgung ----
    if (kiefer === 'OK' ? optionen.interimOK : optionen.interimUK) {
      // gezählt werden die zu ersetzenden Zähne – vorhandener, intakter Ersatz (b, e, sb …) nicht (FZ-RL B 5.1–5.3)
      const luecken = a.fehlendOhne8.filter((z) => lueckeErsetzen(z, optionen))
      const n = luecken.length
      if (a.vorhanden.length === 0) befunde.push(befund('5.4', kiefer))
      else if (n > 0) befunde.push(befund(n <= 4 ? '5.1' : n <= 8 ? '5.2' : '5.3', kiefer))
      if (a.vorhanden.length === 0) positionen.push(pos('BEMA', kiefer === 'OK' ? '97a' : '97b', kiefer))
      else if (n > 0) positionen.push(pos('BEMA', n <= 4 ? '96a' : n <= 8 ? '96b' : '96c', kiefer))
      for (const z of luecken) R[z] = 'E'
      if (n > 0) {
        // Zahntechnische Leistungen der Regelversorgung (G-BA, Befunde 5.1 bis 5.4; KZBV-Kompendium S. 11-25 ff.): Arbeits- und
        // Gegenkiefermodell, Basis für Bissregistrierung mit Bisswall, Mittelwertartikulator, Aufstellung und Fertigstellung
        // je Kiefer und je Zahn. Kunststoffprothese: keine Metallbasis, kein Doublieren, keine gegossenen Klammern.
        // Bis 01.12.2026 stand hier nur ein Hinweis – der Plan ging ohne einen Cent Labor hinaus.
        positionen.push(
          pos('BEL', '0010', kiefer, 2), pos('BEL', '0213', kiefer), pos('BEL', '0220', kiefer), pos('BEL', '0120', kiefer),
          pos('BEL', '3010', kiefer), pos('BEL', '3020', kiefer, n), pos('BEL', '3610', kiefer), pos('BEL', '3620', kiefer, n),
        )
        const klammern = interimsKlammern(a, new Set(luecken), (z) => istImplantat(b(z)))
        if (klammern.length) {
          positionen.push(pos('BEL', '3800', klammern.join(','), klammern.length))
          hinweise.push(`${kieferName}: Interimsprothese mit ${klammern.length === 1 ? 'einer gebogenen Klammer' : `${klammern.length} gebogenen Klammern`} an ${klammern.join(', ')} (BEL 3800, zwei je Lücke) – bitte prüfen. Doppelarmige oder mehrarmige gebogene Klammern: BEL 3810 und BEMA 98f.`)
        } else if (a.vorhanden.length) hinweise.push(`${kieferName}: Interimsprothese ohne Klammerzahn neben der Lücke – Halteelemente bitte prüfen.`)
      } else hinweise.push(`${kieferName}: Interimsversorgung angekreuzt, aber kein fehlender Zahn im Befund.`)
      continue
    }

    // ---- Befund 6.10: erneuerungsbedürftiges Sekundärteleskop (t2w), Einarbeitung in die vorhandene Prothese ----
    const t2w = a.sitz.filter((z) => b(z) === 't2w')
    if (t2w.length && neuVersorgung) {
      hinweise.push(`${kieferName}: t2w bei Neuversorgung des Kiefers – das Teleskop wird mit der neuen Prothese geplant; 6.10 nur bei Erhalt der Prothese.`)
    } else if (t2w.length) {
      for (const z of t2w) {
        const verblend = imVerblendbereich(z)
        teleskope.add(z)
        R[z] = verblend ? 'T2V' : 'T2'
        befunde.push(befund('6.10', z))
        if (verblend) befunde.push(befund('4.7', z))
        positionen.push(pos('BEMA', '91d', z), pos('BEL', '1201', z))
        if (verblend) positionen.push(pos('BEL', '1620', z))
      }
      befunde.push(befund('6.3', kiefer))
      positionen.push(pos('BEMA', '100b', kiefer), pos('BEL', '0010', kiefer), pos('BEL', '8010', kiefer), pos('BEL', '8070', kiefer))
      hinweise.push(`${kieferName}: Sekundärteleskop ${t2w.join(', ')} erneuern (6.10) mit Einarbeitung in die Prothese (6.3, Modellgussbasis). Bei schleimhautgetragener Deckprothese stattdessen 6.2.`)
    }

    // Ein erneuerungsbedürftiges Brückenglied (bw) setzt erneuerungsbedürftige Anker (kw, pkw) oder eine anschließende Lücke voraus.
    // Bleibt ein Anker laut Befund bestehen oder fehlt er, ist der Befund in sich nicht schlüssig (laut DPF 3.2.3: Fehlermeldung).
    for (let i = 0; i < a.sitz.length; i++) {
      if (b(a.sitz[i]) !== 'bw' || b(a.sitz[i - 1]) === 'bw') continue
      let j = i
      while (b(a.sitz[j + 1]) === 'bw') j++
      const passt = (n: string | undefined) => !!n && (a.fehlt(n) || b(n) === 'kw' || b(n) === 'pkw')
      if (!passt(a.sitz[i - 1]) || !passt(a.sitz[j + 1]))
        befundFehler(`Brückenglied ${a.sitz.slice(i, j + 1).join(', ')} ist erneuerungsbedürftig (bw), die Brückenanker daneben sind es laut Befund nicht. Bitte die Anker als kw eintragen, wenn die Brücke erneuert wird.`)
    }

    // ur, tw und rw gehören zu einem Zahnersatz, den der Zahn verankert. Ohne neuen Zahnersatz im Kiefer meldet die DPF 3.2.3 einen
    // Fehler; neben einer Brücke werden ur und tw überkront oder Brückenanker, die Wurzelstiftkappe bleibt ohne Bezug.
    const ohneErsatz = (kuerzelListe: string[], wo: string) => {
      for (const z of a.sitz.filter((z) => kuerzelListe.includes(b(z))))
        befundFehler(`Zahn ${z}: Befund ${b(z)} (${b(z) === 'ur' ? 'unzureichende Retention' : b(z) === 'tw' ? 'erneuerungsbedürftiges Teleskop' : 'erneuerungsbedürftige Wurzelstiftkappe'}) gehört zu einem herausnehmbaren Zahnersatz, den dieser Zahn verankert – ${wo}. Für eine einzelne Krone bitte ww oder kw eintragen.`)
    }
    if (!neuVersorgung) {
      ohneErsatz(['ur', 'tw', 'rw'], 'in diesem Kiefer ist laut Befund kein Zahnersatz zu planen')
      continue
    }

    // ---- Befundklasse 4: Restzahnbestand bis 3 Zähne oder zahnlos ----
    if (a.vorhanden.length <= 3) {
      const bleibt = a.sitz.filter(a.ersatz)
      if (bleibt.length && a.vorhanden.length) {
        befundFehler(`Vorhandener Zahnersatz (${bleibt.join(', ')}) bleibt laut Befund bestehen, daneben wäre bei einem Restzahnbestand bis 3 Zähne eine neue Prothese zu planen. Soll der vorhandene Ersatz erneuert werden, bitte als erneuerungsbedürftig eintragen (ew, bw …); eine Erweiterung ist eine Wiederherstellung (Befundklasse 6).`)
        continue
      }
      const kronen = a.vorhanden.filter((z) => b(z) === 'k')
      if (kronen.length) {
        befundFehler(`Zahn ${kronen.join(', ')} trägt eine intakte Krone (k), müsste für die Regelversorgung aber eine Teleskopkrone erhalten. Bitte kw eintragen, wenn die Krone ersetzt wird.`)
        continue
      }
      const nr = a.vorhanden.length === 0 ? (kiefer === 'OK' ? '4.2' : '4.4') : kiefer === 'OK' ? '4.1' : '4.3'
      befunde.push(befund(nr, kiefer))
      // Zahnloser Kiefer: Mit dem letzten Zahn geht auch der vorhandene Zahnersatz in der Totalprothese auf.
      if (bleibt.length)
        hinweise.push(`${kieferName}: Der Kiefer ist zahnlos – der vorhandene Zahnersatz (${bleibt.join(', ')}) wird durch die Totalprothese ersetzt. Bleibt er bestehen und wird nur erweitert, ist das eine Wiederherstellung (Befundklasse 6).`)
      const weg = (z: string) => a.fehlt(z) || (a.ersatz(z) && !istImplantat(b(z)))
      // ein fehlender Weisheitszahn trägt in Zeile R ein E, wenn auch der 7er davor fehlt (laut DPF 3.2.3); aufgestellt werden 14 Zähne
      for (const z of a.sitz) if (weg(z) && (!istWeisheitszahn(z) || weg(`${z[0]}7`))) R[z] = 'E'
      prothesenKiefer.push(kiefer)
      const n = a.sitz.filter((z) => weg(z) && !istWeisheitszahn(z)).length
      // Mit Restzähnen ist die Prothese der Regelversorgung parodontal-dental abgestützt und hat eine Modellgussbasis
      // (Kompendium 9-16; laut DPF 3.2.3: BEMA 96c, 98g und die Funktionsabformung 98b/98c). Die schleimhautgetragene
      // Deckprothese (Cover-Denture, Kompendium 9-15: BEMA 97a/97b) rechnet die DPF nur mit dem Kästchen »Deckprothese«.
      const deckprothese = !!optionen.klinisch?.[kiefer === 'OK' ? 'deckprotheseOK' : 'deckprotheseUK']
      const modellguss = a.vorhanden.length > 0 && !deckprothese
      // Wurzelstiftkappen im Restzahnbestand – laut DPF 3.2.3 (erfundene Lagen GE01–GE12, GF01–GF20 in
      // pruefsammlung/dpf-3.2.3-therapie.json, Entscheidung 30.11.2026: wie die Planungshilfe):
      // - Stehen nur Kappen, wird die erneuerungsbedürftige (rw) erneuert (Befund 4.8), ebenso die am Restzahn geplante (Zeile TP: R,
      //   Kompendium S. 100: Befund ww, Festzuschuss 4.3 und 4.8). Die intakte (r) bleibt.
      // - Steht neben genau einer Kappe ein Zahn, der die Prothese trägt, bleibt die Kappe ohne Befund 4.8, auch als rw.
      // - Mehrere Kappen neben einem solchen Zahn und eine nur an einem Teil der Restzähne geplante Kappe gibt die DPF nicht zurück.
      const geplanteKappe = (z: string) => (zaehne[z]?.TP ?? '').trim().toUpperCase() === 'R' && !['r', 'rw', 't'].includes(b(z)) && !istImplantat(b(z))
      const kappen = a.vorhanden.filter((z) => b(z) === 'r' || b(z) === 'rw' || geplanteKappe(z))
      const andere = a.vorhanden.filter((z) => !kappen.includes(z))
      if (kappen.length && andere.length) {
        const geplant = kappen.filter(geplanteKappe)
        if (geplant.length) {
          planungsFehler(`Wurzelstiftkappe an Zahn ${geplant.join(', ')} geplant (Zeile TP: R), an Zahn ${andere.join(', ')} nicht. Für diese Verbindung gibt die Planungshilfe der KZBV (DPF 3.2.3) keine Regelversorgung zurück. Bitte an allen Restzähnen Wurzelstiftkappen planen oder an keinem.`)
          continue
        }
        if (kappen.length > 1) {
          befundFehler(`Wurzelstiftkappen an Zahn ${kappen.join(', ')} und daneben Zahn ${andere.join(', ')}: Für diesen Restzahnbestand gibt die Planungshilfe der KZBV (DPF 3.2.3) keine eindeutige Regelversorgung zurück.`)
          continue
        }
      }
      const nurKappen = kappen.length > 0 && !andere.length
      // Stehen nur intakte Wurzelstiftkappen (r), führt die DPF 98f statt 98g (Lagen R14, Y50, GE01, GE02, GE05).
      const nurIntakt = nurKappen && kappen.every((z) => b(z) === 'r')
      if (modellguss) {
        const ersetzt = a.sitz.filter((z) => R[z] === 'E').length
        positionen.push(pos('BEMA', ersetzt <= 4 ? '96a' : ersetzt <= 8 ? '96b' : '96c', kiefer))
        positionen.push(pos('BEMA', kiefer === 'OK' ? '98b' : '98c', kiefer))
        positionen.push(pos('BEMA', nurIntakt ? '98f' : '98g', kiefer))
        positionen.push(
          pos('BEL', '0010', kiefer, 2), pos('BEL', '0021', kiefer), pos('BEL', '0211', kiefer), pos('BEL', '0213', kiefer),
          pos('BEL', '0220', kiefer), pos('BEL', '0120', kiefer), pos('BEL', '2010', kiefer),
          pos('BEL', '3010', kiefer), pos('BEL', '3030', kiefer, n), pos('BEL', '3610', kiefer), pos('BEL', '3620', kiefer, n),
        )
      } else {
        positionen.push(pos('BEMA', kiefer === 'OK' ? '97a' : '97b', kiefer))
        positionen.push(pos('BEMA', kiefer === 'OK' ? '98b' : '98c', kiefer))
        positionen.push(
          pos('BEL', '0010', kiefer, 2), pos('BEL', '0211', kiefer), pos('BEL', '0213', kiefer), pos('BEL', '0220', kiefer),
          pos('BEL', '0120', kiefer), pos('BEL', '3010', kiefer), pos('BEL', '3020', kiefer, n),
          pos('BEL', '3610', kiefer), pos('BEL', '3620', kiefer, n),
        )
      }
      // Kombinationsversorgung: Teleskopkronen (4.6/4.7) bzw. Wurzelstiftkappen (4.8) an den Restzähnen.
      // Intakte Teleskope (t) und intakte Wurzelstiftkappen (r) bleiben, wie sie sind.
      for (const z of a.vorhanden) {
        const k = b(z)
        if (k === 't' || k === 'r' || istImplantat(k)) continue
        if (kappen.includes(z)) {
          if (!nurKappen) {
            hinweise.push(`Wurzelstiftkappe ${z} ist erneuerungsbedürftig (rw). Daneben steht Zahn ${andere.join(', ')}, der die Prothese trägt: Die Kappe bleibt ohne Befund 4.8 und ohne Regelversorgung (laut DPF 3.2.3). Bitte prüfen.`)
            continue
          }
          befunde.push(befund('4.8', z))
          R[z] = 'R'
          // der Zahn unter der geplanten Kappe bekommt keinen Kronenbefund 1.1 (laut DPF 3.2.3: Lagen GF06, GF07, GF19)
          kappenZaehne.add(z)
          // Provisorische Stiftkrone (BEMA 21) je Kappe. Unter der schleimhautgetragenen Deckprothese ist die Kappe Regelversorgung
          // (BEMA 90, Kompendium S. 100); an der Prothese mit Modellgussbasis ist sie gleichartig (GOZ 5030 und 5080).
          positionen.push(pos('BEMA', '21', z))
          if (modellguss) positionen.push(pos('GOZ', '5030', z), pos('GOZ', '5080', z))
          else positionen.push(pos('BEMA', '90', z))
          positionen.push(pos('BEL', '1013', z), pos('BEL', '1343', z))
        } else teleskopAnker(z, '4.6')
      }
      const erneuert = kappen.filter((z) => R[z] === 'R')
      if (erneuert.length && modellguss)
        hinweise.push(`${kieferName}: Wurzelstiftkappe ${erneuert.join(', ')} an der Prothese mit Modellgussbasis – gleichartige Versorgung: zahnärztlich GOZ 5030 und 5080 je Kappe, dazu BEMA 21 (laut DPF 3.2.3). Zahntechnische Leistungen bitte prüfen.`)
      if (nurKappen) {
        hinweise.push(`${kieferName}: Im Kiefer stehen nur Wurzelstiftkappen – ${erneuert.length ? `erneuert ${erneuert.length > 1 ? 'werden' : 'wird'} ${erneuert.join(', ')} (Befund 4.8)` : 'sie bleiben, wie sie sind'}.`)
        hinweise.push(modellguss
          ? `${kieferName}: Prothese mit Modellgussbasis angesetzt (BEMA 96c, ${nurIntakt ? '98f' : '98g'} und Funktionsabformung). Ist eine schleimhautgetragene Deckprothese (Cover-Denture) geplant, unter »Klinische Angaben« die Deckprothese wählen – dann BEMA ${kiefer === 'OK' ? '97a' : '97b'}.`
          : `${kieferName}: schleimhautgetragene Deckprothese (Cover-Denture) angesetzt – BEMA ${kiefer === 'OK' ? '97a' : '97b'} statt der Prothese mit Modellgussbasis.`)
        if (nurIntakt && modellguss)
          hinweise.push(`${kieferName}: Stehen nur intakte Wurzelstiftkappen, steht BEMA 98f an der Stelle von 98g (laut DPF 3.2.3) – bitte prüfen.`)
      } else if (a.vorhanden.length > 0) {
        hinweise.push(`${kieferName}: Restzahnbestand bis 3 Zähne – Kombinationsversorgung mit Teleskopkronen (4.6/4.7) angesetzt. Notwendigkeit der dentalen Verankerung bitte prüfen.`)
        hinweise.push(modellguss
          ? `${kieferName}: Prothese mit Modellgussbasis angesetzt (BEMA 96c, 98g und Funktionsabformung). Ist eine schleimhautgetragene Deckprothese (Cover-Denture) geplant, unter »Klinische Angaben« die Deckprothese wählen – dann BEMA ${kiefer === 'OK' ? '97a' : '97b'}.`
          : `${kieferName}: schleimhautgetragene Deckprothese (Cover-Denture) angesetzt – BEMA ${kiefer === 'OK' ? '97a' : '97b'} statt der Prothese mit Modellgussbasis.`)
      }
      continue
    }

    // Anker einer bestehenden Brücke: Zähne neben einem intakten Brückenglied
    const altAnker = new Set<string>()
    a.sitz.forEach((z, i) => {
      if (b(z) !== 'b' && b(z) !== 'ab') return
      for (const n of [a.sitz[i - 1], a.sitz[i + 1]]) if (n && a.vorhanden.includes(n)) altAnker.add(n)
    })
    /** Warum ein Zahn keine neue Brücke tragen kann – leer, wenn er es kann */
    const ankerHindernis = (z: string): string => {
      if (a.ersatz(z)) return `die Lücke grenzt bei ${z} an vorhandenen Zahnersatz (${b(z)}), der laut Befund bestehen bleibt`
      if (altAnker.has(z)) return `Zahn ${z} ist Anker einer intakten Brücke, an die laut Befund eine neue Lücke anschließt`
      if (istImplantat(b(z)) && b(z) !== 'skw') return `die Lücke grenzt bei ${z} an eine intakte Suprakonstruktion (${b(z)})`
      return ''
    }

    // ---- Befundklasse 2: zahnbegrenzte Lücken (Lückensituation I) ----
    // Bis zu vier fehlende Zähne je Kiefer, je Lücke höchstens drei (vier Frontzähne: 2.4). Ein einzelner fehlender 7er zählt mit,
    // wird aber nicht ersetzt. Unmittelbar benachbarte Lücken (gemeinsamer Pfeiler) sind nur dann Brückenbefund, wenn es zwei sind
    // und eine davon eine Einzelzahnlücke ist (Befund 2.5); sonst Befund 3.1 (Kompendium 9-50, 9-51; laut DPF 3.2.3).
    const ketten = lueckenKetten(a.luecken)
    const passtKlasse2 =
      !echtesFreiend &&
      a.fehlendOhne8.length <= 4 &&
      a.luecken.every((l) => l.zaehne.length <= 3 || (l.zaehne.length === 4 && l.zaehne.every(istFrontzahn))) &&
      ketten.every((k) => k.length === 1 || (k.length === 2 && k.some((l) => l.zaehne.length === 1)))

    if (passtKlasse2) {
      ohneErsatz(['rw'], 'die Lücken dieses Kiefers werden mit Brücken versorgt')
      const hindernis = a.luecken.flatMap((l) => [l.vor, l.nach]).map(ankerHindernis).filter(Boolean)
      if (hindernis.length) {
        befundFehler(`Für die Brücke fehlt ein Anker: ${[...new Set(hindernis)].join('; ')}.`)
        continue
      }
      if (a.sitz.some((z) => b(z) === 'rw')) continue
      festsitzend = true
      ersatzKiefer.push(kiefer)
      for (const kette of ketten) {
        // Befund 2.5 gilt der Einzelzahnlücke des Paars, gleich an welcher Stelle sie steht
        const zusatz = kette.length === 2 ? (kette[1].zaehne.length === 1 ? kette[1] : kette[0]) : undefined
        for (const l of kette) {
          // Lücke außerhalb des Auftrags: bleibt Befund, ohne Regelversorgung und ohne Festzuschuss
          if (!l.zaehne.some((z) => lueckeErsetzen(z, optionen))) continue
          const n = l.zaehne.length
          const nr = l === zusatz ? '2.5' : n === 1 ? '2.1' : n === 2 ? '2.2' : n === 3 ? '2.3' : '2.4'
          befunde.push(befund(nr, `${l.vor}-${l.nach}`))
          lueckeUeberbruecken(l)
        }
      }
      continue
    }

    // ---- Befundklasse 3: übrige Lücken / Freiend -> Modellgussprothese ----
    const prothesen = a.sitz.filter((z) => ['e', 'se', 'so', 'st'].includes(b(z)))
    if (prothesen.length) {
      befundFehler(`Vorhandener herausnehmbarer Zahnersatz (${prothesen.join(', ')}) bleibt laut Befund bestehen, daneben wäre eine neue Prothese zu planen. Wird die vorhandene Prothese erneuert, bitte ew eintragen; wird sie erweitert, ist das eine Wiederherstellung (Befundklasse 6).`)
      continue
    }
    const kappen = a.sitz.filter((z) => b(z) === 'rw' || b(z) === 'r')
    if (kappen.length) {
      befundFehler(`Wurzelstiftkappe an Zahn ${kappen.join(', ')}: Sie verankert eine Deckprothese (Restzahnbestand bis 3 Zähne). Bei diesem Restzahnbestand ist eine Modellgussprothese Regelversorgung, zu der die Wurzelstiftkappe nicht gehört.`)
      continue
    }

    // ---- Befund 3.2: beidseitig bis 3er/4er verkürzte oder unterbrochene Zahnreihe -> Teleskopkronen ----
    const seite = (q: string[]) => a.sitz.filter((z) => q.includes(z[0])).sort((x, y) => Number(x[1]) - Number(y[1]))
    const pfeiler32 = [endpfeiler32(seite(['1', '4']), a.fehlt), endpfeiler32(seite(['2', '3']), a.fehlt)]
    const telePfeiler = new Set<string>(pfeiler32[0] && pfeiler32[1] ? (pfeiler32 as string[]) : [])
    const ungeeignet = [...telePfeiler].filter((z) => b(z) === 'k' || istImplantat(b(z)) || altAnker.has(z))
    if (ungeeignet.length) {
      befundFehler(`Zahn ${ungeeignet.join(', ')} müsste als Endpfeiler der beidseitig verkürzten Zahnreihe eine Teleskopkrone erhalten (Befund 3.2), trägt laut Befund aber eine intakte Krone, eine Brücke oder ist ein Implantat. Bitte kw eintragen, wenn die Krone ersetzt wird.`)
      continue
    }

    befunde.push(befund('3.1', kiefer))
    prothesenKiefer.push(kiefer)
    ersatzKiefer.push(kiefer)

    // Oberkiefer mit beidseitiger Freiendsituation: eine Lücke aus ein oder zwei nebeneinander fehlenden Schneidezähnen wird mit
    // einer Brücke versorgt, zusätzlich zu Befund 3.1 (FZ-RL B 2.1/2.2, Kompendium 9-57; laut DPF 3.2.3 nur bei genau einer solchen
    // Lücke und nicht, wenn ein Anker Teleskoppfeiler ist).
    if (kiefer === 'OK' && a.freiend.length === 2) {
      const front = a.luecken.filter((l) => l.zaehne.some(istSchneidezahn))
      const l = front[0]
      if (front.length === 1 && l.zaehne.length <= 2 && l.zaehne.every(istSchneidezahn) && l.zaehne.every((z) => lueckeErsetzen(z, optionen)) &&
        ![l.vor, l.nach].some((z) => telePfeiler.has(z) || ankerHindernis(z))) {
        befunde.push(befund(l.zaehne.length === 1 ? '2.1' : '2.2', `${l.vor}-${l.nach}`))
        lueckeUeberbruecken(l)
        festsitzend = true
      }
    }

    // fehlender 8er am Ende einer Freiendlücke zählt mit (E für BEMA 96, ohne Einfluss auf den Festzuschuss)
    const zuErsetzen = a.sitz.filter((z) => a.fehlt(z) && !glieder.has(z) && !adhGlieder.has(z) && lueckeErsetzen(z, optionen) &&
      (!istWeisheitszahn(z) || (a.sitz.includes(`${z[0]}7`) && a.fehlt(`${z[0]}7`))))
    for (const z of zuErsetzen) R[z] = 'E'
    const ersetzt = new Set(zuErsetzen)

    // ---- Halteelemente (laut DPF 3.2.3) ----
    const rechts = (z: string) => z[0] === '1' || z[0] === '4'
    const distal = (z: string): string | undefined => a.sitz[a.sitz.indexOf(z) + (rechts(z) ? -1 : 1)]
    const mesial = (z: string): string | undefined => a.sitz[a.sitz.indexOf(z) + (rechts(z) ? 1 : -1)]
    const klammerfaehig = (z: string | undefined): z is string =>
      !!z && a.vorhanden.includes(z) && !istImplantat(b(z)) && !TEILKRONE_NOETIG.has(b(z)) && b(z) !== 't' &&
      !telePfeiler.has(z)
    const halte = new Set<string>()
    /** Klammer, die ein Nachbar übernimmt, weil der Zahn am Sattel eine Teilkrone bekommt */
    const vertreter = new Set<string>()
    const klammer = (z: string) => {
      if (klammerfaehig(z)) { halte.add(z); return }
      const m = mesial(z)
      if (TEILKRONE_NOETIG.has(b(z)) && klammerfaehig(m) && rechts(m) === rechts(z) && !istSchneidezahn(m)) { halte.add(m); vertreter.add(m) }
    }
    for (const z of a.vorhanden) {
      const d = distal(z)
      const m = mesial(z)
      const sattelDistal = !!d && ersetzt.has(d)
      const sattelMesial = !!m && ersetzt.has(m)
      // ur: Zahn mit unzureichender Retention wird als Klammerzahn überkront, auch wenn er nicht am Sattel steht
      if (b(z) === 'ur') klammer(z)
      else if (Number(z[1]) >= 4) {
        // Seitenzahn neben einem ersetzten Zahn
        if (sattelDistal || sattelMesial) klammer(z)
      } else if (z[1] === '3') {
        // Eckzahn: Klammer nur, wenn der Sattel distal anschließt; schließt er mesial an, trägt der Prämolar dahinter die Klammer
        if (sattelDistal) klammer(z)
        else if (sattelMesial && d && Number(d[1]) >= 4) klammer(d)
      } else if (sattelDistal && a.sitz.filter((y) => rechts(y) === rechts(z) && Number(y[1]) > Number(z[1])).every(a.fehlt)) {
        // Schneidezahn: Klammer nur als letzter Zahn vor einem Freiendsattel
        klammer(z)
      }
    }
    // Trägt eine Kieferhälfte keine Klammer (und kein Teleskop), bekommt sie die der anderen Hälfte gespiegelt: Seitenzahn auf
    // denselben Zahn, Eckzahn auf den ersten Prämolaren, Schneidezahn und vertretende Klammer auf den letzten Seitenzahn.
    // Kann der Zielzahn keine Klammer tragen, trägt sie der 7er, sonst der nächste Seitenzahn.
    const vorher = [...halte]
    for (const r of [true, false]) {
      const dort = vorher.filter((z) => rechts(z) !== r)
      if (vorher.some((z) => rechts(z) === r) || !dort.length || [...telePfeiler].some((z) => rechts(z) === r)) continue
      const anStelle = (p: number) => a.sitz.find((z) => rechts(z) === r && Number(z[1]) === p)
      for (const h of dort) {
        const reihenfolge = (Number(h[1]) <= 2 || vertreter.has(h) ? [8, 7, 6, 5, 4] : [Math.max(Number(h[1]), 4), 7, 8, 6, 5, 4]).map(anStelle)
        const ziel = reihenfolge.find(klammerfaehig)
        if (ziel) halte.add(ziel)
      }
    }

    if (telePfeiler.size) {
      for (const z of telePfeiler) teleskopAnker(z, '3.2')
      hinweise.push(`${kieferName}: Befund 3.2 – Kombinationsversorgung mit Teleskopkronen an ${pfeiler32.join(' und ')}. Notwendigkeit der dentalen Verankerung bitte prüfen.`)
    }
    // Klammerzähne mit Kronenbedarf (auch tw: das alte Teleskop wird durch eine Krone mit Halteelement ersetzt)
    // ebenso Brückenanker, die zugleich die Klammer tragen (Krone mit Halteelement)
    for (const z of halte) R[z] = KRONE_NOETIG.has(b(z)) || b(z) === 'tw' || anker.has(z) ? (imVerblendbereich(z) ? 'KVH' : 'KH') : 'H'
    // Adhäsivbrücke über eine Lücke, die die Regelversorgung mit der Modellgussprothese schließt: Brücke statt Prothesenzahn,
    // andersartig mit GOZ 5150 (laut DPF 3.2.3: Lagen GC33, GC38, GC40–GC43). Zeile R bleibt die Prothese; gerechnet wird das in
    // therapie.ts. Nachgestellt ist das im Kiefer ohne Teleskope und mit Flügelzähnen, die die Prothese nicht halten.
    for (const x of adhHier.filter((y) => adhOffen.includes(y))) {
      if (telePfeiler.size || !x.bruecke.glieder.every((z) => R[z] === 'E') || x.bruecke.fluegel.some((z) => R[z])) continue
      adhErledigt(x)
      hinweise.push(`${kieferName}: Adhäsivbrücke für Zahn ${x.bruecke.glieder.join(', ')} statt der Prothese der Regelversorgung – andersartig, zahnärztlich GOZ 5150 (laut DPF 3.2.3).`)
    }
    const n = zuErsetzen.length
    positionen.push(pos('BEMA', n <= 4 ? '96a' : n <= 8 ? '96b' : '96c', kiefer))
    // Abformung mit individuellem Löffel gehört zu jeder Modellgussprothese (laut DPF 3.2.3: BEMA 98a; dazu der Löffel, BEL 0211)
    positionen.push(pos('BEMA', '98a', kiefer))
    positionen.push(pos('BEMA', '98g', kiefer))
    if (halte.size) positionen.push(pos('BEMA', halte.size >= 2 ? '98h/2' : '98h/1', kiefer))
    positionen.push(
      pos('BEL', '0010', kiefer, 2), pos('BEL', '0021', kiefer), pos('BEL', '0211', kiefer), pos('BEL', '0213', kiefer),
      pos('BEL', '0220', kiefer), pos('BEL', '0120', kiefer), pos('BEL', '2010', kiefer),
    )
    if (halte.size) positionen.push(pos('BEL', '2031', a.sitz.filter((z) => halte.has(z)).join(','), halte.size))
    positionen.push(pos('BEL', '3010', kiefer), pos('BEL', '3030', kiefer, n), pos('BEL', '3610', kiefer), pos('BEL', '3620', kiefer, n))
  }

  // Adhäsivbrücke an einer Stelle, für die keine nachgestellte Lage der Planungshilfe vorliegt: nichts setzen.
  // Dazu gehört der Flügelzahn, der zugleich Anker einer üblichen Brücke, Klammer- oder Teleskopzahn würde.
  for (const x of adhGesetzt) {
    const b = x.bruecke
    if (b.fluegel.every((z) => R[z] === 'A' && !anker.has(z) && !teleskope.has(z)) && b.glieder.every((z) => R[z] === 'ABV')) continue
    adhOffen.push(x)
  }
  for (const x of adhOffen) {
    fehler.push(`${x.kieferName}: Adhäsivbrücke für Zahn ${x.bruecke.glieder.join(', ')}: Für diesen Befund ist nicht belegt, wie die Planungshilfe der KZBV (DPF 3.2.3) sie rechnet. ${ADHAESIV_NICHT_ANGENOMMEN}`)
    ausPlanung.add(fehler[fehler.length - 1])
  }

  if (fehler.length) {
    return {
      R: {}, befunde: [], positionen: [], fehler,
      hinweise: fehler.map((f) => ausPlanung.has(f)
        ? `${f} Für diese Planung lässt sich die Regelversorgung nicht sicher bestimmen: Zeile R und Festzuschuss bleiben leer. Bitte Zeile TP ändern.`
        : `${f} Aus diesem Befund lässt sich die Regelversorgung nicht sicher bestimmen: Zeile R und Festzuschuss bleiben leer. Bitte Zeile B prüfen.`),
    }
  }

  // ---- Befundklasse 7: erneuerungsbedürftige Suprakonstruktionen ----
  for (const [kiefer, reihe] of [['OK', OBERKIEFER], ['UK', UNTERKIEFER]] as const) {
    if (!dran(kiefer)) continue
    const natuerlich = (z: string | undefined) => {
      if (!z) return false
      const k = kuerzel(zaehne[z])
      return !FEHLEND.has(k) && !istImplantat(k)
    }
    // Eine Implantatkrone neben einer neuen Lücke ist dort Brückenanker (laut DPF 3.2.3: Krone in Zeile R, kein Befund 7.x)
    const erneuern = reihe.filter((z) => IMPLANTAT_ERNEUERUNG.has(kuerzel(zaehne[z])) && !anker.has(z))
    const einzeln = new Set(erneuern.filter((z) => {
      const i = reihe.indexOf(z)
      return kuerzel(zaehne[z]) === 'skw' && natuerlich(reihe[i - 1]) && natuerlich(reihe[i + 1])
    }))
    // Befund 7.2 höchstens viermal je Kiefer. Der Verblendzuschlag hängt am gezählten Befund; gezählt wird von der Kiefermitte
    // aus (laut DPF 3.2.3: sechs Kronen 16–11 ergeben 7.2 × 4 und 1.3 × 4, mit Brücke 15–13 darin 2.7 × 2 und 1.3 × 2).
    const mehrere = erneuern.filter((z) => !einzeln.has(z))
    const gezaehlt = new Set([...mehrere].sort((x, y) => Number(x[1]) - Number(y[1])).slice(0, 4))
    // Einheiten einer Implantatbrücke (Brückenglieder sbw und die Implantatkronen unmittelbar daneben):
    // Verblendzuschlag 2.7 statt 1.3 (Kompendium 9-72)
    const brueckenEinheit = new Set<string>()
    reihe.forEach((z, i) => {
      if (kuerzel(zaehne[z]) !== 'sbw' || !erneuern.includes(z)) return
      for (const n of [reihe[i - 1], z, reihe[i + 1]]) if (n && erneuern.includes(n)) brueckenEinheit.add(n)
    })
    for (const z of erneuern) {
      const k = kuerzel(zaehne[z])
      if (einzeln.has(z)) befunde.push(befund('7.1', z))
      else if (gezaehlt.has(z)) befunde.push(befund('7.2', z))
      else hinweise.push(`Zahn ${z}: Befund 7.2 ist höchstens viermal je Kiefer ansetzbar.`)
      const verblend = imVerblendbereich(z)
      R[z] = (k === 'skw' ? 'SK' : 'SB') + (verblend ? 'V' : '')
      if (verblend && (einzeln.has(z) || gezaehlt.has(z))) {
        if (brueckenEinheit.has(z)) verblend27.push(z)
        else if (k === 'skw') befunde.push(befund('1.3', z))
      }
      if (supraAlsRegelversorgung(zaehne, optionen.klinisch, z)) {
        // Ausnahmefall Nr. 36 a) ZE-Richtlinie: die Implantatkrone ist Regelversorgung (Kompendium 9.5.2: BEMA 20 i und 19 i)
        supraRegel.add(z)
        festsitzend = true
        positionen.push(pos('BEMA', verblend ? '20b' : '20a', z), pos('BEMA', '19', z))
        continue
      }
      const zuo = TP_ZUORDNUNG[R[z]]
      if (zuo.goz) positionen.push(pos('GOZ', zuo.goz, z))
      for (const b of zuo.beb) positionen.push(pos('BEB', b, z))
    }
    const regelFall = reihe.filter((z) => supraRegel.has(z))
    if (regelFall.length)
      hinweise.push(`Suprakonstruktion ${regelFall.join(', ')}: Ausnahmefall Nr. 36 a) ZE-Richtlinie (zahnbegrenzte Einzelzahnlücke) – die Krone ist Regelversorgung und steht in Zeile R, berechnet nach BEMA ${[...new Set(regelFall.map((z) => (imVerblendbereich(z) ? '20b' : '20a')))].sort().join('/')} und 19. In der Abrechnung tragen beide Nummern das Kennzeichen i (20 i, 19 i). Implantataufbau, Abformung am Implantat und Implantatteile gehören nicht zur Regelversorgung (Nr. 38 ZE-Richtlinie): Sie bleiben privat im Plan, rechnerisch ist er damit gleichartig.`)
    const abgelehnt = (optionen.klinisch?.supraRegel ?? []).filter((z) => reihe.includes(z) && !supraRegel.has(z))
    if (abgelehnt.length)
      hinweise.push(`Zahn ${abgelehnt.join(', ')}: als Ausnahmefall Nr. 36 a) ZE-Richtlinie markiert, die Voraussetzungen liegen laut Zahnschema aber nicht vor (erneuerungsbedürftige Implantatkrone skw in einer Einzelzahnlücke, beide Nachbarzähne ohne Befund – auch nicht überkront) – die Markierung bleibt ohne Wirkung.`)
    const prothese = reihe.filter((z) => IMPLANTAT_PROTHESE.has(kuerzel(zaehne[z])))
    if (prothese.length) {
      befunde.push(befund('7.5', kiefer))
      for (const z of prothese) R[z] = kuerzel(zaehne[z]).slice(0, 2).toUpperCase()
      // Leistungen nach den Berechnungsbeispielen des Kompendiums (GOZ/BEB, Regelversorgung nur im Ausnahmefall Nr. 36)
      const zahnlos = reihe.filter((z) => !istWeisheitszahn(z)).every((z) => !natuerlich(z))
      const ersetzt = reihe.filter((z) => /^se/.test(kuerzel(zaehne[z]))).length
      const konnektoren = reihe.filter((z) => kuerzel(zaehne[z]) === 'sow').length
      const sekundaer = reihe.filter((z) => kuerzel(zaehne[z]) === 'stw').length
      // Honorar zum Laborstück, in beiden Lagen des Kiefers: GOZ 5090 je Verbindungselement (sow, BEB 3027), GOZ 5100 je
      // Sekundärteleskop (stw, BEB 3001). Bis 02.12.2026 gab es 5090 nur im zahnlosen, 5100 nur im nicht zahnlosen Kiefer.
      const verbindung = () => {
        if (konnektoren) positionen.push(pos('GOZ', '5090', kiefer, konnektoren))
        if (sekundaer) positionen.push(pos('GOZ', '5100', kiefer, sekundaer))
      }
      if (zahnlos) {
        positionen.push(pos('GOZ', kiefer === 'OK' ? '5220' : '5230', kiefer), pos('GOZ', kiefer === 'OK' ? '5180' : '5190', kiefer))
        verbindung()
        positionen.push(pos('BEB', '0018', kiefer), pos('BEB', '1108', kiefer), pos('BEB', '6001', kiefer), pos('BEB', '6002', kiefer, ersetzt),
          pos('BEB', '6301', kiefer), pos('BEB', '6302', kiefer, ersetzt))
      } else {
        positionen.push(pos('GOZ', '5210', kiefer))
        verbindung()
        positionen.push(pos('BEB', '0018', kiefer), pos('BEB', '4001', kiefer), pos('BEB', '6001', kiefer), pos('BEB', '6003', kiefer, ersetzt),
          pos('BEB', '6311', kiefer), pos('BEB', '6312', kiefer, ersetzt))
      }
      // Laborstück zum Verbindungselement bzw. Sekundärteleskop der neuen Prothese, wie bei der Planung in Zeile TP (SO: BEB 3027,
      // ST: BEB 3001). Bis 02.12.2026 stand am Implantat nur das Abutment (BEB 4421).
      for (const z of reihe) {
        if (kuerzel(zaehne[z]) === 'sow') positionen.push(pos('BEB', '3027', z))
        else if (kuerzel(zaehne[z]) === 'stw') positionen.push(pos('BEB', '3001', z))
      }
      hinweise.push(`${kiefer === 'OK' ? 'Oberkiefer' : 'Unterkiefer'}: Implantatgetragene Prothesenkonstruktion (Befund 7.5) – Leistungen nach GOZ/BEB vorgeschlagen, bitte prüfen. Natürliche Pfeiler (tw) werden gesondert geplant.`)
    }
    if (reihe.some((z) => IMPLANTAT_ERNEUERUNG.has(kuerzel(zaehne[z])) && !supraRegel.has(z)))
      hinweise.push(`${kiefer === 'OK' ? 'Oberkiefer' : 'Unterkiefer'}: Suprakonstruktionen werden nach GOZ/BEB abgerechnet; der Festzuschuss richtet sich nach Befund 7.1/7.2. Implantologische Leistungen gehören nicht in den HKP.`)
  }

  // ---- Befundklasse 1: Einzelkronen ----
  for (const z of [...OBERKIEFER, ...UNTERKIEFER]) {
    const k = kuerzel(zaehne[z])
    if (anker.has(z) || glieder.has(z) || teleskope.has(z) || kappenZaehne.has(z)) continue
    // tw neben neuem Zahnersatz, ohne Teleskoppfeiler oder Brückenanker zu sein: Krone statt Teleskop (laut DPF 3.2.3)
    if (KRONE_NOETIG.has(k) || (k === 'tw' && ersatzKiefer.includes(kieferVon(z)))) {
      festsitzend = true
      befunde.push(befund('1.1', z))
      const halte = R[z]?.endsWith('H')
      if (!halte) R[z] = imVerblendbereich(z) ? 'KV' : 'K'
      if (imVerblendbereich(z)) befunde.push(befund('1.3', z))
      positionen.push(pos('BEMA', imVerblendbereich(z) ? '20b' : '20a', z), pos('BEMA', '19', z))
    } else if (TEILKRONE_NOETIG.has(k)) {
      festsitzend = true
      befunde.push(befund('1.2', z))
      R[z] = 'PK'
      positionen.push(pos('BEMA', '20c', z), pos('BEMA', '19', z))
    }
  }

  // ---- Brückenanker und -glieder ----
  for (const z of anker) {
    // Teilkrone als Anker: BEMA 91c, kein Verblendzuschlag (laut DPF 3.2.3)
    if (R[z] === 'PK') {
      positionen.push(pos('BEMA', '91c', z), pos('BEMA', '19', z))
      continue
    }
    positionen.push(pos('BEMA', imVerblendbereich(z) ? '91b' : '91a', z), pos('BEMA', '19', z))
    if (imVerblendbereich(z)) verblend27.push(z)
  }
  for (const z of glieder) {
    positionen.push(pos('BEMA', '19', z))
    if (imVerblendbereich(z)) verblend27.push(z)
  }
  // Glied einer Adhäsivbrücke: Verblendzuschlag 2.7, aber kein Provisorium (laut DPF 3.2.3)
  for (const z of adhGlieder) if (imVerblendbereich(z)) verblend27.push(z)
  if (verblend27.length) befunde.push(befund('2.7', verblend27.join(','), verblend27.length))

  // ---- Laborleistungen festsitzender Zahnersatz (BEL II) ----
  for (const z of Object.keys(R)) {
    const r = R[z]
    if (r === 'K' || r === 'KH') positionen.push(pos('BEL', '1021', z))
    if (r === 'KV' || r === 'KVH') positionen.push(pos('BEL', '1024', z), pos('BEL', '1620', z))
    if (r === 'PK') positionen.push(pos('BEL', '1022', z))
    if (r === 'B') positionen.push(pos('BEL', '1100', z))
    if (r === 'BV') positionen.push(pos('BEL', '1100', z), pos('BEL', '1620', z))
    // Adhäsivbrücke mit Metallgerüst: Flügel und verblendetes Brückenglied
    // (BEL 1023 Flügel für Adhäsivbrücke, 1550 Konditionierung je Flügel: KZBV-Kompendium, abrechenbare BEL-Leistungen zu BEMA 93a/93b)
    if (r === 'A') positionen.push(pos('BEL', '1023', z), pos('BEL', '1550', z))
    if (r === 'ABV') positionen.push(pos('BEL', '1100', z), pos('BEL', '1620', z))
    if (supraRegel.has(z)) positionen.push(...(r === 'SKV' ? [pos('BEL', '1024', z), pos('BEL', '1620', z)] : [pos('BEL', '1021', z)]))
  }
  const einheit = (z: string) => /^(K|KV|KH|KVH|PK|B|BV|A|ABV)$/.test(R[z]) || supraRegel.has(z)
  const einheiten = Object.keys(R).filter(einheit).length
  if (festsitzend && einheiten) {
    const kiefer = new Set(Object.keys(R).filter(einheit).map((z) => (z[0] <= '2' ? 'OK' : 'UK')))
    positionen.push(pos('BEL', '0010', '', 1), pos('BEL', '0051', [...kiefer].join(','), kiefer.size), pos('BEL', '0120', ''))
    positionen.push(pos('BEL', '9700', '', einheiten))
  }
  zuschlaegeAnsetzen(optionen.klinisch ?? {}, R, anker, befunde, positionen, hinweise)

  const neuePlanung = befunde.some((b) => !b.nr.startsWith('6.') && !(b.nr === '4.7' && R[b.zahnGebiet]?.startsWith('T2')))
  const rep = reparaturenAnwenden(optionen.reparaturen ?? [])
  befunde.push(...rep.befunde)
  positionen.push(...rep.positionen)
  hinweise.push(...new Set(rep.hinweise))

  if (neuePlanung) {
    positionen.unshift(pos('BEMA', '7b', ''))
    positionen.push(pos('BEL', '9330', '', 2))
  }
  if (!befunde.length) hinweise.push('Aus Zeile B ergibt sich kein Versorgungsbedarf.')
  return { R, befunde, positionen, hinweise }
}

/**
 * Ersetzt für Zähne mit Therapieplanung (TP ≠ R) die zahnärztlichen Leistungen durch GOZ
 * und die zahntechnischen durch BEB. Provisorien und fallbezogene Leistungen bleiben im BEMA/BEL.
 */
export function therapieAnwenden(
  regel: RegelErgebnis, zaehne: Record<string, ZahnZeilen>,
  plan?: Pick<HkpPlan, 'implantat' | 'einstellungen'> & Partial<Pick<HkpPlan, 'abformung' | 'abformungProthese' | 'weitere'>>,
): RegelErgebnis {
  const r = therapieplanAnwenden(regel, zaehne)
  if (!plan) return r
  const mitR = { ...zaehne, ...Object.fromEntries(Object.entries(r.R).map(([z, R]) => [z, { ...(zaehne[z] ?? { B: '', TP: '' }), R }])) }
  const implantatAbf = implantatAbformung(plan)
  const imp = implantatPositionen(mitR, { ...plan.implantat, abformung: implantatAbf }, plan.einstellungen.labor === 'gewerbe' ? 'fremd' : undefined)
  // Ein gescanntes Implantat bedeutet einen gescannten Kiefer – sonst stünden Gips- und gedrucktes Modell nebeneinander
  const abformung = plan.abformung || (implantatAbf === 'scan' && imp.positionen.length ? 'scan' : '')
  const abf = abformungAnwenden([...r.positionen, ...imp.positionen], mitR, abformung, plan.abformungProthese ?? '', plan.einstellungen.labor === 'praxis',
    plan.einstellungen.protheseDigital ?? 'voll')
  // Interimsprothese nach Intraoralscan: sie hat keine zweite Abformung und keine Funktionsabformung, der Scan ersetzt die Erstabformung
  const interimKiefer = (['OK', 'UK'] as const).filter((k) => (k === 'OK' ? plan.weitere?.interimOK : plan.weitere?.interimUK))
  const interim = abformung === 'scan' || plan.abformungProthese === 'scan' ? interimScannen(abf.positionen, interimKiefer) : { positionen: abf.positionen, hinweise: [] }
  // Abdruck oder noch offen: private Laborarbeit bekommt Arbeitsmodell, Gegenkiefermodell und Artikulator (beim Scan: abformung.ts)
  const positionen = abformung === 'scan' ? interim.positionen : modelleErgaenzen(interim.positionen, mitR)
  return { ...r, positionen, hinweise: [...r.hinweise, ...imp.hinweise, ...abf.hinweise, ...interim.hinweise] }
}
