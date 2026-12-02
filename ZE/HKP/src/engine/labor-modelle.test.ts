import { describe, expect, it } from 'vitest'
import type { Abformung, HkpPlan, Position, Preisliste, Reparatur } from '../types'
import { STANDARD_LISTEN } from '../store/preislisten'
import { leererPlan } from '../store/plan'
import { berechnen, type Listen } from './berechnung'
import { regelOptionen, regelversorgungErmitteln, therapieAnwenden } from './regeln'
import { regelUebernehmen } from './aufwertung'
import { OBERKIEFER, UNTERKIEFER } from './zahnschema'

/**
 * Modelle, Artikulator und Laborstücke der privaten Planung (Michael Petsas 02.12.2026, Prüfung „Fälle ohne Laborpositionen“).
 *
 * H1/H2: Beim konventionellen Abdruck fehlten Modell, Gegenkiefermodell und Artikulator, sobald die private Planung die
 * Kassenprothese ersetzte (Teleskop, Geschiebe, Brücke statt Prothese), der Zahn keinen Befund hatte (Veneer) oder nur
 * Implantat-Zahnersatz geplant war (dort stand allein das Implantatmodell BEB 0018). Der Privat-ZE-Planer rechnet in
 * denselben Lagen BEB 0021 bzw. 0002 und BEB 0402.
 * H3: Erneuerte implantatgetragene Prothese (Befund 7.5): das Verbindungselement (sow) bzw. das Sekundärteleskop (stw)
 * hatte kein Laborstück. Mit Planung in Zeile TP stehen dort BEB 3027 bzw. BEB 3001.
 */
const liste = <T extends Preisliste['typ']>(typ: T, id: string) => STANDARD_LISTEN.find((l) => l.typ === typ && l.id === id) as Preisliste<T>
const LISTEN: Listen = {
  bema: liste('bema', 'bema-2026'), goz: liste('goz', 'goz-2012'), bel: liste('bel2', 'bel2-hessen-2026'),
  beb: liste('beb', 'beb-itz-2024'), fz: liste('festzuschuss', 'fz-2026'),
}

interface Lage { befund?: Record<string, string>; tp?: Record<string, string>; abformung?: Abformung; reparaturen?: Reparatur[]; labor?: 'praxis' | 'gewerbe' }

function rechne({ befund = {}, tp = {}, abformung = 'abdruck', reparaturen = [], labor = 'gewerbe' }: Lage) {
  const p = leererPlan()
  for (const [z, b] of Object.entries(befund)) p.zaehne[z].B = b
  for (const [z, t] of Object.entries(tp)) p.zaehne[z].TP = t
  p.reparaturen = reparaturen
  p.einstellungen = { ...p.einstellungen, labor }
  p.abformung = abformung
  p.abformungProthese = abformung
  p.zuschuss = { bonus: '70', haertefall: false }
  const r = therapieAnwenden(regelversorgungErmitteln(p.zaehne, regelOptionen(p)), p.zaehne, p)
  const plan: HkpPlan = regelUebernehmen(p, r)
  return { plan, ergebnis: berechnen(plan, LISTEN) }
}

const zeilen = (ps: Position[], ebene: Position['ebene'], nr: string) => ps.filter((p) => p.ebene === ebene && p.nr === nr).map((p) => `${p.zahn}×${p.anzahl}`)
const honorar = (ps: Position[]) => ps.filter((p) => p.ebene === 'BEMA' || p.ebene === 'GOZ').map((p) => `${p.ebene} ${p.nr}@${p.zahn}×${p.anzahl}`).sort()
const alle = (reihe: string[], k: string) => Object.fromEntries(reihe.map((z) => [z, k]))

/** Freiend beidseits im Unterkiefer: Regelversorgung ist die Modellgussprothese mit Klammern an 45 und 35 */
const FREIEND_UK = { 48: 'f', 47: 'f', 46: 'f', 36: 'f', 37: 'f', 38: 'f' }

