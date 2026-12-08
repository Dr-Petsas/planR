import { beforeEach, describe, expect, it } from 'vitest'
import { OHNE_NUTZER, PDF_RAHMEN, abgleichLage, abgleichLeeren, abgleichMelden } from './abgleichStand'

describe('Stand der Abgleiche beim Öffnen (fürs PDF im unsichtbaren Rahmen)', () => {
  beforeEach(abgleichLeeren)

  it('ohne gemeldeten Abgleich ist die Lage ruhig (Planer ohne Ablage)', () => {
    expect(abgleichLage()).toBe('ruhig')
  })

  it('solange einer läuft, ist die Lage offen – auch wenn ein anderer schon gescheitert ist', () => {
    abgleichMelden('praxis', 'fehler')
    abgleichMelden('einstellungen', 'offen')
    expect(abgleichLage()).toBe('offen')
  })

  it('alle fertig: ruhig', () => {
    abgleichMelden('praxis', 'fertig')
    abgleichMelden('einstellungen', 'fertig')
    abgleichMelden('plan', 'fertig')
    expect(abgleichLage()).toBe('ruhig')
  })

  it('ein gescheiterter Abgleich zählt vor einer offenen Rückfrage', () => {
    abgleichMelden('praxis', 'fertig')
    abgleichMelden('einstellungen', 'frage')
    expect(abgleichLage()).toBe('frage')
    abgleichMelden('plan', 'fehler')
    expect(abgleichLage()).toBe('fehler')
  })

  it('eine spätere Meldung desselben Abgleichs ersetzt die frühere', () => {
    abgleichMelden('einstellungen', 'fehler')
    abgleichMelden('einstellungen', 'fertig')
    expect(abgleichLage()).toBe('ruhig')
  })

  it('außerhalb eines Rahmens gibt es weder PDF-Rahmen noch den Lauf ohne Nutzer', () => {
    expect(PDF_RAHMEN).toBe(false)
    expect(OHNE_NUTZER).toBe(false)
  })
})
