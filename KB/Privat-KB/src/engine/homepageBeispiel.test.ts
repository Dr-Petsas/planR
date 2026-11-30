import { describe, expect, it } from 'vitest'
import { rechnen, vorlageAnwenden } from './kb'
import { VORLAGEN } from '../data/katalog'
import { neuerPlan, STANDARD_EINSTELLUNGEN } from '../store'

/**
 * Beispielplan „Schiene · Adjustierte Aufbissschiene“ der Startseite (Start/src/homepageHtml.ts, RUECK_PLAENE).
 * Erfundener Fall, kein Patient. Ändert sich der Betrag fachlich begründet, den Wert hier und auf der Startseite anpassen.
 */
describe('Beispielplan der Startseite: Schienen-Plan', () => {
  const einst = STANDARD_EINSTELLUNGEN
  const vorlage = VORLAGEN.find((v) => v.id === 'michigan')!
  const plan = { ...neuerPlan('KB-BEISPIEL', einst), positionen: vorlageAnwenden([], vorlage.pos) }

  it('Vorlage „Adjustierte Aufbissschiene“, GOZ 2,3-fach, Standardeinstellungen: 297,78 €', () => {
    expect(vorlage.titel).toBe('Adjustierte Aufbissschiene')
    const r = rechnen(plan, einst)
    expect(r.honorar.map((z) => [z.nr, z.faktor, z.anzahl, z.summe])).toEqual([['7010', 2.3, 1, 103.49]])
    expect(r.labor.map((z) => [z.nr, z.anzahl, z.einzel, z.summe])).toEqual([
      ['0002', 3, 10.4, 31.2],
      ['0241', 1, 21.33, 21.33],
      ['0402', 1, 14.75, 14.75],
      ['7621', 1, 110.7, 110.7],
      ['0732', 2, 1.8, 3.6],
    ])
    expect(r.summeHonorar).toBe(103.49)
    expect(r.summeLabor).toBe(181.58)
    expect(r.mwst).toBe(12.71)
    expect(r.gesamt).toBe(297.78)
    expect(r.warnungen).toEqual([])
  })
})
