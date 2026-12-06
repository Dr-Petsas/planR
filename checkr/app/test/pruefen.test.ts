import { beforeAll, describe, expect, it } from 'vitest'
import { beispieleLaden, eingabeAusBeispiel, type BeispielFall } from '../src/einlesen/fall.ts'
import { kontextBauen, type Kontext } from '../src/erkennen/kontext.ts'
import { antwortLesen, leereAntwort } from '../src/erkennen/schema.ts'
import { antwortPruefen, freihandZitat, gesamtRecht, zahlenAus } from '../src/entwurf/pruefen.ts'
import type { FallEingabe, ModellAntwort } from '../src/typen.ts'
import { wissenLaden } from '../src/wissen/laden.ts'

const w = wissenLaden()
let fall: BeispielFall
let ein: FallEingabe
let k: Kontext

beforeAll(async () => {
  // Fall mit Analog- und Faktor-Einwand (PKV)
  fall = beispieleLaden().faelle.find((f) => f.id === 'X-0005')!
  ein = eingabeAusBeispiel(fall)
  k = await kontextBauen(ein, w)
})

function antwort(teil: Partial<ModellAntwort> = {}): ModellAntwort {
  const a = leereAntwort()
  a.felder.kostentraeger = 'PKV'
  a.empfehlung = 'widersprechen'
  a.rueckfrage.noetig = false
  a.beanstandungen = [
    { nr: 'GOZ 2080', faktor: 3.5, betrag: pos2080().betrag, kuerzung: fall.rechnung!.kuerzung!, grund_stichwort: 'Begründung', einwand_ids: ['E-FAKTOR-BEGRUENDUNG'], empfehlung: 'widersprechen', kostentraeger_hat_recht: 'nein', sicherheit: 0.9 },
  ]
  a.stellungnahme_praxis.absaetze = [{ text: 'Die Begründung nennt einen konkreten Befund.', beleg_ids: ['R-GOZ-5-2', 'R-GOZ-10-3'] }]
  return { ...a, ...teil }
}

describe('Zahlen und Fundstellen im Freitext', () => {
  it('liest deutsche Zahlen', () => {
    expect(zahlenAus('Kürzung 1.234,56 € bei Faktor 2,3 am 24.03.2025')).toEqual(expect.arrayContaining([1234.56, 2.3, 24, 3, 2025]))
  })
  it('erkennt selbst geschriebene Fundstellen', () => {
    expect(freihandZitat('Nach § 5 GOZ gilt das.')).toBeTruthy()
    expect(freihandZitat('BGH, Urteil vom 12.03.2003, Az. IV ZR 278/01')).toBeTruthy()
    expect(freihandZitat('Siehe Beschluss Nr. 7 des Forums.')).toBeTruthy()
    expect(freihandZitat('VGH Bayern 24 B 20.549')).toBeTruthy()
    expect(freihandZitat('Die Begründung nennt einen konkreten Befund am Zahn.')).toBeNull()
  })
  it('Gesamt "Kostenträger hat recht" wie im Prüfstand', () => {
    expect(gesamtRecht(['ja', 'nein'])).toBe('teilweise')
    expect(gesamtRecht(['ja', 'offen'])).toBe('teilweise')
    expect(gesamtRecht(['nein', 'offen'])).toBe('nein')
    expect(gesamtRecht(['nein'])).toBe('nein')
  })
})

