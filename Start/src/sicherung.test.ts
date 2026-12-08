import { describe, expect, it } from 'vitest'
import { kartePrüfen, planDateiLesen, type PlanKarte } from './plaene'
import { merkAus, sicherungAus, sicherungFaellig, sicherungLesen, sicherungName, sicherungOrt, sicherungStand, sicherungZahl, tagIn } from './sicherung'

const karte = (nummer: string, patient: string, geaendert: string, mehr: Partial<PlanKarte> = {}): PlanKarte =>
  kartePrüfen({ modul: 'privat-kb', kuerzel: 'KB', art: 'Privat', nummer, patient, betrag: 120.5, status: 'entwurf', geaendert, ...mehr })!
const JETZT = new Date('2026-12-08T19:00:00.000Z')

describe('Sicherung der Pläne als eine Datei', () => {
  const s = sicherungAus({
    plaene: [
      { karte: karte('PKB-2026-A001', 'Anna Alt', '2026-12-01T10:00:00.000Z'), plan: { nummer: 'PKB-2026-A001', patient: { name: 'Anna Alt' } } },
      { karte: karte('PKB-2026-A002', 'Ohne Inhalt', '2026-12-02T10:00:00.000Z') },
    ],
    papierkorb: [
      { karte: karte('PKB-2026-A003', 'Gerd Weg', '2026-11-20T10:00:00.000Z'), plan: { nummer: 'PKB-2026-A003' }, am: '2026-11-21T08:00:00.000Z' },
      { karte: karte('PKB-2026-A004', 'Nur Zeile', '2026-11-20T10:00:00.000Z'), am: '2026-11-21T08:00:00.000Z' },
    ],
    ersetzt: [
      { karte: karte('PKB-2026-A001', 'Vera Vorher', '2026-11-26T09:00:00.000Z'), plan: { nummer: 'PKB-2026-A001', patient: { name: 'Vera Vorher' } }, am: '2026-12-01T10:00:00.000Z' },
    ],
  }, JETZT)

  it('trägt jeden Plan mit Inhalt als Plandatei, dazu seinen Stand', () => {
    expect(s.format).toBe('planr-sicherung')
    expect(s.erstellt).toBe('2026-12-08T19:00:00.000Z')
    expect(s.plaene).toHaveLength(1)
    expect(s.plaene[0]).toMatchObject({ format: 'planr-plan', modul: 'privat-kb', nummer: 'PKB-2026-A001', patient: 'Anna Alt', betrag: 120.5, geaendert: '2026-12-01T10:00:00.000Z' })
    expect(s.plaene[0].plan).toEqual({ nummer: 'PKB-2026-A001', patient: { name: 'Anna Alt' } })
  })

  it('jeder gesicherte Plan lässt sich einzeln wie eine Plandatei einlesen', () => {
    const { datei } = planDateiLesen(JSON.parse(JSON.stringify(s.plaene[0])))
    expect(datei).toMatchObject({ modul: 'privat-kb', nummer: 'PKB-2026-A001', patient: 'Anna Alt' })
  })

  it('nennt Pläne ohne bekannten Inhalt ehrlich als Zeile, statt sie zu verschweigen', () => {
    expect(s.ohneInhalt).toEqual([{ modul: 'privat-kb', kuerzel: 'KB', nummer: 'PKB-2026-A002', patient: 'Ohne Inhalt', geaendert: '2026-12-02T10:00:00.000Z' }])
  })

  it('nimmt Papierkorb und ersetzte Pläne mit, wenn ihr Inhalt noch da ist', () => {
    expect(s.papierkorb.map((p) => [p.nummer, p.patient, p.am])).toEqual([['PKB-2026-A003', 'Gerd Weg', '2026-11-21T08:00:00.000Z']])
    expect(s.ersetzt.map((p) => [p.nummer, p.patient, p.am])).toEqual([['PKB-2026-A001', 'Vera Vorher', '2026-12-01T10:00:00.000Z']])
    expect(sicherungZahl(s)).toBe(3)
  })

  it('liest die eigene Datei wieder ein', () => {
    const { sicherung, fehler } = sicherungLesen(JSON.parse(JSON.stringify(s)))
    expect(fehler).toBeUndefined()
    expect(sicherung).toEqual(s)
  })

  it('wirft beim Einlesen kaputte Einträge weg, statt daran zu scheitern', () => {
    const roh = JSON.parse(JSON.stringify(s)) as { plaene: unknown[]; ersetzt: unknown }
    roh.plaene.push({ format: 'planr-plan', modul: 'privat-kb' }, 'quatsch', null)
    roh.ersetzt = 'kein Feld'
    const { sicherung } = sicherungLesen(roh)
    expect(sicherung?.plaene).toHaveLength(1)
    expect(sicherung?.ersetzt).toEqual([])
  })

  it('nimmt auch eine einzelne Plandatei: eine Sicherung mit einem Plan', () => {
    const einzeln = { ...s.plaene[0] } as Record<string, unknown>
    delete einzeln.geaendert
    const { sicherung } = sicherungLesen(einzeln)
    expect(sicherung?.plaene.map((p) => p.nummer)).toEqual(['PKB-2026-A001'])
    expect(sicherung?.plaene[0].geaendert).toBe('2026-12-08T19:00:00.000Z')
  })

  it('weist fremde Dateien mit einem klaren Satz ab', () => {
    expect(sicherungLesen({ irgendwas: 1 }).fehler).toBe('Die Datei ist keine PlanR-Sicherung.')
    expect(sicherungLesen([1, 2]).fehler).toBe('Die Datei ist keine PlanR-Sicherung.')
    expect(sicherungLesen({ format: 'planr-sicherung', version: 2, plaene: [] }).fehler).toBe('Diese Sicherung stammt aus einer neueren PlanR-Version.')
  })
})

