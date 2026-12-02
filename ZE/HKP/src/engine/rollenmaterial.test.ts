import { describe, expect, it } from 'vitest'
import type { EigenPosition } from './eigenlabor'
import { rolleFinden } from './zuordnung'
import { STANDARDPREIS, istFront, istProthesenzahn, rollenBedarf, rollenPreis, standardHinweis } from './rollenmaterial'

const pvs = (nr: string, text: string, preis: number): EigenPosition => ({ nr, text, preis, quelle: 'pvs' })

describe('Material aus Rollen: Bedarf und Preis', () => {
  it('Prothesenzähne: ersetzte Zähne, auch auf Implantaten und am Steg', () => {
    expect(['E', 'SE', 'SEO', 'EO', ' e '].map(istProthesenzahn)).toEqual([true, true, true, true, true])
    expect(['SO', 'K', 'T', 'H', '', undefined].map(istProthesenzahn)).toEqual([false, false, false, false, false, false])
    expect(['13', '21', '33', '43'].every(istFront)).toBe(true)
    expect(['14', '28', '36', 'OK'].some(istFront)).toBe(false)
  })

  it('Totalprothese im Abdruck: Zähne, Funktionsabformung, Alginat', () => {
    const b = rollenBedarf({
      prothesen: [{ kiefer: 'OK', zaehne: ['17', '16', '15', '14', '13', '12', '11', '21', '22', '23', '24', '25', '26', '27'], funktionsabformung: true, abdruck: true, labor: 'eigen' }],
      kronenKiefer: [], abdruck: true,
    })
    expect(b).toEqual([
      { rolle: 'zahn-front', zahn: 'OK', anzahl: 6, labor: 'eigen' },
      { rolle: 'zahn-seite', zahn: 'OK', anzahl: 8, labor: 'eigen' },
      { rolle: 'abform-funktion', zahn: 'OK', anzahl: 1 },
      { rolle: 'abform-alginat', zahn: 'OK', anzahl: 1 },
    ])
  })

  it('Kronen im Abdruck: Präzisionsabformung je Kiefer, ein Registrat, Alginat für den Gegenkiefer; im Scan nichts davon', () => {
    expect(rollenBedarf({ prothesen: [], kronenKiefer: ['OK'], abdruck: true })).toEqual([
      { rolle: 'abform-praezision', zahn: 'OK', anzahl: 1 },
      { rolle: 'registrat', zahn: '', anzahl: 1 },
      { rolle: 'abform-alginat', zahn: 'UK', anzahl: 1 },
    ])
    expect(rollenBedarf({ prothesen: [], kronenKiefer: ['OK'], abdruck: false })).toEqual([])
  })

  it('Preis: Katalogposition gilt, sonst der Standardpreis – sichtbar gekennzeichnet', () => {
    const katalog = [pvs('FZ', 'Vita Frontzahn Kunststoff', 4)]
    expect(rollenPreis(katalog, 'zahn-front', 'abdruck')).toEqual({ nr: 'FZ', text: 'Vita Frontzahn Kunststoff', preis: 4, standard: false })
    expect(rollenPreis(katalog, 'zahn-seite', 'abdruck')).toEqual({
      text: 'Konfektionszahn Seitenzahn (Standardpreis, nicht aus dem Katalog der Praxis)', preis: STANDARDPREIS['zahn-seite'], standard: true,
    })
    expect(rollenPreis(undefined, 'registrat', 'abdruck', 'fremd').text).toBe('Bissregistrat (Standardpreis, nicht aus der Preisliste des Fremdlabors)')
    expect(standardHinweis([{ rolle: 'zahn-seite', labor: 'eigen' }, { rolle: 'zahn-seite', labor: 'eigen' }, { rolle: 'legierung-nem' }]))
      .toBe('Standardpreis für Konfektionszahn Seitenzahn: Der Betrag stammt nicht aus dem Katalog der Praxis. Dort eine Position mit dem eigenen Preis anlegen, dann gilt sie.')
    expect(standardHinweis([{ rolle: 'zahn-front', labor: 'fremd' }, { rolle: 'registrat' }]))
      .toContain('Konfektionszahn Front, Bissregistrat: Der Betrag stammt nicht aus dem Katalog der Praxis bzw. der Preisliste des Fremdlabors.')
    expect(standardHinweis([{ rolle: 'legierung-nem' }])).toBeUndefined()
  })

  it('Standardpreise: die Beträge', () => {
    expect(STANDARDPREIS).toEqual({ 'zahn-front': 5.18, 'zahn-seite': 5.17, 'abform-alginat': 3, 'abform-praezision': 18.2, 'abform-funktion': 15, registrat: 5.43 })
  })

  it('Funktionsabformung: die Abformposition gilt vor dem „Modell nach Funktionsabdruck“', () => {
    const modell = pvs('0026', 'Modell nach Funktionsabdruck', 12.61)
    const abformung = pvs('AB03', 'Funktionsabformung je Kiefer', 15)
    expect(rolleFinden([modell, abformung], 'abform-funktion')?.nr).toBe('AB03')
    expect(rolleFinden([abformung, modell], 'abform-funktion')?.nr).toBe('AB03')
    // Führt der Katalog keine Abformposition, bleibt die bisherige Zuordnung
    expect(rolleFinden([modell], 'abform-funktion')?.nr).toBe('0026')
    // von Hand zugeordnet gilt immer
    expect(rolleFinden([abformung, { ...modell, fuer: 'MAT:abform-funktion', zuordnung: 'hand' }], 'abform-funktion')?.nr).toBe('0026')
  })
})
