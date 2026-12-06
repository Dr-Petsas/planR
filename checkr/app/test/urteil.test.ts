// Urteils-Prüfschritt: Zitate zählen nur, wenn sie wörtlich in den Unterlagen der Praxis stehen
import { describe, expect, it } from 'vitest'
import { zitatBelegt } from '../src/erkennen/urteil.ts'

describe('Urteil prüfen', () => {
  it('Zitat muss wörtlich in den Quellen stehen', () => {
    const quellen = ['Augmentation (9100) regio 26, Knochengewinnung (9090) regio 35.']
    expect(zitatBelegt('Knochengewinnung (9090) regio 35', quellen)).toBe(true)
    expect(zitatBelegt('„Knochengewinnung  (9090) regio 35“', quellen)).toBe(true)
    expect(zitatBelegt('Zahn 27 ist überkronungsbedürftig', quellen)).toBe(false)
    expect(zitatBelegt('regio 35', quellen)).toBe(false)
  })
})
