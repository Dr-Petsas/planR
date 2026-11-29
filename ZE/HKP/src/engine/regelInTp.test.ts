/**
 * Zeile TP bei reiner Regelversorgung (Auftrag der Praxis vom 29.11.2026): Plant jemand nur die Regelversorgung,
 * wird Zeile TP spätestens beim Speichern mit Zeile R gefüllt – wie in der Planungshilfe der KZBV (DPF 3.2.3), die
 * bei Regelversorgung Zeile TP gleich Zeile R einträgt. Steht in Zeile TP schon etwas, bleibt der Plan unberührt.
 *
 * Geprüft wird vor allem, dass das Füllen nichts an der Rechnung ändert: Art der Versorgung, Festzuschuss-Befunde,
 * Positionen und Beträge sind mit und ohne gefüllte Zeile gleich, für jede Befundlage der DPF-Sammlung.
 */
import { describe, expect, it } from 'vitest'
import type { HkpPlan, KlinischeAngaben, Preisliste } from '../types'
import { leererPlan, planNormalisieren } from '../store/plan'
import { STANDARD_LISTEN } from '../store/preislisten'
import { berechnen, type Ergebnis, type Listen } from './berechnung'
import { regelUebernehmen, regelversorgungPlanen } from './aufwertung'
import { regelOptionen, regelversorgungErmitteln, therapieAnwenden } from './regeln'
import { auftragVerstehen, planAusAuftrag } from './auftrag'
import { fuellstandWie, hatEigeneTp, ohneRegelInTp, planMitRegelInTp, regelInTp, regelStehtInTp } from './regelInTp'
import { ausfuehrungAendern, hkpEntwurf, positionAendern } from '../clara'
import { neuRechnen, zahnSetzen } from '../kiPlan'
import sammlung from './pruefsammlung/dpf-3.2.3.json'

const liste = <T extends Preisliste['typ']>(typ: T, id: string) => STANDARD_LISTEN.find((l) => l.typ === typ && l.id === id) as Preisliste<T>
const LISTEN: Listen = {
  bema: liste('bema', 'bema-2026'), goz: liste('goz', 'goz-2012'), bel: liste('bel2', 'bel2-bayern-2026'),
  beb: liste('beb', 'beb-itz-2024'), fz: liste('festzuschuss', 'fz-2026'),
}

interface Fall { id: string; titel: string; befund: Record<string, string>; kaestchen?: string[]; supraRegel?: string[]; dpf: { fehlermeldung?: string } }
const FAELLE = sammlung.faelle as unknown as Fall[]
const KAESTCHEN: Record<string, Partial<KlinischeAngaben>> = {
  'Oberkiefer atrophiert': { atrophieOK: true },
  'Unterkiefer atrophiert': { atrophieUK: true },
}

function planAus(befund: Record<string, string>, klinisch: Partial<KlinischeAngaben> = {}): HkpPlan {
  const p = leererPlan()
  for (const [z, b] of Object.entries(befund)) p.zaehne[z].B = b
  p.klinisch = { ...p.klinisch, ...klinisch }
  return regelversorgungPlanen(p).plan
}

const planDes = (f: Fall) => planAus(f.befund, { ...Object.assign({}, ...(f.kaestchen ?? []).map((k) => KAESTCHEN[k] ?? {})), ...(f.supraRegel ? { supraRegel: f.supraRegel } : {}) })

/** Alles, was auf dem HKP gerechnet steht – ohne die laufenden Kennungen der Zeilen */
const bild = (e: Ergebnis) => ({
  art: e.versorgungsart,
  befunde: e.befunde.map((b) => [b.nr, b.zahnGebiet, b.anzahl, b.betrag]),
  positionen: e.positionen.map((p) => [p.ebene, p.nr, p.zahn, p.anzahl, p.betrag]),
  summen: e.summen,
  fehler: e.hinweise.filter((h) => h.stufe === 'fehler').map((h) => h.text),
})

const tpZeile = (p: Pick<HkpPlan, 'zaehne'>) => Object.fromEntries(Object.entries(p.zaehne).filter(([, v]) => v.TP).map(([z, v]) => [z, v.TP]))
const rZeile = (p: Pick<HkpPlan, 'zaehne'>) => Object.fromEntries(Object.entries(p.zaehne).filter(([, v]) => v.R).map(([z, v]) => [z, v.R]))

