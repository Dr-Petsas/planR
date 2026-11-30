import { describe, expect, it } from 'vitest'
import { zaehlungSicher, zaehlungText } from './pvsZaehlung'
import vorlage from './testdaten/pvsZaehlung.json'

/** Antwort, wie die Bridge sie liefert (gekürzt). Erfundene Zahlen. */
const antwort = () => ({
  fassung: 3,
  mindestzahl: 5,
  praxisordner: 4,
  tabellen: [{
    tabelle: 'HKPPLAN', vorhanden: true, zuGross: false, saetze: 417, geloescht: 'wenige' as number | string,
    felder: [{ feld: 'WNA', art: 'C', laenge: 1 }, { feld: 'ANTRAGNR', art: 'C', laenge: 30 }],
    fehlen: ['GA'], weitereFelder: 3, weitere: [{ art: 'C', laenge: 25 }, { art: 'D', laenge: 8 }, { art: 'N', laenge: 6 }],
  }, {
    tabelle: 'GUIDDAT', vorhanden: true, zuGross: false, saetze: 260, geloescht: 0,
    felder: [{ feld: 'PNR', art: 'C', laenge: 50 }, { feld: 'DATA', art: 'M', laenge: 4 }],
    fehlen: [], weitereFelder: 1, weitere: [{ art: 'C', laenge: 6 }],
  }],
  plaene: {
    aktiv: 417,
    werte: [{ feld: 'WNA', werte: [{ wert: 'N', anzahl: 380 }], selten: ['form:AA9', 'leer'], seltenMit: ['J'], seltenAnzahl: 37 as number | string }],
    belegt: [{ feld: 'ANTRAG', anzahl: 300 as number | string }, { feld: 'GUTACHTER', anzahl: 'wenige' }, { feld: 'ZUSCHUSS', anzahl: 'fastAlle' }],
    gruppen: {
      merkmale: ['abrechnung', 'zuschuss', 'antrag', 'wna', 'ehkp', 'antragsnummer', 'ursprung', 'eingliederung', 'gutachter', 'alter'],
      zeilen: [
        { abrechnung: false, zuschuss: true, antrag: true, wna: 'N', ehkp: 'J', antragsnummer: true, ursprung: false, eingliederung: false, gutachter: false, alter: 'bis3Monate', anzahl: 41 as number | string },
        { abrechnung: false as boolean | null, zuschuss: null, antrag: null, wna: null, ehkp: null, antragsnummer: null, ursprung: null, eingliederung: null, gutachter: null, alter: null, anzahl: 6 },
        { abrechnung: null, zuschuss: null, antrag: null, wna: null, ehkp: null, antragsnummer: null, ursprung: null, eingliederung: null, gutachter: null, alter: null, anzahl: 7 },
      ],
    },
    ehealth: {
      merkmale: ['dokumentStatus', 'antwortStatus', 'zuschuss', 'wna', 'abrechnung', 'antworten', 'dokument', 'antragsnummer', 'ehkp'],
      zeilen: [{ dokumentStatus: 'V', antwortStatus: 'ÄA', zuschuss: true, wna: 'N', abrechnung: false, antworten: 'eins', dokument: 'gesendet', antragsnummer: true, ehkp: 'J', anzahl: 150 }],
    },
  },
  antworten: {
    aktiv: 405,
    gruppen: { merkmale: ['type', 'subtype', 'status', 'verarb'], zeilen: [{ type: '4', subtype: '0', status: 'G', verarb: 'J', anzahl: 9 }] },
    verbindung: { merkmale: ['type', 'status', 'dokumente', 'weg', 'dokumentType'], zeilen: [{ type: '4', status: 'G', dokumente: 'eins', weg: 'pkAntwort', dokumentType: '4', anzahl: 9 }] },
    folgen: { merkmale: ['von', 'nach'], zeilen: [{ von: 'A', nach: 'G', anzahl: 6 }] },
    jePlan: { eins: 190, zwei: 5, drei: 0, mehr: 'wenige' as number | string },
  },
  dokumente: {
    aktiv: 260,
    antwort: { merkmale: ['type', 'antwort'], zeilen: [{ type: '4', antwort: true, anzahl: 86 }, { type: '4', antwort: false, anzahl: 14 }] },
    praxis: { merkmale: ['praxis', 'type', 'antwort'], zeilen: [{ praxis: '1', type: '4', antwort: true, anzahl: 86 }, { praxis: '1', type: '4', antwort: false, anzahl: 14 }] },
    quartal: { merkmale: ['praxis', 'type', 'quartal'], zeilen: [{ praxis: '1', type: '4', quartal: 'aktuell', anzahl: 14 }, { praxis: '1', type: '4', quartal: 'frueher', anzahl: 86 }] },
    quartalStatus: {
      merkmale: ['praxis', 'type', 'quartal', 'status', 'antwortStatus'],
      zeilen: [{ praxis: '1', type: '4', quartal: 'aktuell', status: 'G', antwortStatus: 'G', anzahl: 9 }, { praxis: null, type: null, quartal: null, status: null, antwortStatus: null, anzahl: 91 }],
    },
    form: { merkmale: ['type', 'pnr'], zeilen: [{ type: '4', pnr: 'form:9999', anzahl: 100 }] },
    verbindung: { merkmale: ['type', 'subtype', 'pnr', 'patient'], zeilen: [{ type: '4', subtype: '0', pnr: 'plan', patient: true, anzahl: 100 }] },
    bezug: { merkmale: ['type', 'dokuref', 'bezugType', 'verweise', 'stornoref'], zeilen: [{ type: '4', dokuref: 'leer', bezugType: 'kein', verweise: 'kein', stornoref: 'leer', anzahl: 100 }] },
    jePlan: { eins: 90, zwei: 5, drei: 0, mehr: 0 },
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

  it('lässt die Antwort durch, die die Bridge in ihren Tests aus erfundenen Daten liefert (dieselbe Datei prüft DsWinZaehlungTests)', () => {
    expect(vorlage.fassung).toBe(3)
    expect(zaehlungSicher(vorlage)).toBe(true)
    // Die Vorlage trägt jede Tabelle der Antwort; fehlte PlanR ein Schlüssel, fiele die echte Antwort in der Praxis durch.
    expect(Object.keys(vorlage.dokumente)).toEqual(['aktiv', 'werte', 'belegt', 'stand', 'antwort', 'praxis', 'quartal', 'quartalStatus', 'form', 'verbindung', 'gruppen', 'filter', 'alter', 'antwortVerbindung', 'bezug', 'gegenPlan', 'jePlan'])
    expect(Object.keys(vorlage.antworten)).toEqual(['aktiv', 'werte', 'belegt', 'gruppen', 'verbindung', 'gegenPlan', 'folgen', 'jePlan'])
    expect(Object.keys(vorlage.plaene)).toEqual(['aktiv', 'werte', 'belegt', 'gruppen', 'ehealth'])
  })

  it('ein Name, eine Nummer als Text oder ein Datum an irgendeiner Stelle: die ganze Antwort fällt durch', () => {
    for (const fremd of ['Beispiel', 'Erika Beispiel', '4711', '17.04.1963', '1963-04-17', 'Z77123456789012345', 'form:Beispiel', 'form:', 'form:99999999999', 'ab1', 'é', 'A-', 'Äb1']) {
      expect(zaehlungText(fremd), fremd).toBe(false)
      expect(zaehlungSicher(mit((a) => { a.plaene.werte[0].selten.push(fremd) })), fremd).toBe(false)
      expect(zaehlungSicher(mit((a) => { a.plaene.werte[0].seltenMit.push(fremd) })), fremd).toBe(false)
      expect(zaehlungSicher(mit((a) => { a.plaene.gruppen.zeilen[0].wna = fremd })), fremd).toBe(false)
      expect(zaehlungSicher(mit((a) => { a.tabellen[0].tabelle = fremd })), fremd).toBe(false)
      expect(zaehlungSicher(mit((a) => { a.tabellen[0].felder[0].feld = fremd })), fremd).toBe(false)
      expect(zaehlungSicher(mit((a) => { a.tabellen[0].weitere[0].art = fremd })), fremd).toBe(false)
      expect(zaehlungSicher(mit((a) => { a.dokumente.verbindung.zeilen[0].pnr = fremd })), fremd).toBe(false)
      expect(zaehlungSicher(mit((a) => { a.dokumente.form.zeilen[0].pnr = fremd })), fremd).toBe(false)
      expect(zaehlungSicher(mit((a) => { a.antworten.verbindung.zeilen[0].weg = fremd })), fremd).toBe(false)
    }
  })

  it('ein Schlüssel, den die Abfrage nicht kennt, fällt durch (ein Feldinhalt als Schlüssel)', () => {
    expect(zaehlungSicher({ ...antwort(), patienten: 30 })).toBe(false)
    expect(zaehlungSicher(mit((a) => { (a.antworten.jePlan as Record<string, unknown>)['Beispiel'] = 10 }))).toBe(false)
    expect(zaehlungSicher(mit((a) => { (a.plaene.gruppen.zeilen[0] as Record<string, unknown>).name = 'J' }))).toBe(false)
    // Ein Feldname der übrigen Felder steht nicht da, nur Art und Länge.
    expect(zaehlungSicher(mit((a) => { (a.tabellen[1].weitere[0] as Record<string, unknown>).feld = 'SIGNTIME' }))).toBe(false)
    // Schlüssel der früheren Fassungen (Anhänge, Verlauf) kennt die Abfrage nicht mehr.
    for (const alt of ['memo', 'verlauf', 'sucheVollstaendig', 'gesuchteNummern', 'antworten2', 'dokumente2']) expect(zaehlungSicher({ ...antwort(), [alt]: 0 }), alt).toBe(false)
  })

  it('Zahlen sind nur ganze Anzahlen und stehen nur dort, wo gezählt wird', () => {
    expect(zaehlungSicher(mit((a) => { a.plaene.aktiv = -1 }))).toBe(false)
    expect(zaehlungSicher(mit((a) => { a.plaene.aktiv = 12.5 }))).toBe(false)
    expect(zaehlungSicher(mit((a) => { a.plaene.aktiv = Number.NaN }))).toBe(false)
    expect(zaehlungSicher(mit((a) => { a.plaene.aktiv = 19630417 }))).toBe(false)
    // Eine Plannummer als Zahl in einem Merkmal oder in einer Liste.
    expect(zaehlungSicher(mit((a) => { (a.dokumente.verbindung.zeilen[0] as Record<string, unknown>).pnr = 5748 }))).toBe(false)
    expect(zaehlungSicher(mit((a) => { (a.dokumente.form.zeilen[0] as Record<string, unknown>).pnr = 5748 }))).toBe(false)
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
      expect(zaehlungSicher(mit((a) => { a.antworten.jePlan.mehr = klein })), `mehr ${klein}`).toBe(false)
      expect(zaehlungSicher(mit((a) => { a.dokumente.jePlan.drei = klein })), `jePlan ${klein}`).toBe(false)
      expect(zaehlungSicher(mit((a) => { a.dokumente.antwort.zeilen[1].anzahl = klein })), `ohne Antwort ${klein}`).toBe(false)
      expect(zaehlungSicher(mit((a) => { a.plaene.gruppen.zeilen[2].anzahl = klein })), `Rest ${klein}`).toBe(false)
    }
    // Der Aufbau der Tabellen zählt keine Pläne: Praxisordner, Feldlänge, Zahl der übrigen Felder.
    expect(zaehlungSicher(mit((a) => { a.praxisordner = 1; a.tabellen[0].weitereFelder = 1; a.tabellen[0].weitere[0].laenge = 1 }))).toBe(true)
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
    for (const ok of ['J', 'N', '0', '12', 'aG', 'ÄA', 'ü', 'ß', 'leer', 'kein', 'form:999', 'form:AA?9', 'form:99?99?99+', 'bis3Jahre', 'HKPPLAN', 'GUIDDAT', 'gesendet', 'plannummer', 'pkAntwort', 'zwei']) expect(zaehlungText(ok), ok).toBe(true)
    for (const weg of ['GUIDDAT_SWS', 'EHKPSTATUS', 'ohneDatei', 'xml', 'base64', 'ehkpStatus']) expect(zaehlungText(weg), weg).toBe(false)
  })
})
