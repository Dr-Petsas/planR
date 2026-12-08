import { describe, expect, it } from 'vitest'
import { abgleichen, angefragtUebernehmen, datumZeit, laufVonNummer, leerOhneAblage, neueMarke, nummerMitLauf, ohneGeloeschte, umnummern, ungespeichert, zielNummer, type AblageEintrag } from './ablage'

describe('Plan aus der Übersicht öffnen', () => {
  const e = (nummer: string, geaendert: string, plan: object): AblageEintrag<object> => ({ nummer, patient: '', betrag: 0, geaendert, status: 'entwurf', plan })
  it('fehlt im Browser: wird übernommen', () => {
    expect(angefragtUebernehmen([e('A', '2026-11-01', {})], e('B', '2026-11-03', { x: 1 })).map((x) => x.nummer)).toEqual(['B', 'A'])
  })
  it('neuerer Stand ersetzt, älterer nicht', () => {
    const lokal = [e('B', '2026-11-02', { alt: true })]
    expect(angefragtUebernehmen(lokal, e('B', '2026-11-03', { neu: true }))[0].plan).toEqual({ neu: true })
    expect(angefragtUebernehmen(lokal, e('B', '2026-11-01', { aelter: true }))).toBe(lokal)
    expect(angefragtUebernehmen(lokal, null)).toBe(lokal)
  })
})

const eintrag = (plan: object): AblageEintrag<object> => ({ nummer: 'X-1', patient: '', betrag: 0, geaendert: '', status: 'entwurf', plan })

describe('Ablage', () => {
  it('ohne Eintrag gilt der Plan als nicht gespeichert', () => {
    expect(ungespeichert({ a: 1 }, undefined)).toBe(true)
  })
  it('gleicher Inhalt gilt als gespeichert, geänderter nicht', () => {
    expect(ungespeichert({ a: 1, b: [2] }, eintrag({ a: 1, b: [2] }))).toBe(false)
    expect(ungespeichert({ a: 1, b: [3] }, eintrag({ a: 1, b: [2] }))).toBe(true)
  })
  it('Zeitstempel deutsch, fehlend als Strich', () => {
    expect(datumZeit(undefined)).toBe('—')
    expect(datumZeit('2026-10-07T06:30:00.000Z')).toMatch(/^07\.10\.2026/)
  })
  it('in der Übersicht gelöschte Pläne fliegen raus, neu gespeicherte bleiben', () => {
    const liste = [
      { ...eintrag({}), nummer: 'A', geaendert: '2026-10-07T08:00:00.000Z' },
      { ...eintrag({}), nummer: 'B', geaendert: '2026-10-07T12:00:00.000Z' },
      { ...eintrag({}), nummer: 'C', geaendert: '2026-10-07T08:00:00.000Z' },
    ]
    const weg = [{ nummer: 'A', geaendert: '2026-10-07T08:00:00.000Z' }, { nummer: 'B', geaendert: '2026-10-07T09:00:00.000Z' }]
    expect(ohneGeloeschte(liste, weg).map((e) => e.nummer)).toEqual(['B', 'C'])
  })
  it('importierte Pläne kommen als Entwurf in die Ablage, ein neuerer eigener Stand bleibt', () => {
    const liste = [
      { ...eintrag({ alt: 1 }), nummer: 'A', status: 'freigegeben' as const, geaendert: '2026-10-07T08:00:00.000Z' },
      { ...eintrag({ eigen: 1 }), nummer: 'B', geaendert: '2026-10-07T12:00:00.000Z' },
    ]
    const imp = (nummer: string, geaendert: string) => ({ nummer, patient: 'P', betrag: 5, geaendert, plan: { neu: nummer } })
    const neu = abgleichen(liste, [], [imp('A', '2026-10-07T10:00:00.000Z'), imp('B', '2026-10-07T10:00:00.000Z'), imp('C', '2026-10-07T10:00:00.000Z')])
    expect(neu.map((e) => e.nummer)).toEqual(['C', 'A', 'B'])
    expect(neu.find((e) => e.nummer === 'A')).toMatchObject({ status: 'entwurf', plan: { neu: 'A' }, geaendert: '2026-10-07T10:00:00.000Z' })
    expect(neu.find((e) => e.nummer === 'B')?.plan).toEqual({ eigen: 1 })
    expect(abgleichen(liste, [], [])).toEqual(liste)
  })
})

