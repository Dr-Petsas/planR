/**
 * Therapieplanung gegen die amtliche Planungshilfe der KZBV: gleichartig oder andersartig, und welche Leistungen bleiben.
 *
 * Jede Lage in pruefsammlung/dpf-3.2.3-therapie.json ist erfunden (keine Patientendaten) und wurde mit Befund und
 * Therapieplanung über die Dateischnittstelle an die DPF 3.2.3.0 gegeben. Das Ergebnis ist das Soll »laut DPF 3.2.3«
 * (Vorgabe Michael 29.11.2026: im Zweifel gilt die Lösung der Planungshilfe für den exakt nachgestellten Fall).
 * Erwartungen hier nie von Hand anpassen: weicht die Engine ab, gilt die DPF.
 */
import { describe, expect, it } from 'vitest'
import type { Preisliste } from '../types'
import { leererPlan } from '../store/plan'
import { STANDARD_LISTEN } from '../store/preislisten'
import { berechnen, type Listen } from './berechnung'
import { regelOptionen, regelversorgungErmitteln, therapieAnwenden } from './regeln'
import { regelUebernehmen } from './aufwertung'
import sammlung from './pruefsammlung/dpf-3.2.3-therapie.json'

interface Fall {
  id: string
  titel: string
  befund: Record<string, string>
  therapie?: Record<string, string>
  dpf: {
    ohneErgebnis?: boolean
    regel?: Record<string, string>
    therapie?: Record<string, string>
    festzuschuss?: Record<string, number>
    bema?: Record<string, number>
    goz?: Record<string, number>
    gleichAnders?: Record<string, string>
  }
}
const FAELLE = sammlung.faelle as unknown as Fall[]

const liste = <T extends Preisliste['typ']>(typ: T, id: string) => STANDARD_LISTEN.find((l) => l.typ === typ && l.id === id) as Preisliste<T>
const LISTEN: Listen = {
  bema: liste('bema', 'bema-2026'), goz: liste('goz', 'goz-2012'), bel: liste('bel2', 'bel2-bayern-2026'),
  beb: liste('beb', 'beb-itz-2024'), fz: liste('festzuschuss', 'fz-2026'),
}

/**
 * Nur die Art der Versorgung und der Festzuschuss werden verglichen, nicht die Leistungen: Trägt ein Zahn ohne Kronenbefund
 * (Zeile R: H) ein Teleskop oder Geschiebe, rechnet die DPF den ganzen Zahnersatz des Kiefers nach GOZ (5210, 5070, 5170,
 * 2270), die Engine nur die Zähne mit Verbindungselement und lässt die Prothese nach BEMA (Mischfall). Offen, Michael gemeldet.
 */
const NUR_ART = new Set(['GA06', 'GA13', 'GA27'])

/**
 * Gespeichert, aber nicht verglichen – jeweils gemeldet:
 * - Adhäsivbrücke (GA08, GA09, GA14–GA23, GA25): Die DPF führt die Adhäsivbrücke mit Metallgerüst zum Ersatz von
 *   Schneidezähnen als Regelversorgung mit eigener Zeile R (A ABV A), BEMA 93a/93b und Festzuschuss 2.7 nur für das Glied;
 *   mit Keramikgerüst als gleichartig (GOZ 5150). Im Seitenzahnbereich und am Eckzahn nimmt sie die Planung nicht an.
 *   Die Engine führt Zeile R KV BV KV und wertet A als andersartig. Nicht gebaut, Frage an Michael.
 * - GB02: Teleskope T ohne die Halteelemente der Regelversorgung – die DPF nennt dazu keine GOZ-Leistung.
 * - GB05: Implantat in der Freiendlücke nimmt die DPF nicht an und rechnet den Rest als Interimsversorgung (5.1).
 * - GA22, GA23, GB07: Die DPF gibt nichts zurück (u. a. Teilplanung nur einer von mehreren Lücken).
 */
const OFFEN = new Set(['GA08', 'GA09', 'GA14', 'GA15', 'GA16', 'GA17', 'GA18', 'GA19', 'GA20', 'GA21', 'GA22', 'GA23', 'GA25', 'GB02', 'GB05', 'GB07'])

/** BEMA 7b (Planungsmodelle) nennt die DPF nicht; sie führt nur die Leistungen am Zahnersatz selbst. */
const NUR_ENGINE = new Set(['7b'])