describe('Zeile TP bei reiner Regelversorgung', () => {
  it('füllt TP mit Zeile R, wenn in TP nichts steht', () => {
    const plan = planAus({ 16: 'ww', 25: 'f' })
    expect(tpZeile(plan)).toEqual({})
    const voll = planMitRegelInTp(plan)
    expect(rZeile(voll)).toEqual({ 16: 'K', 24: 'KV', 25: 'BV', 26: 'K' })
    expect(tpZeile(voll)).toEqual(rZeile(voll))
    expect(voll.zaehne['11']).toEqual(plan.zaehne['11'])
    // der Plan im Planer bleibt, wie er ist
    expect(tpZeile(plan)).toEqual({})
  })

  it('lässt einen Plan mit eigener Therapieplanung unberührt', () => {
    const plan = planAus({ 16: 'ww', 25: 'f' })
    plan.zaehne['16'].TP = 'KM'
    expect(hatEigeneTp(plan.zaehne)).toBe(true)
    expect(planMitRegelInTp(plan)).toBe(plan)
    expect(tpZeile(planMitRegelInTp(plan))).toEqual({ 16: 'KM' })
  })

  it('ohne Regelversorgung (kein Befund) bleibt TP leer', () => {
    const plan = leererPlan()
    expect(planMitRegelInTp(plan)).toBe(plan)
  })

  it('zweimal füllen ändert nichts mehr; Laden nimmt die Kopie wieder heraus', () => {
    const plan = planAus({ 36: 'f', 46: 'ww' })
    const voll = planMitRegelInTp(plan)
    expect(planMitRegelInTp(voll)).toBe(voll)
    expect(regelStehtInTp(voll.zaehne)).toBe(true)
    expect(ohneRegelInTp(voll.zaehne)).toEqual(plan.zaehne)
    const geladen = planNormalisieren(JSON.parse(JSON.stringify(voll)))
    expect(geladen.zaehne).toEqual(plan.zaehne)
  })

  it('eine eigene Planung, die an einzelnen Zähnen der Regelversorgung gleicht, bleibt beim Laden stehen', () => {
    // 15 fehlt: Brücke 14–16 in Keramik, die Krone 26 als Regelversorgung ausdrücklich eingetragen
    const zaehne = { 14: { R: 'KV', TP: 'KM' }, 15: { R: 'BV', TP: 'BM' }, 16: { R: 'K', TP: 'KM' }, 26: { R: 'K', TP: 'K' } }
    expect(ohneRegelInTp(zaehne)).toBe(zaehne)
    expect(regelInTp(zaehne)).toBe(zaehne)
  })

  it('Suprakonstruktion (Befundklasse 7): das Kürzel der Rechengrundlage steht in TP, wie auf dem HKP', () => {
    const plan = planAus({ 36: 'skw' })
    expect(rZeile(plan)).toEqual({ 36: 'SK' })
    expect(tpZeile(planMitRegelInTp(plan))).toEqual({ 36: 'SK' })
    expect(bild(berechnen(planMitRegelInTp(plan), LISTEN))).toEqual(bild(berechnen(plan, LISTEN)))
  })

  describe('das Füllen ändert die Rechnung nicht (alle Befundlagen der DPF-Sammlung)', () => {
    it.each(FAELLE.filter((f) => !f.dpf.fehlermeldung).map((f) => [f.id, f.titel, f] as const))('%s %s', (_id, _titel, f) => {
      const plan = planDes(f)
      const voll = planMitRegelInTp(plan)
      if (Object.keys(rZeile(plan)).length) expect(tpZeile(voll)).toEqual(rZeile(plan))
      // 1. Rechnung auf dem gefüllten Plan, so wie er gespeichert ist (z. B. wenn der MAS die Summen selbst rechnet)
      expect(bild(berechnen(voll, LISTEN))).toEqual(bild(berechnen(plan, LISTEN)))
      // 2. gespeichert, geladen, im Planer neu berechnet (»Berechnen«) – verglichen mit »Berechnen« auf dem ungefüllten Plan
      const soll = bild(berechnen(neuRechnen(plan).plan, LISTEN))
      const geladen = planNormalisieren(JSON.parse(JSON.stringify(voll)))
      expect(geladen.zaehne).toEqual(plan.zaehne)
      expect(bild(berechnen(neuRechnen(geladen).plan, LISTEN))).toEqual(soll)
      // 3. neu berechnet, ohne die Kopie vorher zu entfernen (fremder Aufrufer, der den gespeicherten Plan direkt nimmt)
      expect(bild(berechnen(neuRechnen(voll).plan, LISTEN))).toEqual(soll)
      const regel = therapieAnwenden(regelversorgungErmitteln(voll.zaehne, regelOptionen(voll)), voll.zaehne, voll)
      const neu = regelUebernehmen(voll, regel)
      expect(rZeile(neu)).toEqual(rZeile(plan))
      expect(bild(berechnen(neu, LISTEN))).toEqual(soll)
    })
  })
})

