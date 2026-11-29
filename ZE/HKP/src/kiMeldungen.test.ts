import { describe, expect, it } from 'vitest'
import { leererPlan } from './store/plan'
import { hkpAnwenden, hkpKi, schalter } from './kiPlan'
import { listenFuer, rechnen } from './clara'
import { nieAbhilfe, type KiSchritt, type Meldung } from './planKi'
import type { HkpPlan } from './types'

const zahn = (z: string, felder: Record<string, string | boolean>): KiSchritt => ({ op: 'zahn', zahn: z, felder })
const hinzu = (ebene: string, nr: string, extra: Partial<Extract<KiSchritt, { op: 'hinzu' }>> = {}): KiSchritt =>
  ({ op: 'hinzu', ebene, nr, zahn: '', anzahl: 1, ...extra })

const blick = (plan: HkpPlan) =>
  hkpKi(() => ({ plan, ergebnis: rechnen(plan), listen: listenFuer(plan), gesperrt: false }), () => {}).lesen()
const mitText = (m: Meldung[], teil: string) => m.filter((x) => x.text.includes(teil))

/** Krone auf 16 (Befund ww), fertig gerechnet. */
function mitKrone(schritte: KiSchritt[] = []): HkpPlan {
  const r = hkpAnwenden(leererPlan(), [zahn('16', { befund: 'ww' }), ...schritte])
  expect(r.nicht).toEqual([])
  return r.plan
}

/** Die KI-Zeile setzt keinen Faktor außerhalb von 1,0 bis 3,5; von Hand geht es. */
function mitFaktor(faktor: number, dazu: KiSchritt[] = []): HkpPlan {
  const plan = mitKrone([hinzu('GOZ', '2197', { zahn: '16', faktor: 3.5 }), ...dazu])
  return { ...plan, positionen: plan.positionen.map((p) => (p.ebene === 'GOZ' && p.nr === '2197' ? { ...p, faktor } : p)) }
}

describe('KI-Zeile im Kassen-HKP: Meldungen der Rechnung behalten Stufe, Art und Zeilen', () => {
  it('ein Fehler der Rechnung bleibt ein Fehler', () => {
    const b = blick(leererPlan())
    const ohneBefund = mitText(b.hinweise, 'ohne Befund-Nr.')
    expect(ohneBefund).toHaveLength(1)
    expect(ohneBefund[0]).toMatchObject({ stufe: 'fehler', art: 'rechnung' })
    expect(ohneBefund[0].ids).toBeUndefined()
  })

  it('eine Warnung der Rechnung bleibt eine Warnung', () => {
    const b = blick(mitKrone())
    const ort = mitText(b.hinweise, 'Herstellungsort')
    expect(ort).toHaveLength(1)
    expect(ort[0]).toMatchObject({ stufe: 'warnung', art: 'rechnung' })
  })

  it('jeder Hinweis der Rechnung steht mit seiner Stufe im Blick, keiner zweimal', () => {
    const plan = mitKrone()
    const e = rechnen(plan)
    const b = blick(plan)
    for (const h of e.hinweise) {
      const da = b.hinweise.filter((m) => m.text === h.text)
      expect(da, h.text).toHaveLength(1)
      expect(da[0].stufe, h.text).toBe(h.stufe)
    }
    expect(e.hinweise.some((h) => h.stufe !== 'info')).toBe(true)
  })

  it('Gipsmodell und gedrucktes Modell: Fehler mit beiden Zeilen, als Ausschluss, damit die Zeile fragt statt zu wählen', () => {
    const plan = mitKrone([hinzu('BEB', '0009', { preis: 20, text: 'Gedrucktes Modell' })])
    const b = blick(plan)
    const m = mitText(b.hinweise, 'Gipsmodell und gedrucktes Modell')
    expect(m).toHaveLength(1)
    expect(m[0]).toMatchObject({ stufe: 'fehler', art: 'ausschluss' })
    const zeilen = b.positionen.filter((p) => m[0].ids?.includes(p.id))
    expect(zeilen.length).toBeGreaterThanOrEqual(2)
    expect(zeilen.some((p) => p.ebene === 'BEB' && p.nr === '0009')).toBe(true)
    expect(zeilen.some((p) => p.ebene === 'BEL')).toBe(true)
    expect(m[0].abhilfe).toBeUndefined()
  })

  it('GOZ-Faktor: die Zeilenprüfung und die Rechnung melden dieselbe Zeile einmal, mit der strengeren Stufe', () => {
    const ueber = blick(mitFaktor(3.8))
    const hoch = ueber.hinweise.filter((m) => m.art?.startsWith('faktor_ueber_35'))
    expect(hoch).toHaveLength(1)
    expect(hoch[0].stufe).toBe('fehler')
    expect(mitText(ueber.hinweise, 'schriftliche Vereinbarung nach § 2 GOZ vor Behandlung')).toHaveLength(0)

    const unter = blick(mitFaktor(0.8))
    const tief = unter.hinweise.filter((m) => m.art === 'faktor_unter_1')
    expect(tief).toHaveLength(1)
    expect(tief[0].stufe).toBe('fehler')
    expect(tief[0].ids).toHaveLength(1)
  })

  it('keine Meldung nennt als Abhilfe einen Schalter, den der Korrekturlauf nie stellt', () => {
    const plaene = [
      leererPlan(),
      mitKrone(),
      mitFaktor(3.8, [hinzu('BEB', '0009', { preis: 20, text: 'Gedrucktes Modell' })]),
      mitKrone([{ op: 'schalter', name: 'versorgungsart', wert: 'gleichartig' }]),
    ]
    for (const plan of plaene) {
      const b = blick(plan)
      const namen = new Set(schalter(plan, {}).map((s) => s.name))
      for (const m of b.hinweise) for (const name of m.abhilfe ?? []) {
        expect(nieAbhilfe(name), `${m.text}: ${name}`).toBe(false)
        expect(namen.has(name), `${m.text}: ${name}`).toBe(true)
      }
    }
    for (const name of ['bonus', 'haertefall', 'versorgungsart', 'kronenmaterial', 'kronenDazu', 'zielEigenanteil', 'reparatur.art']) expect(nieAbhilfe(name), name).toBe(true)
    for (const name of ['abformung', 'labor', 'verblendung']) expect(nieAbhilfe(name), name).toBe(false)
  })
})
