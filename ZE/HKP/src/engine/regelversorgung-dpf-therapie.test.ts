/**
 * Therapieplanung gegen die amtliche Planungshilfe der KZBV: gleichartig oder andersartig, und welche Leistungen bleiben.
 *
 * Jede Lage in pruefsammlung/dpf-3.2.3-therapie.json ist erfunden (keine Patientendaten) und wurde mit Befund und
 * Therapieplanung über die Dateischnittstelle an die DPF 3.2.3.0 gegeben. Das Ergebnis ist das Soll »laut DPF 3.2.3«
 * (Vorgabe Michael 29.11.2026: im Zweifel gilt die Lösung der Planungshilfe für den exakt nachgestellten Fall).
 * Erwartungen hier nie von Hand anpassen: weicht die Engine ab, gilt die DPF.
 */
import { describe, expect, it } from 'vitest'
import type { KlinischeAngaben, Preisliste } from '../types'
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
  /** in der DPF angekreuzte Kästchen */
  kaestchen?: string[]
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

const KAESTCHEN: Record<string, keyof KlinischeAngaben> = { 'Deckprothese Oberkiefer': 'deckprotheseOK', 'Deckprothese Unterkiefer': 'deckprotheseUK' }

/**
 * Gespeichert, aber nicht verglichen – jeweils gemeldet:
 * - GB02: Teleskope T ohne die Halteelemente der Regelversorgung – die DPF nennt dazu keine GOZ-Leistung.
 * - GB05: Implantat in der Freiendlücke nimmt die DPF nicht an und rechnet den Rest als Interimsversorgung (5.1).
 * - GB07, GC22: Die DPF verlangt die Therapie für alle Lücken und gibt bei einer Teilplanung nichts zurück. Die Engine
 *   rechnet die Teilplanung nach Michaels Entscheidung vom 30.11.2026 (teilplanung.test.ts).
 */
const OFFEN = new Set(['GB02', 'GB05', 'GB07', 'GC22'])

/**
 * Die DPF rechnet, die Engine meldet stattdessen »nicht sicher bestimmbar«: zwei intakte Wurzelstiftkappen neben einem
 * natürlichen Zahn. Die DPF setzt dort eine Klammer und BEMA 98f; die Nachbarlagen (GE08, GF09, GF15) gibt sie nicht zurück.
 * Aus einer einzelnen Lage wird keine Regel abgeleitet, also setzt die Engine nichts.
 */
const ENGINE_MELDET = new Set(['GE11'])


/** BEMA 7b (Planungsmodelle) nennt die DPF nicht; sie führt nur die Leistungen am Zahnersatz selbst. */
const NUR_ENGINE = new Set(['7b'])

const geordnet = (o: Record<string, number>) => Object.fromEntries(Object.entries(o).sort(([a], [b]) => a.localeCompare(b, 'de', { numeric: true })))
const gleich = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

function rechnen(f: Fall) {
  const plan = leererPlan()
  for (const [z, b] of Object.entries(f.befund)) plan.zaehne[z].B = b
  for (const [z, t] of Object.entries(f.therapie ?? {})) plan.zaehne[z].TP = t
  for (const k of f.kaestchen ?? []) (plan.klinisch as unknown as Record<string, boolean>)[KAESTCHEN[k]] = true
  const roh = regelversorgungErmitteln(plan.zaehne, regelOptionen(plan))
  const regel = therapieAnwenden(roh, plan.zaehne, plan)
  const fertig = regelUebernehmen(plan, regel)
  const zaehlen = (ebene: string) => {
    const o: Record<string, number> = {}
    for (const p of fertig.positionen) if (p.ebene === ebene && !NUR_ENGINE.has(p.nr)) o[p.nr] = (o[p.nr] ?? 0) + p.anzahl
    return geordnet(o)
  }
  const fz: Record<string, number> = {}
  for (const b of fertig.befunde) fz[b.nr] = (fz[b.nr] ?? 0) + b.anzahl
  const zeileR = Object.fromEntries(Object.keys(plan.zaehne).filter((z) => fertig.zaehne[z].R.trim()).map((z) => [z, fertig.zaehne[z].R.trim()]))
  return {
    art: berechnen(fertig, LISTEN).versorgungsart, fz: geordnet(fz), bema: zaehlen('BEMA'), goz: zaehlen('GOZ'), zeileR,
    hinweise: regel.hinweise, fehler: roh.fehler ?? [],
  }
}

/**
 * Zeile R der DPF führt an einem Zahn mit Teleskop oder Geschiebe die Krone ohne Halteelement (K statt KH), wenn im Kiefer
 * daneben eine Klammer bleibt (GA07, GA24). Festzuschuss und Leistungen sind dieselben; verglichen wird ohne das H.
 */
const zeileRVergleichbar = (r: Record<string, string>, f: Fall) =>
  Object.fromEntries(Object.entries(r).map(([z, k]) => [z, /^(T|K[VM]?O)/.test(f.therapie?.[z] ?? '') ? k.replace(/^(KV?)H$/, '$1') : k]))

/** Art der Versorgung, wie die DPF sie je Zahn ausweist: ein andersartiger Zahn macht den Plan andersartig */
const artDpf = (f: Fall) => {
  const a = Object.values(f.dpf.gleichAnders ?? {})
  return a.includes('a') ? 'andersartig' : a.includes('g') ? 'gleichartig' : 'regel'
}

/** Die DPF hat die Lage so gerechnet, wie sie gesendet wurde (ohne Therapie: ihre eigene Regelversorgung) */
const angenommen = (f: Fall) => !f.dpf.ohneErgebnis && (!f.therapie || gleich(f.dpf.therapie, f.therapie))

