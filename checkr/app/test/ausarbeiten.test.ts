// Zweiter Schritt „Konter ausarbeiten“: ersetzt die Konter durch ausführliche Absätze, die Prüfschicht greift weiter
import { describe, expect, it } from 'vitest'
import { beispieleLaden, eingabeAusBeispiel, type BeispielFall } from '../src/einlesen/fall.ts'
import type { Modell, ModellAnfrage } from '../src/modell/adapter.ts'
import { OrakelMock } from '../src/modell/mock.ts'
import { fallPruefen } from '../src/pipeline.ts'
import { wissenLaden } from '../src/wissen/laden.ts'

const w = wissenLaden()
const { faelle } = beispieleLaden()
const nachId = new Map<string, BeispielFall>(faelle.map((f) => [f.id, f]))
const fall = faelle.find((f) => f.erwartung.empfehlung === 'widersprechen' && (f.erwartung.einwand_ids?.length ?? 0) > 0)!

/** Erster Aufruf wie das Orakel; Ausarbeitung liefert zwei Absätze, einer davon mit erfundenem Aktenzeichen. */
class LiveTest implements Modell {
  live = true
  name = 'test-live'
  private orakel = new OrakelMock(nachId, w)
  async antworten(a: ModellAnfrage): Promise<string> {
    if (!String(a.nachrichten[0].content).includes('für EINE Beanstandung')) return this.orakel.antworten(a)
    const beleg = a.meta.kontext.belege[0]?.id
    return JSON.stringify({
      absaetze: [
        { text: 'Die Kürzung ist nicht nachvollziehbar, weil die Leistung eigenständig erbracht wurde. Die Bestimmung lässt die Berechnung ausdrücklich zu.', beleg_ids: [beleg] },
        { text: 'So hat es auch der BGH, Urteil vom 12.03.2019, Az. III ZR 1/19, entschieden.', beleg_ids: [beleg] },
      ],
      vorschlaege: ['bild|Röntgenbild beilegen'],
    })
  }
}

/** Ausarbeitung mit falschem Zahn und erfundener Frist. */
class FalscherZahn extends LiveTest {
  async antworten(a: ModellAnfrage): Promise<string> {
    if (!String(a.nachrichten[0].content).includes('für EINE Beanstandung')) return super.antworten(a)
    const beleg = a.meta.kontext.belege[0]?.id
    return JSON.stringify({
      absaetze: [{ text: 'Die Leistung ist eigenständig berechnungsfähig und nachvollziehbar begründet. Behandelt wurde Zahn 99 mit großem Aufwand. Wir erwarten die Zahlung innerhalb von 14 Tagen.', beleg_ids: [beleg] }],
      vorschlaege: [],
    })
  }
}

describe('Konter ausarbeiten', () => {
  it('streicht Sätze mit fremden Zähnen und erfundenen Fristen, setzt Überschrift je Einwand', async () => {
    const l = await fallPruefen(eingabeAusBeispiel(fall), new FalscherZahn(), { w, fallId: fall.id })
    const t = (l.ergebnis.stellungnahme_praxis?.absaetze ?? []).map((a) => a.text).join(' ')
    expect(t).toContain('eigenständig berechnungsfähig')
    expect(t).not.toContain('Zahn 99')
    expect(t).not.toContain('14 Tagen')
    expect(t).toMatch(/^1\. /)
  })

  it('ersetzt Konter, streicht erfundene Fundstellen, liefert Vorschläge', async () => {
    const l = await fallPruefen({ ...eingabeAusBeispiel(fall), fallId: fall.id } as never, new LiveTest(), { w, fallId: fall.id })
    const texte = (l.ergebnis.stellungnahme_praxis?.absaetze ?? []).map((a) => a.text)
    expect(texte.some((t) => t.includes('eigenständig erbracht'))).toBe(true)
    expect(texte.some((t) => t.includes('III ZR'))).toBe(false)
    expect(l.ergebnis.rueckfrage.fragen.some((f) => f.startsWith('bild|0|'))).toBe(true)
  })

  it('streicht interne ids und Berufung auf Beratungsforum/Kammer ohne passenden Beleg, schließt mit Ergebnis', async () => {
    class Leck extends LiveTest {
      async antworten(a: ModellAnfrage): Promise<string> {
        if (!String(a.nachrichten[0].content).includes('für EINE Beanstandung')) return super.antworten(a)
        const beleg = a.meta.kontext.belege.find((b) => b.art === 'gesetz_wortlaut')?.id ?? a.meta.kontext.belege[0]?.id
        return JSON.stringify({
          urteil: 'nein',
          absaetze: [{ text: 'Die Leistung wurde eigenständig erbracht. Das bestätigt E-VERLANGENSLEISTUNG ausdrücklich. Auch die BZÄK und das Beratungsforum sehen das so.', beleg_ids: [beleg] }],
          vorschlaege: [],
        })
      }
    }
    const l = await fallPruefen(eingabeAusBeispiel(fall), new Leck(), { w, fallId: fall.id })
    const absaetze = l.ergebnis.stellungnahme_praxis?.absaetze ?? []
    const t = absaetze.map((a) => a.text).join(' ')
    expect(t).toContain('eigenständig erbracht')
    expect(t).not.toContain('E-VERLANGENSLEISTUNG')
    expect(t).not.toContain('BZÄK')
    expect(absaetze[absaetze.length - 1].text).toMatch(/^(Ergebnis|Vorgehen): /)
  })
})
