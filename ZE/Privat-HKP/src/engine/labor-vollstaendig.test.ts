import { describe, expect, it } from 'vitest'
import { STANDARD_IMPLANTAT, planen } from './planung'
import { kalkulieren } from './berechnung'
import { neuerPlan, STANDARD_EINSTELLUNGEN } from '../store'
import type { Abformung, Zahn } from '../types'

/**
 * Prüfung „Fälle ohne Laborpositionen“ (02.12.2026, bestätigt von Michael Petsas):
 * P1 Wurzelstiftkappe als Steganker ohne Kappe im Labor, P3 Totalprothese ohne Löffel und Bissschablone.
 * (P2, der Sprachauftrag mit Krone und Prothese, steht in clara/entwurf.test.ts.)
 */
const zeilen = (z: Record<string, Zahn>, abformung: Abformung = 'abdruck', implantat = STANDARD_IMPLANTAT) =>
  planen(z, abformung, implantat).positionen.map((p) => `${p.ebene} ${p.nr}${p.zahn ? ' ' + p.zahn : ''}${p.anzahl > 1 ? ' x' + p.anzahl : ''}`)
const honorar = (n: string[]) => n.filter((x) => !x.startsWith('BEB') && !x.startsWith('MAT'))
const SITZ_OK = ['17', '16', '15', '14', '13', '12', '11', '21', '22', '23', '24', '25', '26', '27']
const SITZ_UK = ['47', '46', '45', '44', '43', '42', '41', '31', '32', '33', '34', '35', '36', '37']
const total = (sitz: string[], tp = 'E'): Record<string, Zahn> => Object.fromEntries(sitz.map((z) => [z, { B: 'f', TP: tp }]))

describe('P1: Wurzelstiftkappe als Steganker', () => {
  const steg: Record<string, Zahn> = {
    43: { B: 'ww', TP: 'R' }, 42: { B: 'f', TP: 'EO' }, 41: { B: 'f', TP: 'EO' }, 31: { B: 'f', TP: 'EO' }, 32: { B: 'f', TP: 'EO' }, 33: { B: 'ww', TP: 'R' },
  }

  it('GOZ 5030 je Anker und die Stegkappe BEB 2181 im Labor', () => {
    const n = zeilen(steg)
    expect(n.filter((x) => x.startsWith('GOZ 5030')).sort()).toEqual(['GOZ 5030 33', 'GOZ 5030 43'])
    expect(n.filter((x) => x.startsWith('BEB 2181')).sort()).toEqual(['BEB 2181 33', 'BEB 2181 43'])
    expect(n).toEqual(expect.arrayContaining(['BEB 3031 42-32', 'BEB 3032 42-32 x4']))
  })

  it('die Kappe hat einen Preis und steht in der Kalkulation am Zahn', () => {
    const k = kalkulieren({ ...neuerPlan(1), zaehne: steg, abformung: 'abdruck' }, STANDARD_EINSTELLUNGEN)
    const kappen = k.labor.filter((z) => z.nr === '2181')
    expect(kappen.map((z) => z.zahn).sort()).toEqual(['33', '43'])
    expect(kappen.every((z) => z.betrag > 0)).toBe(true)
  })

  it('Wurzelstiftkappe ohne Steg bleibt, wie sie war: einmal GOZ 5030, eine Kappe', () => {
    const n = zeilen({ 43: { B: 'ww', TP: 'R' } })
    expect(n.filter((x) => x.startsWith('GOZ 5030'))).toEqual(['GOZ 5030 43'])
    expect(n.filter((x) => x.startsWith('BEB 2181'))).toEqual(['BEB 2181 43'])
  })
})

describe('P3: Totalprothese – Löffel der Funktionsabformung und Bissschablone', () => {
  it('Oberkiefer: individueller Löffel (BEB 1006), Basis für die Bissregistrierung (BEB 1002) und Bisswall (BEB 1111)', () => {
    const n = zeilen(total(SITZ_OK))
    expect(n).toEqual(expect.arrayContaining(['GOZ 5220 OK', 'GOZ 5180 OK', 'BEB 1006 OK', 'BEB 1002 OK', 'BEB 1111 OK', 'BEB 6002 OK x14', 'BEB 6302 OK x14']))
    expect(n.filter((x) => /^BEB (1006|1002|1111)/.test(x))).toHaveLength(3)
  })

  it('beide Kiefer: je Kiefer einmal', () => {
    const n = zeilen({ ...total(SITZ_OK), ...total(SITZ_UK) })
    expect(n.filter((x) => /^BEB (1006|1002|1111)/.test(x)).sort()).toEqual(['BEB 1002 OK', 'BEB 1002 UK', 'BEB 1006 OK', 'BEB 1006 UK', 'BEB 1111 OK', 'BEB 1111 UK'])
  })

  it('auch bei Intraoralscan und offener Abformung: die Funktionsabformung (GOZ 5180/5190) bleibt konventionell', () => {
    for (const abformung of ['scan', ''] as const) {
      const n = zeilen(total(SITZ_UK), abformung)
      expect(n, abformung).toEqual(expect.arrayContaining(['GOZ 5230 UK', 'GOZ 5190 UK', 'BEB 1006 UK', 'BEB 1002 UK', 'BEB 1111 UK']))
    }
  })

  it('das Honorar ändert sich nicht', () => {
    const n = honorar(zeilen(total(SITZ_OK)))
    expect(n).toEqual(['GOZ 0010', 'GOAE 3', 'GOAE 6', 'GOZ 0030', 'GOZ 5220 OK', 'GOZ 5180 OK'])
  })

  it('Deckprothese auf Implantaten mit offener Abformung: der Implantatlöffel BEB 1108 ist der Löffel, kein zweiter', () => {
    const z = { ...total(SITZ_UK), 43: { B: 'f', TP: 'SO' }, 33: { B: 'f', TP: 'SO' } }
    const n = zeilen(z, 'abdruck', { ...STANDARD_IMPLANTAT, loeffel: 'offen' })
    expect(n).toEqual(expect.arrayContaining(['BEB 1108 UK', 'BEB 1002 UK', 'BEB 1111 UK']))
    expect(n).not.toContain('BEB 1006 UK')
    const geschlossen = zeilen(z, 'abdruck', { ...STANDARD_IMPLANTAT, loeffel: 'geschlossen' })
    expect(geschlossen).toEqual(expect.arrayContaining(['BEB 1006 UK', 'BEB 1002 UK', 'BEB 1111 UK']))
    expect(geschlossen).not.toContain('BEB 1108 UK')
  })

  it('Teilprothese (Modellguss) bleibt ohne diese Positionen: sie rechnet GOZ 5170, nicht die Funktionsabformung', () => {
    const n = zeilen({ 36: { B: 'f', TP: 'E' }, 37: { B: 'f', TP: 'E' }, 46: { B: 'f', TP: 'E' } })
    expect(n).toContain('GOZ 5210 UK')
    expect(n.filter((x) => /^BEB (1006|1002|1111)/.test(x))).toEqual([])
  })
})