describe('H1: private Planung statt Kassenprothese – Modell, Gegenkiefer, Artikulator beim Abdruck', () => {
  it('Teleskopprothese statt Modellgussprothese: Modell des Kiefers, Gegenkiefermodell und Mittelwertartikulator', () => {
    const { plan, ergebnis } = rechne({ befund: FREIEND_UK, tp: { 45: 'T', 35: 'T' } })
    expect(zeilen(plan.positionen, 'BEB', '3001')).toEqual(['45×1', '35×1'])
    expect(zeilen(plan.positionen, 'BEB', '0002')).toEqual(['UK×1', '×1'])
    expect(zeilen(plan.positionen, 'BEB', '0402')).toEqual(['×1'])
    // Teleskope sind herausnehmbar verankert: kein Sägemodell, wie im Privat-ZE-Planer
    expect(zeilen(plan.positionen, 'BEB', '0021')).toEqual([])
    for (const nr of ['0002', '0402']) expect(ergebnis.positionen.filter((p) => p.ebene === 'BEB' && p.nr === nr).every((p) => p.betrag > 0), `BEB ${nr} hat einen Preis`).toBe(true)
  })

  it('offene Abformung zählt wie der Abdruck: die Kassenprothese führt ihre Modelle dort auch', () => {
    const { plan } = rechne({ befund: FREIEND_UK, tp: { 45: 'T', 35: 'T' }, abformung: '' })
    expect(zeilen(plan.positionen, 'BEB', '0002')).toEqual(['UK×1', '×1'])
    expect(zeilen(plan.positionen, 'BEB', '0402')).toEqual(['×1'])
  })

  it('Veneer an Zähnen ohne Befund: Sägemodell des Kiefers, Gegenkiefermodell, Artikulator', () => {
    const { plan } = rechne({ tp: { 11: 'VE', 21: 'VE' } })
    expect(zeilen(plan.positionen, 'BEB', '0021')).toEqual(['OK×1'])
    expect(zeilen(plan.positionen, 'BEB', '0002')).toEqual(['×1'])
    expect(zeilen(plan.positionen, 'BEB', '0402')).toEqual(['×1'])
  })

  it('Brücke statt Prothese: Sägemodell im Kiefer der Brücke', () => {
    const { plan } = rechne({ befund: { 16: 'f', 15: 'f', 14: 'f', 13: 'f', 18: 'f', 28: 'f' }, tp: { 17: 'KM', 16: 'BM', 15: 'BM', 14: 'BM', 13: 'BM', 12: 'KM' } })
    expect(zeilen(plan.positionen, 'BEB', '0021')).toEqual(['OK×1'])
    expect(zeilen(plan.positionen, 'BEB', '0002')).toEqual(['×1'])
    expect(zeilen(plan.positionen, 'BEB', '0402')).toEqual(['×1'])
  })

  it('Arbeit in beiden Kiefern: je Kiefer ein Modell, kein drittes als Gegenkiefer', () => {
    const { plan } = rechne({ tp: { 11: 'VE', 41: 'VE' } })
    expect(zeilen(plan.positionen, 'BEB', '0021').sort()).toEqual(['OK×1', 'UK×1'])
    expect(zeilen(plan.positionen, 'BEB', '0002')).toEqual([])
    expect(zeilen(plan.positionen, 'BEB', '0402')).toEqual(['×1'])
  })
})

describe('H2: nur Implantat-Zahnersatz – neben dem Implantatmodell BEB 0018 auch Arbeitsmodell, Gegenkiefer, Artikulator', () => {
  it('Erneuerung einer Implantatkrone (skw) im Abdruck', () => {
    const { plan } = rechne({ befund: { 36: 'skw' } })
    expect(zeilen(plan.positionen, 'BEB', '0018')).toEqual(['UK×1'])
    expect(zeilen(plan.positionen, 'BEB', '0021')).toEqual(['UK×1'])
    expect(zeilen(plan.positionen, 'BEB', '0002')).toEqual(['×1'])
    expect(zeilen(plan.positionen, 'BEB', '0402')).toEqual(['×1'])
  })

  it('Implantatkrone in Zeile TP auf fehlendem Zahn', () => {
    const { plan } = rechne({ befund: { 36: 'f' }, tp: { 36: 'SKM' } })
    expect(zeilen(plan.positionen, 'BEB', '0021')).toEqual(['UK×1'])
    expect(zeilen(plan.positionen, 'BEB', '0002')).toEqual(['×1'])
    expect(zeilen(plan.positionen, 'BEB', '0402')).toEqual(['×1'])
  })

  it('erneuerte implantatgetragene Prothese (7.5): Modell des Kiefers, Gegenkiefer, Artikulator', () => {
    const { plan } = rechne({ befund: { ...alle(UNTERKIEFER, 'sew'), 33: 'sow', 43: 'sow' } })
    expect(plan.befunde.map((b) => b.nr)).toContain('7.5')
    expect(zeilen(plan.positionen, 'BEB', '0002')).toEqual(['UK×1', '×1'])
    expect(zeilen(plan.positionen, 'BEB', '0402')).toEqual(['×1'])
  })
})

