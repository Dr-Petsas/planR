import { describe, expect, it } from 'vitest'
import { kalkulieren } from './berechnung'
import { laborXmlErstellen } from './laborxml'
import { neuerPlan, STANDARD_EINSTELLUNGEN } from '../planNeu'
import type { Einstellungen, Plan, Zahn } from '../types'
import type { EigenPosition } from './eigenlabor'

const E = STANDARD_EINSTELLUNGEN
const pvs = (nr: string, text: string, preis: number): EigenPosition => ({ nr, text, preis, quelle: 'pvs' })
const OK = ['17', '16', '15', '14', '13', '12', '11', '21', '22', '23', '24', '25', '26', '27']
const zahnlos = (kuerzel: string): Record<string, Zahn> => Object.fromEntries(OK.map((z) => [z, { B: 'f', TP: kuerzel }]))
const plan = (extra: Partial<Plan>): Plan => ({ ...neuerPlan(1), abformung: 'abdruck', ...extra })
const rollen = (p: Plan, e: Einstellungen = E) => {
  const k = kalkulieren(p, e)
  return [...k.labor, ...k.material].filter((z) => z.rolle).map((z) => `${z.rolle}@${z.zahn}×${z.anzahl}=${z.einzel}${z.labor ? ` ${z.labor}` : ''}${z.standardpreis ? ' Standard' : ''}`)
}