describe('Prüfung der Modellantwort', () => {
  it('gültige Antwort bleibt erhalten', () => {
    const g = antwortPruefen(antwort(), ein, k, w)
    expect(g.empfehlung).toBe('widersprechen')
    expect(g.absaetze.stellungnahme_praxis).toHaveLength(1)
    expect(g.absaetze.stellungnahme_praxis[0].zitate).toContain('GOZ § 5 Abs. 2')
    expect(g.markierungen.filter((m) => m.art !== 'gebuehr_abweichung' && m.art !== 'sekundaerquelle')).toEqual([])
  })

  it('erfundene id wird entfernt, Absatz ohne gültige id gestrichen', () => {
    const a = antwort()
    a.stellungnahme_praxis.absaetze.push({ text: 'Weiterer Absatz.', beleg_ids: ['U-BGH-IV-ZR-999-18'] })
    const g = antwortPruefen(a, ein, k, w)
    expect(g.absaetze.stellungnahme_praxis).toHaveLength(1)
    expect(g.markierungen.map((m) => m.art)).toEqual(expect.arrayContaining(['beleg_unbekannt', 'absatz_ohne_beleg']))
  })

  it('unsichere id und id außerhalb des Kontexts werden entfernt', () => {
    const unsicher = w.eintraege.find((e) => e.sicherheit === 'unsicher')!.id
    const fremd = w.eintraege.find((e) => zitierbarNichtGezeigt(e.id))!.id
    const a = antwort()
    a.stellungnahme_praxis.absaetze[0].beleg_ids.push(unsicher, fremd)
    const g = antwortPruefen(a, ein, k, w)
    expect(g.absaetze.stellungnahme_praxis[0].beleg_ids).toEqual(['R-GOZ-5-2', 'R-GOZ-10-3'])
    const arten = g.markierungen.map((m) => m.art)
    expect(arten).toContain('beleg_unsicher')
    expect(arten).toContain('beleg_nicht_im_kontext')
  })

  it('ungedeckter Paragraph: nur die Fundstelle fällt weg, das Argument bleibt', () => {
    const a = antwort()
    a.stellungnahme_praxis.absaetze[0].text = 'Die Leistung ist gemäß § 99 Abs. 7 GOZ eine selbständige Leistung und daher gesondert berechnungsfähig.'
    const g = antwortPruefen(a, ein, k, w)
    const t = g.absaetze.stellungnahme_praxis[0]?.text ?? ''
    expect(t).not.toContain('§')
    expect(t).toContain('gesondert berechnungsfähig')
    expect(g.markierungen.map((m) => m.art)).toContain('freihand_zitat')
  })

  it('Freihand-Aktenzeichen: Absatz gestrichen', () => {
    const a = antwort()
    a.stellungnahme_praxis.absaetze[0].text = 'Laut BGH, Urteil vom 01.01.2020, Az. IV ZR 1/20 ist das so.'
    const g = antwortPruefen(a, ein, k, w)
    expect(g.absaetze.stellungnahme_praxis).toHaveLength(0)
    expect(g.markierungen.map((m) => m.art)).toContain('freihand_zitat')
  })

  it('falsche Beträge werden markiert und durch Rechnungswerte ersetzt', () => {
    const a = antwort()
    a.beanstandungen[0].betrag = 120.01
    a.beanstandungen[0].kuerzung = 55.55
    a.stellungnahme_praxis.absaetze[0].text += ' Es geht um 999,99 Euro.'
    const g = antwortPruefen(a, ein, k, w)
    expect(g.beanstandungen[0].betrag).toBe(pos2080().betrag)
    expect(g.beanstandungen[0].kuerzung).toBeNull()
    const abw = g.markierungen.filter((m) => m.art === 'zahl_abweichung').map((m) => m.ort)
    expect(abw).toEqual(expect.arrayContaining(['beanstandungen[0].betrag', 'beanstandungen[0].kuerzung']))
    expect(g.markierungen.some((m) => m.art === 'zahl_im_text' && m.wert?.includes('999.99'))).toBe(true)
    expect(g.absaetze.stellungnahme_praxis[0].text).toContain('[Zahl prüfen]')
  })

  // Seit 01.12.2026 keine Rückfragen mehr (Michael): Unsicheres bleibt mit Prüfhinweis stehen.
  it('geringe Sicherheit → Prüfhinweis, unbekannter Einwand → pruefen (keine Rückfrage)', () => {
    const a = antwort()
    a.beanstandungen[0].sicherheit = 0.3
    const ga = antwortPruefen(a, ein, k, w)
    expect(ga.empfehlung).not.toBe('rueckfrage')
    expect(ga.markierungen.map((m) => m.art)).toContain('geringe_sicherheit')
    const b = antwort()
    b.beanstandungen[0].einwand_ids = ['E-GIBT-ES-NICHT']
    const g = antwortPruefen(b, ein, k, w)
    expect(g.empfehlung).toBe('pruefen')
    expect(g.markierungen.map((m) => m.art)).toContain('einwand_unbekannt')
  })

  it('ohne Beanstandung → pruefen; Rangfolge bei mehreren Teilen', () => {
    expect(antwortPruefen(antwort({ beanstandungen: [] }), ein, k, w).empfehlung).toBe('pruefen')
    const a = antwort()
    a.beanstandungen.push({ ...a.beanstandungen[0], nr: 'GOZ 2060a', faktor: 2.3, betrag: pos2060().betrag, kuerzung: pos2060().betrag, einwand_ids: [k.einwaende[0].eintrag.id], empfehlung: 'korrigieren', kostentraeger_hat_recht: 'ja' })
    const g = antwortPruefen(a, ein, k, w)
    expect(g.empfehlung).toBe('widersprechen')
    expect(g.kostentraeger_hat_recht).toBe('teilweise')
  })

  it('Vorlage nur als Muster für den Patienten', () => {
    const a = antwort({ vorlage_patient: { textbaustein_id: 'T-GEGEN-ANALOG' } })
    const g = antwortPruefen(a, ein, k, w)
    expect(g.vorlage).toBeNull()
    expect(g.markierungen.map((m) => m.art)).toContain('vorlage_ungueltig')
    const ok = antwortPruefen(antwort({ vorlage_patient: { textbaustein_id: 'T-PATIENT-ANFRAGE-202' } }), ein, k, w)
    expect(ok.vorlage?.id).toBe('T-PATIENT-ANFRAGE-202')
  })
})

describe('Schema', () => {
  it('kein JSON → leere Antwort mit Markierung', () => {
    const r = antwortLesen('Ich denke, der Einwand ist berechtigt.')
    expect(r.antwort.empfehlung).toBe('rueckfrage')
    expect(r.markierungen[0].art).toBe('json_ungueltig')
  })
  it('Codeblock und ungültige Werte', () => {
    const r = antwortLesen('```json\n{"felder":{"kostentraeger":"Kasse"},"beanstandungen":[{"empfehlung":"klagen","einwand_ids":["E-X"]}],"empfehlung":"widersprechen"}\n```')
    expect(r.antwort.felder.kostentraeger).toBeNull()
    expect(r.antwort.beanstandungen[0].empfehlung).toBe('rueckfrage')
    expect(r.antwort.beanstandungen[0].sicherheit).toBe(0)
    expect(r.markierungen.map((m) => m.art)).toContain('feld_fehlt')
  })
})

function zitierbarNichtGezeigt(id: string) {
  const e = w.nachId.get(id)!
  return e.sicherheit === 'belegt' && e.art === 'gesetz_wortlaut' && !k.gezeigt.has(id) && !String(e.norm).startsWith('VVG')
}

const pos2080 = () => fall.rechnung!.positionen.find((p) => p.nr === 'GOZ 2080')!
const pos2060 = () => fall.rechnung!.positionen.find((p) => p.nr === 'GOZ 2060a')!
