import { describe, expect, it } from 'vitest'
import { kalkulieren, positionen } from './berechnung'
import { auftragsnummerErzeugen, auftragsnummerGueltig, laborUmstellen, laborXmlErstellen, laborXmlLesen, laborXmlUebernehmen, rechnungVerwerfen } from './laborxml'
import { pvsPlaene } from './pvs'
import { neuerPlan, STANDARD_EINSTELLUNGEN } from '../planNeu'
import type { Einstellungen, Plan } from '../types'

/** Zirkonkrone an 26 und Brücke 14–16, Abdruck: Laborleistungen und Kronenmaterial */
function plan(extra: Partial<Plan> = {}): Plan {
  return {
    ...neuerPlan(1), abformung: 'abdruck',
    zaehne: { 14: { B: 'kw', TP: 'KM' }, 15: { B: 'f', TP: 'BM' }, 16: { B: 'kw', TP: 'KM' }, 26: { B: 'kw', TP: 'KM' } },
    ...extra,
  }
}
const E = STANDARD_EINSTELLUNGEN
const laborNr = (p: Plan, e: Einstellungen = E) => kalkulieren(p, e).labor.map((z) => `${z.ebene} ${z.nr}@${z.zahn}×${z.anzahl}=${z.betrag}`)

describe('Fremdlabor im Privat-ZE', () => {
  it('ohne Laborwahl rechnet der Plan wie bisher: alles Eigenlabor, keine Fremdlabor-Summe, kein Hinweis', () => {
    const k = kalkulieren(plan(), E)
    expect(k.labor.length).toBeGreaterThan(5)
    expect(k.labor.every((z) => z.labor === 'eigen')).toBe(true)
    expect(k.eigenNetto).toBe(k.summeLaborNetto)
    expect(k.eigenMwst).toBe(k.mwst)
    expect([k.fremdNetto, k.fremdMwst]).toEqual([0, 0])
    expect(k.hinweise.join()).not.toContain('Fremdlabor')
  })

  it('Laborwahl Fremdlabor: dieselben Leistungen, alle beim Fremdlabor, Preise vorläufig', () => {
    const eigen = kalkulieren(plan(), E)
    const fremd = kalkulieren(plan({ labor: 'gewerbe' }), E)
    expect(fremd.labor.every((z) => z.labor === 'fremd')).toBe(true)
    expect(laborNr(plan({ labor: 'gewerbe' }))).toEqual(laborNr(plan()))
    expect([fremd.fremdNetto, fremd.fremdMwst, fremd.eigenNetto]).toEqual([eigen.summeLaborNetto, eigen.mwst, 0])
    expect(fremd.gesamt).toBe(eigen.gesamt)
    expect(fremd.summeHonorar).toBe(eigen.summeHonorar)
    expect(fremd.hinweise).toContain('Fremdlabor: Preise sind vorläufig (Preisliste des Labors bzw. BEB-Liste) – Labor-XML (Kostenvoranschlag) einlesen.')
  })

  it('Preisliste des Fremdlabors gilt nur für dessen Positionen; der Eigenlabor-Katalog gilt dort nicht', () => {
    const e: Einstellungen = {
      ...E,
      eigenlabor: [{ nr: 'P1', text: 'Keramikkrone Praxis', preis: 150, fuer: '2281', zuordnung: 'hand' }],
      fremdlabor: [{ nr: 'L-77', text: 'Zirkonkrone Labor', preis: 199, fuer: '2281', zuordnung: 'hand' }],
    }
    const krone = (p: Plan) => kalkulieren(p, e).labor.find((z) => z.ebene === 'BEB' && z.zahn === '26' && (z.eigen || z.fremd))
    expect(krone(plan())).toMatchObject({ eigen: 'P1', einzel: 150, labor: 'eigen', text: 'Keramikkrone Praxis' })
    expect(krone(plan())?.fremd).toBeUndefined()
    expect(krone(plan({ labor: 'gewerbe' }))).toMatchObject({ fremd: 'L-77', einzel: 199, labor: 'fremd', text: 'Zirkonkrone Labor' })
    expect(krone(plan({ labor: 'gewerbe' }))?.eigen).toBeUndefined()
  })

  it('einzelne Position ans Fremdlabor: Summen teilen sich, das Kronenmaterial folgt seiner Krone', () => {
    const basis = kalkulieren(plan(), E)
    const krone = basis.labor.find((z) => z.ebene === 'BEB' && z.zahn === '26' && !z.zusatz && basis.labor.some((m) => m.material && m.zahn === '26'))!
    const kandidaten = basis.labor.filter((z) => z.ebene === 'BEB' && z.zahn === '26')
    const p = plan({ anpassungen: Object.fromEntries(kandidaten.map((z) => [z.id, { labor: 'fremd' as const }])) })
    const k = kalkulieren(p, E)
    expect(krone).toBeTruthy()
    expect(k.labor.filter((z) => z.zahn === '26').every((z) => z.labor === 'fremd')).toBe(true)
    expect(k.labor.find((z) => z.material && z.zahn === '26')?.labor).toBe('fremd')
    expect(k.labor.find((z) => z.material && z.zahn === '14')?.labor).toBe('eigen')
    expect(k.fremdNetto).toBeGreaterThan(0)
    expect(k.eigenNetto).toBeGreaterThan(0)
    expect(k.summeLaborNetto).toBe(basis.summeLaborNetto)
    // die Laborwahl des Plans nimmt die Einzelzuweisung wieder zurück
    expect(kalkulieren(laborUmstellen(p, 'praxis'), E).fremdNetto).toBe(0)
    expect(laborUmstellen(p, 'praxis').anpassungen).toEqual({})
  })

  it('Rundreise: Auftrag erstellen, Rechnung des Labors einlesen, Zeilen der Rechnung ersetzen die Planung', () => {
    const e: Einstellungen = { ...E, praxis: { ...E.praxis, zahnarztNr: '123456', plz: '80331', ort: 'München' } }
    const p = plan({ labor: 'gewerbe' })
    const vorher = kalkulieren(p, e)
    const an = auftragsnummerErzeugen(p, e)
    expect(an).toMatch(/^563101-[A-Z0-9]+-ZE-KV[0-9A-Z]+-1-\d$/)
    expect(auftragsnummerGueltig(an)).toBe(true)

    const xml = laborXmlErstellen(p, vorher, e, an)
    expect(xml).toContain('Abrechnungsbereich="BY"')
    expect(xml).toContain('Herstellungsort="D-München"')
    const auftrag = laborXmlLesen(xml)
    expect(auftrag.fehler).toEqual([])
    expect(auftrag.warnungen).toEqual([])
    // im Auftrag stehen die Leistungen, nicht das geschätzte Kronenmaterial
    expect(auftrag.positionen.every((q) => q.art === 'NBL')).toBe(true)
    expect(auftrag.positionen.length).toBe(vorher.labor.filter((z) => !z.material).length)
    expect(auftrag.netto).toBe(Math.round(vorher.labor.filter((z) => !z.material).reduce((s, z) => s + z.betrag, 0) * 100) / 100)

    // das Labor antwortet mit eigenen Preisen: eine BEL-Zeile, zwei NBL-Zeilen, Edelmetall
    const antwort = [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<Laborabrechnung Version="4.5">',
      `  <Rechnung Laborname="Dentallabor Test" Herstellungsort="D-Köln" Abrechnungsbereich="NR" Laborlieferdatum="2026-12-01" Laborrechnungsnummer="R-2026-77" Auftragsnummer="${an}" Gesamtbetrag_netto="61500" Mehrwertsteuer_gesamt="4305" Gesamtbetrag_brutto="65805">`,
      '    <MWST-Gruppe Zwischensumme_netto="61500" Mehrwertsteuersatz="70" Mehrwertsteuerbetrag="4305">',
      '      <Position Art="BEL" Nummer="0010" Beschreibung="Modell" Einzelpreis="1500" Menge="2000"/>',
      '      <Position Art="NBL" Beschreibung="2281 Krone Zirkon" Einzelpreis="18000" Menge="3000"/>',
      '      <Position Art="NBL" Beschreibung="Sonderleistung" Einzelpreis="2000" Menge="1000"/>',
      '      <Position Art="EDM" Beschreibung="Goldlegierung" Einzelpreis="1000" Menge="2500"/>',
      '    </MWST-Gruppe>',
      '  </Rechnung>',
      '</Laborabrechnung>',
    ].join('\r\n')
    const x = laborXmlLesen(antwort)
    expect(x.fehler).toEqual([])
    const { plan: neu, meldungen } = laborXmlUebernehmen(p, x, 'rechnung.xml', e)
    expect(meldungen[0]).toContain('4 Positionen aus rechnung.xml übernommen (Rechnung R-2026-77, 615.00 € netto)')
    expect(neu.fremdlabor?.import).toMatchObject({ rechnungsnummer: 'R-2026-77', netto: 615, mwst: 43.05, brutto: 658.05 })
    expect(neu.fremdlabor?.name).toBe('Dentallabor Test')

    const k = kalkulieren(neu, e)
    expect(k.labor.map((z) => [z.ebene, z.ausXml, z.nr, z.anzahl, z.einzel, z.betrag, z.labor])).toEqual([
      ['BEB', 'BEL', '0010', 2, 15, 30, 'fremd'],
      ['BEB', 'NBL', '2281', 3, 180, 540, 'fremd'],
      ['BEB', 'NBL', '', 1, 20, 20, 'fremd'],
      ['MAT', 'EDM', '', 2.5, 10, 25, 'fremd'],
    ])
    // BEL-Zeile trägt den Text der Rechnung, nicht den der BEB-Position gleicher Nummer
    expect(k.labor[0].text).toBe('Modell')
    expect(k.labor[1].zahn.split(',').sort()).toEqual(vorher.labor.filter((z) => z.nr === '2281').map((z) => z.zahn).sort())
    expect([k.fremdNetto, k.fremdMwst, k.eigenNetto, k.summeLaborNetto, k.mwst]).toEqual([615, 43.05, 0, 615, 43.05])
    expect(k.summeHonorar).toBe(vorher.summeHonorar)
    expect(k.summeMaterial).toBe(vorher.summeMaterial)
    expect(k.gesamt).toBe(Math.round((vorher.summeHonorar + 615 + 43.05 + vorher.summeMaterial) * 100) / 100)
    expect(k.hinweise.join()).not.toContain('Fremdlabor:')

    // Abweichung von der Rechnung fällt auf
    const geaendert = kalkulieren({ ...neu, manuell: neu.manuell.map((q) => (q.nr === '2281' ? { ...q, anzahl: 2 } : q)) }, e)
    expect(geaendert.hinweise.join()).toContain('weichen von der eingelesenen Laborrechnung R-2026-77 (615.00 €) ab')

    // erneut einlesen ersetzt die Zeilen der ersten Rechnung
    expect(laborXmlUebernehmen(neu, x, 'rechnung.xml', e).plan.manuell.length).toBe(4)

    // Rechnung verwerfen: die Planung rechnet wieder selbst, vorläufig
    const zurueck = kalkulieren(rechnungVerwerfen(neu), e)
    expect([zurueck.fremdNetto, zurueck.gesamt]).toEqual([vorher.fremdNetto, vorher.gesamt])
    expect(positionen(rechnungVerwerfen(neu)).positionen.some((q) => q.ausXml)).toBe(false)
  })

  it('gemischt: die Rechnung ersetzt nur den Teil des Fremdlabors, das Eigenlabor rechnet weiter', () => {
    const basis = kalkulieren(plan(), E)
    const an26 = basis.labor.filter((z) => z.ebene === 'BEB' && z.zahn === '26')
    const p = plan({ anpassungen: Object.fromEntries(an26.map((z) => [z.id, { labor: 'fremd' as const }])) })
    const vorher = kalkulieren(p, E)
    const x = laborXmlLesen(laborXmlErstellen(p, vorher, E, '471199-8122-ZE-12-1-4'))
    const k = kalkulieren(laborXmlUebernehmen(p, x, 'kva.xml', E).plan, E)
    expect(k.eigenNetto).toBe(vorher.eigenNetto)
    expect(k.labor.filter((z) => z.labor === 'fremd').every((z) => z.ausXml)).toBe(true)
    // das geschätzte Kronenmaterial der Fremdlabor-Krone entfällt: es ist Sache der Rechnung
    expect(k.labor.some((z) => z.material && z.zahn === '26')).toBe(false)
    expect(k.fremdNetto).toBe(x.netto)
  })

  it('Übergabe an das Praxisprogramm: gewähltes Labor je Zeile, BEL-Zeile der Rechnung ohne BEB-Nummer', () => {
    const p = plan({ labor: 'gewerbe' })
    const pvs = pvsPlaene(p, kalkulieren(p, E))[0]
    expect(pvs.positionen.filter((q) => q.ebene === 'BEB').every((q) => q.labor === 'fremd')).toBe(true)
    const x = laborXmlLesen([
      '<Laborabrechnung Version="4.5">',
      '  <Rechnung Laborname="L" Herstellungsort="D-Köln" Abrechnungsbereich="NR" Laborlieferdatum="2026-12-01" Laborrechnungsnummer="R1" Auftragsnummer="471199-8122-ZE-12-1-4" Gesamtbetrag_netto="3000" Mehrwertsteuer_gesamt="210" Gesamtbetrag_brutto="3210">',
      '    <MWST-Gruppe Zwischensumme_netto="3000" Mehrwertsteuersatz="70" Mehrwertsteuerbetrag="210">',
      '      <Position Art="BEL" Nummer="0010" Beschreibung="Modell" Einzelpreis="1500" Menge="2000"/>',
      '    </MWST-Gruppe>',
      '  </Rechnung>',
      '</Laborabrechnung>',
    ].join('\n'))
    const neu = laborXmlUebernehmen(p, x, 'r.xml', E).plan
    const nach = pvsPlaene(neu, kalkulieren(neu, E))[0]
    const laborZeilen = nach.positionen.filter((q) => q.ebene !== 'GOZ' && q.ebene !== 'GOAE')
    expect(laborZeilen.filter((q) => q.labor === 'fremd')).toEqual([expect.objectContaining({ ebene: 'LABOR', betrag: 30, labor: 'fremd', bezeichnung: 'Modell' })])
  })
})