describe('Punkt 6 im Privat-ZE: Konfektionszähne, Abformmaterial, Registrat', () => {
  it('Totalprothese ohne Katalog: Zähne beim Eigenlabor, Abformmaterial bei der Praxis – Standardpreis, gekennzeichnet', () => {
    const p = plan({ zaehne: zahnlos('E') })
    const k = kalkulieren(p, E)
    expect(rollen(p)).toEqual([
      'zahn-front@OK×6=5.18 eigen Standard', 'zahn-seite@OK×8=5.17 eigen Standard',
      'abform-funktion@OK×1=15 Standard', 'abform-alginat@OK×1=3 Standard',
    ])
    expect(k.labor.filter((z) => z.rolle).map((z) => z.text)).toEqual([
      'Konfektionszahn Front (Standardpreis, nicht aus dem Katalog der Praxis)',
      'Konfektionszahn Seitenzahn (Standardpreis, nicht aus dem Katalog der Praxis)',
    ])
    expect(k.material.map((z) => [z.text, z.betrag])).toEqual([
      ['Funktionsabformung (Standardpreis, nicht aus dem Katalog der Praxis)', 15],
      ['Alginatabformung (Standardpreis, nicht aus dem Katalog der Praxis)', 3],
    ])
    expect(k.hinweise.some((h) => h.startsWith('Standardpreis für Konfektionszahn Front, Konfektionszahn Seitenzahn, Funktionsabformung, Alginatabformung:'))).toBe(true)
    // Die Zähne stehen in der Laborsumme (mit MwSt.), das Abformmaterial im Praxismaterial
    expect(k.summeMaterial).toBe(18)
    expect(k.eigenNetto).toBe(k.summeLaborNetto)
  })

  it('Katalogpreis gilt vor dem Standardpreis', () => {
    const e = { ...E, eigenlabor: [pvs('FZ', 'Vita Frontzahn Kunststoff', 4), pvs('F01', 'Funktionsabformung je Kiefer', 12)] }
    const k = kalkulieren(plan({ zaehne: zahnlos('E') }), e)
    expect([...k.labor, ...k.material].filter((z) => z.rolle).map((z) => [z.rolle, z.eigen, z.einzel, !!z.standardpreis])).toEqual([
      ['zahn-front', 'FZ', 4, false], ['zahn-seite', undefined, 5.17, true], ['abform-funktion', 'F01', 12, false], ['abform-alginat', undefined, 3, true],
    ])
    expect(k.hinweise.some((h) => h.startsWith('Standardpreis für Konfektionszahn Seitenzahn, Alginatabformung:'))).toBe(true)
  })

  it('Laborwahl Fremdlabor: die Zähne stehen beim Fremdlabor – Preisliste, sonst Standardpreis; nicht im Auftrag', () => {
    const p = plan({ zaehne: zahnlos('E'), labor: 'gewerbe' })
    expect(rollen(p).slice(0, 2)).toEqual(['zahn-front@OK×6=5.18 fremd Standard', 'zahn-seite@OK×8=5.17 fremd Standard'])
    const k = kalkulieren(p, E)
    expect(k.labor.find((z) => z.rolle === 'zahn-front')?.text).toBe('Konfektionszahn Front (Standardpreis, nicht aus der Preisliste des Fremdlabors)')
    expect(k.eigenNetto).toBe(0)
    const e = { ...E, fremdlabor: [pvs('L-1', 'Frontzahn Kunststoff', 6)] }
    expect(rollen(p, e).slice(0, 2)).toEqual(['zahn-front@OK×6=6 fremd', 'zahn-seite@OK×8=5.17 fremd Standard'])
    expect(kalkulieren(p, e).labor.find((z) => z.rolle === 'zahn-front')?.fremd).toBe('L-1')
    // Das Abformmaterial bleibt Material der Praxis
    expect(rollen(p).slice(2)).toEqual(['abform-funktion@OK×1=15 Standard', 'abform-alginat@OK×1=3 Standard'])
    expect(laborXmlErstellen(p, k, E, 'KV1A001')).not.toContain('Konfektionszahn')
  })

  it('eingelesene Laborrechnung: die Zähne des Fremdlabors gehören zur Rechnung', () => {
    const rechnung = { datei: 'x.xml', eingelesen: '', rechnungsnummer: 'R1', lieferdatum: '', herstellungsort: '', abrechnungsbereich: '', netto: 0, mwst: 0, brutto: 0 }
    const p = plan({ zaehne: zahnlos('E'), labor: 'gewerbe', fremdlabor: { name: 'Labor', auftragsnummer: '', laufendeNr: 0, import: rechnung } })
    expect(rollen(p)).toEqual(['abform-funktion@OK×1=15 Standard', 'abform-alginat@OK×1=3 Standard'])
  })

  it('Zähne auf Implantaten und am Steg zählen mit (SE, SEO, EO)', () => {
    const zaehne: Record<string, Zahn> = {}
    for (const z of ['32', '31', '41', '42']) zaehne[z] = { B: 'f', TP: 'SEO' }
    for (const z of ['35', '36']) zaehne[z] = { B: 'f', TP: 'SE' }
    zaehne['45'] = { B: 'f', TP: 'EO' }
    zaehne['46'] = { B: 'f', TP: 'E' }
    zaehne['33'] = { B: 'f', TP: 'SO' }
    zaehne['43'] = { B: 'f', TP: 'SO' }
    for (const z of ['37', '34', '44', '47']) zaehne[z] = { B: 'f', TP: '' }
    const r = rollen(plan({ zaehne, abformung: 'scan', abformungProthese: 'scan' }))
    expect(r.filter((x) => x.startsWith('zahn-'))).toEqual(['zahn-front@UK×4=5.18 eigen Standard', 'zahn-seite@UK×4=5.17 eigen Standard'])
  })

  it('Kronen: Präzisionsabformung, Registrat und Alginat für den Gegenkiefer nur bei Abdruck', () => {
    const zaehne = { 26: { B: 'kw', TP: 'KM' } }
    expect(rollen(plan({ zaehne }))).toEqual(['abform-praezision@OK×1=18.2 Standard', 'registrat@×1=5.43 Standard', 'abform-alginat@UK×1=3 Standard'])
    expect(rollen(plan({ zaehne, abformung: 'scan' }))).toEqual([])
    expect(rollen(plan({ zaehne, abformung: '' }))).toEqual([])
    const k = kalkulieren(plan({ zaehne }), E)
    const scan = kalkulieren(plan({ zaehne, abformung: 'scan' }), E)
    expect(k.summeMaterial - scan.summeMaterial).toBeCloseTo(26.63, 2)
  })

  it('Zeile entfernen und Preis ändern wie bei jeder anderen Position', () => {
    const p = plan({ zaehne: zahnlos('E') })
    expect(rollen({ ...p, entfernt: ['rolle:abform-alginat:OK'] })).not.toContain('abform-alginat@OK×1=3 Standard')
    expect(rollen({ ...p, anpassungen: { 'rolle:zahn-front:OK': { preis: 7.5 } } })[0]).toBe('zahn-front@OK×6=7.5 eigen')
  })
})
