import { describe, expect, it } from 'vitest'
import type { Preisliste } from '../types'
import { STANDARD_LISTEN } from '../store/preislisten'
import { berechnen, type Listen } from './berechnung'
import { auftragVerstehen, planAusAuftrag, type Befund } from './auftrag'
import { regelversorgungErmitteln } from './regeln'
import { leererPlan } from '../store/plan'

/**
 * Interimsprothese (Befundklasse 5): die zahntechnischen Leistungen gehören in den Plan.
 *
 * Live 01.12.2026, 19:57: „Interimsprothese Unterkiefer, Eigenlabor“ wurde mit 124,02 € angelegt – nur BEMA 96b und 7b,
 * kein Cent Labor, bei 319,16 € Festzuschuss. Die Engine setzte für Befund 5.x keine BEL-Position und schrieb nur den
 * Hinweis „zahntechnische Leistungen bitte ergänzen“.
 *
 * Quelle der Positionen: KZBV-Kompendium, Beschlüsse des G-BA zur Regelversorgung, Befunde 5.1 bis 5.4 (S. 11-25 ff.;
 * _quellen/regeln/kompendium.pdf): BEL 0010 Modell, 0120 Mittelwertartikulator, 0213 Basis für Bissregistrierung,
 * 0220 Bisswall, 3010/3020 Aufstellung, 3610/3620 Fertigstellung, 3800 einfache gebogene Halte-/Stützvorrichtung.
 * Klammern (Vorgabe Chef 01.12.2026): in der Regel zwei je Lücke, an den Zähnen, die die Lücke begrenzen.
 */
const liste = <T extends Preisliste['typ']>(typ: T, id: string) => STANDARD_LISTEN.find((l) => l.typ === typ && l.id === id) as Preisliste<T>
const LISTEN: Listen = {
  bema: liste('bema', 'bema-2026'), goz: liste('goz', 'goz-2012'), bel: liste('bel2', 'bel2-hessen-2026'),
  beb: liste('beb', 'beb-itz-2024'), fz: liste('festzuschuss', 'fz-2026'),
}

/** Befund des Gesprächs: im Unterkiefer fehlen 42 bis 35, es stehen 48 bis 43 und 36 bis 38 */
const UK_FRONT_FEHLT: Befund = { 42: 'f', 41: 'f', 31: 'f', 32: 'f', 33: 'f', 34: 'f', 35: 'f' }
const ERHALTEN = ['47', '46', '45', '44', '43', '36', '37']

function interimsPlan(satz: string, befund: Befund = UK_FRONT_FEHLT, erhalten: string[] = ERHALTEN) {
  const a = auftragVerstehen(satz)
  a.erhalten = erhalten
  const r = planAusAuftrag(a, befund, { bonus: '70' })
  if (r.status !== 'ok') throw new Error(`kein Plan: ${JSON.stringify(r).slice(0, 300)}`)
  return r
}

const bel = (r: { plan: { positionen: { ebene: string; nr: string; zahn: string; anzahl?: number }[] } }, nr: string) =>
  r.plan.positionen.filter((p) => p.ebene === 'BEL' && p.nr === nr)
const anzahl = (ps: { anzahl?: number }[]) => ps.reduce((s, p) => s + (p.anzahl ?? 1), 0)

