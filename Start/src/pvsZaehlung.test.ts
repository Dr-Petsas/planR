import { describe, expect, it } from 'vitest'
import { zaehlungSicher, zaehlungText } from './pvsZaehlung'

/** Antwort, wie die Bridge sie liefert (gekürzt). Erfundene Zahlen. */
const antwort = () => ({
  fassung: 2,
  mindestzahl: 5,
  praxisordner: 4,
  tabellen: [{
    tabelle: 'HKPPLAN', vorhanden: true, saetze: 417, geloescht: 'wenige' as number | string,
    felder: [{ feld: 'WNA', art: 'C', laenge: 1 }, { feld: 'ANTRAGNR', art: 'C', laenge: 30 }],
    fehlen: ['GA'], weitereFelder: 3,
  }, {
    tabelle: 'GUIDDAT', vorhanden: true, saetze: 260, geloescht: 0,
    felder: [{ feld: 'PNR', art: 'C', laenge: 50 }, { feld: 'DATA', art: 'M', laenge: 4 }],
    fehlen: [], weitereFelder: 22,
  }],
  plaene: {
    aktiv: 417,
    werte: [{ feld: 'WNA', werte: [{ wert: 'N', anzahl: 380 }], selten: ['form:AA9', 'leer'], seltenMit: ['J'], seltenAnzahl: 37 as number | string }],
    belegt: [{ feld: 'ANTRAG', anzahl: 300 as number | string }, { feld: 'GUTACHTER', anzahl: 'wenige' }, { feld: 'E_DATUM', anzahl: 'fastAlle' }],
    gruppen: {
      merkmale: ['abrechnung', 'zuschuss', 'antrag', 'wna', 'ehkp', 'ehkpStatus', 'antragsnummer', 'ursprung', 'eingliederung', 'gutachter', 'alter'],
      zeilen: [
        { abrechnung: false, zuschuss: true, antrag: true, wna: 'N', ehkp: 'J', ehkpStatus: '3', antragsnummer: true, ursprung: false, eingliederung: false, gutachter: false, alter: 'bis3Monate', anzahl: 41 as number | string },
        { abrechnung: false as boolean | null, zuschuss: null, antrag: null, wna: null, ehkp: null, ehkpStatus: null, antragsnummer: null, ursprung: null, eingliederung: null, gutachter: null, alter: null, anzahl: 6 },
        { abrechnung: null, zuschuss: null, antrag: null, wna: null, ehkp: null, ehkpStatus: null, antragsnummer: null, ursprung: null, eingliederung: null, gutachter: null, alter: null, anzahl: 7 },
      ],
    },
    ehealth: {
      merkmale: ['abrechnung', 'zuschuss', 'wna', 'antwortStatus', 'antwortType', 'dokument', 'dokumentStatus', 'antragsnummer', 'ehkp'],
      zeilen: [{ abrechnung: false, zuschuss: true, wna: 'N', antwortStatus: 'ÄA', antwortType: '4', dokument: 'gesendet', dokumentStatus: 'V', antragsnummer: true, ehkp: 'J', anzahl: 150 }],
    },
  },
  verlauf: { aktiv: 900, ohnePlan: 0, eintraegeJePlan: { eins: 10, zwei: 200, drei: 100, mehr: 'wenige' as number | string }, folgen: { merkmale: ['von', 'nach'], zeilen: [{ von: '1', nach: '3', anzahl: 250 }] } },
  antworten: {
    aktiv: 405, mitPlan: 0, sucheVollstaendig: true, gesuchteNummern: 205,
    memo: { merkmale: ['type', 'data', 'mailbody'], zeilen: [{ type: '4', data: 'xml', mailbody: 'mail', anzahl: 221 }] },
    gegenPlan: { merkmale: ['type', 'status', 'treffer', 'zuschuss', 'wna', 'abrechnung', 'subtype', 'verarb'], zeilen: [{ type: '4', status: 'G', treffer: 'antragsnummer', zuschuss: true, wna: 'N', abrechnung: false, subtype: '0', verarb: 'J', anzahl: 9 }] },
  },
  dokumente: {
    aktiv: 260,
    pnr: { feld: 'PNR', werte: [{ wert: 'form:A9999999+', anzahl: 200 }], selten: [], seltenMit: [], seltenAnzahl: 0 },
    verbindung: { merkmale: ['type', 'subtype', 'pnr', 'inhalt', 'data', 'patient'], zeilen: [{ type: '4', subtype: '0', pnr: 'antragsnummer', inhalt: 'kein', data: 'leer', patient: true, anzahl: 200 }] },
    jePlan: { eins: 190, zwei: 5, drei: 0, mehr: 0 },
  },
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
    for (const fremd of ['Beispiel', 'Erika Beispiel', '4711', '17.04.1963', '1963-04-17', 'Z77123456789012345', 'form:Beispiel', 'form:', 'form:99999999999', 'ab1', 'é', 'A-', 'Äb1']) {
      expect(zaehlungText(fremd), fremd).toBe(false)
      expect(zaehlungSicher(mit((a) => { a.plaene.werte[0].selten.push(fremd) })), fremd).toBe(false)
      expect(zaehlungSicher(mit((a) => { a.plaene.werte[0].seltenMit.push(fremd) })), fremd).toBe(false)
      expect(zaehlungSicher(mit((a) => { a.plaene.gruppen.zeilen[0].wna = fremd })), fremd).toBe(false)
      expect(zaehlungSicher(mit((a) => { a.tabellen[0].tabelle = fremd })), fremd).toBe(false)
      expect(zaehlungSicher(mit((a) => { a.tabellen[0].felder[0].feld = fremd })), fremd).toBe(false)
      expect(zaehlungSicher(mit((a) => { a.dokumente.verbindung.zeilen[0].pnr = fremd })), fremd).toBe(false)
      expect(zaehlungSicher(mit((a) => { a.antworten.memo.zeilen[0].data = fremd })), fremd).toBe(false)
    }
  })

  it('ein Schlüssel, den die Abfrage nicht kennt, fällt durch (ein Feldinhalt als Schlüssel)', () => {
    expect(zaehlungSicher({ ...antwort(), patienten: 30 })).toBe(false)
    expect(zaehlungSicher(mit((a) => { (a.verlauf.eintraegeJePlan as Record<string, unknown>)['Beispiel'] = 10 }))).toBe(false)
    expect(zaehlungSicher(mit((a) => { (a.plaene.gruppen.zeilen[0] as Record<string, unknown>).name = 'J' }))).toBe(false)
  })

  it('Zahlen sind nur ganze Anzahlen und stehen nur dort, wo gezählt wird', () => {
    expect(zaehlungSicher(mit((a) => { a.plaene.aktiv = -1 }))).toBe(false)
    expect(zaehlungSicher(mit((a) => { a.plaene.aktiv = 12.5 }))).toBe(false)
    expect(zaehlungSicher(mit((a) => { a.plaene.aktiv = Number.NaN }))).toBe(false)
    expect(zaehlungSicher(mit((a) => { a.plaene.aktiv = 19630417 }))).toBe(false)
    // Eine Plannummer als Zahl in einem Merkmal oder in einer Liste.
    expect(zaehlungSicher(mit((a) => { (a.dokumente.verbindung.zeilen[0] as Record<string, unknown>).pnr = 4711 }))).toBe(false)
    expect(zaehlungSicher(mit((a) => { (a.plaene.werte[0].selten as unknown[]).push(4711) }))).toBe(false)
    expect(zaehlungSicher(mit((a) => { (a.tabellen[0].fehlen as unknown[]).push(47) }))).toBe(false)
  })

  it('keine Anzahl zwischen 1 und 4, an keiner Stelle', () => {
    for (const klein of [1, 2, 3, 4]) {
      expect(zaehlungSicher(mit((a) => { a.plaene.aktiv = klein })), `aktiv ${klein}`).toBe(false)
      expect(zaehlungSicher(mit((a) => { a.tabellen[0].saetze = klein })), `saetze ${klein}`).toBe(false)
      expect(zaehlungSicher(mit((a) => { a.tabellen[0].geloescht = klein })), `geloescht ${klein}`).toBe(false)
      expect(zaehlungSicher(mit((a) => { a.plaene.werte[0].seltenAnzahl = klein })), `seltenAnzahl ${klein}`).toBe(false)
      expect(zaehlungSicher(mit((a) => { a.plaene.belegt[0].anzahl = klein })), `belegt ${klein}`).toBe(false)
      expect(zaehlungSicher(mit((a) => { a.verlauf.eintraegeJePlan.mehr = klein })), `mehr ${klein}`).toBe(false)
      expect(zaehlungSicher(mit((a) => { a.antworten.mitPlan = klein })), `mitPlan ${klein}`).toBe(false)
      expect(zaehlungSicher(mit((a) => { a.antworten.gesuchteNummern = klein })), `gesuchteNummern ${klein}`).toBe(false)
      expect(zaehlungSicher(mit((a) => { a.dokumente.jePlan.drei = klein })), `jePlan ${klein}`).toBe(false)
      expect(zaehlungSicher(mit((a) => { a.plaene.gruppen.zeilen[2].anzahl = klein })), `Rest ${klein}`).toBe(false)
    }
    // Der Aufbau der Tabellen zählt keine Pläne: Praxisordner, Feldlänge, Zahl der übrigen Felder.
    expect(zaehlungSicher(mit((a) => { a.praxisordner = 1; a.tabellen[0].weitereFelder = 1 }))).toBe(true)
    // Null ist keine kleine Anzahl: „kommt nicht vor“ darf dastehen.
    expect(zaehlungSicher(mit((a) => { a.plaene.werte[0].seltenAnzahl = 0; a.tabellen[0].geloescht = 0 }))).toBe(true)
  })

  it('„wenige“ und „fastAlle“ stehen nur an der Stelle einer Anzahl', () => {
    expect(zaehlungSicher(mit((a) => { a.plaene.gruppen.zeilen[0].wna = 'wenige' }))).toBe(false)
    expect(zaehlungSicher(mit((a) => { a.plaene.werte[0].selten.push('fastAlle') }))).toBe(false)
    expect(zaehlungSicher(mit((a) => { a.tabellen[0].tabelle = 'wenige' }))).toBe(false)
    expect(zaehlungSicher(mit((a) => { a.plaene.werte[0].seltenAnzahl = 'wenige' }))).toBe(true)
  })

  it('unter der Mindestzahl steht kein einzelner Wert und keine Kombination', () => {
    expect(zaehlungSicher(mit((a) => { a.plaene.werte[0].werte[0].anzahl = 4 }))).toBe(false)
    expect(zaehlungSicher(mit((a) => { (a.plaene.werte[0].werte[0] as Record<string, unknown>).anzahl = 'wenige' }))).toBe(false)
    expect(zaehlungSicher(mit((a) => { a.plaene.gruppen.zeilen[0].anzahl = 4 }))).toBe(false)
    expect(zaehlungSicher(mit((a) => { a.plaene.gruppen.zeilen[0].anzahl = 'wenige' }))).toBe(false)
    expect(zaehlungSicher(mit((a) => { a.plaene.gruppen.zeilen[2].anzahl = 'wenige' as unknown as number }))).toBe(true)
    expect(zaehlungSicher(mit((a) => { a.plaene.gruppen.zeilen[2].anzahl = 'wenige' as unknown as number; a.plaene.gruppen.zeilen[2].abrechnung = false as unknown as null }))).toBe(false)
    expect(zaehlungSicher(mit((a) => { delete (a.plaene.gruppen.zeilen[0] as Record<string, unknown>).anzahl }))).toBe(false)
    expect(zaehlungSicher(mit((a) => { a.mindestzahl = 1 }))).toBe(false)
    expect(zaehlungSicher(mit((a) => { a.mindestzahl = 10 }))).toBe(false)
  })

  it('alles, was keine Zählung ist, fällt durch', () => {
    for (const x of [null, undefined, 'leer', 5, [], [antwort()], {}, { items: [] }, { mindestzahl: '5' }]) expect(zaehlungSicher(x)).toBe(false)
  })

  it('die Antwort der ersten Fassung mit kleinen Zahlen fällt durch', () => {
    const alt = {
      mindestzahl: 5, praxisordner: 4,
      plaene: { aktiv: 7800, werte: [{ feld: 'EXML', werte: [{ wert: 'N', anzahl: 4672 }, { wert: 'leer', anzahl: 3127 }], selten: ['J'], seltenAnzahl: 1 }] },
    }
    expect(zaehlungSicher(alt)).toBe(false)
    expect(zaehlungSicher({ ...alt, plaene: { ...alt.plaene, werte: [{ ...alt.plaene.werte[0], seltenAnzahl: 0, selten: [] }] } })).toBe(true)
  })

  it('Kennzeichen und Formen sind erlaubt, auch ein Kennzeichen mit Umlaut', () => {
    for (const ok of ['J', 'N', '0', '12', 'aG', 'ÄA', 'ü', 'ß', 'leer', 'kein', 'form:999', 'form:AA?9', 'form:99?99?99+', 'bis3Jahre', 'HKPPLAN', 'GUIDDAT_SWS', 'ehkpStatus', 'gesendet', 'ohneDatei']) expect(zaehlungText(ok), ok).toBe(true)
  })
})
