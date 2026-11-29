import { describe, expect, it } from 'vitest'
import {
  ampelStand, begraben, betraegeUebernehmen, eingangOffen, entwurfNummer, entwurfStatus, ersetzbar, faelleZusammen, freigabeText, genehmigungText, grabAnlegen, hkpKarten, hkpOffenKarten, kartePrüfen, kassenStand, kassenZeileAusBridge, kassenZeileZeigen, KASSE_ERLEDIGT_FRIST_TAGE, kennungVon, loeschbar, modulErsetzen, nummerMitReihe, planDateiAus, planDateiLesen, planFiltern, planNummer, planSortieren, tagVon, wnaStand, WNA_MIT_ZUSCHUSS, WNA_OHNE_ZUSCHUSS, WNA_UNBEKANNT,
  type Eingang, type PlanKarte,
} from './plaene'

describe('Patient der Zeile im Praxisprogramm (Befund)', () => {
  it('nimmt die PVS-Nummer, sonst Name mit Geburtsdatum', () => {
    expect(kennungVon({ id: '4711', quelle: 'pvs', firstName: 'Anna', lastName: 'Berger' })).toEqual({ patient: '4711' })
    expect(kennungVon({ id: 'abc', pvsNummer: '815' })).toEqual({ patient: '815' })
    expect(kennungVon({ id: 'mas-1', firstName: 'Anna', lastName: 'Berger', birthDate: '1970-03-02T00:00:00Z' })).toEqual({ vorname: 'Anna', name: 'Berger', geburt: '1970-03-02' })
    expect(kennungVon({ vorname: '', name: 'Berger', geburtsdatum: '1970-03-02' })).toEqual({ name: 'Berger', geburt: '1970-03-02' })
  })

  it('ohne Geburtsdatum keine Kennung – der Name allein ist nicht eindeutig', () => {
    expect(kennungVon({ id: 'mas-1', firstName: 'Anna', lastName: 'Berger' })).toBeUndefined()
    expect(kennungVon({ name: 'Berger', geburtsdatum: '2.3.70' })).toBeUndefined()
    expect(kennungVon(null)).toBeUndefined()
  })

  it('hängt an HKPs aus MAS und an gemeldeten Plänen', () => {
    const h = hkpKarten([{ id: 'h1', status: 'wartet_auf_freigabe', aktualisiert: '2026-10-16T08:00:00Z', patient: { label: 'Berger, Anna', id: '4711', quelle: 'pvs' } }])
    expect(h[0].kennung).toEqual({ patient: '4711' })
    const k = kartePrüfen({ modul: 'privat-kb', nummer: 'KB-1', art: 'Privat', patient: 'Anna Berger', betrag: 0, geaendert: '2026-10-16T08:00:00Z', plan: { patient: { vorname: 'Anna', name: 'Berger', geburtsdatum: '1970-03-02' } } })
    expect(k?.kennung).toEqual({ vorname: 'Anna', name: 'Berger', geburt: '1970-03-02' })
  })

  it('hält Implantation und Prothese als einen Fall', () => {
    const kopf = { status: 'entwurf', geaendert: '2026-11-09T12:00:00Z', patient: 'Olga', betrag: 10, art: 'Privat' as const }
    const a = kartePrüfen({ ...kopf, modul: 'privat-impl', nummer: 'IMPL-2026-C001', fall: '11111111-2222-3333-4444-555555555555', fallTitel: 'All-on-6 mit Implantation' })
    const b = kartePrüfen({ ...kopf, modul: 'hkp', nummer: 'h1', art: 'Kasse', fall: '11111111-2222-3333-4444-555555555555', fallTitel: 'All-on-6 mit Implantation' })
    const c = kartePrüfen({ ...kopf, modul: 'privat-kons', nummer: 'PK-1' })
    expect(faelleZusammen([c!, a!, b!]).map((g) => g.karten.map((k) => k.nummer))).toEqual([['PK-1'], ['IMPL-2026-C001', 'h1']])
  })
})

