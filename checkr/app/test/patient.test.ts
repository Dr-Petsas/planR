// Patientenerkennung: nur Werte, die wörtlich in Schreiben/Kartei stehen
import { describe, expect, it } from 'vitest'
import { patientErkennen } from '../src/api/patient.ts'
import type { Modell } from '../src/modell/adapter.ts'

const modell = (antwort: object): Modell => ({ name: 'test', live: true, antworten: async () => JSON.stringify(antwort) })

describe('Patient erkennen', () => {
  it('behält wörtliche Werte, verwirft erfundene', async () => {
    const r = await patientErkennen('Belegnummer: BH-2026-74957\nSehr geehrter Herr [Name]', [{ name: 'kartei.txt', text: 'Patient: Max Mustermann, geb. 01.02.1960' }],
      modell({ name: 'Max Mustermann', geburtsdatum: '01.02.1960', aktenzeichen: 'BH-2026-74957', datum: '13.08.2026', fall: 'Implantate Zahn 31' }))
    expect(r.patient.name).toBe('Max Mustermann')
    expect(r.patient.aktenzeichen).toBe('BH-2026-74957')
    expect(r.patient.datum).toBeNull()
    expect(r.patient.fall).toBe('Implantate Zahn 31')
  })

  it('Platzhalter und ohne Sprachmodell: nichts erkannt', async () => {
    expect((await patientErkennen('Herr [Name]', [], modell({ name: '[Name]' }))).patient.name).toBeNull()
    expect((await patientErkennen('x', [], null)).patient.name).toBeNull()
  })
})
