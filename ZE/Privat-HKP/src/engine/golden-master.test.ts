/**
 * Golden-Master-Schutz fuer die Privat-ZE-Abrechnung (ZE/Privat-HKP).
 * Friert reale Privat-Kostenvoranschläge mit exakten GOZ-/BEB-Positionen und Euro-Summen ein.
 */
import { describe, expect, it } from 'vitest'
import { kalkulieren } from './berechnung'
import { STANDARD_EINSTELLUNGEN, neuerPlan } from '../store'

function kurz(k: ReturnType<typeof kalkulieren>) {
  return {
    goz: k.honorar.map((z) => `${z.nr}${z.zahn ? `@${z.zahn}` : ''}×${z.anzahl}@${z.faktor ?? ''}=${z.betrag.toFixed(2)}`),
    laborAnzahl: k.labor.length,
    summen: {
      honorar: k.summeHonorar,
      labor: k.summeLaborNetto,
      material: k.summeMaterial,
      mwst: k.mwst,
      gesamt: k.gesamt,
    },
  }
}

describe('Golden Master: Privat-HKP Abrechnungsstabilität', () => {
  it('1. Vollkeramik-Brücke 14–16 + Krone 26 (Zirkon, Standard-Einstellungen)', () => {
    const plan = {
      ...neuerPlan(1),
      abformung: 'abdruck' as const,
      zaehne: {
        14: { B: 'kw', TP: 'BM' },
        15: { B: 'f', TP: 'BM' },
        16: { B: 'kw', TP: 'BM' },
        26: { B: 'kw', TP: 'KM' },
      },
      werkstoffe: { 14: 'zirkon' as const, 15: 'zirkon' as const, 16: 'zirkon' as const, 26: 'zirkon' as const },
    }
    const k = kalkulieren(plan, STANDARD_EINSTELLUNGEN)
    expect(k.honorar.some((z) => z.nr === '34')).toBe(false)
    // 02.12.2026 (Michael Petsas, Punkt 6): Abformmaterial und Registrat stehen auch ohne Katalog der Praxis im Plan, zum
    // Standardpreis: Präzisionsabformung OK 18,20 € + Registrat 5,43 € + Alginat Gegenkiefer 3,00 € = 26,63 € Praxismaterial
    // (ohne MwSt.). Gesamt 1.611,12 € → 1.637,75 €; Honorar, Labor und MwSt. sind gleich geblieben.
    expect(kurz(k)).toMatchInlineSnapshot(`
      {
        "goz": [
          "0010×1@2.3=12.94",
          "0030×1@2.3=25.87",
          "2210@26×1@2.3=217.06",
          "2270@26×1@2.3=34.93",
          "2290@14×1@2.3=23.28",
          "2290@16×1@2.3=23.28",
          "2290@26×1@2.3=23.28",
          "3×1@2.3=20.11",
          "5070@16-14×1@2.3=51.74",
          "6×1@2.3=13.41",
        ],
        "laborAnzahl": 15,
        "summen": {
          "gesamt": 1637.75,
          "honorar": 445.9,
          "labor": 1088.99,
          "material": 26.63,
          "mwst": 76.23,
        },
      }
    `)
  })

  it('2. GOZ-Faktor-Steigerung und BEB-Aufschlag erhöhen die Endsumme deterministisch', () => {
    const basis = {
      ...neuerPlan(1),
      abformung: 'abdruck' as const,
      zaehne: { 26: { B: 'kw', TP: 'KM' } },
      werkstoffe: { 26: 'zirkon' as const },
      regler: { gozStufe: 0, gozFaktor: 0, laborStufe: 0, laborAufschlag: 0, aus: [] },
    }
    const hoch = {
      ...basis,
      regler: { gozStufe: 1, gozFaktor: 3.5, laborStufe: 0, laborAufschlag: 25, aus: [] },
    }
    const k0 = kalkulieren(basis, STANDARD_EINSTELLUNGEN)
    const k1 = kalkulieren(hoch, STANDARD_EINSTELLUNGEN)
    expect(k1.gesamt).toBeGreaterThan(k0.gesamt)
    // 04.12.2026: Sollwert erstmals eingetragen (war seit Anlage leer, das Gate hat ihn nur lokal selbst ausgefüllt).
    // Von Hand nachgerechnet: GOZ-Punktwert 0,0562421 €, GOÄ 0,0582873 €. Basis 2,3: 0010 100 P = 12,94; 0030 200 P = 25,87;
    // 2210 1678 P = 217,06; 2270 270 P = 34,93; 2290 180 P = 23,28; GOÄ 3 150 P = 20,11; GOÄ 6 100 P = 13,41 → Honorar 347,60.
    // Hoch 3,5 mit Zusatzstufe 1 (0070, 0090, 2030 dazu) → 563,39. Labor: BEB +25 % auf die Laborarbeit, der Zirkon-Rohling
    // (15,00 €) bleibt Materialpreis ohne Aufschlag: 293,36 × 1,25 + 15 = 381,70. MwSt. 7 % auf Eigenlabor (21,59 / 26,72),
    // Praxismaterial 26,63 € wie in Fall 1.
    expect({ basis: kurz(k0), hoch: kurz(k1) }).toMatchInlineSnapshot(`
      {
        "basis": {
          "goz": [
            "0010×1@2.3=12.94",
            "0030×1@2.3=25.87",
            "2210@26×1@2.3=217.06",
            "2270@26×1@2.3=34.93",
            "2290@26×1@2.3=23.28",
            "3×1@2.3=20.11",
            "6×1@2.3=13.41",
          ],
          "laborAnzahl": 6,
          "summen": {
            "gesamt": 704.18,
            "honorar": 347.6,
            "labor": 308.36,
            "material": 26.63,
            "mwst": 21.59,
          },
        },
        "hoch": {
          "goz": [
            "0010×1@3.5=19.68",
            "0030×1@3.5=39.37",
            "0070×1@3.5=9.84",
            "0090@26×1@3.5=11.81",
            "2030@24-28×1@3.5=12.80",
            "2210@26×1@3.5=330.31",
            "2270@26×1@3.5=53.15",
            "2290@26×1@3.5=35.43",
            "3×1@3.5=30.60",
            "6×1@3.5=20.40",
          ],
          "laborAnzahl": 6,
          "summen": {
            "gesamt": 998.44,
            "honorar": 563.39,
            "labor": 381.7,
            "material": 26.63,
            "mwst": 26.72,
          },
        },
      }
    `)
  })
})