describe('betraegeUebernehmen', () => {
  const plan = () => kartePrüfen({
    modul: 'privat-impl', art: 'Privat', nummer: 'IMPL-2026-A001', patient: 'Pantas',
    betrag: 5114.57, status: 'entwurf', geaendert: '2026-11-16T10:00:00.000Z', kuerzel: 'IMPL',
  })!

  it('schreibt die gespeicherte Summe in die passende Zeile', () => {
    const p = plan()
    const neu = betraegeUebernehmen([p], [{ modul: 'privat-impl', nummer: 'IMPL-2026-A001', betrag: 4800 }])
    expect(neu[0].betrag).toBe(4800)
    expect(p.betrag).toBe(5114.57)
  })

  it('lässt die Liste stehen, wenn sich die Summe nicht ändert', () => {
    const liste = [plan()]
    expect(betraegeUebernehmen(liste, [{ modul: 'privat-impl', nummer: 'IMPL-2026-A001', betrag: 5114.57 }])).toBe(liste)
    expect(betraegeUebernehmen(liste, [{ modul: 'privat-kb', nummer: 'KB-1', betrag: 12 }])).toBe(liste)
    expect(betraegeUebernehmen(liste, [{ betrag: Number.NaN }])).toBe(liste)
  })
})

describe('planNummer', () => {
  it('setzt Kürzel, Jahr, Buchstabe und drei Ziffern', () => {
    expect(planNummer('HKP', 1, 2026)).toBe('HKP-2026-A001')
    expect(planNummer('HKP', 934, 2026)).toBe('HKP-2026-A934')
    expect(planNummer('IMPL', 1000, 2026)).toBe('IMPL-2026-B001')
    expect(planNummer('IMPL', 2000, 2026)).toBe('IMPL-2026-C002')
    expect(nummerMitReihe('IMPL-2026-001')).toBe('IMPL-2026-A001')
    expect(nummerMitReihe('IMPL-2026-C001')).toBe('IMPL-2026-C001')
  })
})

describe('entwurfNummer (Sprach-Entwürfe von Clara)', () => {
  it('eigener Kreis je Jahr, unberührt von den Nummern der Planer', () => {
    expect(entwurfNummer([], 'KV', 2026)).toBe('KV-2026-C001')
    expect(entwurfNummer(['KV-2026-001', 'KV-2026-C002', 'KV-2026-C010', 'KV-2025-C044'], 'KV', 2026)).toBe('KV-2026-C011')
    expect(entwurfNummer(['KV-2026-Cxyz', 'KV-2026-C0'], 'KV', 2026)).toBe('KV-2026-C001')
  })
})

const karte = (teil: Partial<PlanKarte>): PlanKarte => ({
  modul: 'kassen-par',
  kuerzel: 'PAR',
  art: 'Kasse',
  nummer: '1',
  patient: 'Anna Meier',
  betrag: 10,
  status: 'entwurf',
  geaendert: '2026-10-07T08:00:00.000Z',
  ...teil,
})

