/**
 * Adhäsivbrücke: Regelversorgung, gleichartig, andersartig – und wo keine Regelversorgung gesetzt wird.
 *
 * Soll ist die Planungshilfe der KZBV (DPF 3.2.3): »im Zweifel die Lösung der Planungshilfe für den exakt nachgestellten Fall«
 * (Vorgabe Michael 29.11.2026, Entscheidung zur Adhäsivbrücke 30.11.2026). Alle Lagen sind erfunden und in
 * pruefsammlung/dpf-3.2.3-therapie.json festgehalten (GA08, GA09, GA14–GA23, GA25, GC01–GC43); der Vergleich Lage für Lage
 * steht in regelversorgung-dpf-therapie.test.ts. Hier stehen die Regeln, die daraus folgen, und die Wege, auf denen die
 * Planung in den Plan kommt (Zeile TP, gesprochener Auftrag, Laden und Speichern).
 *
 * Abweichung vom KZBV-Kompendium (5.5, S. 5-04; Protokollnotiz zu BEMA 93): Dort gilt die Adhäsivbrücke mit Metallgerüst für
 * zwei nebeneinander fehlende Schneidezähne ab dem 21. Lebensjahr als gleichartig; die DPF rechnet sie als Regelversorgung
 * (Lagen GA17, GC04, GC07). Die Engine folgt der DPF und sagt das im Hinweis.
 */
import { describe, expect, it } from 'vitest'
import type { HkpPlan, Preisliste } from '../types'
import { leererPlan } from '../store/plan'
import { STANDARD_LISTEN } from '../store/preislisten'
import { berechnen, type Listen } from './berechnung'
import { regelOptionen, regelversorgungErmitteln, therapieAnwenden } from './regeln'
import { regelUebernehmen, regelversorgungPlanen } from './aufwertung'
import { ausfuehrungAnwenden } from './ausfuehrung'
import { ohneRegelInTp, planMitRegelInTp } from './regelInTp'
import { auftragVerstehen, planAusAuftrag, type PlanErgebnis, type Rueckfrage } from './auftrag'
import { adhaesivPlanung } from './adhaesiv'
import { OBERKIEFER } from './zahnschema'

const liste = <T extends Preisliste['typ']>(typ: T, id: string) => STANDARD_LISTEN.find((l) => l.typ === typ && l.id === id) as Preisliste<T>
const LISTEN: Listen = {
  bema: liste('bema', 'bema-2026'), goz: liste('goz', 'goz-2012'), bel: liste('bel2', 'bel2-bayern-2026'),
  beb: liste('beb', 'beb-itz-2024'), fz: liste('festzuschuss', 'fz-2026'),
}

const zaehlen = (plan: HkpPlan, ebene: string) => {
  const o: Record<string, number> = {}
  for (const p of plan.positionen) if (p.ebene === ebene && p.nr !== '7b') o[p.nr] = (o[p.nr] ?? 0) + p.anzahl
  return o
}
const zeile = (plan: HkpPlan, welche: 'R' | 'TP') => Object.fromEntries(Object.entries(plan.zaehne).filter(([, v]) => v[welche].trim()).map(([z, v]) => [z, v[welche]]))
const festzuschuss = (plan: HkpPlan) => {
  const o: Record<string, number> = {}
  for (const b of plan.befunde) o[b.nr] = (o[b.nr] ?? 0) + b.anzahl
  return o
}

function planVon(befund: Record<string, string>, tp: Record<string, string> = {}) {
  const plan = leererPlan()
  for (const [z, b] of Object.entries(befund)) plan.zaehne[z].B = b
  for (const [z, t] of Object.entries(tp)) plan.zaehne[z].TP = t
  return plan
}
function rechnen(plan: HkpPlan) {
  const roh = regelversorgungErmitteln(plan.zaehne, regelOptionen(plan))
  const regel = therapieAnwenden(roh, plan.zaehne, plan)
  const fertig = regelUebernehmen(plan, regel)
  return { plan: fertig, fehler: roh.fehler ?? [], hinweise: regel.hinweise, art: berechnen(fertig, LISTEN).versorgungsart }
}
const f = (...z: number[]) => Object.fromEntries(z.map((x) => [String(x), 'f']))