const geordnet = (o: Record<string, number>) => Object.fromEntries(Object.entries(o).sort(([a], [b]) => a.localeCompare(b, 'de', { numeric: true })))

function rechnen(f: Fall) {
  const plan = leererPlan()
  for (const [z, b] of Object.entries(f.befund)) plan.zaehne[z].B = b
  for (const [z, t] of Object.entries(f.therapie ?? {})) plan.zaehne[z].TP = t
  const regel = therapieAnwenden(regelversorgungErmitteln(plan.zaehne, regelOptionen(plan)), plan.zaehne, plan)
  const fertig = regelUebernehmen(plan, regel)
  const zaehlen = (ebene: string) => {
    const o: Record<string, number> = {}
    for (const p of fertig.positionen) if (p.ebene === ebene && !NUR_ENGINE.has(p.nr)) o[p.nr] = (o[p.nr] ?? 0) + p.anzahl
    return geordnet(o)
  }
  const fz: Record<string, number> = {}
  for (const b of fertig.befunde) fz[b.nr] = (fz[b.nr] ?? 0) + b.anzahl
  return { art: berechnen(fertig, LISTEN).versorgungsart, fz: geordnet(fz), bema: zaehlen('BEMA'), goz: zaehlen('GOZ'), hinweise: regel.hinweise }
}

/** Art der Versorgung, wie die DPF sie je Zahn ausweist: ein andersartiger Zahn macht den Plan andersartig */
const artDpf = (f: Fall) => {
  const a = Object.values(f.dpf.gleichAnders ?? {})
  return a.includes('a') ? 'andersartig' : a.includes('g') ? 'gleichartig' : 'regel'
}

describe('Therapieplanung laut DPF 3.2.3 (KZBV): gleichartig oder andersartig', () => {
  const GEPRUEFT = FAELLE.filter((f) => !OFFEN.has(f.id))

  it('die Sammlung ist vollständig eingeordnet', () => {
    expect(FAELLE).toHaveLength(33)
    expect(GEPRUEFT.map((f) => f.id)).toEqual(['GA03', 'GA04', 'GA05', 'GA06', 'GA07', 'GA10', 'GA11', 'GA12', 'GA13', 'GA24', 'GA26', 'GA27', 'GA28', 'GB01', 'GB03', 'GB04', 'GB06'])
    for (const f of GEPRUEFT) expect(f.dpf.ohneErgebnis, f.id).toBeUndefined()
    // die Therapie wurde von der DPF so angenommen, wie sie gesendet wurde
    for (const f of GEPRUEFT) if (f.therapie) expect(f.dpf.therapie, f.id).toEqual(f.therapie)
  })

  it.each(GEPRUEFT.map((f) => [f.id, f.titel, f] as const))('%s %s', (_id, _titel, f) => {
    const e = rechnen(f)
    expect(e.art).toBe(artDpf(f))
    expect(e.fz).toEqual(geordnet(f.dpf.festzuschuss ?? {}))
    if (NUR_ART.has(f.id)) return
    expect(e.bema).toEqual(geordnet(f.dpf.bema ?? {}))
    expect(e.goz).toEqual(geordnet(f.dpf.goz ?? {}))
  })

  // Anlage 2 BMV-Z, Kompendium 5.5 (S. 5-04): »Wenn an allen Ankerzähnen Befunde nach Nr. 1.1 ansetzbar sind, gilt die
  // Versorgung als gleichartig.«
  it('Teleskop statt Klammerkrone: gleichartig nur, wenn alle Zähne mit Verbindungselement einen Kronenbefund haben', () => {
    const fall = (id: string) => rechnen(FAELLE.find((f) => f.id === id)!)
    expect(fall('GA03').art).toBe('gleichartig')
    expect(fall('GA03').hinweise.some((h) => h.includes('gleichartig, weil an allen Ankerzähnen der Befund 1.1 ansetzbar ist'))).toBe(true)
    expect(fall('GA24').art).toBe('gleichartig')
    expect(fall('GA06').art).toBe('andersartig')
    expect(fall('GA13').art).toBe('andersartig')
    expect(fall('GA06').hinweise.some((h) => h.includes('gleichartig, weil'))).toBe(false)
  })
})