describe('Modelle: was schon stimmt, bleibt wie es ist', () => {
  it('Kassenkrone: nur BEL, keine BEB-Modelle', () => {
    const { plan } = rechne({ befund: { 16: 'ww' } })
    expect(plan.positionen.filter((p) => p.ebene === 'BEB')).toEqual([])
    expect(zeilen(plan.positionen, 'BEL', '0010')).toEqual(['×1'])
    expect(zeilen(plan.positionen, 'BEL', '0051')).toEqual(['OK×1'])
    expect(zeilen(plan.positionen, 'BEL', '0120')).toEqual(['×1'])
  })

  it('Keramikkrone statt Kassenkrone: die Modelle der Regelversorgung werden BEB, nichts kommt doppelt', () => {
    const { plan } = rechne({ befund: { 16: 'ww' }, tp: { 16: 'KM' } })
    expect(zeilen(plan.positionen, 'BEB', '0021')).toEqual(['OK×1'])
    expect(zeilen(plan.positionen, 'BEB', '0002')).toEqual(['×1'])
    expect(zeilen(plan.positionen, 'BEB', '0402')).toEqual(['×1'])
  })

  it('Kassenprothese mit privatem Teleskop daneben (gleichartig): die BEL-Modelle der Prothese genügen', () => {
    const befund = { ...alle(OBERKIEFER, 'f'), 13: 'ww', 23: 'ww', 14: '' }
    const { plan } = rechne({ befund, tp: { 14: 'T' } })
    const bel0010 = plan.positionen.filter((p) => p.ebene === 'BEL' && p.nr === '0010' && p.zahn === 'OK').reduce((s, p) => s + p.anzahl, 0)
    if (bel0010 >= 2) {
      expect(zeilen(plan.positionen, 'BEB', '0002')).toEqual([])
      expect(zeilen(plan.positionen, 'BEB', '0402')).toEqual([])
    }
  })

  it('Intraoralscan: gedruckte Modelle wie bisher, keine Gipsmodelle dazu', () => {
    const { plan } = rechne({ tp: { 11: 'VE', 21: 'VE' }, abformung: 'scan' })
    expect(zeilen(plan.positionen, 'BEB', '0002')).toEqual([])
    expect(zeilen(plan.positionen, 'BEB', '0021')).toEqual([])
    expect(zeilen(plan.positionen, 'BEB', '0009').sort()).toEqual(['OK×1', 'UK×1'])
  })

  it('Wiederherstellung einer Verblendung an der Implantatkrone (7.3): keine Modelle', () => {
    const { plan } = rechne({ reparaturen: [{ id: 'r1', art: '7.3', gebiet: '36' }] })
    expect(zeilen(plan.positionen, 'BEB', '8201')).toEqual(['36×1'])
    for (const nr of ['0002', '0021', '0402']) expect(zeilen(plan.positionen, 'BEB', nr), `BEB ${nr}`).toEqual([])
  })

  it('Honorar, Befunde und Versorgungsart ändern sich durch die Modelle nicht', () => {
    for (const lage of [
      { befund: FREIEND_UK, tp: { 45: 'T', 35: 'T' } },
      { tp: { 11: 'VE', 21: 'VE' } },
      { befund: { 36: 'skw' } },
    ] as Lage[]) {
      const mit = rechne(lage)
      const scan = rechne({ ...lage, abformung: 'scan' })
      expect(mit.plan.befunde.map((b) => `${b.nr}@${b.zahnGebiet}×${b.anzahl}`)).toEqual(scan.plan.befunde.map((b) => `${b.nr}@${b.zahnGebiet}×${b.anzahl}`))
      expect(mit.ergebnis.versorgungsart).toBe(scan.ergebnis.versorgungsart)
      // im Scan kommt nur GOZ 0065 dazu
      expect(honorar(mit.plan.positionen)).toEqual(honorar(scan.plan.positionen).filter((h) => !h.startsWith('GOZ 0065')))
    }
  })
})

