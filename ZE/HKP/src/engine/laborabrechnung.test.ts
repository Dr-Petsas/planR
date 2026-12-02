import { describe, expect, it } from 'vitest'
import {
  auftragsnummerBilden, auftragsnummerGueltig, fremdlaborMitRechnung, laborXmlLesen, laborXmlSchreiben, leeresFremdlabor, materialArt,
  pruefziffer, rechnungsZeile,
} from './laborabrechnung'

const KOPF = { kommentar: 'Auftrag', laborname: 'Labor Test', herstellungsort: 'D Köln', abrechnungsbereich: 'NR', auftragsnummer: '471199-8122-ZE-12-1-4', mwstSatz: 7 }

describe('Laborabrechnungsdaten 4.5 (gemeinsamer Kern)', () => {
  it('Prüfziffer nach dem KZBV-Beispiel', () => {
    expect(pruefziffer('471199-8122-ZE-12-1-')).toBe('4')
    expect(auftragsnummerGueltig('471199-8122-ZE-12-1-4')).toBe(true)
  })

  it('Auftragsnummer: Standort aus Zahnarzt-Nr. und PLZ, Plankennung, Prüfziffer', () => {
    const an = auftragsnummerBilden({ zahnarztNr: '123456', plz: '80331', patient: { name: 'Muster', vorname: 'M', geburtsdatum: '1970-01-01' }, planId: 'KV20260001', laufendeNr: 2 })
    expect(an).toMatch(/^563101-[A-Z0-9]+-ZE-KV20260001-2-\d$/)
    expect(auftragsnummerGueltig(an)).toBe(true)
    expect(auftragsnummerBilden({ zahnarztNr: '', plz: '', patient: { name: '', vorname: '', geburtsdatum: '' }, planId: '', laufendeNr: 0 })).toMatch(/^000001-[A-Z0-9]+-ZE-1-1-\d$/)
  })

  it('Rundreise: geschriebener Auftrag wird ohne Fehler und Warnung wieder gelesen', () => {
    const xml = laborXmlSchreiben(KOPF, [
      { art: 'BEL', nummer: '21', text: 'Modell', einzelpreis: 12.5, anzahl: 2 },
      { art: 'NBL', text: '2281 Krone Keramik <vollanatomisch>', einzelpreis: 180, anzahl: 1 },
      { art: materialArt('Goldlegierung', 55.1), text: 'Goldlegierung', einzelpreis: 55.1, anzahl: 2.5 },
      { art: materialArt('Nachlass', -10), text: 'Nachlass', einzelpreis: -10, anzahl: 1 },
    ])
    expect(xml).toContain('<Position Art="BEL" Nummer="0021" Beschreibung="Modell" Einzelpreis="1250" Menge="2000"/>')
    expect(xml).toContain('Herstellungsort="D-Köln"')
    const x = laborXmlLesen(xml)
    expect(x.fehler).toEqual([])
    expect(x.warnungen).toEqual([])
    expect(x.positionen.map((p) => [p.art, p.betrag])).toEqual([['BEL', 25], ['NBL', 180], ['EDM', 137.75], ['RBT', -10]])
    expect(x.netto).toBe(332.75)
    expect(x.mwst).toBe(23.29)
  })

  it('Rechnungszeile: BEL mit Nummer, NBL mit der BEB-Nummer aus dem Text, Rabatt als negatives Material', () => {
    const x = laborXmlLesen(laborXmlSchreiben(KOPF, [
      { art: 'BEL', nummer: '0010', text: 'Modell', einzelpreis: 9, anzahl: 1 },
      { art: 'NBL', text: '2281 Krone Keramik', einzelpreis: 180, anzahl: 1 },
      { art: 'NBL', text: 'Sonderleistung', einzelpreis: 20, anzahl: 1 },
      { art: 'RBT', text: 'Nachlass', einzelpreis: -10, anzahl: 1 },
    ]))
    expect(x.positionen.map(rechnungsZeile)).toEqual([
      { ebene: 'BEL', nr: '0010', text: 'Modell', preis: 9, anzahl: 1 },
      { ebene: 'BEB', nr: '2281', text: 'Krone Keramik', preis: 180, anzahl: 1 },
      { ebene: 'BEB', nr: '', text: 'Sonderleistung', preis: 20, anzahl: 1 },
      { ebene: 'MAT', nr: '', preis: -10, anzahl: 1, text: 'Rabatt: Nachlass' },
    ])
  })

  it('Rechnung am Fremdlabor des Plans: Name aus der Datei, eine schon vergebene Auftragsnummer bleibt', () => {
    const x = laborXmlLesen(laborXmlSchreiben(KOPF, [{ art: 'NBL', text: '2281 Krone', einzelpreis: 100, anzahl: 1 }]))
    const fl = fremdlaborMitRechnung({ ...leeresFremdlabor(), auftragsnummer: 'A-1' }, x, 'rechnung.xml')
    expect(fl.name).toBe('Labor Test')
    expect(fl.auftragsnummer).toBe('A-1')
    expect(fl.import).toMatchObject({ datei: 'rechnung.xml', netto: 100, mwst: 7, brutto: 107, abrechnungsbereich: 'NR' })
  })
})