describe('Pläne', () => {
  it('nimmt nur vollständige Karten an', () => {
    expect(kartePrüfen({ modul: 'kassen-par', art: 'Kasse', nummer: 'P-1', patient: 'Meier', betrag: 12, status: 'entwurf', geaendert: '2026-10-07T08:00:00.000Z', kuerzel: 'PAR' })?.nummer).toBe('P-1')
    expect(kartePrüfen({ modul: 'x', art: 'Kasse', nummer: '', patient: 'Meier', betrag: 1, geaendert: '2026-10-07T08:00:00.000Z' })).toBeNull()
  })

  it('filtert nach Name und Tag, verwirft Verworfenes', () => {
    const liste = [
      karte({ patient: 'Anna Meier', geaendert: '2026-10-07T08:00:00' }),
      karte({ nummer: '2', patient: 'Bert Sommer', geaendert: '2026-10-06T08:00:00' }),
      karte({ nummer: '3', patient: 'Anna Meier', status: 'verworfen', geaendert: '2026-10-07T09:00:00' }),
    ]
    expect(planFiltern(liste, 'meier', '').map((p) => p.nummer)).toEqual(['1'])
    expect(planFiltern(liste, '', tagVon('2026-10-06T08:00:00')).map((p) => p.nummer)).toEqual(['2'])
    expect(planFiltern(liste, '', '').map((p) => p.nummer)).toEqual(['1', '2'])
    const mitArt = [karte({ kuerzel: 'ZE' }), karte({ nummer: '9', kuerzel: 'IMPL', behandler: 'Dr. Petsas' })]
    expect(planFiltern(mitArt, '', '', 'IMPL').map((p) => p.nummer)).toEqual(['9'])
    expect(planFiltern(mitArt, '', '', '', 'Dr. Petsas').map((p) => p.nummer)).toEqual(['9'])
    expect(planFiltern(mitArt, '', '', '', '__ohne__').map((p) => p.nummer)).toEqual(['1'])
  })

  it('sortiert die Übersicht nach der angeklickten Spalte', () => {
    const liste = [
      karte({ nummer: '2', patient: 'Sommer', kuerzel: 'PAR', betrag: 10, geaendert: '2026-10-06T08:00:00Z', status: 'freigegeben', termin: '2026-11-02T09:00:00Z' }),
      karte({ nummer: '10', patient: 'Meier', kuerzel: 'HKP', betrag: 200, geaendert: '2026-10-08T08:00:00Z', status: 'entwurf' }),
      karte({ nummer: '1', patient: 'Abel', kuerzel: 'KB', betrag: 50, geaendert: '2026-10-07T08:00:00Z', status: 'freigegeben', termin: '2026-11-01T09:00:00Z' }),
    ]
    expect(planSortieren(liste, 'patient', 'auf').map((p) => p.patient)).toEqual(['Abel', 'Meier', 'Sommer'])
    expect(planSortieren(liste, 'patient', 'ab').map((p) => p.patient)).toEqual(['Sommer', 'Meier', 'Abel'])
    expect(planSortieren(liste, 'plan', 'auf').map((p) => p.kuerzel)).toEqual(['HKP', 'KB', 'PAR'])
    expect(planSortieren(liste, 'nummer', 'auf').map((p) => p.nummer)).toEqual(['1', '2', '10'])
    expect(planSortieren(liste, 'status', 'auf').map((p) => p.status)).toEqual(['entwurf', 'freigegeben', 'freigegeben'])
    expect(planSortieren(liste, 'betrag', 'ab').map((p) => p.betrag)).toEqual([200, 50, 10])
    expect(planSortieren(liste, 'zeit', 'ab')[0].nummer).toBe('10')
    expect(planSortieren(liste, 'termin', 'auf').map((p) => p.nummer)).toEqual(['1', '2', '10'])
    expect(planSortieren(liste, 'termin', 'ab').map((p) => p.nummer)).toEqual(['2', '1', '10'])
  })

  it('ersetzt nur das genannte Modul', () => {
    const alt = [karte({ modul: 'hkp', nummer: 'a' }), karte({ modul: 'kassen-par', nummer: 'b' })]
    const neu = modulErsetzen(alt, 'kassen-par', [karte({ nummer: 'c', geaendert: '2026-10-08T08:00:00.000Z' })])
    expect(neu.map((p) => `${p.modul}:${p.nummer}`)).toEqual(['kassen-par:c', 'hkp:a'])
  })

  it('ein gelöschter Plan bleibt weg, bis er neu gespeichert wird', () => {
    const k = karte({ nummer: 'KB-1', modul: 'kassen-kb' })
    const graeber = grabAnlegen([], k, new Date('2026-10-07T09:00:00.000Z'))
    expect(begraben(k, graeber)).toBe(true)
    expect(begraben({ ...k, geaendert: '2026-10-07T10:00:00.000Z' }, graeber)).toBe(false)
    expect(begraben({ ...k, modul: 'privat-kb' }, graeber)).toBe(false)
    // erneutes Löschen ersetzt das Grab, alte Gräber verfallen
    const spaeter = grabAnlegen(graeber, karte({ nummer: 'KB-2', modul: 'kassen-kb' }), new Date('2027-06-01T00:00:00.000Z'))
    expect(spaeter.map((g) => g.nummer)).toEqual(['KB-2'])
  })

  it('HKPs nur verwerfen, solange nichts bei der Kasse liegt', () => {
    expect(loeschbar(karte({ modul: 'hkp', status: 'wartet_auf_freigabe' }))).toBe(true)
    expect(loeschbar(karte({ modul: 'hkp', status: 'eingereicht' }))).toBe(false)
    expect(loeschbar(karte({ modul: 'hkp', status: 'abgerechnet' }))).toBe(false)
    expect(loeschbar(karte({ modul: 'kassen-kb', status: 'freigegeben' }))).toBe(true)
    const dswin = hkpOffenKarten([{ patient: '3', number: 7, name: 'Muster', vorname: 'Erika', genehmigt: '2026-03-01', title: 'Krone 16', eingliederung: '2026-05-20' }])[0]
    expect(loeschbar(dswin)).toBe(false)
    expect(ersetzbar(dswin)).toBe(false)
  })

  it('DENSoffice zeigt eine lokale Antragsnummer nicht als Versand an die Kasse', () => {
    expect(kassenZeileZeigen('dens', { antrag: '2026-04-02', genehmigt: '' })).toBe(false)
    expect(kassenZeileZeigen('dens', { antrag: '2026-04-02', genehmigt: null })).toBe(false)
    expect(kassenZeileZeigen('dens', { antrag: '2026-04-02', genehmigt: '2026-04-10' })).toBe(true)
    expect(kassenZeileZeigen('dampsoft', { antrag: '2026-04-02', genehmigt: '' })).toBe(true)
  })

  it('nimmt aus DS-Win und DENS eingereichte und genehmigte Pläne ohne Abrechnung', () => {
    const k = hkpOffenKarten([
      { patient: '3', number: 7, name: 'Muster', vorname: 'Erika', genehmigt: '2026-03-01', title: 'Krone 16', praxis: 1 },
      { patient: '6', number: 10, genehmigt: '2026-05-01', eingliederung: '2026-05-20' },
      { patient: 'x', number: 1, genehmigt: '2026-01-01' },
      { patient: '4', number: 8 },
      { patient: '9', number: 11, name: 'Abel', antrag: '2026-04-02' },
      { patient: '9', number: 12, name: 'Abel', antrag: '2026-04-03', genehmigt: '2026-04-10' },
    ])
    expect(k.map((p) => p.nummer)).toEqual(['7', '10', '11', '12'])
    expect(k[0].patient).toBe('Erika Muster · 3 · Krone 16')
    expect(k[0].modul).toBe('dswin-hkp')
    expect(k[0].status).toBe('genehmigt')
    expect(k[0].geaendert).toBe('2026-03-01T12:00:00')
    expect(k[0].kennung).toEqual({ patient: '3' })
    expect(k[0].oeffnen).toBeUndefined()
    expect(k[1].status).toBe('in Behandlung')
    expect(k[2].status).toBe('eingereicht')
    expect(k[2].geaendert).toBe('2026-04-02T12:00:00')
    expect(k[3].status).toBe('genehmigt')
    expect(planFiltern(k, 'muster', '').map((p) => p.nummer)).toEqual(['7'])
    expect(planFiltern(k, '10', '').map((p) => p.nummer)).toEqual(['10'])
  })

  describe('DS-Win: „wird nicht abgerechnet“ in der Liste „Bei der Kasse“', () => {
    const zeile = (mehr: Record<string, unknown>) => kassenZeileAusBridge({ praxis: 1, patient: '3', number: 7, name: 'Beispiel', vorname: 'Erika', ...mehr })
    const karte1 = (mehr: Record<string, unknown>) => hkpOffenKarten([zeile(mehr)])[0]

    it('abgelehnt und in DS-Win verarbeitet: rot, nicht genehmigt, und die Zeile bleibt stehen', () => {
      const k = karte1({ antrag: '2026-09-02', genehmigt: null, wna: 'J', geaendert: '2026-09-15' })
      expect(k.status).toBe('abgelehnt')
      expect(ampelStand(k)).toBe('rot')
      expect(genehmigungText(k.status)).toBe('nicht genehmigt')
      expect(k.hinweis).toBe(WNA_OHNE_ZUSCHUSS)
      expect(k.geaendert).toBe('2026-09-02T12:00:00')
      expect(loeschbar(k)).toBe(false)
      expect(kassenZeileZeigen('dampsoft', zeile({ antrag: '2026-09-02', wna: 'J' }), KASSE_ERLEDIGT_FRIST_TAGE, new Date('2036-01-01T12:00:00'))).toBe(true)
    })

    it('fehlerhaft und in DS-Win verarbeitet: dieselben Felder wie abgelehnt, der Hinweis nennt beides', () => {
      const k = karte1({ antrag: '2026-09-02', wna: 'J' })
      expect(k.status).toBe('abgelehnt')
      expect(ampelStand(k)).toBe('rot')
      expect(k.hinweis).toContain('abgelehnt, fehlerhaft oder zurückgezogen')
    })

    it('ersetzt mit Zuschussdatum: unklar, Ampel aus, nie grün', () => {
      for (const eingliederung of [null, '2026-06-01']) {
        const k = karte1({ antrag: '2026-05-01', genehmigt: '2026-05-10', eingliederung, wna: 'J' })
        expect(k.status).toBe('unklar')
        expect(ampelStand(k)).toBe('aus')
        expect(ampelStand({ ...k, imPvs: 'in DS-Win als Plan 7' })).toBe('aus')
        expect(genehmigungText(k.status)).toBe('unklar')
        expect(k.hinweis).toBe(WNA_MIT_ZUSCHUSS)
      }
    })

    it('„wird nicht abgerechnet“ ohne Antrags- und Zuschussdatum: keine Zeile', () => {
      expect(hkpOffenKarten([zeile({ wna: 'J' })])).toEqual([])
      expect(kassenStand({ wna: 'J' })).toBeNull()
    })

    it('ein Wert, den PlanR nicht kennt: unklar statt geraten', () => {
      for (const wna of ['X', '1', 'T', '?']) {
        for (const genehmigt of [null, '2026-05-10']) {
          const k = karte1({ antrag: '2026-05-01', genehmigt, wna })
          expect(k.status).toBe('unklar')
          expect(ampelStand(k)).toBe('aus')
          expect(k.hinweis).toBe(WNA_UNBEKANNT)
        }
      }
      expect(wnaStand(' j ')).toBe('ja')
    })

    it('N, leer oder nicht geliefert (ältere Bridge, DENSoffice, Z1): wie bisher', () => {
      for (const wna of ['N', 'n', '', null, undefined]) {
        expect(karte1({ antrag: '2026-05-01', wna }).status).toBe('eingereicht')
        expect(karte1({ antrag: '2026-05-01', genehmigt: '2026-05-10', wna }).status).toBe('genehmigt')
        expect(karte1({ antrag: '2026-05-01', genehmigt: '2026-05-10', eingliederung: '2026-06-01', wna }).status).toBe('in Behandlung')
        expect(karte1({ antrag: '2026-05-01', wna }).hinweis).toBeUndefined()
      }
      expect(zeile({ antrag: '2026-05-01' })).not.toHaveProperty('wna')
      expect(zeile({ antrag: '2026-05-01', wna: null })).not.toHaveProperty('wna')
    })

    it('die Zeile der Bridge behält nur bekannte Felder', () => {
      expect(kassenZeileAusBridge({ praxis: 2, patient: '3', number: 7, title: 'Krone 16', name: 'Beispiel', vorname: 'Erika', antrag: '2026-09-02', genehmigt: null, eingliederung: null, wna: 'J', geaendert: '2026-09-15', date: '2026-08-30', fremd: 'x' }))
        .toEqual({ praxis: 2, patient: '3', number: 7, title: 'Krone 16', name: 'Beispiel', vorname: 'Erika', antrag: '2026-09-02', genehmigt: '', eingliederung: null, wna: 'J', geaendert: '2026-09-15' })
      expect(zeile({ wna: 'JAWOHL', geaendert: 'gestern' })).toMatchObject({ wna: 'JA' })
      expect(zeile({ geaendert: 'gestern' })).not.toHaveProperty('geaendert')
    })

    it('eine Frist lässt nicht genehmigte und unklare Zeilen wegfallen, alle anderen bleiben', () => {
      expect(KASSE_ERLEDIGT_FRIST_TAGE).toBeNull()
      const heute = new Date('2026-11-29T12:00:00')
      const abgelehnt = zeile({ antrag: '2026-09-02', wna: 'J', geaendert: '2026-09-15' })
      expect(kassenZeileZeigen('dampsoft', abgelehnt, null, heute)).toBe(true)
      expect(kassenZeileZeigen('dampsoft', abgelehnt, 90, heute)).toBe(true)
      expect(kassenZeileZeigen('dampsoft', abgelehnt, 60, heute)).toBe(false)
      // Ohne Änderungsdatum zählt das Zuschuss-, sonst das Antragsdatum.
      expect(kassenZeileZeigen('dampsoft', zeile({ antrag: '2026-09-02', wna: 'J' }), 60, heute)).toBe(false)
      expect(kassenZeileZeigen('dampsoft', zeile({ antrag: '2026-05-01', genehmigt: '2026-11-01', wna: 'J' }), 60, heute)).toBe(true)
      expect(kassenZeileZeigen('dampsoft', zeile({ antrag: '2026-05-01', genehmigt: '2026-05-10', wna: 'J' }), 60, heute)).toBe(false)
      expect(kassenZeileZeigen('dampsoft', zeile({ antrag: '2024-05-01' }), 60, heute)).toBe(true)
      expect(kassenZeileZeigen('dampsoft', zeile({ antrag: '2024-05-01', genehmigt: '2024-05-10', wna: 'N' }), 60, heute)).toBe(true)
      expect(kassenZeileZeigen('dens', zeile({ antrag: '2026-04-02' }), 60, heute)).toBe(false)
    })
  })

  it('macht aus dem HKP-Register Kacheln', () => {
    const k = hkpKarten([{ id: 'abc', status: 'freigegeben', patient: { label: 'Hans Meier' }, summen: { gesamt: 1200 }, aktualisiert: '2026-10-07T10:00:00.000Z' }, { id: 'weg', status: 'verworfen' }])
    expect(k).toHaveLength(1)
    expect(k[0].patient).toBe('Hans Meier')
    expect(k[0].oeffnen).toBe('hkp=abc')
    expect(k[0].betrag).toBe(1200)
  })

  it('HKP-Kachel öffnet mit Lese-Link (Tunnel ohne Praxis-Schlüssel)', () => {
    const k = hkpKarten([{ id: 'abc', status: 'freigegeben', aktualisiert: '2026-10-07T10:00:00.000Z', link: { t: '1791234567.Ab-c_d' } }])
    expect(k[0].oeffnen).toBe('hkp=abc&t=1791234567.Ab-c_d')
    const fremd = hkpKarten([{ id: 'abc', status: 'freigegeben', aktualisiert: '2026-10-07T10:00:00.000Z', link: { t: '1.x', c: 'praxis2' } }])
    expect(fremd[0].oeffnen).toBe('hkp=abc&t=1.x&c=praxis2')
    const bearbeiten = hkpKarten([{ id: 'abc', status: 'freigegeben', aktualisiert: '2026-10-07T10:00:00.000Z', link: { t: '1.x', b: '2.y' } }])
    expect(bearbeiten[0].oeffnen).toBe('hkp=abc&t=1.x&b=2.y')
    const kaputt = hkpKarten([{ id: 'abc', status: 'freigegeben', aktualisiert: '2026-10-07T10:00:00.000Z', link: { t: 'a&b=c' } }])
    expect(kaputt[0].oeffnen).toBe('hkp=abc')
  })

  it('HKP-Kachel kennt die angehängte Befund-Datei', () => {
    const basis = { id: 'abc', status: 'wartet_auf_freigabe', aktualisiert: '2026-10-09T10:00:00.000Z' }
    expect(hkpKarten([{ ...basis, dateien: [{ id: 'befund', art: 'befund' }] }])[0].befund).toBe('befund')
    expect(hkpKarten([basis])[0].befund).toBeUndefined()
    expect(hkpKarten([{ ...basis, dateien: [{ id: '../x', art: 'befund' }] }])[0].befund).toBeUndefined()
    expect(hkpKarten([{ ...basis, versorgungText: 'Brücke 14 auf 16' }])[0].bezeichnung).toBe('Brücke 14 auf 16')
  })

  it('Ampel ist gelb, sobald der Plan übertragen ist', () => {
    expect(ampelStand({ status: 'wartet_auf_freigabe' })).toBe('aus')
    expect(ampelStand({ status: 'entwurf', imPvs: 'in DENSoffice als Plan 3' })).toBe('aus')
    expect(ampelStand({ status: 'wartet_auf_freigabe', imPvs: 'dort' })).toBe('aus')
    expect(entwurfStatus('entwurf')).toBe(true)
    expect(entwurfStatus('freigegeben')).toBe(false)
    expect(ampelStand({ status: 'freigegeben' })).toBe('aus')
    expect(ampelStand({ status: 'freigegeben', imPvs: 'in DENSoffice als Plan 3' })).toBe('gelb')
    expect(ampelStand({ art: 'Privat', status: 'freigegeben', imPvs: 'in DENSoffice als Plan 2' })).toBe('gruen')
    expect(ampelStand({ art: 'Privat', status: 'entwurf' })).toBe('aus')
    expect(ampelStand({ status: 'eingereicht' })).toBe('gelb')
    expect(ampelStand({ status: 'genehmigt' })).toBe('gruen')
    expect(ampelStand({ status: 'in Behandlung', imPvs: 'dort' })).toBe('gruen')
    expect(ampelStand({ status: 'abgelehnt', imPvs: 'dort' })).toBe('rot')
    expect(freigabeText('entwurf')).toBe('Entwurf')
    expect(freigabeText('wartet_auf_freigabe')).toBe('Entwurf')
    expect(freigabeText('freigegeben')).toBe('freigegeben')
    expect(freigabeText('eingereicht')).toBe('freigegeben')
    expect(genehmigungText('freigegeben')).toBe('')
    expect(genehmigungText('eingereicht')).toBe('gesendet')
    expect(genehmigungText('genehmigt')).toBe('genehmigt')
    expect(genehmigungText('in Behandlung')).toBe('genehmigt')
    expect(genehmigungText('abgelehnt')).toBe('nicht genehmigt')
    expect(ampelStand({ status: 'unklar', imPvs: 'dort' })).toBe('aus')
    expect(genehmigungText('unklar')).toBe('unklar')
    expect(freigabeText('unklar')).toBe('freigegeben')
  })
})

