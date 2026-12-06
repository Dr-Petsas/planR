import { describe, expect, it } from 'vitest'
import { kennzahl, modellStill } from '../src/pruefstand/claraFrei.ts'

const text = (laufend: number, wartend: number, fertig: number) => [
  '# HELP x',
  `vllm:num_requests_running{engine="0",model_name="q"} ${laufend}.0`,
  `vllm:num_requests_waiting{engine="0",model_name="q"} ${wartend}.0`,
  `vllm:num_requests_waiting_by_reason{engine="0",reason="capacity"} 7.0`,
  `vllm:request_success_total{engine="0",finished_reason="stop"} ${fertig}.0`,
  `vllm:request_success_total{engine="0",finished_reason="length"} 2.0`,
].join('\n')

const folge = (...texte: string[]) => {
  let i = 0
  return (async () => new Response(texte[Math.min(i++, texte.length - 1)])) as unknown as typeof fetch
}
const sofort = async () => {}

describe('Clara-Sperre über die Kennzahlen des Qwen-Servers', () => {
  it('liest Kennzahlen ohne Verwechslung ähnlicher Namen', () => {
    expect(kennzahl(text(1, 0, 10), 'vllm:num_requests_waiting')).toBe(0)
    expect(kennzahl(text(1, 0, 10), 'vllm:request_success_total')).toBe(12)
    expect(kennzahl('', 'vllm:num_requests_running')).toBeNull()
  })
  it('frei nur bei Stille im ganzen Fenster', async () => {
    expect((await modellStill('x', { holen: folge(text(0, 0, 5), text(0, 0, 5)), warten: sofort })).frei).toBe(true)
    expect((await modellStill('x', { holen: folge(text(1, 0, 5)), warten: sofort })).frei).toBe(false)
    expect((await modellStill('x', { holen: folge(text(0, 0, 5), text(0, 0, 6)), warten: sofort })).frei).toBe(false)
    expect((await modellStill('x', { holen: folge('kaputt'), warten: sofort })).frei).toBe(false)
  })
})