describe('Therapieplanung laut DPF 3.2.3 (KZBV): gleichartig oder andersartig', () => {
  const GEPRUEFT = FAELLE.filter((f) => !OFFEN.has(f.id) && !ENGINE_MELDET.has(f.id) && angenommen(f))
  /** Lagen, die die DPF nicht zurückgibt oder still auf eine andere Versorgung umstellt: Dort setzt die Engine keine Regelversorgung. */
  const ABGELEHNT = FAELLE.filter((f) => !OFFEN.has(f.id) && !angenommen(f))

  it('die Sammlung ist vollständig eingeordnet', () => {
    expect(FAELLE).toHaveLength(129)
    expect(GEPRUEFT).toHaveLength(109)
    expect(ABGELEHNT.map((f) => f.id)).toEqual([
      // Adhäsivbrücke: unverblendetes Glied, Seitenzahn, fehlender Eckzahn, Nachbar mit ww, einflügelig über zwei Glieder,
      // drei Schneidezähne, Anker mit kw, Erneuerung einer alten Adhäsivbrücke
      'GA14', 'GA15', 'GA20', 'GA21', 'GA22', 'GA23', 'GC05', 'GC06', 'GC09', 'GC29',
      // Wurzelstiftkappen: zwei Kappen neben einem weiteren Zahn, Kappe nur an einem Teil der Restzähne geplant
      'GE08', 'GF09', 'GF15', 'GF18', 'GF20',
    ])
    for (const id of [...OFFEN, ...ENGINE_MELDET]) expect(FAELLE.some((f) => f.id === id), id).toBe(true)
  })

  it.each(GEPRUEFT.map((f) => [f.id, f.titel, f] as const))('%s %s', (_id, _titel, f) => {
    const e = rechnen(f)
    expect(e.fehler).toEqual([])
    expect(zeileRVergleichbar(e.zeileR, f)).toEqual(zeileRVergleichbar(f.dpf.regel ?? {}, f))
    expect(e.art).toBe(artDpf(f))
    expect(e.fz).toEqual(geordnet(f.dpf.festzuschuss ?? {}))
    expect(e.bema).toEqual(geordnet(f.dpf.bema ?? {}))
    expect(e.goz).toEqual(geordnet(f.dpf.goz ?? {}))
  })

  it.each([...ABGELEHNT, ...FAELLE.filter((f) => ENGINE_MELDET.has(f.id))].map((f) => [f.id, f.titel, f] as const))('%s keine Regelversorgung: %s', (_id, _titel, f) => {
    const e = rechnen(f)
    expect(e.fehler.length).toBeGreaterThan(0)
    expect(e.zeileR).toEqual({})
    expect(e.fz).toEqual({})
    expect(e.bema).toEqual({})
    expect(e.hinweise.some((h) => h.includes('Zeile R und Festzuschuss bleiben leer'))).toBe(true)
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

  // Entscheidung 30.11.2026: wie die Planungshilfe. Vorher blieb die Prothese nach BEMA, nur die Teleskopzähne gingen nach GOZ.
  it('Teleskop am Zahn ohne Kronenbefund: der ganze herausnehmbare Zahnersatz des Kiefers rechnet nach GOZ', () => {
    const fall = (id: string) => rechnen(FAELLE.find((f) => f.id === id)!)
    const beide = fall('GA13')
    expect(beide.art).toBe('andersartig')
    expect(beide.bema).toEqual({})
    expect(beide.goz).toEqual({ '2270': 2, '5040': 2, '5070': 2, '5170': 1, '5210': 1 })
    expect(beide.hinweise.some((h) => h.includes('Prothese mit anderer Verankerung'))).toBe(true)
    // Geschiebe statt Teleskop: 5010 und 5080 je Zahn
    expect(fall('GA27').goz).toEqual({ '2270': 2, '5010': 2, '5070': 2, '5080': 2, '5170': 1, '5210': 1 })
    // Die Krone mit Halteelement daneben bleibt Regelversorgung nach BEMA (GD03), ebenso Brücke (GD21) und Einzelkrone (GD26)
    expect(fall('GD03').bema).toEqual({ '19': 1, '20a': 1 })
    expect(fall('GD21').bema).toEqual({ '19': 3, '91b': 2, '92': 1 })
    expect(fall('GD26').bema).toEqual({ '19': 1, '20b': 1 })
    // auch ein Teleskop an einem Zahn, der keine Klammer trägt, macht den Zahnersatz andersartig (GD20)
    expect(fall('GD20').art).toBe('andersartig')
  })

  // Laut DPF 3.2.3 (Entscheidung 30.11.2026). Das Kompendium (5.5, S. 5-04) nennt bei Befund 3.2 nur die Abwandlung der
  // Teleskope selbst als gleichartig; vorher wertete die Engine das zusätzliche Teleskop als andersartig.
  it('Regelversorgung mit Teleskopkronen (Befund 3.2): weitere Teleskope und Geschiebe sind gleichartig, die Prothese bleibt BEMA', () => {
    const fall = (id: string) => rechnen(FAELLE.find((f) => f.id === id)!)
    for (const id of ['GD05', 'GD11', 'GD12', 'GD13', 'GD19', 'GD23']) expect(fall(id).art, id).toBe('gleichartig')
    const e = fall('GD05')
    expect(e.bema).toEqual({ '19': 2, '91d': 2, '96c': 1, '98a': 1, '98g': 1 })
    expect(e.goz).toEqual({ '2270': 2, '5040': 2 })
    expect(e.hinweise.some((h) => h.includes('selbst Teleskopkronen vorsieht'))).toBe(true)
    // bleibt eine Klammer, bleibt BEMA 98h/1 (GD11)
    expect(fall('GD11').bema['98h/1']).toBe(1)
  })
})
