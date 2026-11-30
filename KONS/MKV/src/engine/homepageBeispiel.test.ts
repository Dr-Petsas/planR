import { describe, expect, it } from 'vitest'
import { rechnen } from './mkv'
import { neuerPlan, STANDARD_EINSTELLUNGEN } from '../store'
import type { Einstellungen, Plan } from '../types'

/**
 * Beispielplan „MKV · Kompositfüllungen 36, 37“ der Startseite (Start/src/homepageHtml.ts, RUECK_PLAENE).
 * Erfundener Fall, kein Patient. Ändert sich der Betrag fachlich begründet, den Wert hier und auf der Startseite anpassen.
 */
describe('Beispielplan der Startseite: Füllungs-MKV', () => {
  // KCH-Punktwert der mitgelieferten Tabelle für KZV Nordrhein, Primärkassen (gültig ab 01.01.2025), fest gesetzt,
  // damit das Beispiel nicht mit jeder neuen Punktwerttabelle wandert.
  const einst: Einstellungen = { ...STANDARD_EINSTELLUNGEN, punktwertFest: { KCH: 1.3234 } }
  const plan: Plan = {
    ...neuerPlan('FMKV-BEISPIEL', einst),
    zaehne: { '36': { therapie: 'komposit', flaechen: 2 }, '37': { therapie: 'komposit', flaechen: 2 } },
  }

  it('zwei zweiflächige Kompositfüllungen mit 20 € Mehrkosten je Fläche: 79,72 € Mehrkosten', () => {
    expect(plan.regler).toMatchObject({ modell: 'proFlaeche', proFlaeche: 20 })
    const r = rechnen(plan, einst)
    expect(r.punktwert).toBe(1.3234)
    expect(r.zaehne.map((z) => [z.zahn, z.zeilen[0].nr, z.faktor, z.privat, z.kasse?.nr, z.kassenanteil, z.mehrkosten])).toEqual([
      ['36', '2080', 3.01, 94.12, '13b', 54.26, 39.86],
      ['37', '2080', 3.01, 94.12, '13b', 54.26, 39.86],
    ])
    expect(r.begleit).toEqual([])
    expect(r.privat).toBe(188.24)
    expect(r.kassenanteil).toBe(108.52)
    expect(r.mehrkosten).toBe(79.72)
    expect(r.vereinbarung2).toEqual([])
    expect(r.zaehne.flatMap((z) => z.warnungen)).toEqual([])
  })
})