describe('Arztstempel', () => {
  it('Stempelzeilen wie im Briefkopf, Zahnarzt nicht doppelt', async () => {
    const { stempelZeilen } = await import('./arzt')
    const p = { name: 'Zahnarztpraxis Dr. med. dent. Michael Petsas', zahnarzt: 'Dr. med. dent. Michael Petsas', strasse: 'Luise-Rainer-Str. 6-10', plz: '40235', ort: 'D\u00fcsseldorf', telefon: '0211 3029 3029' }
    expect(stempelZeilen(p)).toEqual(['Zahnarztpraxis', 'Dr. med. dent. Michael Petsas', 'Luise-Rainer-Str. 6-10', '40235 D\u00fcsseldorf', 'Tel. 0211 3029 3029'])
    expect(stempelZeilen({ ...p, name: 'Praxis am Markt', zahnarzt: '' }, 'Dr. Michael Petsas')[1]).toBe('Dr. Michael Petsas')
  })
})

// Ein Planer, direkt in einem Browser ohne Planer-Daten geöffnet, speicherte nach einer halben Sekunde seinen
// leeren Startplan (A001) von selbst und ersetzte in der PlanR-Übersicht den Plan der Praxis mit dieser Nummer.
describe('Leerer Startplan und Nummer der Praxis', () => {
  it('der unberührte leere Startplan wird nicht von selbst abgelegt', () => {
    expect(leerOhneAblage({ patient: '' }, undefined, true)).toBe(true)
    expect(leerOhneAblage({ patient: '  ' }, undefined, true)).toBe(true)
  })

  it('hat er einen Patienten, wurde er bearbeitet oder liegt er schon in der Ablage, wird gespeichert wie bisher', () => {
    expect(leerOhneAblage({ patient: 'Erna Frisch' }, undefined, true)).toBe(false)
    expect(leerOhneAblage({ patient: '' }, undefined, false)).toBe(false)
    expect(leerOhneAblage({ patient: '' }, eintrag({}), true)).toBe(false)
  })

  it('Lauf einer Nummer des laufenden Jahres; fremde Jahre und Unlesbares zählen nicht', () => {
    expect(laufVonNummer('PKB-2026-A001', 2026)).toBe(1)
    expect(laufVonNummer('PKB-2026-B001', 2026)).toBe(1000)
    expect(laufVonNummer('PAR-2026-007', 2026)).toBe(7)
    expect(laufVonNummer('PKB-2025-A009', 2026)).toBe(0)
    expect(laufVonNummer('irgendwas', 2026)).toBe(0)
  })
})

