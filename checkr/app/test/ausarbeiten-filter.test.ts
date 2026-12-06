// Filter des zweiten Schritts: Berufung auf Gerichte/Kammern nur mit passendem Beleg, Urteil passend zum Text
import { describe, expect, it } from 'vitest'
import { autoritaetOhneBeleg, textGibtRecht } from '../src/erkennen/ausarbeiten.ts'

describe('Ausarbeitung: Filter', () => {
  it('Gericht nur, wenn der Beleg es nennt', () => {
    expect(autoritaetOhneBeleg('So hat es das OLG Köln entschieden.', ['{"titel":"LG Mannheim"}'], new Set(['urteil']))).toBe(true)
    expect(autoritaetOhneBeleg('So hat es das OLG Köln entschieden.', ['{"titel":"OLG Köln, Urteil"}'], new Set(['urteil']))).toBe(false)
    expect(autoritaetOhneBeleg('Die Verwaltungsgerichte verlangen eine Begründung.', [''], new Set(['gesetz_wortlaut']))).toBe(true)
    expect(autoritaetOhneBeleg('Nach den Richtlinien der KZBV ist das zulässig.', [''], new Set(['kommentar']))).toBe(true)
    expect(autoritaetOhneBeleg('Die Muster-Krankenversicherung AG hat gekürzt.', [''], new Set())).toBe(false)
  })
  it('erkennt, wenn der Text dem Kostenträger recht gibt', () => {
    expect(textGibtRecht('Die Kürzung der Materialkosten ist korrekt. Sie folgt aus der Verordnung.')).toBe(true)
    expect(textGibtRecht('Hier folgen wir dem Gutachter.')).toBe(true)
    expect(textGibtRecht('Eine Einzelzahnlücke erfüllt das nicht, sodass die pauschale Ablehnung zutreffend ist.')).toBe(true)
    expect(textGibtRecht('Die Kürzung ist unberechtigt.')).toBe(false)
  })
})
