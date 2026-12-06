// Clara-Wächter: eigene Anfragen zählen nicht als fremde Nutzung, fremde sperren für das Ruhefenster
import { describe, expect, it, vi } from 'vitest'
import { claraFrei, eigeneAnfrage, waechterStarten } from '../src/pruefstand/claraFrei.ts'

const metrik = (laufend: number, fertig: number) =>
  `vllm:num_requests_running{model_name="q"} ${laufend}\nvllm:num_requests_waiting{model_name="q"} 0\nvllm:request_success_total{finished_reason="stop"} ${fertig}\n`

describe('Clara-Wächter', () => {
  it('sofort frei nach Ruhe, eigene Anfrage stört nicht, fremde sperrt', async () => {
    vi.useFakeTimers()
    let laufend = 0
    let fertig = 10
    const holen = (async () => new Response(metrik(laufend, fertig))) as typeof fetch
    vi.stubEnv('REPLYR_CLARA_VLLM_METRICS', 'http://m/metrics')
    vi.stubEnv('REPLYR_CLARA_RUHE_MS', '6000')
    waechterStarten('http://m/metrics', holen, 1000)
    await vi.advanceTimersByTimeAsync(7000)
    expect((await claraFrei()).frei).toBe(true)

    // eigene Anfrage läuft und endet
    eigeneAnfrage(true); laufend = 1
    await vi.advanceTimersByTimeAsync(1000)
    eigeneAnfrage(false); laufend = 0; fertig = 11
    await vi.advanceTimersByTimeAsync(1000)
    expect((await claraFrei()).frei).toBe(true)

    // eigene Anfrage: vLLM meldet „fertig“, bevor unsere Antwort angekommen ist (Wächter liest dazwischen)
    eigeneAnfrage(true); laufend = 1
    await vi.advanceTimersByTimeAsync(1000)
    laufend = 0; fertig = 12
    await vi.advanceTimersByTimeAsync(1000)
    eigeneAnfrage(false)
    await vi.advanceTimersByTimeAsync(1000)
    expect((await claraFrei()).frei).toBe(true)

    // fremde Anfrage (Clara)
    fertig = 13
    await vi.advanceTimersByTimeAsync(1000)
    const p = claraFrei()
    await vi.advanceTimersByTimeAsync(2000)
    // noch keine 6 s Ruhe → wartet; nach Ablauf frei
    await vi.advanceTimersByTimeAsync(5000)
    expect((await p).frei).toBe(true)
    vi.unstubAllEnvs()
    vi.useRealTimers()
  })
})