describe('Adhäsivbrücke mit Metallgerüst an Schneidezähnen ist Regelversorgung (laut DPF 3.2.3)', () => {
  it('zwei Flügel: Zeile R A ABV A, BEMA 93b, Festzuschuss 2.1 und 2.7 nur für das Glied (GA08)', () => {
    const r = rechnen(planVon(f(21), { 11: 'A', 21: 'ABV', 22: 'A' }))
    expect(r.fehler).toEqual([])
    expect(r.art).toBe('regel')
    expect(zeile(r.plan, 'R')).toEqual({ 11: 'A', 21: 'ABV', 22: 'A' })
    expect(zaehlen(r.plan, 'BEMA')).toEqual({ '93b': 1 })
    expect(zaehlen(r.plan, 'GOZ')).toEqual({})
    expect(festzuschuss(r.plan)).toEqual({ '2.1': 1, '2.7': 1 })
    // Labor: Flügel und Konditionierung je Flügel, Brückenglied mit Verblendung (Kompendium zu BEMA 93a/93b: BEL 1023, 1100, 1550)
    expect(zaehlen(r.plan, 'BEL')).toMatchObject({ '1023': 2, '1550': 2, '1100': 1, '1620': 1 })
    expect(r.hinweise.join(' ')).toContain('ZE-Richtlinie Nr. 22')
  })

  it('ein Flügel am einzelnen Schneidezahn: BEMA 93a (GA09, GC02)', () => {
    const r = rechnen(planVon(f(21), { 11: 'A', 21: 'ABV' }))
    expect(r.fehler).toEqual([])
    expect(r.art).toBe('regel')
    expect(zeile(r.plan, 'R')).toEqual({ 11: 'A', 21: 'ABV' })
    expect(zaehlen(r.plan, 'BEMA')).toEqual({ '93a': 1 })
    expect(festzuschuss(r.plan)).toEqual({ '2.1': 1, '2.7': 1 })
  })

  it('zwei nebeneinander fehlende Schneidezähne: Befund 2.2, 2.7 je Glied, Hinweis auf das Kompendium (GC04)', () => {
    const r = rechnen(planVon(f(12, 11), { 13: 'A', 12: 'ABV', 11: 'ABV', 21: 'A' }))
    expect(r.art).toBe('regel')
    expect(zaehlen(r.plan, 'BEMA')).toEqual({ '93b': 1 })
    expect(festzuschuss(r.plan)).toEqual({ '2.2': 1, '2.7': 2 })
    expect(r.hinweise.join(' ')).toContain('Kompendium')
  })

  it('ohne den Eintrag in Zeile TP bleibt die Regelversorgung die übliche Brücke', () => {
    const r = rechnen(planVon(f(21)))
    expect(zeile(r.plan, 'R')).toEqual({ 11: 'KV', 21: 'BV', 22: 'KV' })
    expect(zaehlen(r.plan, 'BEMA')).toEqual({ '19': 3, '91b': 2, '92': 1 })
  })

  it('neben der Modellgussprothese im Oberkiefer mit Freiend beidseits (GC24) und neben Teleskopen (GC37)', () => {
    const frei = rechnen(planVon({ ...f(16, 17, 18, 26, 27, 28), 21: 'f' }, { 11: 'A', 21: 'ABV', 22: 'A' }))
    expect(frei.art).toBe('regel')
    expect(zaehlen(frei.plan, 'BEMA')).toEqual({ '93b': 1, '96b': 1, '98a': 1, '98g': 1, '98h/2': 1 })
    expect(festzuschuss(frei.plan)).toEqual({ '3.1': 1, '2.1': 1, '2.7': 1 })
    const tele = rechnen(planVon({ ...f(14, 15, 16, 17, 18, 24, 25, 26, 27, 28), 21: 'f' }, { 11: 'A', 21: 'ABV', 22: 'A' }))
    expect(tele.art).toBe('regel')
    expect(zaehlen(tele.plan, 'BEMA')).toEqual({ '19': 2, '91d': 2, '93b': 1, '96c': 1, '98a': 1, '98g': 1 })
    expect(festzuschuss(tele.plan)).toEqual({ '3.1': 1, '2.1': 1, '2.7': 1, '3.2': 2, '4.7': 2 })
  })
})