describe('Interimsprothese: zahntechnische Leistungen', () => {
  it('Eigenlabor: Modelle, Biss, Aufstellung, Fertigstellung und Klammern stehen im Plan und kosten Geld', () => {
    const r = interimsPlan('Interimspothese Unterkiefer, Eigenlabor')
    expect(r.plan.befunde.map((b) => b.nr)).toContain('5.2')
    expect(r.plan.positionen.some((p) => p.ebene === 'BEMA' && p.nr === '96b' && p.zahn === 'UK')).toBe(true)
    expect(anzahl(bel(r, '0010'))).toBe(2)
    for (const nr of ['0120', '0213', '0220', '3010', '3610']) expect(bel(r, nr).map((p) => p.zahn), `BEL ${nr}`).toEqual(['UK'])
    expect(anzahl(bel(r, '3020'))).toBe(7)
    expect(anzahl(bel(r, '3620'))).toBe(7)
    // eine Lücke, zwei Klammern: an 43 und an 36
    expect(bel(r, '3800').map((p) => [p.zahn, p.anzahl])).toEqual([['43,36', 2]])
    // keine Metallbasis, keine gegossenen Klammern, kein Aufstellen auf Metall
    for (const nr of ['2010', '2031', '3030', '0021']) expect(bel(r, nr), `BEL ${nr}`).toEqual([])
    expect(r.hinweise.join(' ')).not.toMatch(/zahntechnische Leistungen bitte ergänzen/)

    expect(r.plan.einstellungen.labor).toBe('praxis')
    const e = berechnen(r.plan, LISTEN)
    // Hessen 2026, Praxislabor: 2×8,05 + 11,80 + 27,45 + 7,90 + 41,25 + 7×2,25 + 62,10 + 7×3,90 + 2×11,95 = 233,55
    expect(e.summen.eigenBel).toBe(233.55)
    expect(e.summen.fremdBel).toBe(0)
    expect(e.summen.materialUndLabor).toBeGreaterThan(233)
  })

  it('Fremdlabor: dieselben Leistungen zu den Preisen des gewerblichen Labors', () => {
    const r = interimsPlan('Interimsprothese Unterkiefer, Fremdlabor')
    expect(r.plan.einstellungen.labor).toBe('gewerbe')
    const e = berechnen(r.plan, LISTEN)
    expect(e.summen.eigenBel).toBe(0)
    expect(e.summen.fremdBel).toBeGreaterThan(240)
    expect(anzahl(bel(r, '3800'))).toBe(2)
  })

  it('Freiend: die Klammer am letzten Zahn vor dem Sattel und eine auf der Gegenseite', () => {
    const p = leererPlan()
    for (const z of ['35', '36', '37', '38']) p.zaehne[z].B = 'f'
    const r = regelversorgungErmitteln(p.zaehne, { interimUK: true })
    expect(r.befunde.map((b) => b.nr)).toContain('5.1')
    const klammern = r.positionen.filter((x) => x.ebene === 'BEL' && x.nr === '3800')
    expect(klammern.map((x) => [x.zahn, x.anzahl])).toEqual([['47,34', 2]])
  })

  it('zwei Lücken: je Lücke zwei Klammern, ein Zahn zwischen zwei Lücken trägt eine', () => {
    const p = leererPlan()
    for (const z of ['14', '16', '25']) p.zaehne[z].B = 'f'
    const r = regelversorgungErmitteln(p.zaehne, { interimOK: true })
    const klammern = r.positionen.filter((x) => x.ebene === 'BEL' && x.nr === '3800')
    expect(klammern.map((x) => [x.zahn, x.anzahl])).toEqual([['17,15,13,24,26', 5]])
  })

  it('zahnloser Kiefer (5.4): Interims-Totalprothese mit Labor, ohne Klammern', () => {
    const p = leererPlan()
    for (const z of Object.keys(p.zaehne)) if (z[0] === '3' || z[0] === '4') p.zaehne[z].B = 'f'
    const r = regelversorgungErmitteln(p.zaehne, { interimUK: true })
    expect(r.befunde.map((b) => b.nr)).toContain('5.4')
    const nrs = r.positionen.filter((x) => x.ebene === 'BEL' && x.zahn === 'UK').map((x) => `${x.nr}×${x.anzahl}`)
    expect(nrs).toEqual(['0010×2', '0213×1', '0220×1', '0120×1', '3010×1', '3020×14', '3610×1', '3620×14'])
    expect(r.positionen.some((x) => x.nr === '3800')).toBe(false)
  })

  it('Intraoralscan im Eigenlabor: Scan und gedrucktes Modell statt des Situationsmodells, das übrige Labor bleibt', () => {
    const r = interimsPlan('Interimsprothese Unterkiefer, Intraoralscan, Eigenlabor')
    expect(r.plan.abformung).toBe('scan')
    expect(r.plan.positionen.filter((p) => p.ebene === 'GOZ' && p.nr === '0065').map((p) => p.zahn).sort()).toEqual(['UK links', 'UK rechts'])
    expect(r.plan.positionen.filter((p) => p.ebene === 'BEB' && p.nr === '0009').map((p) => p.zahn)).toEqual(['UK'])
    // das Situationsmodell des Kiefers ist gedruckt, das Gegenkiefermodell bleibt aus Gips
    expect(anzahl(bel(r, '0010'))).toBe(1)
    for (const nr of ['0213', '0220', '0120', '3010', '3610']) expect(bel(r, nr).map((p) => p.zahn), `BEL ${nr}`).toEqual(['UK'])
    expect(anzahl(bel(r, '3020'))).toBe(7)
    expect(anzahl(bel(r, '3800'))).toBe(2)
    const e = berechnen(r.plan, LISTEN)
    expect(e.summen.eigenBel).toBeGreaterThan(200)
    expect(e.summen.fremdBel + e.summen.fremdBeb).toBe(0)
  })
})
