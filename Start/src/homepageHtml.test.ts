import { afterEach, describe, expect, it, vi } from 'vitest'
import { bestaetigung } from './buchung'
import { anleitungHtml } from './einrichtung'
import { PVS_LISTE } from './einstellungen'
import { HTML, PVS_GENANNT, RUECK_PLAENE, vergleich } from './homepageHtml'
import { PVS_CONNECTOR, PVS_PLANER } from './pvs'

const GESTRICHEN = /bereits angebunden|stellen wir (für Sie )?her|in Vorbereitung|100\s*%\s*kompatibel|gängigen PVS|jedes PVS\b|jedes andere PVS|jedes Praxisverwaltungssystem|egal welcher Plantyp/i

describe('Startseite: Anrede', () => {
  it('spricht die Praxis durchgehend mit Sie an', () => {
    const text = [HTML, ...vergleich(false).neu, ...vergleich(true).neu].join(' ').replace(/<[^>]+>/g, ' ')
    expect(text.match(/\b(du|dir|dich|dein\w*)\b/gi) ?? []).toEqual([])
  })
})

describe('Startseite: Aussagen zum Praxisprogramm', () => {
  it('sagt die vollständige Anbindung zu, ohne nach Programm zu unterscheiden', () => {
    expect(HTML).toContain('Inkl. vollständiger Anbindung an Ihr PVS')
    expect(HTML).not.toMatch(GESTRICHEN)
  })

  it('nennt DS-Win, Z1.PRO und DENSoffice gleichrangig, daneben neutral „Anderes PVS“', () => {
    expect(PVS_GENANNT.map((p) => p.name)).toEqual(['DS-Win', 'Z1.PRO', 'DENSoffice', 'Anderes PVS'])
    expect(PVS_GENANNT.filter((p) => p.id).map((p) => p.id).sort()).toEqual(Object.keys(PVS_CONNECTOR).sort())
    for (const p of PVS_GENANNT) expect(HTML).toContain(p.name)
  })

  it('nennt kein weiteres Programm beim Namen', () => {
    const weitere = PVS_LISTE.filter((p) => !PVS_CONNECTOR[p.id] && p.id !== 'vdds')
    expect(weitere.length).toBeGreaterThan(0)
    for (const p of weitere) expect(HTML.toLowerCase()).not.toContain(p.name.toLowerCase())
    expect(HTML).not.toMatch(/VDDS|Dampsoft|CGM/)
  })

  it('zeigt als übertragen nur Planarten, die wirklich ins PVS gehen', () => {
    const uebertragen = ['hkp', ...Object.keys(PVS_PLANER)]
    for (const p of RUECK_PLAENE) expect(uebertragen).toContain(p.modul)
    expect(RUECK_PLAENE.map((p) => p.art).join(' ')).not.toMatch(/PAR|KFO/)
    const sektion = HTML.slice(HTML.indexOf('id="pvs"'), HTML.indexOf('id="doku"'))
    expect(sektion.length).toBeGreaterThan(0)
    expect(sektion).not.toMatch(/PAR|KFO|Parodont|Kieferorthop/)
  })

  it('verspricht für die Anbindung weder „sofort“ noch „Doppelklick“', () => {
    expect(HTML).not.toMatch(/Steht sofort|sofort anmelden|Doppelklick|bis zum ersten HKP/i)
    expect(HTML).toContain('Fertig geplant. Steht in <em>Ihrem PVS.</em>')
    expect(HTML).toContain('Die PlanR-Bridge kommt auf Ihren Praxisserver.')
    expect(HTML).toContain('Der Einrichtungsassistent führt Sie durch die Einrichtung für Ihr PVS.')
  })

  it('behauptet nicht, dass Termin, Unterschrift, Video, Kampagne oder Recall als Leistung ins PVS gehen', () => {
    expect(HTML).not.toMatch(/als Leistung ins PVS/i)
    expect(HTML).toContain('Zurück in die <b>Abrechnung</b>. Abgerechnet wird in Ihrem PVS.')
  })

  it('sagt in der Kette nur, dass der Plan ins PVS zurückkehrt, nicht „alles“', () => {
    expect(HTML).not.toMatch(/steht alles in der Abrechnung|kehrt am Ende alles zurück/i)
    expect(HTML).toContain('Am Ende steht der Plan in Ihrem PVS, und dort rechnen Sie ab.')
    expect(HTML).toContain('Hierhin kehrt der Plan am Ende zurück.')
  })

  it('zeigt bei Privat-ZE, MKV und Schiene die Beträge aus dem Rechenkern', () => {
    // Die Rechnung dazu steht je Planer in src/engine/homepageBeispiel.test.ts.
    const summe = (modul: string) => RUECK_PLAENE.find((p) => p.modul === modul)?.summe
    expect(summe('privat-kv')).toBe('1.223,48 €')
    expect(summe('kons-mkv')).toBe('79,72 €')
    expect(summe('privat-kb')).toBe('297,78 €')
  })
})

describe('Einrichtungsassistent: Aussage zum Praxisprogramm', () => {
  it('sagt für jedes Programm ohne Anleitung dasselbe wie die Startseite', () => {
    for (const p of PVS_LISTE.filter((x) => !PVS_CONNECTOR[x.id])) {
      const text = anleitungHtml(p.id)
      expect(text).toContain('Die vollständige Anbindung an Ihr PVS ist inklusive.')
      expect(text).not.toMatch(GESTRICHEN)
    }
  })
})

describe('Bestätigungsseite nach der Buchung: Aussage zur Einrichtung', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('verspricht für jedes Programm dieselbe Einrichtung, ohne Schritte aufzuzählen', () => {
    vi.stubGlobal('document', { title: '' })
    vi.stubGlobal('scrollTo', () => {})
    for (const p of PVS_LISTE) {
      const app = { innerHTML: '', querySelector: () => null }
      bestaetigung(app as unknown as HTMLElement, 'B-1', 'praxis@example.org', p.id, 'angelegt', false)
      expect(app.innerHTML).toContain('Nach der ersten Anmeldung führt Sie der Assistent durch die Einrichtung für Ihr Praxissystem.')
      expect(app.innerHTML).not.toMatch(/führt Sie der Assistent durch alles/)
    }
  })
})
