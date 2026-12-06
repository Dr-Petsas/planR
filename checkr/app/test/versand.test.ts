import { describe, expect, it, vi } from 'vitest'
// Versand über Nadine: MAS /planr/kva/senden, Nadine sendet aus dem Praxispostfach

describe('Nadine-Versand', () => {
  it('sendet über Nadine mit PDF an die eingetragene Adresse', async () => {
    const { senden } = await import('../src/api/versand.ts')
    vi.stubEnv('REPLYR_NADINE_URL', 'https://mas.example/planr')
    vi.stubEnv('REPLYR_NADINE_KEY', 'k')
    vi.stubEnv('REPLYR_NADINE_CLIENT', 'c1')
    const aufrufe: { u: string; body: Record<string, unknown> }[] = []
    vi.stubGlobal('fetch', async (u: string, init: { body: string }) => { aufrufe.push({ u, body: JSON.parse(init.body) }); return new Response(JSON.stringify({ ok: true, to: 'kasse@example.de', von: 'praxis@example.de' })) })
    const r = await senden('praxis1', { weg: 'nadine', an: 'kasse@example.de', betreff: 'Stellungnahme', text: 'Anbei', pdf: { filename: 'brief.pdf', base64: 'JVBERi0' } })
    expect(r).toMatchObject({ ok: true, vorbereitet: false })
    expect(r.meldung).toContain('kasse@example.de')
    expect(aufrufe[0].u).toBe('https://mas.example/planr/kva/senden?clientId=c1')
    expect(aufrufe[0].body).toMatchObject({ to: 'kasse@example.de', wer: 'ReplyR' })
    const leer = await senden('praxis1', { weg: 'nadine', an: '', betreff: 'S', text: 'T', pdf: { filename: 'b.pdf', base64: 'JVBERi0' } })
    expect(leer.ok).toBe(false)
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
  })
})
