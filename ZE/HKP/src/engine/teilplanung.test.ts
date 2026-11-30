/**
 * Teilplanung (Entscheidung Michael 30.11.2026): Bestellt ist nur eine Brücke, andere Lücken desselben Kiefers bleiben
 * ohne Ersatz. Zeile R zeigt dann die ganze Regelversorgung des Kiefers, der Planer warnt.
 *
 * Quellen: KZBV-Kompendium Kapitel 3 – der Befund des gesamten Gebisses ist anzugeben, Angaben zur Therapieplanung
 * »lediglich für die Zähne, die mit dem betreffenden Therapieschritt versorgt werden sollen«, und im Feld »Befunde für
 * Festzuschüsse« »diejenigen Befund-Nrn., die für den geplanten Therapieschritt angesetzt werden können«.
 * Festzuschuss-Richtlinie A Nr. 2: Festzuschüsse werden gewährt, »wenn die auslösenden Befunde mit Zahnersatz, Zahnkronen
 * oder Suprakonstruktionen so versorgt sind, dass keine weitere Versorgungsnotwendigkeit besteht«.
 * Die DPF 3.2.3 gibt für eine Teilplanung nichts zurück (erfundene Lage GB07 in pruefsammlung/dpf-3.2.3-therapie.json).
 */
import { describe, expect, it } from 'vitest'
import type { HkpPlan, Preisliste } from '../types'
import { leererPlan, planNormalisieren } from '../store/plan'
import { STANDARD_LISTEN } from '../store/preislisten'
import { berechnen, type Listen } from './berechnung'
import { regelOptionen, regelversorgungErmitteln, therapieAnwenden } from './regeln'
import { regelUebernehmen, regelversorgungPlanen } from './aufwertung'
import { planMitRegelInTp } from './regelInTp'
import { auftragVerstehen, planAusAuftrag } from './auftrag'
import { ALLE_ZAEHNE, OBERKIEFER } from './zahnschema'

const liste = <T extends Preisliste['typ']>(typ: T, id: string) => STANDARD_LISTEN.find((l) => l.typ === typ && l.id === id) as Preisliste<T>
const LISTEN: Listen = {
  bema: liste('bema', 'bema-2026'), goz: liste('goz', 'goz-2012'), bel: liste('bel2', 'bel2-bayern-2026'),
  beb: liste('beb', 'beb-itz-2024'), fz: liste('festzuschuss', 'fz-2026'),
}
const planMit = (befund: Record<string, string>, unversorgt?: string[]): HkpPlan => {
  const p = leererPlan()
  for (const [z, b] of Object.entries(befund)) p.zaehne[z].B = b
  return unversorgt ? { ...p, unversorgt } : p
}
const rechne = (p: HkpPlan) => regelUebernehmen(p, therapieAnwenden(regelversorgungErmitteln(p.zaehne, regelOptionen(p)), p.zaehne, p))
const zeile = (o: Record<string, string>) => ALLE_ZAEHNE.filter((z) => o[z]).map((z) => `${z}:${o[z]}`).join(' ')
const zeilePlan = (p: HkpPlan, feld: 'R' | 'TP') => zeile(Object.fromEntries(Object.entries(p.zaehne).map(([z, v]) => [z, v[feld]])))
const fz = (p: { befunde: { nr: string; zahnGebiet: string; anzahl: number }[] }) => p.befunde.map((b) => `${b.nr} ${b.zahnGebiet}${b.anzahl > 1 ? ` ×${b.anzahl}` : ''}`).sort()
const leist = (p: { positionen: { ebene: string; nr: string; zahn: string; anzahl: number }[] }) => p.positionen.map((x) => `${x.ebene} ${x.nr} ${x.zahn} ×${x.anzahl}`).sort()
const alle = (b: Record<string, string>) => ({ ...Object.fromEntries(ALLE_ZAEHNE.map((z) => [z, ''])), ...b })