describe('Zeile TP auf den Wegen, auf denen ein Kassen-HKP entsteht', () => {
  it('Entwurf aus dem gesprochenen Auftrag: TP ist gefüllt, die Rechnung dieselbe', () => {
    const r = hkpEntwurf('Krone auf 16', { 16: 'ww' })
    expect(r.status).toBe('ok')
    if (r.status !== 'ok') return
    expect(r.plan.zaehne['16']).toMatchObject({ B: 'ww', R: 'K', TP: 'K' })
    expect(r.ergebnis.versorgungsart).toBe('regel')
    expect(bild(berechnen(r.plan, LISTEN))).toEqual(bild(r.ergebnis))
  })

  it('Entwurf mit eigener Planung (Zirkon): TP bleibt, wie bestellt', () => {
    const r = hkpEntwurf('Zirkonkrone auf 16', { 16: 'ww', 26: 'ww' })
    expect(r.status).toBe('ok')
    if (r.status !== 'ok') return
    expect(r.plan.zaehne['16']).toMatchObject({ R: 'K', TP: 'KM' })
    // 26 hat eine Regelversorgung, ist aber nicht bestellt: der Plan hat eine eigene Planung, hier wird nichts nachgetragen
    expect(r.plan.zaehne['26']).toMatchObject({ R: 'K', TP: '' })
  })

  it('Position ändern und Ausführung ändern: ein gefüllter Plan kommt gefüllt zurück, ein ungefüllter ungefüllt', () => {
    const r = hkpEntwurf('Krone auf 16', { 16: 'ww' })
    if (r.status !== 'ok') throw new Error('kein Entwurf')
    const leer = planNormalisieren(r.plan)
    expect(leer.zaehne['16'].TP).toBe('')
    const goz = { aktion: 'hinzufuegen', ebene: 'GOZ', nr: '0030', anzahl: 1 } as const
    const a = positionAendern(r.plan, goz)
    const b = positionAendern(leer, goz)
    if (!a.ok || !b.ok) throw new Error('Position nicht geändert')
    expect(a.plan.zaehne['16'].TP).toBe('K')
    expect(b.plan.zaehne['16'].TP).toBe('')
    expect(bild(a.ergebnis)).toEqual(bild(b.ergebnis))

    const c = ausfuehrungAendern(r.plan, { abformung: 'scan' })
    const d = ausfuehrungAendern(leer, { abformung: 'scan' })
    if (!c.ok || !d.ok) throw new Error('Ausführung nicht geändert')
    expect(bild(c.ergebnis)).toEqual(bild(d.ergebnis))
    expect(c.plan.zaehne['16'].TP).toBe('K')
    expect(d.plan.zaehne['16'].TP).toBe('')
  })

  it('wird eine eigene Planung ergänzt, wandert die Kopie nicht mit', () => {
    const r = hkpEntwurf('Krone auf 16 und Krone auf 26', { 16: 'ww', 26: 'ww' })
    if (r.status !== 'ok') throw new Error('kein Entwurf')
    const c = ausfuehrungAendern(r.plan, { werkstoff: 'zirkon' })
    if (!c.ok) throw new Error(c.meldung)
    expect(tpZeile(c.plan)).toEqual({ 16: 'KM', 26: 'KM' })
    expect(fuellstandWie(r.plan, c.plan)).toBe(c.plan)
    const zurueck = ausfuehrungAendern(c.plan, { werkstoff: 'nem' })
    if (!zurueck.ok) throw new Error(zurueck.meldung)
    expect(zurueck.ergebnis.versorgungsart).toBe('regel')
  })

  it('KI-Zeile: ändert sich der Befund eines Zahns, gilt eine nur wiederholte Regelversorgung in TP nicht weiter', () => {
    const voll = planMitRegelInTp(planAus({ 16: 'ww' }))
    const r = zahnSetzen(voll, '16', { befund: 'f' })
    expect(typeof r).toBe('object')
    if (typeof r === 'string') return
    expect(r.plan.zaehne['16']).toMatchObject({ B: 'f', TP: '' })
  })
})