describe('Plandatei', () => {
  it('Export und Import ergeben denselben Plan', () => {
    const k = karte({ nummer: 'PAR-7' })
    const datei = planDateiAus(k, { nummer: 'PAR-7', zaehne: [1, 2] }, new Date('2026-10-07T09:00:00Z'))
    const { datei: gelesen } = planDateiLesen(JSON.parse(JSON.stringify(datei)))
    expect(gelesen).toMatchObject({ modul: 'kassen-par', nummer: 'PAR-7', patient: 'Anna Meier', plan: { zaehne: [1, 2] } })
  })
  it('erkennt alte HKP-Exporte und lässt das Ergebnis weg', () => {
    const { datei } = planDateiLesen({ patient: { vorname: 'Anna', name: 'Meier' }, zaehne: {}, verwaltung: {}, ergebnis: { summen: { gesamt: 812.5 } } })
    expect(datei).toMatchObject({ modul: 'hkp', patient: 'Anna Meier', betrag: 812.5, status: 'wartet_auf_freigabe' })
    expect(datei?.plan).not.toHaveProperty('ergebnis')
  })
  it('lehnt fremde Dateien ab', () => {
    expect(planDateiLesen([1, 2]).fehler).toBeTruthy()
    expect(planDateiLesen({ hallo: 1 }).fehler).toBeTruthy()
    expect(planDateiLesen({ format: 'planr-plan', modul: '../x', plan: {} }).fehler).toBeTruthy()
    expect(planDateiLesen({ format: 'planr-plan', modul: 'kassen-kb' }).fehler).toBeTruthy()
  })
})

