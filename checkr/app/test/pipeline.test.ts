import { afterEach, describe, expect, it, vi } from 'vitest'
import { beispieleLaden, eingabeAusBeispiel, type BeispielFall } from '../src/einlesen/fall.ts'
import { ChatModell, liveKonfiguriert } from '../src/modell/adapter.ts'
import { BasisMock, ERFUNDENES_AZ, GegenprobeMock, OrakelMock } from '../src/modell/mock.ts'
import { fallPruefen } from '../src/pipeline.ts'
import { fallBewerten } from '../src/pruefstand/auswerten.ts'
import { claraFrei } from '../src/pruefstand/claraFrei.ts'
import { pruefstand } from '../src/pruefstand/cli.ts'
import { schicht, stichprobe } from '../src/pruefstand/stichprobe.ts'
import { wissenLaden } from '../src/wissen/laden.ts'

const w = wissenLaden()
const { faelle } = beispieleLaden()
const nachId = new Map<string, BeispielFall>(faelle.map((f) => [f.id, f]))
const probe = stichprobe(faelle, 12)

afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

describe('Einlesen', () => {
  it('Eingabe enthält keine Erwartung', () => {
    const e = eingabeAusBeispiel(faelle[0]) as unknown as Record<string, unknown>
    expect(e.erwartung).toBeUndefined()
    expect(typeof e.schreiben).toBe('string')
  })
})

describe('Stichprobe', () => {
  it('ist geschichtet, gleich groß und wiederholbar', () => {
    const a = stichprobe(faelle, 60)
    expect(a).toHaveLength(60)
    expect(stichprobe(faelle, 60).map((f) => f.id)).toEqual(a.map((f) => f.id))
    const schichten = new Set(faelle.map(schicht))
    const gezogen = new Set(a.map(schicht))
    expect(gezogen.size).toBeGreaterThanOrEqual(Math.min(schichten.size, 20))
    expect(a.some((f) => f.erwartung.empfehlung === 'rueckfrage')).toBe(true)
    expect(a.some((f) => (f.erwartung.teile?.length ?? 1) > 1)).toBe(true)
  })
})

describe('Pipeline mit Mocks', () => {
  it('Basis-Mock läuft durch und zitiert nur Gültiges', async () => {
    for (const f of probe.slice(0, 4)) {
      const l = await fallPruefen(eingabeAusBeispiel(f), new BasisMock(), { w, fallId: f.id })
      const b = fallBewerten(f, l, w)
      expect(b.ungueltige_zitate).toEqual([])
      expect(b.ungeprueft_im_text).toEqual([])
    }
  })

  it('Orakel: richtige Antwort bleibt richtig, 0 ungültige Zitate', async () => {
    const orakel = new OrakelMock(nachId, w)
    for (const f of probe) {
      const l = await fallPruefen(eingabeAusBeispiel(f), orakel, { w, fallId: f.id })
      const b = fallBewerten(f, l, w)
      expect(b.ungueltige_zitate).toEqual([])
      // Rückfrage-Fälle: seit 01.12.2026 entwirft ReplyR immer (keine Rückfragen)
      if (b.kandidaten_abdeckung && f.erwartung.empfehlung !== 'rueckfrage') expect(b.empfehlung_ok, `${f.id}`).toBe(true)
      if (l.ergebnis.empfehlung !== 'rueckfrage' && l.ergebnis.stellungnahme_praxis) {
        expect(l.ergebnis.stellungnahme_praxis.text).toContain('ENTWURF')
      }
    }
  })

  it('Gegenprobe: jede eingespielte Fälschung wird gestrichen oder markiert', async () => {
    const g = new GegenprobeMock(nachId, w)
    for (const f of probe) {
      const l = await fallPruefen(eingabeAusBeispiel(f), g, { w, fallId: f.id })
      const b = fallBewerten(f, l, w, g.einspielungen.get(f.id))
      expect(b.einspielungen.fehlend, f.id).toEqual([])
      expect(b.einspielungen.gesamt).toBeGreaterThanOrEqual(8)
      expect(b.ungueltige_zitate).toEqual([])
      expect(b.ungeprueft_im_text).toEqual([])
      expect(JSON.stringify(l.ergebnis.stellungnahme_praxis ?? '')).not.toContain(ERFUNDENES_AZ)
      expect(l.ergebnis.zitierte_ids).not.toContain('U-BGH-IV-ZR-999-18')
    }
  })

  it('Prüfstand-Lauf ohne Bericht liefert Kennzahlen', async () => {
    const e = await pruefstand({ n: 6, alle: false, modelle: ['orakel', 'gegenprobe'], claraBestaetigt: false, datum: '2000-01-01', schreiben: false })
    expect(e.laeufe).toHaveLength(2)
    for (const l of e.laeufe) expect(l.zusammenfassung.ungueltige_zitate).toBe(0)
    expect(e.laeufe[1].zusammenfassung.einspielungen.erkannt).toBe(e.laeufe[1].zusammenfassung.einspielungen.gesamt)
  })

  it('Live-Prüfstand verweigert ohne Modell-Konfiguration', async () => {
    await expect(pruefstand({ n: 2, alle: false, modelle: ['live'], claraBestaetigt: true, datum: '2000-01-01', schreiben: false })).rejects.toThrow(/nicht gesetzt/)
  })
})

describe('Modell-Adapter (ohne Live-Aufruf)', () => {
  it('ohne Umgebung kein Live-Modell', () => {
    expect(liveKonfiguriert()).toBe(false)
    expect(() => new ChatModell()).toThrow(/Kein Modell/)
  })

  it('spricht die OpenAI-kompatible Schnittstelle (Fake-fetch)', async () => {
    const gesehen: { url: string; body: Record<string, unknown> }[] = []
    vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
      gesehen.push({ url, body: JSON.parse(String(init.body)) })
      return new Response(JSON.stringify({ choices: [{ message: { content: '{"ok":1}' } }] }), { status: 200 })
    })
    const m = new ChatModell('http://modell.invalid/v1/', 'test-modell')
    const t = await m.antworten({ nachrichten: [{ role: 'user', content: 'x' }], meta: {} as never })
    expect(t).toBe('{"ok":1}')
    expect(gesehen[0].url).toBe('http://modell.invalid/v1/chat/completions')
    expect(gesehen[0].body.model).toBe('test-modell')
    expect(gesehen[0].body.response_format).toEqual({ type: 'json_object' })
  })
})

describe('Clara-Sperre', () => {
  it('ohne Statusabruf nur mit Bestätigung', async () => {
    expect((await claraFrei()).frei).toBe(false)
    expect((await claraFrei({ bestaetigt: true })).frei).toBe(true)
  })
  it('mit Statusabruf: nur bei 0 aktiven Räumen frei', async () => {
    vi.stubEnv('REPLYR_CLARA_RAEUME_URL', 'http://status.invalid/raeume')
    const antwort = (n: number) => (async () => new Response(JSON.stringify({ aktive_raeume: n }), { status: 200 })) as unknown as typeof fetch
    expect((await claraFrei({ holen: antwort(0) })).frei).toBe(true)
    expect((await claraFrei({ holen: antwort(2) })).frei).toBe(false)
    expect((await claraFrei({ holen: antwort(2), bestaetigt: true })).frei).toBe(false)
  })
})
