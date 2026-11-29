import { describe, expect, it } from 'vitest'
import { freiAnwenden, hinweiseMitPruef, listeAnwenden, pruefMerken, type FreiPlan, type KiSchritt, type KiPosition, type ListenPos } from './planKi'
import { planPruefen } from './pruefung'

describe('Prüfmodul-Hinweise für die KI-Zeile', () => {
  it('lässt unvollständige Planer-Hinweise das Prüfmodul nicht verdrängen', () => {
    pruefMerken([
      { stufe: 'warnung', art: 'begruendung_fehlt', ids: ['a1'], text: 'GOZ 2197: Faktor 3,5 ohne Begründung' },
      { stufe: 'fehler', art: 'faktor_ueber_35', ids: ['a2'], text: 'GOZ 2290: Faktor 3,8 ohne Vereinbarung' },
    ])
    const eigene = [{ stufe: 'info' as const, text: 'Hinweis der Rechnung ohne Art' }]
    const raus = hinweiseMitPruef(eigene)
    expect(raus).toHaveLength(2)
    expect(raus[0].art).toBe('begruendung_fehlt')
    expect(raus[0].ids).toEqual(['a1'])
    expect(raus[1].art).toBe('faktor_ueber_35')
  })

  it('nimmt Planer-Hinweise, wenn das Prüfmodul noch nichts gemeldet hat', () => {
    pruefMerken([])
    const eigene = [{ stufe: 'info' as const, art: 'rechnung' as const, text: 'Nur Engine' }]
    expect(hinweiseMitPruef(eigene)).toEqual(eigene)
  })
})

describe('Begründung im Korrekturlauf', () => {
  const zeilen: KiPosition[] = [
    { id: 'p1', ebene: 'GOZ', nr: '2197', zahn: '16', anzahl: 1, faktor: 3.5, betrag: 100, text: 'Krone' },
  ]

  it('trägt die Begründung in die Positionsliste ein', () => {
    const liste: ListenPos[] = [{ id: 'p1', ebene: 'GOZ', nr: '2197', anzahl: 1, faktor: 3.5 }]
    const r = listeAnwenden(
      liste,
      [{ op: 'setze', id: 'p1', begruendung: 'Erschwerte Präparation bei tiefer Zerstörung.' }],
      zeilen,
      { ebenen: ['GOZ'], neu: (s, id) => ({ id, ebene: s.ebene, nr: s.nr, anzahl: s.anzahl }) },
    )
    expect(r.nicht).toEqual([])
    expect(r.getan[0]).toContain('Begründung eingetragen')
    expect(r.liste[0].begruendung).toBe('Erschwerte Präparation bei tiefer Zerstörung.')
  })

  it('trägt die Begründung in Anpassungen eines freien Plans ein', () => {
    const plan: FreiPlan = { manuell: [], anpassungen: {}, entfernt: [] }
    const r = freiAnwenden(plan, [{ op: 'setze', id: 'p1', begruendung: 'Hoher Zeitaufwand.' }] as KiSchritt[], zeilen, { ebenen: ['GOZ'] })
    expect(r.nicht).toEqual([])
    expect(r.getan[0]).toContain('Begründung eingetragen')
    expect(r.plan.anpassungen.p1.begruendung).toBe('Hoher Zeitaufwand.')
  })
})

describe('Hinweise der Rechnung im Prüfmodul', () => {
  const zeilen: KiPosition[] = [
    { id: 'a', ebene: 'GOZ', nr: '2197', zahn: '16', anzahl: 1, faktor: 0.8, betrag: 20, text: 'Adhäsive Befestigung' },
    { id: 'b', ebene: 'BEB', nr: '0009', zahn: '', anzahl: 1, betrag: 20, text: 'Gedrucktes Modell' },
  ]

  it('als Text bleibt ein Hinweis Info; mit Stufe bleibt ein Fehler ein Fehler und steht vorn', () => {
    const m = planPruefen([zeilen[1]], { hinweise: ['nur Text', { stufe: 'fehler', text: 'Antrag ohne Befund' }, { stufe: 'warnung', text: 'Herstellungsort fehlt' }, 'nur Text'] })
    expect(m.map((x) => [x.stufe, x.art, x.text])).toEqual([
      ['fehler', 'rechnung', 'Antrag ohne Befund'],
      ['warnung', 'rechnung', 'Herstellungsort fehlt'],
      ['info', 'rechnung', 'nur Text'],
    ])
  })

  it('Zeilen gehen mit, soweit es sie im Plan gibt; Art nur, wenn die Rechnung sie nennt', () => {
    const m = planPruefen([zeilen[1]], { hinweise: [{ stufe: 'fehler', art: 'ausschluss', ids: ['b', 'gibt-es-nicht'], text: 'zwei Modelle' }] })
    expect(m.find((x) => x.text === 'zwei Modelle')).toEqual({ stufe: 'fehler', art: 'ausschluss', ids: ['b'], text: 'zwei Modelle' })
  })

  it('meldet die Zeilenprüfung dasselbe an derselben Zeile, steht es einmal da, mit der strengeren Stufe', () => {
    const m = planPruefen([zeilen[0]], { hinweise: [{ stufe: 'fehler', art: 'faktor_unter_1', ids: ['a'], text: 'GOZ 2197: Faktor unter 1,0 ist nicht zulässig.' }] })
    const faktor = m.filter((x) => x.art === 'faktor_unter_1')
    expect(faktor).toHaveLength(1)
    expect(faktor[0].stufe).toBe('fehler')
    expect(faktor[0].ids).toEqual(['a'])
  })

  it('Abhilfe nennt nie einen Schalter, den der Korrekturlauf nicht stellt', () => {
    const m = planPruefen([zeilen[1]], { hinweise: [{ stufe: 'warnung', text: 'Abformung fehlt', abhilfe: ['abformung', 'bonus', 'versorgungsart', 'reparatur.art'] }, { stufe: 'warnung', text: 'Bonus prüfen', abhilfe: ['bonus', 'haertefall'] }] })
    expect(m.find((x) => x.text === 'Abformung fehlt')?.abhilfe).toEqual(['abformung'])
    expect(m.find((x) => x.text === 'Bonus prüfen')?.abhilfe).toBeUndefined()
  })
})
