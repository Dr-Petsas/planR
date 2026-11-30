import { describe, expect, it } from 'vitest'
import { PVS_LISTE, pvsVon } from './einstellungen'
import { HTML, PVS_ANGEBUNDEN, vergleich } from './homepageHtml'
import { PVS_CONNECTOR } from './pvs'

describe('Startseite: Anrede', () => {
  it('spricht die Praxis durchgehend mit Sie an', () => {
    const text = [HTML, ...vergleich(false).neu, ...vergleich(true).neu].join(' ').replace(/<[^>]+>/g, ' ')
    expect(text.match(/\b(du|dir|dich|dein\w*)\b/gi) ?? []).toEqual([])
  })
})

describe('Startseite: Aussagen zum Praxisprogramm', () => {
  it('nennt als angebunden genau die Programme mit Connector in der Bridge', () => {
    expect(PVS_ANGEBUNDEN.map((p) => p.id).sort()).toEqual(Object.keys(PVS_CONNECTOR).sort())
    for (const p of PVS_ANGEBUNDEN) expect(pvsVon(p.id)?.bereit).toBe(true)
  })

  it('nennt kein Programm ohne Connector', () => {
    const ohne = PVS_LISTE.filter((p) => !PVS_CONNECTOR[p.id] && p.id !== 'vdds')
    expect(ohne.length).toBeGreaterThan(0)
    for (const p of ohne) expect(HTML.toLowerCase()).not.toContain(p.name.toLowerCase())
    expect(HTML).not.toContain('VDDS')
  })

  it('verspricht die Anbindung, nicht eine bestehende Kompatibilität mit jedem Programm', () => {
    expect(HTML).not.toMatch(/100\s*%\s*kompatibel|jedes PVS\b|gängigen PVS|jedem weiteren Programm|jedes Praxisverwaltungssystem/i)
    expect(HTML).toContain('Inkl. vollständiger Anbindung an Ihr PVS')
    expect(HTML).toContain('für jedes andere PVS stellen wir die Anbindung her')
  })
})