describe('Eingang', () => {
  const e = (teil: Partial<Eingang>): Eingang => ({ modul: 'kassen-kb', nummer: 'KB-1', patient: '', betrag: 0, geaendert: '2026-10-07T10:00:00.000Z', plan: {}, ...teil })
  it('bleibt offen, bis der Planer den Stand meldet', () => {
    const eingang = [e({}), e({ nummer: 'KB-2' })]
    expect(eingangOffen(eingang, [{ modul: 'kassen-kb', nummer: 'KB-1', geaendert: '2026-10-07T09:00:00.000Z' }])).toHaveLength(2)
    expect(eingangOffen(eingang, [{ modul: 'kassen-kb', nummer: 'KB-1', geaendert: '2026-10-07T10:00:00.000Z' }])).toEqual([eingang[1]])
    expect(eingangOffen(eingang, [{ modul: 'privat-kb', nummer: 'KB-2', geaendert: '2026-10-08T00:00:00.000Z' }])).toHaveLength(2)
  })
  it('HKPs nur ersetzbar, solange sie auf Freigabe warten', () => {
    expect(ersetzbar(karte({}))).toBe(true)
    expect(ersetzbar(karte({ modul: 'hkp', status: 'wartet_auf_freigabe' }))).toBe(true)
    expect(ersetzbar(karte({ modul: 'hkp', status: 'freigegeben' }))).toBe(false)
  })
})
