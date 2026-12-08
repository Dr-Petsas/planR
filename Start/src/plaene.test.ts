import { describe, expect, it } from 'vitest'
import {
  ampelStand, andererPlan, begraben, betraegeUebernehmen, eingangOffen, entwurfNummer, entwurfStatus, ersetzbar, ersetztFremden, ersetztMerken, faelleZusammen, freigabeText, genehmigungText, gleicherPatient, grabAnlegen, hkpKarten, hkpOffenKarten, kartePrüfen, kassenAusschnitt, kassenListeGekuerzt, kassenplanZahlen, kassenStand, kassenZeileAusBridge, kassenZeileZeigen, KASSE_ERLEDIGT_FRIST_TAGE, KASSE_HOECHSTENS, KASSE_ZEILEN_SCHRITT, kennungVon, laufVon, leereKarte, loeschbar, ohnePatient, modulErsetzen, naechsterLauf, nummerMitReihe, planDateiAus, planDateiLesen, planFiltern, planNummer, planSortieren, startplanAbweisen, tagVon, wnaStand, WNA_MIT_ZUSCHUSS, WNA_OHNE_ZUSCHUSS, WNA_UNBEKANNT,
  spaltenFilterAlsText, spaltenFilterAusText, spaltenFilterLesen, spaltenFiltern, spaltenFilterWorte, spaltenVon, uebersichtPruefen, uebersichtZaehlen,
  type Eingang, type Ersetzt, type PlanKarte, type SpaltenFilter,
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

describe('naechsterLauf (Nummer für einen neuen Plan)', () => {
  it('Lauf einer Nummer: nur Planer-Nummern dieses Jahres', () => {
    expect(laufVon('KV-2026-A001', 2026)).toBe(1)
    expect(laufVon('KV-2026-A934', 2026)).toBe(934)
    expect(laufVon('IMPL-2026-B001', 2026)).toBe(1000)
    expect(laufVon('KV-2026-007', 2026)).toBe(7)
    expect(laufVon('KV-2026-C002', 2026)).toBe(0)
    expect(laufVon('KV-2025-A050', 2026)).toBe(0)
    expect(laufVon('irgendwas', 2026)).toBe(0)
  })

  it('hinter allen belegten Nummern und hinter schon vergebenen Läufen', () => {
    expect(naechsterLauf([], 0, 2026)).toBe(1)
    expect(naechsterLauf(['KV-2026-A001', 'KV-2026-A004', 'KV-2026-C031', 'KV-2025-A250'], 0, 2026)).toBe(5)
    expect(naechsterLauf(['KV-2026-A001'], 6, 2026)).toBe(7)
    expect(planNummer('KV', naechsterLauf(['KV-2026-A999'], 0, 2026), 2026)).toBe('KV-2026-B001')
  })

  it('überspringt den Kreis C, der Clara gehört', () => {
    expect(naechsterLauf(['KV-2026-B999'], 0, 2026)).toBe(2998)
    expect(planNummer('KV', 2998, 2026)).toBe('KV-2026-D001')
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

  describe('Privatpläne stehen nicht in der Liste „Bei der Kasse“', () => {
    const zeile = (mehr: Record<string, unknown>) => kassenZeileAusBridge({ praxis: 1, patient: '3', number: 7, name: 'Beispiel', vorname: 'Erika', antrag: '2026-09-02', ...mehr })

    it('kein Kassenplan: keine Zeile, auch mit Zuschussdatum und in DENSoffice mit Bewilligung', () => {
      expect(kassenZeileZeigen('dampsoft', zeile({ kassenplan: false }))).toBe(false)
      expect(kassenZeileZeigen('dampsoft', zeile({ kassenplan: false, genehmigt: '2026-09-10' }))).toBe(false)
      expect(kassenZeileZeigen('dampsoft', zeile({ kassenplan: false, wna: 'J' }))).toBe(false)
      expect(kassenZeileZeigen('dens', zeile({ kassenplan: false, genehmigt: '2026-09-10' }))).toBe(false)
    })

    it('Kassenplan: Zeile wie bisher, ohne ein zusätzliches Feld', () => {
      const z = zeile({ kassenplan: true })
      expect(kassenZeileZeigen('dampsoft', z)).toBe(true)
      expect(z).not.toHaveProperty('kassenplan')
      expect(hkpOffenKarten([z])[0].status).toBe('eingereicht')
      expect(kassenZeileZeigen('dens', zeile({ kassenplan: true, genehmigt: '2026-09-10' }))).toBe(true)
    })

    it('Planart offen oder nicht geliefert (Bridge vor 2.0.19, Z1): Die Zeile bleibt, nichts wird geraten', () => {
      for (const kassenplan of [null, undefined, 'false', 0, '', 'nein']) {
        const z = zeile({ kassenplan })
        expect(z).not.toHaveProperty('kassenplan')
        expect(kassenZeileZeigen('dampsoft', z)).toBe(true)
      }
      expect(kassenZeileZeigen('dampsoft', zeile({}))).toBe(true)
    })

    it('zählt für das Protokoll nur Anzahlen', () => {
      expect(kassenplanZahlen([{ kassenplan: true }, { kassenplan: false }, { kassenplan: false }, { kassenplan: null }, {}, { kassenplan: 'false' }]))
        .toEqual({ ja: 1, nein: 2, offen: 3 })
      expect(kassenplanZahlen([])).toEqual({ ja: 0, nein: 0, offen: 0 })
    })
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

    it('alte Pläne bleiben stehen: Auch ein Antrag von vor zehn Jahren ohne Zuschuss ist eine Zeile', () => {
      const alt = zeile({ antrag: '2016-03-01' })
      expect(kassenZeileZeigen('dampsoft', alt, KASSE_ERLEDIGT_FRIST_TAGE, new Date('2026-11-29T12:00:00'))).toBe(true)
      expect(hkpOffenKarten([alt])).toHaveLength(1)
    })

    it('3.113 Zeilen werden 3.113 Karten, gezeichnet wird in Portionen', () => {
      const viele = Array.from({ length: 3113 }, (_, i) => zeile({ number: 3113 - i, patient: String(i + 1), antrag: '2016-03-01' }))
      const karten = hkpOffenKarten(viele)
      expect(karten).toHaveLength(3113)
      const erste = kassenAusschnitt(karten, KASSE_ZEILEN_SCHRITT)
      expect(erste.gezeigt).toHaveLength(300)
      expect(erste.rest).toBe(2813)
      expect(erste.gezeigt[0]).toBe(karten[0])
      const zweite = kassenAusschnitt(karten, 2 * KASSE_ZEILEN_SCHRITT)
      expect(zweite.gezeigt).toHaveLength(600)
      expect(zweite.gezeigt[599]).toBe(karten[599])
      const alle = kassenAusschnitt(karten, 11 * KASSE_ZEILEN_SCHRITT)
      expect(alle.gezeigt).toBe(karten)
      expect(alle.rest).toBe(0)
      // Die Suche läuft über alle Karten, nicht nur über die gezeichneten: Der älteste Plan wird gefunden.
      expect(planFiltern(karten, '3113', '')).toContain(karten[3112])
      expect(kassenAusschnitt(planFiltern(karten, '3113', ''), KASSE_ZEILEN_SCHRITT).rest).toBe(0)
    })

    it('eine kurze Liste oder eine unsinnige Grenze zeichnet nie weniger als die erste Portion', () => {
      const karten = hkpOffenKarten(Array.from({ length: 40 }, (_, i) => zeile({ number: i + 1, antrag: '2026-09-02' })))
      expect(kassenAusschnitt(karten, KASSE_ZEILEN_SCHRITT)).toEqual({ gezeigt: karten, rest: 0 })
      expect(kassenAusschnitt(karten, 0).gezeigt).toHaveLength(40)
      expect(kassenAusschnitt(Array.from({ length: 301 }, (_, i) => i), Number.NaN)).toMatchObject({ rest: 1 })
      expect(kassenAusschnitt(Array.from({ length: 301 }, (_, i) => i), -5).gezeigt).toHaveLength(300)
    })

    it('fehlen Pläne, weiß PlanR das: Gesamtzahl der Bridge, sonst die alte Grenze von 2.000', () => {
      expect(kassenListeGekuerzt(3113, 3113)).toBe(false)
      expect(kassenListeGekuerzt(20_000, 20_450)).toBe(true)
      expect(kassenListeGekuerzt(0, 0)).toBe(false)
      expect(kassenListeGekuerzt(2000, undefined)).toBe(true)
      expect(kassenListeGekuerzt(1999, undefined)).toBe(false)
      expect(kassenListeGekuerzt(2000, 2000)).toBe(false)
      expect(kassenListeGekuerzt(2000, '2000')).toBe(true)
      expect(kassenListeGekuerzt(2000, -1)).toBe(true)
      expect(KASSE_HOECHSTENS).toBeGreaterThanOrEqual(20_000)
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

// Fragen an die KI-Zeile wie „zeig mir die genehmigten Pläne nur“ oder „wieviele Pläne habe ich“:
// PlanR zählt und filtert selbst, Clara bekommt nur Zahlen (internal/ki-zeile-uebersicht-schnittstelle.md, Fassung 1).
describe('Übersicht für die KI-Zeile: zählen und nach Spalten filtern', () => {
  const vorgang = { vorgang: {} as NonNullable<PlanKarte['vorgang']>, status: 'befund' }
  const liste: PlanKarte[] = [
    karte({ nummer: '1', status: 'entwurf' }),
    karte({ nummer: '2', status: 'wartet_auf_freigabe' }),
    karte({ nummer: '3', status: 'entwurf', art: 'Privat' }),
    karte({ nummer: '4', status: 'freigegeben' }),
    karte({ nummer: '5', status: 'freigegeben', imPvs: 'in DENSoffice als Plan 3' }),
    karte({ nummer: '6', status: 'eingereicht', imPvs: 'dort' }),
    karte({ nummer: '7', status: 'genehmigt', imPvs: 'dort' }),
    karte({ nummer: '8', status: 'in Behandlung', imPvs: 'dort' }),
    karte({ nummer: '9', status: 'abgelehnt', imPvs: 'dort' }),
    karte({ nummer: '10', status: 'freigegeben', art: 'Privat' }),
    karte({ nummer: '11', status: 'freigegeben', art: 'Privat', imPvs: 'dort' }),
    karte({ nummer: '12', status: 'verworfen' }),
    karte({ nummer: '13', ...vorgang }),
  ]

  it('liest die vier Spalten so, wie die Zeile sie zeigt', () => {
    expect(spaltenVon({ status: 'entwurf', art: 'Kasse' })).toEqual({ freigabe: 'entwurf', uebertragung: 'leer', genehmigung: 'leer', art: 'kasse' })
    expect(spaltenVon({ status: 'wartet_auf_freigabe', art: 'Kasse', imPvs: 'dort' })).toEqual({ freigabe: 'entwurf', uebertragung: 'uebertragen', genehmigung: 'leer', art: 'kasse' })
    expect(spaltenVon({ status: 'freigegeben', art: 'Kasse', imPvs: 'dort' })).toEqual({ freigabe: 'freigegeben', uebertragung: 'uebertragen', genehmigung: 'leer', art: 'kasse' })
    expect(spaltenVon({ status: 'eingereicht', art: 'Kasse' }).genehmigung).toBe('gesendet')
    expect(spaltenVon({ status: 'genehmigt', art: 'Kasse' }).genehmigung).toBe('genehmigt')
    expect(spaltenVon({ status: 'in Behandlung', art: 'Kasse' }).genehmigung).toBe('genehmigt')
    expect(spaltenVon({ status: 'abgelehnt', art: 'Kasse' }).genehmigung).toBe('nicht genehmigt')
    expect(spaltenVon({ status: 'abgerechnet', art: 'Kasse' })).toMatchObject({ freigabe: 'freigegeben', genehmigung: 'leer' })
  })

  it('„unklar“ ist ein eigener Wert: nie als genehmigt und nie als leer gezählt oder gefiltert', () => {
    expect(spaltenVon({ status: 'unklar', art: 'Kasse', imPvs: 'dort' })).toEqual({ freigabe: 'freigegeben', uebertragung: 'uebertragen', genehmigung: 'unklar', art: 'kasse' })
    const mit = [...liste, karte({ nummer: '14', status: 'unklar', imPvs: 'dort' }), karte({ nummer: '15', status: 'unklar' })]
    const block = uebersichtZaehlen(mit, false)
    expect(block.gesamt).toBe(13)
    expect(block.zeilen.filter((z) => z.genehmigung === 'unklar')).toEqual([
      { freigabe: 'freigegeben', uebertragung: 'uebertragen', genehmigung: 'unklar', art: 'kasse', anzahl: 1 },
      { freigabe: 'freigegeben', uebertragung: 'leer', genehmigung: 'unklar', art: 'kasse', anzahl: 1 },
    ])
    const ohne = uebersichtZaehlen(liste, false)
    for (const wort of ['genehmigt', 'leer'] as const) {
      const zahl = (b: typeof block) => b.zeilen.filter((z) => z.genehmigung === wort).reduce((n, z) => n + z.anzahl, 0)
      expect(zahl(block), wort).toBe(zahl(ohne))
    }
    expect(uebersichtPruefen(JSON.parse(JSON.stringify(block)))).toEqual(block)
    const nummern = (f: SpaltenFilter) => spaltenFiltern(mit, f).map((p) => p.nummer)
    expect(nummern({ genehmigung: 'unklar' })).toEqual(['14', '15'])
    expect(nummern({ genehmigung: 'genehmigt' })).toEqual(['7', '8'])
    expect(nummern({ genehmigung: 'leer' })).not.toContain('14')
    expect(nummern({ genehmigung: 'leer' })).not.toContain('15')
    expect(spaltenFilterLesen({ genehmigung: 'unklar' })).toEqual({ genehmigung: 'unklar' })
    expect(spaltenFilterAusText(spaltenFilterAlsText({ genehmigung: 'unklar' }))).toEqual({ genehmigung: 'unklar' })
    expect(spaltenFilterWorte({ genehmigung: 'unklar' })).toEqual([{ spalte: 'genehmigung', text: 'Stand bei der Kasse unklar' }])
  })

  it('Privatplan: freigegeben steht „privat“ an der Ampel, als Entwurf nichts', () => {
    expect(spaltenVon({ status: 'freigegeben', art: 'Privat' })).toEqual({ freigabe: 'freigegeben', uebertragung: 'leer', genehmigung: 'privat', art: 'privat' })
    expect(spaltenVon({ status: 'entwurf', art: 'Privat' })).toEqual({ freigabe: 'entwurf', uebertragung: 'leer', genehmigung: 'leer', art: 'privat' })
  })

  it('zählt je Kombination, ohne Verworfenes und ohne laufende Befund-Zeilen', () => {
    const block = uebersichtZaehlen(liste, false)
    expect(block).toEqual({
      v: 1,
      gesamt: 11,
      eingegrenzt: false,
      zeilen: [
        { freigabe: 'entwurf', uebertragung: 'leer', genehmigung: 'leer', art: 'kasse', anzahl: 2 },
        { freigabe: 'entwurf', uebertragung: 'leer', genehmigung: 'leer', art: 'privat', anzahl: 1 },
        { freigabe: 'freigegeben', uebertragung: 'uebertragen', genehmigung: 'leer', art: 'kasse', anzahl: 1 },
        { freigabe: 'freigegeben', uebertragung: 'uebertragen', genehmigung: 'gesendet', art: 'kasse', anzahl: 1 },
        { freigabe: 'freigegeben', uebertragung: 'uebertragen', genehmigung: 'genehmigt', art: 'kasse', anzahl: 2 },
        { freigabe: 'freigegeben', uebertragung: 'uebertragen', genehmigung: 'nicht genehmigt', art: 'kasse', anzahl: 1 },
        { freigabe: 'freigegeben', uebertragung: 'uebertragen', genehmigung: 'privat', art: 'privat', anzahl: 1 },
        { freigabe: 'freigegeben', uebertragung: 'leer', genehmigung: 'leer', art: 'kasse', anzahl: 1 },
        { freigabe: 'freigegeben', uebertragung: 'leer', genehmigung: 'privat', art: 'privat', anzahl: 1 },
      ],
    })
    expect(uebersichtZaehlen(liste, true).eingegrenzt).toBe(true)
    expect(uebersichtZaehlen([], false)).toEqual({ v: 1, gesamt: 0, eingegrenzt: false, zeilen: [] })
  })

  it('der Block trägt nur Zahlen und die festen Wörter: keinen Namen, keine Nummer, keinen Betrag', () => {
    const geheim = [karte({ nummer: 'PAR-2026-A017', patient: 'Zacharias Übelhör', betrag: 4711.5, status: 'genehmigt', imPvs: 'in DENSoffice als Plan 88', termin: '2026-12-01T09:00:00Z', behandler: 'Dr. Petsas', bezeichnung: 'Brücke 14 auf 16' })]
    const text = JSON.stringify(uebersichtZaehlen(geheim, false))
    for (const wort of ['Zacharias', 'Übelhör', 'A017', '4711', 'DENSoffice', '88', '2026', 'Petsas', 'Brücke']) expect(text, wort).not.toContain(wort)
    expect(Object.keys(JSON.parse(text).zeilen[0]).sort()).toEqual(['anzahl', 'art', 'freigabe', 'genehmigung', 'uebertragung'])
  })

  it('mehr als 16 Kombinationen gibt es fachlich nicht, der volle Block bleibt unter 3.000 Bytes', () => {
    const alle: PlanKarte[] = []
    for (const status of ['entwurf', 'wartet_auf_freigabe', 'freigegeben', 'eingereicht', 'genehmigt', 'in Behandlung', 'abgelehnt', 'unklar', 'abgerechnet'])
      for (const art of ['Kasse', 'Privat'] as const)
        for (const imPvs of [undefined, 'dort']) alle.push(karte({ status, art, imPvs }))
    const block = uebersichtZaehlen(alle, true)
    expect(block.zeilen).toHaveLength(16)
    expect(block.gesamt).toBe(alle.length)
    expect(uebersichtPruefen(block)).toEqual(block)
    expect(new TextEncoder().encode(JSON.stringify({ ...block, zeilen: block.zeilen.map((z) => ({ ...z, anzahl: 99999 })), gesamt: 99999 })).length).toBeLessThan(3000)
  })

  it('prüft den Block und baut ihn aus den erlaubten Feldern neu auf', () => {
    const gut = uebersichtZaehlen(liste, false)
    expect(uebersichtPruefen(JSON.parse(JSON.stringify(gut)))).toEqual(gut)
    const mitFremdem = { ...gut, patient: 'Anna Meier', zeilen: gut.zeilen.map((z) => ({ ...z, name: 'Anna Meier', betrag: 12 })) }
    expect(uebersichtPruefen(mitFremdem)).toEqual(gut)
    const ohneFeld = { v: 1, gesamt: gut.gesamt, zeilen: gut.zeilen }
    expect(uebersichtPruefen(ohneFeld)?.eingegrenzt).toBe(false)
  })

  it('passt ein Wert nicht, entfällt der ganze Block', () => {
    const gut = uebersichtZaehlen(liste, false)
    const mit = (aendern: (b: Record<string, unknown> & { zeilen: Record<string, unknown>[] }) => void) => {
      const b = JSON.parse(JSON.stringify(gut))
      aendern(b)
      return uebersichtPruefen(b)
    }
    expect(mit(() => {})).not.toBeNull()
    expect(mit((b) => { b.v = 2 }), 'andere Fassung').toBeNull()
    expect(mit((b) => { b.zeilen[0].genehmigung = 'bewilligt' }), 'unbekanntes Wort').toBeNull()
    expect(mit((b) => { b.zeilen[0].art = 'Kasse' }), 'Großschreibung').toBeNull()
    expect(mit((b) => { delete b.zeilen[0].freigabe }), 'Feld fehlt').toBeNull()
    expect(mit((b) => { b.zeilen[0].anzahl = 0; b.gesamt = 9 }), 'Anzahl null').toBeNull()
    expect(mit((b) => { b.zeilen[0].anzahl = 1.5 }), 'keine ganze Zahl').toBeNull()
    expect(mit((b) => { b.zeilen[0].anzahl = '2' }), 'Zahl als Text').toBeNull()
    expect(mit((b) => { b.zeilen[0].anzahl = 100000; b.gesamt = 100009 }), 'Zahl zu groß').toBeNull()
    expect(mit((b) => { b.gesamt = 12 }), 'Summe stimmt nicht').toBeNull()
    expect(mit((b) => { b.zeilen.push({ ...b.zeilen[0] }); b.gesamt = 13 }), 'doppelte Kombination').toBeNull()
    expect(mit((b) => { b.eingegrenzt = 'ja' }), 'eingegrenzt kein Wahrheitswert').toBeNull()
    expect(mit((b) => { b.zeilen = 'viele' as unknown as [] }), 'keine Liste').toBeNull()
    const viele = []
    for (const freigabe of ['entwurf', 'freigegeben'])
      for (const uebertragung of ['uebertragen', 'leer'])
        for (const genehmigung of ['leer', 'gesendet', 'genehmigt', 'nicht genehmigt', 'privat'])
          for (const art of ['kasse', 'privat']) viele.push({ freigabe, uebertragung, genehmigung, art, anzahl: 1 })
    expect(uebersichtPruefen({ v: 1, gesamt: 20, zeilen: viele.slice(0, 20) })).not.toBeNull()
    expect(uebersichtPruefen({ v: 1, gesamt: 21, zeilen: viele.slice(0, 21) }), 'mehr als 20 Zeilen').toBeNull()
    for (const roh of [null, undefined, 'x', 7, [], [gut]]) expect(uebersichtPruefen(roh)).toBeNull()
  })

  it('liest den Filter aus dem Ereignis: jedes Feld darf fehlen, Fremdes macht das Ereignis ungültig', () => {
    expect(spaltenFilterLesen({})).toEqual({})
    expect(spaltenFilterLesen({ genehmigung: 'genehmigt' })).toEqual({ genehmigung: 'genehmigt' })
    expect(spaltenFilterLesen({ freigabe: 'freigegeben', uebertragung: 'uebertragen', genehmigung: 'gesendet', art: 'kasse' }))
      .toEqual({ freigabe: 'freigegeben', uebertragung: 'uebertragen', genehmigung: 'gesendet', art: 'kasse' })
    expect(spaltenFilterLesen({ genehmigung: 'genehmigt', patient: 'Meier' }), 'unbekanntes Feld').toBeNull()
    expect(spaltenFilterLesen({ genehmigung: 'Genehmigt' }), 'unbekannter Wert').toBeNull()
    expect(spaltenFilterLesen({ uebertragung: 'privat' }), 'Wort einer anderen Spalte').toBeNull()
    expect(spaltenFilterLesen({ art: ['kasse'] }), 'Liste statt Wort').toBeNull()
    for (const roh of [null, undefined, 'genehmigt', 3, []]) expect(spaltenFilterLesen(roh)).toBeNull()
  })

  it('filtert zusätzlich zur Liste; ohne Spaltenfilter bleibt sie, wie sie ist', () => {
    expect(spaltenFiltern(liste, {})).toBe(liste)
    const nummern = (f: SpaltenFilter) => spaltenFiltern(liste, f).map((p) => p.nummer)
    expect(nummern({ uebertragung: 'uebertragen' })).toEqual(['5', '6', '7', '8', '9', '11'])
    expect(nummern({ freigabe: 'entwurf' })).toEqual(['1', '2', '3'])
    expect(nummern({ art: 'privat' })).toEqual(['3', '10', '11'])
    expect(nummern({ freigabe: 'freigegeben', uebertragung: 'leer', art: 'kasse' })).toEqual(['4'])
    expect(nummern({ genehmigung: 'nicht genehmigt' })).toEqual(['9'])
  })

  it('„genehmigt“ zeigt nur Kassenpläne mit diesem Wort, Privatpläne sind nicht dabei', () => {
    expect(spaltenFiltern(liste, { genehmigung: 'genehmigt' }).map((p) => p.nummer)).toEqual(['7', '8'])
    expect(spaltenFiltern(liste, { genehmigung: 'privat' }).map((p) => p.nummer)).toEqual(['10', '11'])
  })

  it('mit Spaltenfilter fehlen Befund-Zeilen ohne Plan, auch wenn die Wörter zufällig passen', () => {
    expect(spaltenFiltern(liste, { freigabe: 'freigegeben' }).map((p) => p.nummer)).not.toContain('13')
    expect(spaltenFiltern(liste, { art: 'kasse' }).map((p) => p.nummer)).not.toContain('12')
  })

  it('die gefilterte Liste hat so viele Zeilen, wie der Block für diese Kombination zählt', () => {
    const block = uebersichtZaehlen(liste, false)
    for (const { anzahl, ...filter } of block.zeilen) expect(spaltenFiltern(liste, filter), JSON.stringify(filter)).toHaveLength(anzahl)
    const summe = (f: SpaltenFilter) => block.zeilen.filter((z) => Object.entries(f).every(([s, w]) => z[s as keyof SpaltenFilter] === w)).reduce((n, z) => n + z.anzahl, 0)
    for (const f of [{ uebertragung: 'uebertragen' }, { genehmigung: 'genehmigt' }, { freigabe: 'freigegeben', art: 'kasse' }] as SpaltenFilter[])
      expect(spaltenFiltern(liste, f), JSON.stringify(f)).toHaveLength(summe(f))
  })

  it('steht in der Adresse und kommt von dort unverändert zurück', () => {
    const f: SpaltenFilter = { freigabe: 'freigegeben', genehmigung: 'nicht genehmigt', art: 'kasse' }
    expect(spaltenFilterAlsText(f)).toBe('freigabe:freigegeben,genehmigung:nicht genehmigt,art:kasse')
    expect(spaltenFilterAusText(spaltenFilterAlsText(f))).toEqual(f)
    expect(spaltenFilterAlsText({})).toBe('')
    expect(spaltenFilterAusText('')).toEqual({})
    const ueberUrl = new URLSearchParams(`spalten=${encodeURIComponent(spaltenFilterAlsText(f))}`).get('spalten') || ''
    expect(spaltenFilterAusText(ueberUrl)).toEqual(f)
    for (const kaputt of ['genehmigt', 'genehmigung:bewilligt', 'art:kasse,art:privat', 'patient:Meier', 'art:kasse,,', ':kasse']) expect(spaltenFilterAusText(kaputt), kaputt).toEqual({})
  })

  it('beschriftet die gesetzten Filter für die Leiste, in der Reihenfolge der Spalten', () => {
    expect(spaltenFilterWorte({})).toEqual([])
    expect(spaltenFilterWorte({ art: 'kasse', genehmigung: 'genehmigt' })).toEqual([{ spalte: 'genehmigung', text: 'genehmigt' }, { spalte: 'art', text: 'Kassenpläne' }])
    expect(spaltenFilterWorte({ uebertragung: 'leer', freigabe: 'entwurf' }).map((w) => w.text)).toEqual(['Entwürfe', 'nicht übertragen'])
  })
})

describe('Ein Plan ersetzt keinen fremden Plan gleicher Nummer, ohne dass der alte aufgehoben wird', () => {
  const karte = (patient: string, geaendert: string, betrag = 100): PlanKarte =>
    ({ modul: 'privat-kv', kuerzel: 'ZE', art: 'Privat', nummer: 'KV-2026-A001', patient, betrag, status: 'entwurf', geaendert })

  it('Startplan eines Planers: kein Patient; der Betrag kann schon Grundleistungen enthalten (Implantologie)', () => {
    expect(ohnePatient(karte('', 't1', 0))).toBe(true)
    expect(ohnePatient(karte('  ', 't1', 314.75))).toBe(true)
    expect(ohnePatient(karte('Erna Frisch', 't1', 0))).toBe(false)
  })

  it('nichts zum Aufheben: kein Patient und kein Betrag', () => {
    expect(leereKarte(karte('', 't1', 0))).toBe(true)
    expect(leereKarte(karte('Erna Frisch', 't1', 0))).toBe(false)
    expect(leereKarte(karte('', 't1', 12.5))).toBe(false)
  })

  it('der Startplan eines Planers ersetzt keinen abgelegten Plan, auch wenn er schon einen Betrag hat', () => {
    const da = karte('Erna Frisch', '2026-11-20T10:00:00.000Z')
    // Browser ohne Planer-Daten: erste Meldung (Basis leer) oder älterer Planer (keine Basis)
    expect(startplanAbweisen(da, karte('', '2026-12-08T17:00:00.000Z', 0), '')).toBe(true)
    expect(startplanAbweisen(da, karte('', '2026-12-08T17:00:00.000Z', 314.75), '')).toBe(true)
    expect(startplanAbweisen(da, karte('', '2026-12-08T17:00:00.000Z', 314.75), undefined)).toBe(true)
    // Abgelegt ist ein Plan ohne Patient, aber mit Leistungen: Ein ganz leerer Plan ersetzt ihn nicht
    expect(startplanAbweisen(karte('', '2026-11-20T10:00:00.000Z', 80), karte('', '2026-12-08T17:00:00.000Z', 0), '')).toBe(true)
  })

  it('kein Startplan: Weiterarbeit am abgelegten Plan oder ein Plan mit Patient', () => {
    const da = karte('Erna Frisch', '2026-11-20T10:00:00.000Z')
    // Der Patient wurde im abgelegten Plan herausgenommen (Basis = abgelegter Stand)
    expect(startplanAbweisen(da, karte('', '2026-11-20T10:05:00.000Z', 100), '2026-11-20T10:00:00.000Z')).toBe(false)
    // Ein Plan mit Patient unter derselben Nummer wird nicht abgewiesen, sondern löst den alten ab (der wird aufgehoben)
    expect(startplanAbweisen(da, karte('Nora Neuerplatz', '2026-12-08T17:00:00.000Z'), '')).toBe(false)
    // Dieselbe Fassung noch einmal gemeldet
    expect(startplanAbweisen(da, { ...da }, '')).toBe(false)
    // Zwei Pläne ohne Patient mit Leistungen: kein Startplan zu erkennen, der alte wird aufgehoben
    expect(startplanAbweisen(karte('', '2026-11-20T10:00:00.000Z', 80), karte('', '2026-12-08T17:00:00.000Z', 314.75), '')).toBe(false)
  })

  it('die Marke eines Plans übersteht das Prüfen der Karte; Unbrauchbares fällt weg', () => {
    const roh = { ...karte('Erna Frisch', '2026-11-20T10:00:00.000Z'), marke: '3f0c1a52-9d1e-4a7b-8c11-0a1b2c3d4e5f' }
    expect(kartePrüfen(roh)?.marke).toBe('3f0c1a52-9d1e-4a7b-8c11-0a1b2c3d4e5f')
    expect(kartePrüfen({ ...roh, marke: 'kurz' })?.marke).toBeUndefined()
    expect(kartePrüfen({ ...roh, marke: 'mit leerzeichen und <zeichen>' })?.marke).toBeUndefined()
  })

  it('ein anderer Plan unter derselben Nummer: Die Marke entscheidet, nicht der Zeitstempel', () => {
    const M1 = 'marke-eins-0001', M2 = 'marke-zwei-0002'
    const da = karte('Erna Frisch', '2026-11-20T10:00:00.000Z')
    const neu = (marke?: string) => ({ ...karte('Nora Neuerplatz', '2026-12-08T17:00:00.000Z'), ...(marke ? { marke } : {}) })
    // Derselbe Plan: gleiche Marke, egal welchen Stand der Planer kannte
    expect(andererPlan({ ...da, marke: M1 }, neu(M1), '')).toBe(false)
    expect(andererPlan({ ...da, marke: M1 }, neu(M1), '2026-01-01T00:00:00.000Z')).toBe(false)
    // Zwei Browser legen unter derselben Nummer je einen neuen Plan an
    expect(andererPlan({ ...da, marke: M1 }, neu(M2), '')).toBe(true)
    // Abgelegt ist ein Plan aus der Zeit vor den Marken: Ein Plan mit Marke ist nie seine Fortsetzung,
    // auch wenn der Planer inzwischen weitergeschrieben hat (Basis = eigener, nie angenommener Stand).
    expect(andererPlan(da, neu(M2), '')).toBe(true)
    expect(andererPlan(da, neu(M2), '2026-12-08T16:59:00.000Z')).toBe(true)
    // Dieselbe Fassung noch einmal gemeldet
    expect(andererPlan({ ...da, marke: M1 }, { ...da, marke: M1 }, '')).toBe(false)
  })

  it('ältere Planer nennen keine Marke: Für sie gelten weiter Basis und Name', () => {
    const da = karte('Erna Frisch', '2026-11-20T10:00:00.000Z')
    const neu = karte('Nora Neuerplatz', '2026-12-08T17:00:00.000Z')
    expect(andererPlan(da, neu, undefined)).toBe(false)
    expect(andererPlan({ ...da, marke: 'marke-eins-0001' }, neu, undefined)).toBe(false)
    expect(andererPlan(da, neu, '2026-11-20T10:00:00.000Z')).toBe(false)
    // In seinem Browser neu (Basis leer) und die Nummer ist vergeben: ein anderer Plan
    expect(andererPlan(da, neu, '')).toBe(true)
    // Ein ganz leerer abgelegter Plan hält keine Nummer fest
    expect(andererPlan(karte('', '2026-11-20T10:00:00.000Z', 0), neu, '')).toBe(false)
  })

  it('derselbe Patient: Der Name wächst beim Tippen, die Felder kommen in beliebiger Reihenfolge', () => {
    expect(gleicherPatient('Erna Frisch', 'Erna Frisch')).toBe(true)
    expect(gleicherPatient('Er', 'Erna Frisch')).toBe(true)
    expect(gleicherPatient('Frisch', 'Erna Frisch')).toBe(true)
    expect(gleicherPatient('Frisch, Erna', 'Erna Frisch')).toBe(true)
    expect(gleicherPatient('Jörg Müller', 'Jorg Muller')).toBe(true)
    expect(gleicherPatient('', 'Erna Frisch')).toBe(true)
  })

  it('ein anderer Patient: kein Wort passt', () => {
    expect(gleicherPatient('Nora Neuerplatz', 'Erna Frisch')).toBe(false)
    expect(gleicherPatient('N', 'Erna Frisch')).toBe(false)
    expect(gleicherPatient('Erna Müller', 'Erna Frisch')).toBe(false)
  })

  it('der Planer nennt seine Basis: Nur wer auf dem abgelegten Stand aufbaut, ersetzt ihn ohne Aufheben', () => {
    const da = karte('Erna Frisch', '2026-11-20T10:00:00.000Z')
    // Weiterarbeit am selben Plan
    expect(ersetztFremden(da, karte('Erna Frisch', '2026-11-20T10:05:00.000Z'), '2026-11-20T10:00:00.000Z')).toBe(false)
    // Neuer Plan, erste Meldung (Basis leer), trifft eine vergebene Nummer: auch wenn der Name zufällig passt
    expect(ersetztFremden(da, karte('E', '2026-12-08T17:00:00.000Z'), '')).toBe(true)
    // Zwei Plätze am selben Plan: Der zweite kennt den Stand des ersten nicht
    expect(ersetztFremden(da, karte('Erna Frisch', '2026-12-08T17:00:00.000Z'), '2026-11-01T08:00:00.000Z')).toBe(true)
    // Dieselbe Fassung noch einmal gemeldet (ganze Liste nach dem einzelnen Plan)
    expect(ersetztFremden(da, { ...da }, '')).toBe(false)
  })

  it('ältere Planer nennen keine Basis: dann entscheidet der Name', () => {
    const da = karte('Erna Frisch', '2026-11-20T10:00:00.000Z')
    expect(ersetztFremden(da, karte('Nora Neuerplatz', '2026-12-08T17:00:00.000Z'), undefined)).toBe(true)
    expect(ersetztFremden(da, karte('Erna Frisch', '2026-12-08T17:00:00.000Z'), undefined)).toBe(false)
  })

  it('aufgehobene Pläne: neueste zuerst, nach 180 Tagen fallen sie heraus', () => {
    const jetzt = new Date('2026-12-08T12:00:00.000Z')
    const alt: Ersetzt = { am: '2026-05-01T00:00:00.000Z', modul: 'privat-kv', nummer: 'KV-2026-A001', karte: karte('Uralt', 't0'), durch: { geaendert: 't1' } }
    const frisch: Ersetzt = { am: '2026-12-01T00:00:00.000Z', modul: 'privat-kv', nummer: 'KV-2026-A002', karte: karte('Vorher', 't2'), durch: { geaendert: 't3' } }
    const neu: Ersetzt = { am: jetzt.toISOString(), modul: 'privat-kv', nummer: 'KV-2026-A001', karte: karte('Erna Frisch', 't4'), inhalt: { plan: { nummer: 'KV-2026-A001' } }, durch: { geaendert: 't5', basis: '' } }
    expect(ersetztMerken([frisch, alt], [neu], jetzt).map((e) => e.karte.patient)).toEqual(['Erna Frisch', 'Vorher'])
  })
})