describe('Plan aus der Sicherung gegen die Übersicht von heute', () => {
  const heute = [karte('PKB-2026-A001', 'Anna Alt', '2026-12-05T10:00:00.000Z'), karte('PKB-2026-A002', 'Bea Gleich', '2026-12-02T10:00:00.000Z')]
  const plan = (nummer: string, geaendert: string, patient = 'Anna Alt') => sicherungAus({ plaene: [{ karte: karte(nummer, patient, geaendert), plan: {} }] }, JETZT).plaene[0]

  it('fehlt, gleich, heute neuer, heute älter', () => {
    expect(sicherungStand(plan('PKB-2026-A009', '2026-12-01T10:00:00.000Z'), heute)).toBe('fehlt')
    expect(sicherungStand(plan('PKB-2026-A002', '2026-12-02T10:00:00.000Z', 'Bea Gleich'), heute)).toBe('gleich')
    expect(sicherungStand(plan('PKB-2026-A001', '2026-12-01T10:00:00.000Z'), heute)).toBe('neuer')
    expect(sicherungStand(plan('PKB-2026-A001', '2026-12-06T10:00:00.000Z'), heute)).toBe('aelter')
  })

  it('steht unter der Nummer heute ein anderer Patient, ist das ein anderer Plan', () => {
    expect(sicherungStand(plan('PKB-2026-A001', '2026-12-01T10:00:00.000Z', 'Vera Vorher'), heute)).toBe('anderer')
  })

  it('gleiche Nummer in einem anderen Planer zählt nicht', () => {
    const kv = { ...plan('PKB-2026-A001', '2026-12-01T10:00:00.000Z'), modul: 'privat-kv' }
    expect(sicherungStand(kv, heute)).toBe('fehlt')
  })
})

describe('Tägliche Sicherung auf diesem PC', () => {
  it('rechnet den Tag in deutscher Zeit, nicht in UTC', () => {
    expect(tagIn(new Date('2026-12-08T22:30:00.000Z'))).toBe('2026-12-08')
    expect(tagIn(new Date('2026-12-08T23:30:00.000Z'))).toBe('2026-12-09')
    expect(tagIn(new Date('2026-07-01T22:30:00.000Z'))).toBe('2026-07-02')
  })

  it('ist fällig, wenn sie eingeschaltet ist und heute noch keine lief', () => {
    expect(sicherungFaellig({ auto: true, zuletzt: '2026-12-07' }, JETZT)).toBe(true)
    expect(sicherungFaellig({ auto: true }, JETZT)).toBe(true)
    expect(sicherungFaellig({ auto: true, zuletzt: '2026-12-08' }, JETZT)).toBe(false)
    expect(sicherungFaellig({ auto: false, zuletzt: '2026-12-01' }, JETZT)).toBe(false)
    expect(sicherungFaellig({}, JETZT)).toBe(false)
  })

  it('merkt sich je Praxis im Browser, ob und wann gesichert wurde; Unlesbares heißt aus', () => {
    expect(sicherungOrt('p-abc')).toBe('planr.sicherung.v1.p-abc')
    expect(merkAus('{"auto":true,"zuletzt":"2026-12-07"}')).toEqual({ auto: true, zuletzt: '2026-12-07' })
    expect(merkAus(null)).toEqual({ auto: false })
    expect(merkAus('kaputt')).toEqual({ auto: false })
    expect(merkAus('{"auto":"ja","zuletzt":5}')).toEqual({ auto: false })
    expect(sicherungFaellig(merkAus(null), JETZT)).toBe(false)
  })

  it('nennt die Datei nach dem Tag, ohne Patientennamen', () => {
    expect(sicherungName(JETZT)).toBe('PlanR-Sicherung-2026-12-08.json')
  })
})
