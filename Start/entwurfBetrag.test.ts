import { describe, expect, it } from 'vitest'
import { existsSync } from 'node:fs'
import { entwurfBetrag, rechnungLaden, type PlanerRechnung } from './entwurfBetrag'

const rechnung = (betrag: number | (() => number)): PlanerRechnung => ({
  bewerten: () => ({ betrag: typeof betrag === 'function' ? betrag() : betrag }),
})

describe('entwurfBetrag: Sprach-Entwurf mit der Summe des Planers', () => {
  it('nimmt die Summe des Planers statt der vorläufigen aus MAS', () => {
    expect(entwurfBetrag(rechnung(297.555), 'privat-kons', {}, {}, 200.38)).toBe(297.56)
  })
  it('gibt die Einstellungen der Praxis an den Planer weiter', () => {
    let gesehen: unknown
    const r: PlanerRechnung = { bewerten: (_m, _p, e) => { gesehen = e; return { betrag: 1 } } }
    entwurfBetrag(r, 'privat-kv', {}, { gozFaktor: 3.5 }, 0)
    expect(gesehen).toEqual({ gozFaktor: 3.5 })
  })
  it('bleibt bei der Summe aus MAS ohne Rechen-Bundle, bei Fehler oder ungültigem Ergebnis', () => {
    expect(entwurfBetrag(null, 'privat-kons', {}, {}, 200.38)).toBe(200.38)
    expect(entwurfBetrag(rechnung(() => { throw new Error('kaputt') }), 'privat-kons', {}, {}, 200.38)).toBe(200.38)
    expect(entwurfBetrag(rechnung(Number.NaN), 'privat-kons', {}, {}, 200.38)).toBe(200.38)
  })
})

// Mit dem gebauten Bundle (npx vite build -c vite.sprache.config.ts): ein Sprach-Entwurf bekommt die Summe des Planers.
const BUNDLE = `${process.cwd().replace(/\\/g, '/')}/dist-sprache/plan-ki-engine.mjs`
describe.skipIf(!existsSync(BUNDLE))('entwurfBetrag mit dem Rechen-Bundle', () => {
  it('rechnet einen Plan wie der Planer und gibt die Einstellungen weiter', async () => {
    const r = await rechnungLaden(BUNDLE)
    expect(r).not.toBeNull()
    const plan = { nummer: 'PK-1', zaehne: {}, patient: { name: 'Test' } }
    const betrag = entwurfBetrag(r, 'privat-kons', plan, undefined, -1)
    expect(Number.isFinite(betrag)).toBe(true)
    expect(betrag).not.toBe(-1)
  })
})