describe('Adhäsivbrücke mit Keramikgerüst ist gleichartig, statt der Prothese andersartig (laut DPF 3.2.3)', () => {
  it('Keramikgerüst: Zeile R bleibt A ABV A, GOZ 5150 je Brücke statt BEMA 93b (GA16, GC35)', () => {
    const r = rechnen(planVon(f(12, 22), { 13: 'A', 12: 'ABM', 11: 'A', 21: 'A', 22: 'ABM', 23: 'A' }))
    expect(r.fehler).toEqual([])
    expect(r.art).toBe('gleichartig')
    expect(zeile(r.plan, 'R')).toEqual({ 13: 'A', 12: 'ABV', 11: 'A', 21: 'A', 22: 'ABV', 23: 'A' })
    expect(zaehlen(r.plan, 'BEMA')).toEqual({})
    expect(zaehlen(r.plan, 'GOZ')).toEqual({ '5150': 2 })
    expect(festzuschuss(r.plan)).toEqual({ '2.1': 2, '2.7': 2 })
    expect(zaehlen(r.plan, 'BEL')['1023']).toBeUndefined()
  })

  it('Lücke, die die Regelversorgung mit der Prothese schließt: andersartig, GOZ 5150, Festzuschuss 3.1 bleibt (GC33, GC38)', () => {
    // Die Prothese steht wie in der DPF mit in Zeile TP (H, E): Neben einer eigenen Planung heißt ein leeres TP »nicht versorgt«.
    const prothese = { 35: 'H', 45: 'H', 36: 'E', 37: 'E', 38: 'E', 46: 'E', 47: 'E', 48: 'E' }
    const r = rechnen(planVon({ ...f(36, 37, 38, 46, 47, 48), 41: 'f' }, { 42: 'A', 41: 'ABV', 31: 'A', ...prothese }))
    expect(r.fehler).toEqual([])
    expect(r.art).toBe('andersartig')
    expect(zeile(r.plan, 'R')).toEqual({ 35: 'H', 36: 'E', 37: 'E', 38: 'E', 41: 'E', 45: 'H', 46: 'E', 47: 'E', 48: 'E' })
    expect(zaehlen(r.plan, 'BEMA')).toEqual({ '96b': 1, '98a': 1, '98g': 1, '98h/2': 1 })
    expect(zaehlen(r.plan, 'GOZ')).toEqual({ '5150': 1 })
    expect(festzuschuss(r.plan)).toEqual({ '3.1': 1 })
  })
})

