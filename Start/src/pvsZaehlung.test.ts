import { describe, expect, it } from 'vitest'
import { zaehlungSicher, zaehlungText } from './pvsZaehlung'

/** Antwort, wie die Bridge sie liefert (gekürzt). Erfundene Zahlen. */
const antwort = () => ({
  mindestzahl: 5,
  praxisordner: 1,
  tabellen: [{
    tabelle: 'HKPPLAN', vorhanden: true, saetze: 420, geloescht: 3,
    felder: [{ feld: 'WNA', art: 'C', laenge: 1 }, { feld: 'ANTRAGNR', art: 'C', laenge: 30 }],
    fehlen: ['GA'], weitereFelder: 225,
  }],
  plaene: {
    aktiv: 417,
    werte: [{ feld: 'WNA', werte: [{ wert: 'N', anzahl: 380 }, { wert: 'J', anzahl: 35 }], selten: ['leer', 'form:AA9'], seltenAnzahl: 2 }],
    belegt: [{ feld: 'ANTRAG', anzahl: 300 }, { feld: 'GUTACHTER', anzahl: 2 }],
    gruppen: {
      merkmale: ['abrechnung', 'zuschuss', 'antrag', 'wna', 'ehkp', 'ehkpStatus', 'antragsnummer', 'ursprung', 'eingliederung', 'gutachter', 'alter'],
      zeilen: [
        { abrechnung: false, zuschuss: true, antrag: true, wna: 'N', ehkp: 'J', ehkpStatus: '3', antragsnummer: true, ursprung: false, eingliederung: false, gutachter: false, alter: 'bis3Monate', anzahl: 41 },
        { abrechnung: false, zuschuss: null, antrag: null, wna: null, ehkp: null, ehkpStatus: null, antragsnummer: null, ursprung: null, eingliederung: null, gutachter: null, alter: null, anzahl: 6 },
        { abrechnung: null, zuschuss: null, antrag: null, wna: null, ehkp: null, ehkpStatus: null, antragsnummer: null, ursprung: null, eingliederung: null, gutachter: null, alter: null, anzahl: 2 },
      ],
    },
  },
  verlauf: { aktiv: 900, ohnePlan: 0, eintraegeJePlan: { eins: 10, zwei: 200, drei: 100, mehr: 4 }, folgen: { merkmale: ['von', 'nach'], zeilen: [{ von: '1', nach: '3', anzahl: 250 }] } },
})

const mit = (aendern: (a: ReturnType<typeof antwort>) => void) => {
  const a = antwort()
  aendern(a)
  return a
}

describe('Zählabfrage der Kassenstände: PlanR gibt nur Anzahlen und Kennzeichen weiter', () => {
  it('lässt die Antwort der Bridge durch', () => {
    expect(zaehlungSicher(antwort())).toBe(true)
  })

  it('ein Name, eine Nummer als Text oder ein Datum an irgendeiner Stelle: die ganze Antwort fällt durch', () => {
    for (const fremd of ['Beispiel', 'Erika Beispiel', '4711', '17.04.1963', '1963-04-17', 'Z77123456789012345', 'form:Beispiel', 'form:', 'form:99999999999', 'ab1', 'ä', 'A-']) {
      expect(zaehlungText(fremd), fremd).toBe(false)
      expect(zaehlungSicher(mit((a) => { a.plaene.werte[0].selten.push(fremd) })), fremd).toBe(false)
      expect(zaehlungSicher(mit((a) => { a.plaene.gruppen.zeilen[0].wna = fremd })), fremd).toBe(false)
      expect(zaehlungSicher(mit((a) => { a.tabellen[0].tabelle = fremd })), fremd).toBe(false)
      expect(zaehlungSicher(mit((a) => { a.tabellen[0].felder[0].feld = fremd })), fremd).toBe(false)
    }
  })

  it('ein Schlüssel, den die Abfrage nicht kennt, fällt durch (ein Feldinhalt als Schlüssel)', () => {
    expect(zaehlungSicher({ ...antwort(), patienten: 3 })).toBe(false)
    expect(zaehlungSicher(mit((a) => { (a.verlauf.eintraegeJePlan as Record<string, number>)['Beispiel'] = 1 }))).toBe(false)
    expect(zaehlungSicher(mit((a) => { (a.plaene.gruppen.zeilen[0] as Record<string, unknown>).name = 'J' }))).toBe(false)
  })

  it('Zahlen sind nur ganze Anzahlen', () => {
    expect(zaehlungSicher(mit((a) => { a.plaene.aktiv = -1 }))).toBe(false)
    expect(zaehlungSicher(mit((a) => { a.plaene.aktiv = 12.5 }))).toBe(false)
    expect(zaehlungSicher(mit((a) => { a.plaene.aktiv = Number.NaN }))).toBe(false)
    expect(zaehlungSicher(mit((a) => { a.plaene.aktiv = 19630417 }))).toBe(false)
  })

  it('unter der Mindestzahl steht kein einzelner Wert und keine Kombination', () => {
    expect(zaehlungSicher(mit((a) => { a.plaene.werte[0].werte[1].anzahl = 4 }))).toBe(false)
    expect(zaehlungSicher(mit((a) => { a.plaene.gruppen.zeilen[0].anzahl = 4 }))).toBe(false)
    expect(zaehlungSicher(mit((a) => { a.plaene.gruppen.zeilen[2].abrechnung = false }))).toBe(false)
    expect(zaehlungSicher(mit((a) => { delete (a.plaene.gruppen.zeilen[0] as Record<string, unknown>).anzahl }))).toBe(false)
    expect(zaehlungSicher(mit((a) => { a.mindestzahl = 1 }))).toBe(false)
    expect(zaehlungSicher(mit((a) => { a.mindestzahl = 10 }))).toBe(false)
  })

  it('alles, was keine Zählung ist, fällt durch', () => {
    for (const x of [null, undefined, 'leer', 5, [], [antwort()], {}, { items: [] }, { mindestzahl: '5' }]) expect(zaehlungSicher(x)).toBe(false)
  })

  it('Kennzeichen und Formen sind erlaubt', () => {
    for (const ok of ['J', 'N', '0', '12', 'aG', 'leer', 'kein', 'form:999', 'form:AA?9', 'form:99?99?99+', 'bis3Jahre', 'HKPPLAN', 'ehkpStatus']) expect(zaehlungText(ok), ok).toBe(true)
  })
})