describe('Brücke bestellt, Regelversorgung ist eine Prothese', () => {
  // Oberkiefer: 18–16 und 14 fehlen rechts, 26–28 links. Beidseitig verkürzte Zahnreihe, dazu die Schaltlücke 14:
  // Befund 3.1, Regelversorgung ist die Modellgussprothese (Festzuschuss-Richtlinie B 3.1; Kompendium 9-31).
  const BEFUND = { 18: 'f', 17: 'f', 16: 'f', 14: 'f', 26: 'f', 27: 'f', 28: 'f' }

  it('die Regelversorgung dieses Befunds ersetzt 14 mit der Prothese', () => {
    const plan = planAus(BEFUND)
    expect(plan.zaehne['14'].R).toBe('E')
    expect(plan.befunde.map((b) => b.nr)).toContain('3.1')
  })

  it('der Auftrag „Brücke von 13 auf 15“ bleibt eine Brücke: TP ausdrücklich, andersartig, Festzuschuss nach Befund', () => {
    const r = planAusAuftrag(auftragVerstehen('Brücke von 13 auf 15'), BEFUND)
    expect(r.status).toBe('ok')
    if (r.status !== 'ok') return
    expect(r.plan.zaehne['13'].TP).toBe('KV')
    expect(r.plan.zaehne['14'].TP).toBe('BV')
    expect(r.plan.zaehne['15'].TP).toBe('KV')
    expect(r.plan.befunde.map((b) => b.nr)).toContain('3.1')
    expect(r.hinweise.some((h) => h.includes('Regelversorgung ist bei diesem Befund eine Prothese'))).toBe(true)
    expect(berechnen(r.plan, LISTEN).versorgungsart).toBe('andersartig')
    // Das Füllen beim Speichern trägt die Prothese nicht nach: der Plan hat eine eigene Therapieplanung.
    const gespeichert = planMitRegelInTp(r.plan)
    expect(gespeichert).toBe(r.plan)
    expect(gespeichert.zaehne['14'].TP).toBe('BV')
    expect(Object.values(gespeichert.zaehne).some((v) => v.TP === 'E')).toBe(false)
  })

  it('über den Entwurf (MAS-Weg) genauso', () => {
    const r = hkpEntwurf('Brücke von 13 auf 15', BEFUND)
    expect(r.status).toBe('ok')
    if (r.status !== 'ok') return
    expect([r.plan.zaehne['13'].TP, r.plan.zaehne['14'].TP, r.plan.zaehne['15'].TP]).toEqual(['KV', 'BV', 'KV'])
    expect(r.ergebnis.versorgungsart).toBe('andersartig')
    expect(Object.values(r.plan.zaehne).some((v) => v.TP === 'E')).toBe(false)
  })

  it('ist die Brücke selbst Regelversorgung, bleibt es bei der Regelversorgung und TP wird gefüllt', () => {
    const r = hkpEntwurf('Brücke von 13 auf 15', { 14: 'f' })
    expect(r.status).toBe('ok')
    if (r.status !== 'ok') return
    expect(r.ergebnis.versorgungsart).toBe('regel')
    expect([r.plan.zaehne['13'], r.plan.zaehne['14'], r.plan.zaehne['15']].map((v) => [v.R, v.TP])).toEqual([['KV', 'KV'], ['BV', 'BV'], ['KV', 'KV']])
  })
})

describe('Befund, aus dem sich keine Regelversorgung sicher bestimmen lässt', () => {
  it('steht als Fehler im Ergebnis, Zeile R und Festzuschuss bleiben leer', () => {
    // Teleskopkrone erneuerungsbedürftig, aber kein Zahn fehlt: in der DPF 3.2.3 eine Fehlermeldung
    const plan = planAus({ 13: 'tw' })
    expect(rZeile(plan)).toEqual({})
    expect(plan.befunde).toEqual([])
    const e = berechnen(plan, LISTEN)
    expect(e.hinweise.some((h) => h.stufe === 'fehler' && h.text.startsWith('Keine Regelversorgung gesetzt'))).toBe(true)
    expect(e.summen.festzuschuss).toBe(0)
    expect(planMitRegelInTp(plan)).toBe(plan)
  })

  it('eine frühere Regelversorgung bleibt nicht stehen, wenn der Befund danach unbestimmbar wird', () => {
    const vorher = planAus({ 13: 'ww' })
    expect(rZeile(vorher)).toEqual({ 13: 'KV' })
    const danach = regelversorgungPlanen({ ...vorher, zaehne: { ...vorher.zaehne, 13: { ...vorher.zaehne['13'], B: 'tw' } } })
    expect(rZeile(danach.plan)).toEqual({})
    expect(danach.plan.befunde).toEqual([])
    expect(danach.plan.positionen.filter((p) => p.auto)).toEqual([])
    expect(danach.hinweise.join(' ')).toContain('nicht sicher bestimmen')
  })

  it.each(FAELLE.filter((f) => f.dpf.fehlermeldung).map((f) => [f.id, f.titel, f] as const))('%s %s', (_id, _titel, f) => {
    const plan = planDes(f)
    expect(rZeile(plan)).toEqual({})
    expect(plan.befunde).toEqual([])
    const e = berechnen(plan, LISTEN)
    expect(e.summen.festzuschuss).toBe(0)
    expect(e.hinweise.some((h) => h.stufe === 'fehler')).toBe(true)
  })
})