describe('Adhäsivbrücke, die die Planungshilfe nicht annimmt: keine Regelversorgung, sondern Meldung', () => {
  const ABGELEHNT: [string, Record<string, string>, Record<string, string>, string][] = [
    ['Seitenzahn (GA15)', f(15), { 14: 'A', 15: 'ABV', 16: 'A' }, 'Eck- oder Seitenzahn'],
    ['fehlender Eckzahn (GA21)', f(13), { 14: 'A', 13: 'ABV', 12: 'A' }, 'Eck- oder Seitenzahn'],
    ['drei Schneidezähne (GC06)', f(12, 11, 21), { 13: 'A', 12: 'ABV', 11: 'ABV', 21: 'ABV', 22: 'A' }, 'mehr als zwei'],
    ['unverblendetes Glied (GA14)', f(21), { 11: 'A', 21: 'AB', 22: 'A' }, 'ohne Verblendung'],
    ['Flügelzahn mit ww (GA22)', { 21: 'f', 22: 'ww' }, { 11: 'A', 21: 'ABV', 22: 'A' }, 'Flügelzahn 22'],
    ['Flügelzahn mit kw (GC09)', { 21: 'f', 11: 'kw' }, { 11: 'A', 21: 'ABV', 22: 'A' }, 'Flügelzahn 11'],
    ['einflügelig über zwei Glieder (GC05)', f(12, 11), { 13: 'A', 12: 'ABV', 11: 'ABV' }, 'an beiden Nachbarzähnen'],
    ['einflügelig neben einem Zahn mit Befund', { 21: 'f', 22: 'ww' }, { 11: 'A', 21: 'ABV' }, 'ohne Flügel'],
    ['Erneuerung einer alten Adhäsivbrücke (GC29)', { 11: 'aw', 21: 'abw', 22: 'aw' }, { 11: 'A', 21: 'ABV', 22: 'A' }, 'Erneuerung'],
    ['Lücke größer als die Brücke', f(21, 22), { 11: 'A', 21: 'ABV' }, 'reicht über die Brückenglieder hinaus'],
    ['Flügel ohne Brückenglied', f(21), { 11: 'A' }, 'kein Brückenglied'],
    ['Glied am stehenden Zahn', {}, { 11: 'A', 21: 'ABV', 22: 'A' }, 'keine Lücke'],
  ]
  for (const [titel, befund, tp, grund] of ABGELEHNT) {
    it(titel, () => {
      const r = rechnen(planVon(befund, tp))
      expect(r.fehler.join(' ')).toContain(grund)
      expect(zeile(r.plan, 'R')).toEqual({})
      expect(r.plan.befunde).toEqual([])
      expect(zaehlen(r.plan, 'BEMA')).toEqual({})
      expect(r.hinweise.join(' ')).toContain('Zeile R und Festzuschuss bleiben leer')
      expect(r.hinweise.join(' ')).toContain('Bitte Zeile TP ändern')
    })
  }

  it('nicht nachgestellte Lage (Adhäsivbrücke statt Prothesenzahn im Kiefer mit Teleskopen): Meldung statt Rechnung', () => {
    const r = rechnen(planVon({ ...f(14, 15, 16, 17, 24, 25), 21: 'f' }, { 11: 'A', 21: 'ABV', 22: 'A' }))
    expect(r.fehler.join(' ')).toContain('nicht belegt')
    expect(zeile(r.plan, 'R')).toEqual({})
    expect(r.plan.befunde).toEqual([])
  })

  it('die Prüfung selbst: angenommen wird nur, was nachgestellt ist', () => {
    const pruefen = (befund: Record<string, string>, tp: Record<string, string>) => adhaesivPlanung(OBERKIEFER, (z) => befund[z] ?? '', (z) => tp[z] ?? '')
    expect(pruefen(f(21), { 11: 'A', 21: 'ABV', 22: 'A' })).toEqual({ bruecken: [{ glieder: ['21'], fluegel: ['11', '22'], keramik: false }], fehler: [] })
    // Flügel am Eckzahn und an der intakten Krone (GC01, GC10); nicht erhaltungswürdiger Zahn als Lücke (GC17)
    expect(pruefen({ 12: 'x', 11: 'k' }, { 13: 'A', 12: 'ABM', 11: 'A' })).toEqual({ bruecken: [{ glieder: ['12'], fluegel: ['13', '11'], keramik: true }], fehler: [] })
    // gemeinsamer Flügelzahn zweier Brücken (GC19)
    expect(pruefen(f(12, 21), { 13: 'A', 12: 'ABV', 11: 'A', 21: 'ABV', 22: 'A' }).bruecken).toHaveLength(2)
    expect(pruefen({}, {})).toEqual({ bruecken: [], fehler: [] })
  })
})