// Jeder neue Plan trägt eine eigene Marke. Liegt unter seiner Nummer in der Praxis schon ein anderer Plan, nimmt
// PlanR ihn nicht an und nennt die Nummer als vergeben: Der Planer zieht ihn auf die nächste freie Nummer um.
describe('Nummer in der Praxis schon vergeben: Der Plan zieht auf die nächste freie um', () => {
  const plan = (nummer: string, patient: string, mehr: Partial<AblageEintrag<{ nummer: string; text: string }>> = {}): AblageEintrag<{ nummer: string; text: string }> =>
    ({ nummer, patient, betrag: 12, geaendert: '2026-12-08T17:00:00.000Z', status: 'entwurf', plan: { nummer, text: patient }, ...mehr })

  it('die Marke eines neuen Plans passt durch die Prüfung von PlanR und ist jedes Mal eine andere', () => {
    const a = neueMarke(), b = neueMarke()
    expect(a).toMatch(/^[A-Za-z0-9-]{8,40}$/)
    expect(a).not.toBe(b)
  })

  it('dieselbe Planart, anderer Lauf im laufenden Jahr', () => {
    expect(nummerMitLauf('PKB-2026-A001', 4, 2026)).toBe('PKB-2026-A004')
    expect(nummerMitLauf('IMPL-2025-A017', 1000, 2026)).toBe('IMPL-2026-B001')
    expect(nummerMitLauf('PAR-2026-007', 8, 2026)).toBe('PAR-2026-A008')
    expect(nummerMitLauf('irgendwas', 4, 2026)).toBe('')
    expect(nummerMitLauf('PKB-2026-A001', 0, 2026)).toBe('')
  })

  it('der abgelehnte Plan bekommt den freien Lauf; Inhalt, Marke und Stand bleiben, die anderen Pläne auch', () => {
    const liste = [plan('PKB-2026-A001', 'Nils Neu', { marke: 'marke-eins-0001', basis: '' }), plan('PKB-2026-A002', 'Paula Schiene')]
    const r = umnummern(liste, ['PKB-2026-A001'], 5, 2026)
    expect(r.paare).toEqual([{ von: 'PKB-2026-A001', nach: 'PKB-2026-A005' }])
    expect(r.liste[0]).toEqual({ ...liste[0], nummer: 'PKB-2026-A005', plan: { nummer: 'PKB-2026-A005', text: 'Nils Neu' } })
    expect(r.liste[1]).toBe(liste[1])
  })

  it('mehrere abgelehnte Pläne bekommen fortlaufende Nummern; was die Ablage selbst schon belegt, wird übersprungen', () => {
    const liste = [plan('PKB-2026-A001', 'Eins'), plan('PKB-2026-A002', 'Zwei'), plan('PKB-2026-A005', 'Schon da')]
    const r = umnummern(liste, ['PKB-2026-A001', 'PKB-2026-A002'], 4, 2026)
    expect(r.paare).toEqual([{ von: 'PKB-2026-A001', nach: 'PKB-2026-A004' }, { von: 'PKB-2026-A002', nach: 'PKB-2026-A006' }])
    expect(r.liste.map((e) => e.nummer)).toEqual(['PKB-2026-A004', 'PKB-2026-A006', 'PKB-2026-A005'])
  })

  it('nichts umzuziehen: Nummer nicht (mehr) in der Ablage oder kein freier Lauf genannt', () => {
    const liste = [plan('PKB-2026-A002', 'Zwei')]
    expect(umnummern(liste, ['PKB-2026-A001'], 4, 2026)).toEqual({ liste, paare: [] })
    expect(umnummern(liste, ['PKB-2026-A002'], 0, 2026)).toEqual({ liste, paare: [] })
  })

  it('der offene Plan trägt noch die abgelehnte Nummer: Gespeichert wird unter der neuen, solange die alte in der Ablage fehlt', () => {
    const umzuege = new Map([['PKB-2026-A001', 'PKB-2026-A005']])
    expect(zielNummer([plan('PKB-2026-A005', 'Nils Neu')], umzuege, 'PKB-2026-A001')).toBe('PKB-2026-A005')
    expect(zielNummer([plan('PKB-2026-A005', 'Nils Neu')], umzuege, 'PKB-2026-A002')).toBe('PKB-2026-A002')
    // Liegt unter der alten Nummer wieder ein Plan in der Ablage (aus der Übersicht geöffnet), gilt sie wieder.
    expect(zielNummer([plan('PKB-2026-A001', 'Paula Praxis'), plan('PKB-2026-A005', 'Nils Neu')], umzuege, 'PKB-2026-A001')).toBe('PKB-2026-A001')
    expect(zielNummer([], undefined, 'PKB-2026-A001')).toBe('PKB-2026-A001')
  })
})
