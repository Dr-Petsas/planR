import { describe, expect, it } from 'vitest'
import { kalkulieren } from './berechnung'
import { STANDARD_EINSTELLUNGEN, neuerPlan } from '../store'

/**
 * Beispielplan „Privat-ZE · Vollkeramikkronen 11, 21“ der Startseite (Start/src/homepageHtml.ts, RUECK_PLAENE).
 * Erfundener Fall, kein Patient. Ändert sich der Betrag fachlich begründet, den Wert hier und auf der Startseite anpassen.
 */
describe('Beispielplan der Startseite: Privat-ZE', () => {
  const plan = {
    ...neuerPlan(1),
    abformung: 'abdruck' as const,
    zaehne: { 11: { B: 'ww', TP: 'KM' }, 21: { B: 'ww', TP: 'KM' } },
    werkstoffe: { 11: 'zirkon' as const, 21: 'zirkon' as const },
  }

  it('zwei Zirkonkronen 11 und 21, Abdruck, GOZ 2,3-fach, Standardeinstellungen: 1.223,48 €', () => {
    const k = kalkulieren(plan, STANDARD_EINSTELLUNGEN)
    expect(k.honorar.map((z) => [z.ebene, z.nr, z.zahn, z.faktor, z.betrag])).toEqual([
      ['GOZ', '0010', '', 2.3, 12.94],
      ['GOZ', '0030', '', 2.3, 25.87],
      ['GOZ', '2180', '11', 2.3, 19.4],
      ['GOZ', '2180', '21', 2.3, 19.4],
      ['GOZ', '2210', '11', 2.3, 217.06],
      ['GOZ', '2210', '21', 2.3, 217.06],
      ['GOZ', '2270', '11', 2.3, 34.93],
      ['GOZ', '2270', '21', 2.3, 34.93],
      ['GOAE', '3', '', 2.3, 20.11],
      ['GOAE', '6', '', 2.3, 13.41],
    ])
    expect(k.labor.map((z) => [z.ebene, z.nr, z.zahn, z.betrag])).toEqual([
      ['BEB', '0002', 'UK', 10.4],
      ['BEB', '0021', 'OK', 23],
      ['BEB', '0402', '', 14.75],
      ['BEB', '2281', '11', 110],
      ['BEB', '2281', '21', 110],
      ['BEB', '2612', '11', 135.21],
      ['BEB', '2612', '21', 135.21],
      ['MAT', '', '11', 15],
      ['MAT', '', '21', 15],
    ])
    expect(k.material).toEqual([])
    expect(k.summeHonorar).toBe(615.11)
    expect(k.summeLaborNetto).toBe(568.57)
    expect([k.mwstSatz, k.mwst]).toEqual([7, 39.8])
    expect(k.gesamt).toBe(1223.48)
    expect(k.hinweise).toEqual([])
  })
})
