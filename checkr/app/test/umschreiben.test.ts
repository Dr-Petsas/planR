// Markierten Brieftext neu schreiben: neue Fassung nur ohne neue Fundstellen und Zahlen
import { describe, expect, it } from 'vitest'
import { tonAnpassen, umschreiben } from '../src/api/chat.ts'
import type { Modell } from '../src/modell/adapter.ts'

const modell = (text: string): Modell => ({ name: 't', live: true, antworten: async () => JSON.stringify({ text }) })
const absatz = 'Die Kürzung von GOZ 2080 auf den Faktor 2,3 ist nicht nachvollziehbar.'

describe('Umschreiben', () => {
  it('liefert die neue Fassung', async () => {
    expect((await umschreiben('nicht nachvollziehbar', absatz, 'schärfer', { ton: 5 }, modell('eindeutig unberechtigt'))).text).toBe('eindeutig unberechtigt')
  })
  it('verwirft neue Paragraphen und Zahlen', async () => {
    expect((await umschreiben('nicht nachvollziehbar', absatz, 'schärfer', {}, modell('unberechtigt nach § 5 Abs. 2 GOZ'))).text).toBeNull()
    expect((await umschreiben('nicht nachvollziehbar', absatz, 'schärfer', {}, modell('um 61,08 € zu Unrecht gekürzt'))).text).toBeNull()
  })
  it('Tonlage: je Absatz geprüft, ungedeckte Absätze bleiben (null)', async () => {
    const m: Modell = { name: 't', live: true, antworten: async () => JSON.stringify({ absaetze: ['Die Kürzung von GOZ 2080 auf 2,3 ist unberechtigt.', 'Neu nach § 5 GOZ.'] }) }
    const r = await tonAnpassen([absatz, 'Wir bitten um Prüfung.'], 5, 'kostentraeger', m)
    expect(r.absaetze[0]).toContain('unberechtigt')
    expect(r.absaetze[1]).toBeNull()
  })

  it('ohne Sprachmodell kein Ersatz', async () => {
    expect((await umschreiben('x y z', absatz, 'kürzer', {}, null)).text).toBeNull()
  })
})