describe('Teilplanung: Zeile R zeigt die ganze Regelversorgung des Kiefers', () => {
  const ZWEI_LUECKEN = { 14: 'f', 25: 'f' }

  it('Regelengine: Festzuschuss und Leistungen nur für den geplanten Teil, zeileR für den ganzen Kiefer', () => {
    const z = planMit(ZWEI_LUECKEN).zaehne
    const ganz = regelversorgungErmitteln(z)
    const teil = regelversorgungErmitteln(z, { unversorgt: ['25'] })
    const wieBisher = regelversorgungErmitteln(z, { nichtErsetzen: ['25'] })
    expect(zeile(ganz.R)).toBe('15:KV 14:BV 13:KV 24:KV 25:BV 26:K')
    // gerechnet wird genau wie bisher ohne die Lücke 25
    expect(zeile(teil.R)).toBe('15:KV 14:BV 13:KV')
    expect(fz(teil)).toEqual(fz(wieBisher))
    expect(fz(teil)).toEqual(['2.1 15-13', '2.7 15,13,14 ×3'])
    expect(leist(teil)).toEqual(leist(wieBisher))
    expect(teil.positionen.some((p) => /2[456]/.test(p.zahn))).toBe(false)
    // Zeile R des HKP: die ganze Regelversorgung des Oberkiefers, je Zahn; der Unterkiefer ist nicht betroffen
    expect(zeile(teil.zeileR!)).toBe(zeile(ganz.R))
    expect(Object.keys(teil.zeileR!).sort()).toEqual([...OBERKIEFER].sort())
    expect(wieBisher.zeileR).toBeUndefined()
    expect(teil.hinweise.some((h) => h.startsWith('Oberkiefer: Teilplanung – 25 bleibt in diesem Plan ohne Ersatz. Zeile R zeigt die vollständige Regelversorgung des Kiefers'))).toBe(true)
  })

  it('ein Zahn, der gar nicht fehlt, macht keine Teilplanung', () => {
    const z = planMit(ZWEI_LUECKEN).zaehne
    const r = regelversorgungErmitteln(z, { unversorgt: ['16'] })
    expect(r.zeileR).toBeUndefined()
    expect(zeile(r.R)).toBe('15:KV 14:BV 13:KV 24:KV 25:BV 26:K')
    expect(berechnen(rechne(planMit(ZWEI_LUECKEN, ['16'])), LISTEN).hinweise.some((h) => h.text.startsWith('Teilplanung'))).toBe(false)
  })

  it('Plan: Rechengrundlage bleibt der geplante Teil, der Planer warnt, Zeile TP wird nur dort gefüllt', () => {
    const p = rechne(planMit(ZWEI_LUECKEN, ['25']))
    expect(zeilePlan(p, 'R')).toBe('15:KV 14:BV 13:KV')
    expect(zeile(p.zeileR!)).toBe('15:KV 14:BV 13:KV 24:KV 25:BV 26:K')
    const e = berechnen(p, LISTEN)
    expect(e.versorgungsart).toBe('regel')
    const warnung = e.hinweise.filter((h) => h.text.startsWith('Teilplanung'))
    expect(warnung).toHaveLength(1)
    expect(warnung[0].stufe).toBe('warnung')
    expect(warnung[0].text).toContain('Teilplanung Oberkiefer: 25 bleibt in diesem Plan ohne Ersatz. Zeile R zeigt die vollständige Regelversorgung des Kiefers')
    expect(warnung[0].text).toContain('Festzuschuss-Richtlinie A Nr. 2')
    // Beträge wie ein Plan, der nur die Lücke 14 hat
    const nur14 = berechnen(rechne(planMit({ 14: 'f' })), LISTEN)
    expect(e.summen).toEqual(nur14.summen)

    // Speichern und Übergeben: TP nur an den geplanten Zähnen, die Merker bleiben; Laden nimmt die Kopie wieder heraus
    const gefuellt = planMitRegelInTp(p)
    expect(zeilePlan(gefuellt, 'TP')).toBe('15:KV 14:BV 13:KV')
    const geladen = planNormalisieren(JSON.parse(JSON.stringify(gefuellt)))
    expect(zeilePlan(geladen, 'TP')).toBe('')
    expect(geladen.unversorgt).toEqual(['25'])
    expect(zeile(geladen.zeileR!)).toBe('15:KV 14:BV 13:KV 24:KV 25:BV 26:K')
    // neu gerechnet nach dem Laden: dasselbe
    expect(berechnen(rechne(geladen), LISTEN).summen).toEqual(e.summen)
    expect(zeile(rechne(geladen).zeileR!)).toBe(zeile(p.zeileR!))
  })

  it('»Regelversorgung planen« plant wieder den ganzen Befund', () => {
    const p = rechne(planMit(ZWEI_LUECKEN, ['25']))
    const ganz = regelversorgungPlanen(p).plan
    expect(ganz.unversorgt).toBeUndefined()
    expect(ganz.zeileR).toBeUndefined()
    expect(zeilePlan(ganz, 'R')).toBe('15:KV 14:BV 13:KV 24:KV 25:BV 26:K')
    expect(fz(ganz)).toEqual(['2.1 15-13', '2.1 24-26', '2.7 15,13,24,14,25 ×5'])
    expect(berechnen(ganz, LISTEN).hinweise.some((h) => h.text.startsWith('Teilplanung'))).toBe(false)
  })

  it('Auftrag »Brücke von 13 auf 15«, 25 fehlt ebenfalls: nur die bestellte Brücke gerechnet, Zeile R mit beiden Brücken, Warnung', () => {
    const r = planAusAuftrag(auftragVerstehen('Brücke von 13 auf 15'), alle(ZWEI_LUECKEN))
    expect(r.status).toBe('ok')
    if (r.status !== 'ok') return
    expect(r.plan.unversorgt).toEqual(['25'])
    expect(zeilePlan(r.plan, 'R')).toBe('15:KV 14:BV 13:KV')
    expect(zeile(r.plan.zeileR!)).toBe('15:KV 14:BV 13:KV 24:KV 25:BV 26:K')
    expect(fz(r.plan)).toEqual(['2.1 15-13', '2.7 15,13,14 ×3'])
    expect(r.plan.positionen.some((p) => /2[456]/.test(p.zahn))).toBe(false)
    expect(r.hinweise.join(' ')).toContain('25 fehlt ebenfalls')
    expect(r.hinweise.some((h) => h.startsWith('Oberkiefer: Teilplanung – 25 bleibt'))).toBe(true)
    expect(berechnen(r.plan, LISTEN).hinweise.some((h) => h.stufe === 'warnung' && h.text.startsWith('Teilplanung Oberkiefer: 25 bleibt'))).toBe(true)
    expect(zeilePlan(planMitRegelInTp(r.plan), 'TP')).toBe('15:KV 14:BV 13:KV')
  })

  // Fall 9 der Prüfung: Regelversorgung des Kiefers ist eine Prothese (Befund 3.1), bestellt ist nur die Brücke 13–15
  it('Auftrag »Brücke von 13 auf 15« bei Befund 3.1: Zeile R zeigt die ganze Prothese, die Brücke steht andersartig in TP', () => {
    const befund = alle({ 14: 'f', 16: 'f', 17: 'f', 26: 'f', 27: 'f' })
    const r = planAusAuftrag(auftragVerstehen('Brücke von 13 auf 15'), befund)
    expect(r.status).toBe('ok')
    if (r.status !== 'ok') return
    expect([...r.plan.unversorgt!].sort()).toEqual(['16', '17', '26', '27'])
    expect(zeilePlan(r.plan, 'TP')).toBe('15:KV 14:BV 13:KV')
    // die ganze Regelversorgung des Oberkiefers: alle fünf fehlenden Zähne ersetzt
    const ganz = regelversorgungErmitteln(planMit(befund).zaehne)
    expect(zeile(r.plan.zeileR!)).toBe(zeile(ganz.R))
    expect(['17', '16', '14', '26', '27'].map((z) => r.plan.zeileR![z])).toEqual(['E', 'E', 'E', 'E', 'E'])
    expect(['17', '16', '26', '27'].map((z) => r.plan.zaehne[z].R)).toEqual(['', '', '', ''])
    expect(fz(r.plan)).toEqual(['3.1 OK'])
    const e = berechnen(r.plan, LISTEN)
    expect(e.versorgungsart).toBe('andersartig')
    expect(e.hinweise.some((h) => h.stufe === 'warnung' && h.text.startsWith('Teilplanung Oberkiefer: 17, 16, 26, 27 bleiben'))).toBe(true)
    // eigene Planung in TP: nichts wird nachgetragen
    expect(zeilePlan(planMitRegelInTp(r.plan), 'TP')).toBe('15:KV 14:BV 13:KV')
  })

  it('andere Aufträge bleiben, wie sie waren: Krone bestellt, Lücke daneben – keine Teilplanung', () => {
    const r = planAusAuftrag(auftragVerstehen('Krone auf 16'), alle({ 16: 'ww', 25: 'f' }))
    expect(r.status).toBe('ok')
    if (r.status !== 'ok') return
    expect(r.plan.unversorgt).toBeUndefined()
    expect(r.plan.zeileR).toBeUndefined()
    expect(zeilePlan(r.plan, 'R')).toBe('16:K')
  })
})
