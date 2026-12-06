// PlanR-Abrechnungswissen als zweiter Bestand der Chatzeile
import { describe, expect, it } from 'vitest'
import { chatAntworten } from '../src/api/chat.ts'
import { planrSuchen, planrWissenLaden } from '../src/wissen/planr.ts'
import { wissenLaden } from '../src/wissen/laden.ts'

const w = planrWissenLaden()

describe('PlanR-Wissen', () => {
  it('liegt vor und findet Gebührennummern', () => {
    expect(w?.eintraege.length).toBeGreaterThan(500)
    expect(planrSuchen('Wie oft darf GOZ 2410 berechnet werden?', w)[0]?.titel).toBe('GOZ 2410')
  })

  it('Chat ohne Sprachmodell nennt Treffer aus beiden Beständen', async () => {
    const a = await chatAntworten('Was gilt bei GOZ 2410 und Faktor über 2,3?', null, null, wissenLaden())
    expect(a.quellen.some((q) => q.id.startsWith('PLANR-'))).toBe(true)
    expect(a.quellen.some((q) => !q.id.startsWith('PLANR-'))).toBe(true)
  })
})