describe('Die Planung bleibt erhalten: Speichern, Laden, Verblendung, »Regelversorgung planen«', () => {
  it('Laden nimmt die Kopie der Regelversorgung aus Zeile TP, die Adhäsivbrücke aber nicht', () => {
    const fertig = rechnen(planVon({ ...f(21), 16: 'ww' }, { 11: 'A', 21: 'ABV', 22: 'A' })).plan
    const gespeichert = planMitRegelInTp(fertig)
    expect(zeile(gespeichert, 'TP')).toEqual({ 11: 'A', 16: 'K', 21: 'ABV', 22: 'A' })
    const geladen = { ...gespeichert, zaehne: ohneRegelInTp(gespeichert.zaehne) }
    expect(zeile(geladen, 'TP')).toEqual({ 11: 'A', 21: 'ABV', 22: 'A' })
    const neu = rechnen(geladen)
    expect(neu.art).toBe('regel')
    expect(zaehlen(neu.plan, 'BEMA')).toEqual({ '19': 1, '20a': 1, '93b': 1 })
    // auch mit gefüllter Zeile TP gerechnet (so kommt der Plan über die Schnittstelle)
    expect(zaehlen(rechnen(gespeichert).plan, 'BEMA')).toEqual({ '19': 1, '20a': 1, '93b': 1 })
  })

  it('ebenso die geplante Wurzelstiftkappe (TP: R), die die Regelversorgung mitbestimmt (GF07)', () => {
    const fertig = rechnen(planVon({ ...f(31, 32, 34, 35, 36, 37, 38, 41, 42, 44, 45, 46, 47, 48), 33: 'ww', 43: 'ww' }, { 33: 'R', 43: 'R' })).plan
    expect(zeile(fertig, 'R')).toMatchObject({ 33: 'R', 43: 'R' })
    const geladen = ohneRegelInTp(planMitRegelInTp(fertig).zaehne)
    expect(geladen['33'].TP).toBe('R')
    expect(geladen['43'].TP).toBe('R')
    expect(geladen['36'].TP).toBe('')
  })

  it('eine gesprochene Verblendart ändert Flügel und Glied nicht', () => {
    const fertig = rechnen(planVon(f(21), { 11: 'A', 21: 'ABV', 22: 'A' })).plan
    for (const verblendung of ['voll', 'teil', 'vestibulaer', 'keine'] as const) {
      const r = ausfuehrungAnwenden(fertig, { verblendung })
      expect(zeile(r.plan, 'TP'), verblendung).toEqual({ 11: 'A', 21: 'ABV', 22: 'A' })
      expect(zeile(r.plan, 'R'), verblendung).toEqual({ 11: 'A', 21: 'ABV', 22: 'A' })
    }
  })

  it('»Regelversorgung planen« leert Zeile TP und setzt die übliche Brücke', () => {
    const fertig = rechnen(planVon(f(21), { 11: 'A', 21: 'ABV', 22: 'A' })).plan
    const r = regelversorgungPlanen(fertig)
    expect(zeile(r.plan, 'TP')).toEqual({})
    expect(zeile(r.plan, 'R')).toEqual({ 11: 'KV', 21: 'BV', 22: 'KV' })
    // auch aus einer Planung heraus, die die Planungshilfe nicht annimmt
    const abgelehnt = regelversorgungPlanen(rechnen(planVon(f(15), { 14: 'A', 15: 'ABV', 16: 'A' })).plan)
    expect(zeile(abgelehnt.plan, 'R')).toEqual({ 14: 'KV', 15: 'BV', 16: 'K' })
  })
})