describe('H3: erneuerte implantatgetragene Prothese (Befund 7.5) – Laborstück zum Verbindungselement', () => {
  it('zahnloser Kiefer mit zwei Verbindungselementen (sow): GOZ 5090 zweimal, BEB 3027 je Implantat', () => {
    const { plan, ergebnis } = rechne({ befund: { ...alle(UNTERKIEFER, 'sew'), 33: 'sow', 43: 'sow' } })
    expect(zeilen(plan.positionen, 'GOZ', '5090')).toEqual(['UK×2'])
    expect(zeilen(plan.positionen, 'BEB', '3027').sort()).toEqual(['33×1', '43×1'])
    expect(ergebnis.positionen.filter((p) => p.ebene === 'BEB' && p.nr === '3027').every((p) => p.betrag > 0)).toBe(true)
  })

  it('Sekundärteleskop auf Implantat (stw): GOZ 5100, BEB 3001 am Implantat', () => {
    const { plan } = rechne({ befund: { 16: 'stw' } })
    expect(zeilen(plan.positionen, 'GOZ', '5100')).toEqual(['OK×1'])
    expect(zeilen(plan.positionen, 'BEB', '3001')).toEqual(['16×1'])
  })

  it('ersetzte Zähne allein (sew) bekommen kein Verbindungselement', () => {
    const { plan } = rechne({ befund: { 16: 'sew' } })
    expect(zeilen(plan.positionen, 'BEB', '3027')).toEqual([])
    expect(zeilen(plan.positionen, 'BEB', '3001')).toEqual([])
    expect(zeilen(plan.positionen, 'GOZ', '5090')).toEqual([])
    expect(zeilen(plan.positionen, 'GOZ', '5100')).toEqual([])
  })

  // Michael Petsas 02.12.2026, 06:26 Uhr: Honorar und Laborstück gehören zusammen. Bis dahin gab es GOZ 5090 nur im
  // zahnlosen und GOZ 5100 nur im nicht zahnlosen Kiefer; das Laborstück (BEB 3027 bzw. 3001) stand in beiden Lagen.
  it('Verbindungselement (sow) im nicht zahnlosen Kiefer: GOZ 5090 je Verbindungselement, wie BEB 3027', () => {
    const { plan } = rechne({ befund: { 36: 'sow', 46: 'sow', 35: 'sew', 45: 'sew' } })
    expect(plan.befunde.map((b) => b.nr)).toContain('7.5')
    expect(zeilen(plan.positionen, 'GOZ', '5210')).toEqual(['UK×1'])
    expect(zeilen(plan.positionen, 'GOZ', '5090')).toEqual(['UK×2'])
    expect(zeilen(plan.positionen, 'BEB', '3027').sort()).toEqual(['36×1', '46×1'])
    expect(zeilen(plan.positionen, 'GOZ', '5100')).toEqual([])
  })

  it('Sekundärteleskop (stw) im zahnlosen Kiefer: GOZ 5100 je Sekundärteil, wie BEB 3001', () => {
    const { plan } = rechne({ befund: { ...alle(OBERKIEFER, 'sew'), 13: 'stw', 23: 'stw' } })
    expect(zeilen(plan.positionen, 'GOZ', '5220')).toEqual(['OK×1'])
    expect(zeilen(plan.positionen, 'GOZ', '5100')).toEqual(['OK×2'])
    expect(zeilen(plan.positionen, 'BEB', '3001').sort()).toEqual(['13×1', '23×1'])
    expect(zeilen(plan.positionen, 'GOZ', '5090')).toEqual([])
  })

  it('beides in einem Kiefer: GOZ 5090 und GOZ 5100 nebeneinander, je Laborstück einmal', () => {
    const lagen: Record<string, string>[] = [
      { ...alle(UNTERKIEFER, 'sew'), 33: 'sow', 43: 'stw' },
      { 36: 'sow', 46: 'stw', 35: 'sew' },
    ]
    for (const befund of lagen) {
      const { plan } = rechne({ befund })
      expect(zeilen(plan.positionen, 'GOZ', '5090')).toEqual(['UK×1'])
      expect(zeilen(plan.positionen, 'GOZ', '5100')).toEqual(['UK×1'])
      expect(zeilen(plan.positionen, 'BEB', '3027')).toHaveLength(1)
      expect(zeilen(plan.positionen, 'BEB', '3001')).toHaveLength(1)
    }
  })

  it('Festzuschuss, BEMA und Versorgungsart hängen nicht am Verbindungselement', () => {
    const mit = rechne({ befund: { 36: 'sow', 46: 'sow', 35: 'sew', 45: 'sew' } })
    const ohne = rechne({ befund: { 36: 'sew', 46: 'sew', 35: 'sew', 45: 'sew' } })
    expect(mit.ergebnis.summen.festzuschuss).toBe(ohne.ergebnis.summen.festzuschuss)
    expect(mit.ergebnis.summen.bemaHonorar).toBe(ohne.ergebnis.summen.bemaHonorar)
    expect(mit.ergebnis.versorgungsart).toBe(ohne.ergebnis.versorgungsart)
    expect(mit.plan.befunde.map((b) => `${b.nr}×${b.anzahl}`)).toEqual(ohne.plan.befunde.map((b) => `${b.nr}×${b.anzahl}`))
  })
})
