import { describe, expect, it } from 'vitest'
import { planHandyAusKopf, planHandyDarf, planHandyMeldung, planHandyPruefen, planHandySignatur } from './planHandy'

const KEY = 'geheim-test'
const jetzt = Date.UTC(2026, 11, 10, 8)
const exp = Math.floor(jetzt / 1000) + 3600
const a = { clientId: 'praxis-1', modul: 'privat-kv', nummer: 'ZE-2026-A004' }
const t = `${exp}.${planHandySignatur(KEY, a, exp)}`

describe('Privatplan mit Reglern in der Clara-App', () => {
  it('nimmt nur einen von MAS signierten Link für genau diesen Plan', () => {
    expect(planHandyPruefen({ c: a.clientId, m: a.modul, n: a.nummer, t }, KEY, jetzt)).toEqual({ ...a, exp })
    expect(planHandyPruefen({ c: a.clientId, m: a.modul, n: 'ZE-2026-A005', t }, KEY, jetzt)).toBeNull()
    expect(planHandyPruefen({ c: 'andere', m: a.modul, n: a.nummer, t }, KEY, jetzt)).toBeNull()
    expect(planHandyPruefen({ c: a.clientId, m: 'privat-impl', n: a.nummer, t }, KEY, jetzt)).toBeNull()
    expect(planHandyPruefen({ c: a.clientId, m: a.modul, n: a.nummer, t }, 'anderer', jetzt)).toBeNull()
    expect(planHandyPruefen({ c: a.clientId, m: a.modul, n: a.nummer, t }, '', jetzt)).toBeNull()
  })
  it('gilt nicht abgelaufen und nicht länger als 12 Stunden', () => {
    expect(planHandyPruefen({ c: a.clientId, m: a.modul, n: a.nummer, t }, KEY, (exp + 1) * 1000)).toBeNull()
    const lang = Math.floor(jetzt / 1000) + 2 * 86400
    expect(planHandyPruefen({ c: a.clientId, m: a.modul, n: a.nummer, t: `${lang}.${planHandySignatur(KEY, a, lang)}` }, KEY, jetzt)).toBeNull()
  })
  it('Kassen-HKP geht nicht über diesen Weg', () => {
    const h = { ...a, modul: 'hkp' }
    expect(planHandyPruefen({ c: h.clientId, m: 'hkp', n: h.nummer, t: `${exp}.${planHandySignatur(KEY, h, exp)}` }, KEY, jetzt)).toBeNull()
  })
  it('liest den Schlüssel aus dem Kopf, wie der Planer ihn schickt', () => {
    const kopf = encodeURIComponent([a.clientId, a.modul, a.nummer, t].join('~'))
    expect(planHandyAusKopf(kopf, KEY, jetzt)).toEqual({ ...a, exp })
    expect(planHandyAusKopf(`${kopf}~x`, KEY, jetzt)).toBeNull()
    expect(planHandyAusKopf('%E0%A4%A', KEY, jetzt)).toBeNull()
  })
  it('darf nur lesen, was der Planer für diesen Plan braucht, und diesen Plan speichern', () => {
    const q = (s: string) => new URLSearchParams(s)
    expect(planHandyDarf(a, 'GET', '/api/plaene', q(`nur=inhalt&modul=${a.modul}&nummer=${a.nummer}`))).toBe(true)
    expect(planHandyDarf(a, 'GET', '/api/plaene', q(`nur=inhalt&modul=${a.modul}&nummer=ZE-2026-A001`))).toBe(false)
    expect(planHandyDarf(a, 'GET', '/api/plaene', q(''))).toBe(false)
    expect(planHandyDarf(a, 'GET', '/api/plaene', q(`nur=abgleich&modul=${a.modul}`))).toBe(true)
    expect(planHandyDarf(a, 'GET', '/api/planer-einstellungen', q('modul=privat-impl'))).toBe(false)
    expect(planHandyDarf(a, 'PUT', '/api/plaene', q(''))).toBe(true)
    expect(planHandyDarf(a, 'PUT', '/api/planer-einstellungen', q(''))).toBe(false)
    expect(planHandyDarf(a, 'POST', '/api/plaene/loeschen', q(''))).toBe(false)
    expect(planHandyDarf(a, 'GET', '/api/benutzer', q(''))).toBe(false)
  })
  it('speichert nur diesen einen Plan, nie ein Löschen', () => {
    const body = { modul: a.modul, plaene: [{ modul: a.modul, nummer: a.nummer, betrag: 1 }, { modul: a.modul, nummer: 'ZE-2026-A001' }], entfernt: [{ nummer: 'ZE-2026-A002' }] }
    expect(planHandyMeldung(a, body)).toEqual({ modul: a.modul, plaene: [{ modul: a.modul, nummer: a.nummer, betrag: 1 }], entfernt: [] })
    expect(planHandyMeldung(a, { modul: a.modul, plaene: [{ modul: a.modul, nummer: 'ZE-2026-A001' }] })).toBeNull()
    expect(planHandyMeldung(a, { modul: 'privat-impl', plaene: [{ modul: 'privat-impl', nummer: a.nummer }] })).toBeNull()
  })
})