describe('Gesprochener Auftrag: Adhäsivbrücke wird nicht still zur üblichen Brücke', () => {
  const bestellen = (satz: string, befund: Record<string, string>) => planAusAuftrag(auftragVerstehen(satz), befund)
  const plan = (r: PlanErgebnis | Rueckfrage) => {
    if ('status' in r && r.status === 'rueckfrage') throw new Error(`Rückfrage: ${r.frage}`)
    return (r as PlanErgebnis).plan
  }
  const frage = (r: PlanErgebnis | Rueckfrage) => {
    if (!('status' in r) || r.status !== 'rueckfrage') throw new Error('Plan statt Rückfrage')
    return r
  }

  it('»Adhäsivbrücke von 11 auf 22«: Flügel, Glied, BEMA 93b – keine Ankerkronen', () => {
    for (const satz of ['Adhäsivbrücke von 11 auf 22.', 'Klebebrücke von 11 auf 22.', 'Marylandbrücke von 11 auf 22.']) {
      const p = plan(bestellen(satz, f(21)))
      expect(zeile(p, 'TP'), satz).toEqual({ 11: 'A', 21: 'ABV', 22: 'A' })
      expect(zeile(p, 'R'), satz).toEqual({ 11: 'A', 21: 'ABV', 22: 'A' })
      expect(zaehlen(p, 'BEMA'), satz).toEqual({ '93b': 1 })
    }
  })

  it('aus Zirkon oder vollverblendet: Keramikgerüst, gleichartig mit GOZ 5150', () => {
    for (const satz of ['Adhäsivbrücke von 11 auf 22 aus Zirkon.', 'Adhäsivbrücke von 11 auf 22 vollverblendet.']) {
      const p = plan(bestellen(satz, f(21)))
      expect(zeile(p, 'TP'), satz).toEqual({ 11: 'A', 21: 'ABM', 22: 'A' })
      expect(zeile(p, 'R'), satz).toEqual({ 11: 'A', 21: 'ABV', 22: 'A' })
      expect(zaehlen(p, 'GOZ'), satz).toEqual({ '5150': 1 })
      expect(zaehlen(p, 'BEMA'), satz).toEqual({})
    }
  })

  it('einflügelig: »Einflügelige Adhäsivbrücke an 11 für 21«', () => {
    for (const satz of ['Einflügelige Adhäsivbrücke an 11 für 21.', 'Adhäsivbrücke, Flügel an 11, Brückenglied 21.']) {
      const p = plan(bestellen(satz, f(21)))
      expect(zeile(p, 'R'), satz).toEqual({ 11: 'A', 21: 'ABV' })
      expect(zaehlen(p, 'BEMA'), satz).toEqual({ '93a': 1 })
    }
  })

  it('Seitenzahn, Eckzahn, Flügelzahn mit Befund: Rückfrage mit dem Grund', () => {
    const seite = frage(bestellen('Adhäsivbrücke von 14 auf 16.', f(15)))
    expect(seite.grund).toBe('adhaesiv')
    expect(seite.zaehne).toEqual(['15'])
    expect(seite.frage).toContain('Eck- oder Seitenzahn')
    expect(seite.frage).toContain('Brücke von 14 auf 16')
    expect(frage(bestellen('Adhäsivbrücke von 14 auf 12.', f(13))).frage).toContain('Eck- oder Seitenzahn')
    expect(frage(bestellen('Adhäsivbrücke von 11 auf 22.', { 21: 'f', 22: 'ww' })).frage).toContain('Flügelzahn 22')
    expect(frage(bestellen('Adhäsivbrücke von 13 auf 22.', f(12, 11, 21))).frage).toContain('mehr als zwei')
  })

  it('nicht nachgestellte Lage: Rückfrage statt eines Plans ohne Zeile R', () => {
    const r = frage(bestellen('Adhäsivbrücke von 11 auf 22.', { ...f(14, 15, 16, 17, 24, 25), 21: 'f' }))
    expect(r.grund).toBe('adhaesiv')
    expect(r.frage).toContain('nicht belegt')
  })

  it('ohne Zähne: Frage nach Flügeln und Glied', () => {
    expect(frage(bestellen('Eine Adhäsivbrücke im Oberkiefer.', f(21))).grund).toBe('pfeiler')
  })

  it('die übliche Brücke bleibt, wie sie war', () => {
    const p = plan(bestellen('Brücke von 11 auf 22.', f(21)))
    expect(zeile(p, 'R')).toEqual({ 11: 'KV', 21: 'BV', 22: 'KV' })
    expect(zaehlen(p, 'BEMA')).toEqual({ '19': 3, '91b': 2, '92': 1 })
  })
})
