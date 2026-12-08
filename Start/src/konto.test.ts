import { describe, expect, it } from 'vitest'
import { aboText, initialen, kontoMenu } from './konto'

describe('Avatar-Initialen', () => {
  it('lässt den Titel weg und nimmt Vor- und Nachname', () => {
    expect(initialen('Dr.med.dent. Michael Petsas')).toBe('MP')
    expect(initialen('Prof. Dr. Anna Berger')).toBe('AB')
  })

  it('nimmt bei einer E-Mail den Namen vor dem @', () => {
    expect(initialen('michael.petsas@praxis.de')).toBe('MP')
  })
})

describe('Konto-Menü', () => {
  it('bietet jedem Benutzer die Sicherung der Pläne an', () => {
    const menu = kontoMenu({ name: 'Test', email: 'test@example.org', admin: false, abo: 'PlanR', foto: '', rechnungen: false })
    expect(menu).toContain('data-sicherung')
    expect(menu).toContain('Sicherung der Pläne')
  })
})

describe('Abo im Konto', () => {
  it('nennt das Paket, ohne einen Betrag zu erfinden', () => {
    expect(aboText({ abo: 'mas' })).toBe('Pickadoc MAS · PlanR ist enthalten')
    expect(aboText({ abo: 'planr', clara: 'planr' })).toBe('PlanR')
    expect(aboText({ abo: 'planr', clara: 'aus' })).toBe('PlanR')
    expect(aboText({})).toBe('Kein Abo hinterlegt')
  })
})
