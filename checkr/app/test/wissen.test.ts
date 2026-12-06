import { describe, expect, it } from 'vitest'
import { betragCent, gebuehrPruefen, nummerTeile } from '../src/wissen/gebuehren.ts'
import { passt, wissenLaden, zitierbar } from '../src/wissen/laden.ts'
import { suchen, woerter } from '../src/wissen/suche.ts'
import { zitatText } from '../src/wissen/zitat.ts'

const w = wissenLaden()

describe('Wissen laden', () => {
  it('lädt alle Dateien mit eindeutigen ids', () => {
    expect(w.eintraege.length).toBeGreaterThan(1000)
    expect(w.nachId.size).toBe(w.eintraege.length)
    expect(w.datei.get('E-FAKTOR-BEGRUENDUNG')).toBe('einwaende')
  })

  it('zitierbar: belegt ja, unsicher nie, veraltete und offene Urteile nie, aufgehobene Beschlüsse nie', () => {
    expect(zitierbar(w.nachId.get('R-GOZ-5-2'))).toBe(true)
    const unsicher = w.eintraege.find((e) => e.sicherheit === 'unsicher')!
    expect(zitierbar(unsicher)).toBe(false)
    const veraltet = w.eintraege.find((e) => e.art === 'urteil' && e.veraltet === true && e.sicherheit !== 'unsicher')
    if (veraltet) expect(zitierbar(veraltet)).toBe(false)
    const offen = w.eintraege.find((e) => e.art === 'urteil' && e.ergebnis === 'offen' && e.sicherheit === 'belegt')
    if (offen) expect(zitierbar(offen)).toBe(false)
    expect(zitierbar(w.nachId.get('B-45'))).toBe(false)
    const sek = w.eintraege.find((e) => e.sicherheit === 'nur_sekundaerquelle')!
    expect(zitierbar(sek)).toBe(true)
  })

  it('passt: VVG nicht bei Beihilfe, Landesregeln nur im eigenen Land', () => {
    expect(passt(w.nachId.get('R-VVG-202')!, 'Beihilfe', 'Bund', w)).toBe(false)
    expect(passt(w.nachId.get('R-VVG-202')!, 'PKV', null, w)).toBe(true)
    const bhNrw = w.eintraege.find((e) => e.art === 'beihilfe_regel' && e.land === 'NRW')!
    expect(passt(bhNrw, 'Beihilfe', 'NRW', w)).toBe(true)
    expect(passt(bhNrw, 'Beihilfe', 'Bayern', w)).toBe(false)
    expect(passt(bhNrw, 'PKV', null, w)).toBe(false)
    const bhBw = w.eintraege.find((e) => e.art === 'beihilfe_regel' && e.land === 'Baden-Württemberg')!
    expect(passt(bhBw, 'Beihilfe', 'BW', w)).toBe(true)
    // Muster § 202 VVG erbt die Geltung seiner Belege
    expect(passt(w.nachId.get('T-PATIENT-ANFRAGE-202')!, 'Beihilfe', 'Bund', w)).toBe(false)
    expect(passt(w.nachId.get('T-PATIENT-ANFRAGE-202')!, 'Zusatz', null, w)).toBe(true)
  })
})

describe('Zitate nur aus Datenbankfeldern', () => {
  it('Urteil mit Gericht, Datum, Aktenzeichen', () => {
    expect(zitatText(w.nachId.get('U-BGH-IV-ZR-278-01')!)).toBe('BGH, Urteil vom 12.03.2003, Az. IV ZR 278/01')
  })
  it('Beschluss mit Nummer, Gesetz mit Fundstelle', () => {
    expect(zitatText(w.nachId.get('B-07')!)).toBe('Beratungsforum für Gebührenordnungsfragen, Beschluss Nr. 7')
    expect(zitatText(w.nachId.get('R-GOZ-5-2')!)).toBe('GOZ § 5 Abs. 2')
  })
})

describe('Suche (Wortsuche, ohne Ollama)', () => {
  it('Wörter: Umlaute, Stoppwörter, Gebührennummern', () => {
    expect(woerter('Die Begründung für GOZ 2197 ist unzureichend')).toEqual(expect.arrayContaining(['begruend', 'goz', '2197']))
  })

  it('findet den Faktor-Einwand und filtert nach Kostenträger', async () => {
    const r = await suchen({ texte: ['Die Begründung für die Überschreitung des Schwellenwertes ist nicht patientenbezogen'], k: 5, filter: { kostentraeger: 'PKV', dateien: ['einwaende'] } }, w)
    expect(r.art).toBe('wort')
    expect(r.treffer.map((t) => t.eintrag.id)).toContain('E-FAKTOR-BEGRUENDUNG')
    const z = await suchen({ texte: ['Wartezeit Zahnstaffel Begrenzung'], k: 41, filter: { kostentraeger: 'Zusatz', dateien: ['einwaende'] } }, w)
    for (const t of z.treffer) expect(t.eintrag.kostentraeger as string[]).toContain('Zusatz')
  })

  it('Filter gebuehren_nr, Bereich und Sicherheit', async () => {
    const g = await suchen({ texte: ['Füllung Aufbau'], k: 50, filter: { gebuehren_nr: 'GOZ 2197' } }, w)
    expect(g.treffer.length).toBeGreaterThan(0)
    for (const t of g.treffer) expect(t.eintrag.gebuehren_nr).toContain('GOZ 2197')
    const b = await suchen({ texte: ['Mängel Krone Nachbesserung'], k: 50, filter: { bereich: 'maengelgutachten', dateien: ['gutachten_einwaende'] } }, w)
    for (const t of b.treffer) expect(t.eintrag.bereich).toBe('maengelgutachten')
    const alle = await suchen({ texte: ['Rechtsdienstleistung Praxis Widerspruch'], k: 2000 }, w)
    expect(alle.treffer.some((t) => t.eintrag.sicherheit === 'unsicher')).toBe(false)
  })
})

describe('Gebührenverzeichnis', () => {
  it('Formel wie README: GOZ 0010 2,3-fach = 12,94 €', () => {
    expect(betragCent(100, 'GOZ', 2.3)).toBe(1294)
  })
  it('Nummern zerlegen', () => {
    expect(nummerTeile('GOZ 2060a')).toEqual({ verzeichnis: 'GOZ', nummer: '2060', analog: true })
    expect(nummerTeile('GOÄ 5000')).toEqual({ verzeichnis: 'GOÄ', nummer: '5000', analog: false })
    expect(nummerTeile('Labor (§ 9 GOZ)')).toBeNull()
  })
  it('Rechnungsbetrag gegen Verzeichnis', () => {
    const gz = w.nachId.get('GZ-GOZ-2080')!
    expect(gebuehrPruefen(w, { nr: 'GOZ 2080', faktor: 2.3, anzahl: 1, betrag: gz.betrag_2_3 as number })!.abweichung).toBe(false)
    expect(gebuehrPruefen(w, { nr: 'GOZ 2080', faktor: 3.5, anzahl: 1, betrag: 111.42 })!.abweichung).toBe(true)
  })
})
