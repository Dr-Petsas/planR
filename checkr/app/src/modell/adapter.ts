// Modell-Adapter. Echte Läufe: OpenAI-kompatible Chat-Schnittstelle, Adresse und Modellname nur
// aus der Umgebung (REPLYR_LLM_BASE_URL, REPLYR_LLM_MODEL; optional REPLYR_LLM_API_KEY).
// Standard: nichts gesetzt → kein Live-Modell. Tests und Prüfstand nutzen die Mocks (mock.ts).
import type { FallEingabe } from '../typen.ts'
import type { Kontext } from '../erkennen/kontext.ts'

export interface Nachricht {
  role: 'system' | 'user' | 'assistant'
  content: string
}

export interface ModellAnfrage {
  nachrichten: Nachricht[]
  /** Nur für Mocks: das echte Modell sieht ausschließlich die Nachrichten. */
  meta: { fall: FallEingabe; kontext: Kontext; fallId?: string }
  /** Optional: JSON-Schema für geführte Ausgabe (vLLM), damit auch lange Antworten gültiges JSON sind. */
  schema?: object
}

export interface Modell {
  name: string
  live: boolean
  antworten(a: ModellAnfrage): Promise<string>
}

export function liveKonfiguriert() {
  return Boolean(process.env.REPLYR_LLM_BASE_URL?.trim() && process.env.REPLYR_LLM_MODEL?.trim())
}

export class ChatModell implements Modell {
  live = true
  name: string
  private url: string
  private schluessel: string
  constructor(
    url = process.env.REPLYR_LLM_BASE_URL?.trim() ?? '',
    modell = process.env.REPLYR_LLM_MODEL?.trim() ?? '',
    schluessel = process.env.REPLYR_LLM_API_KEY?.trim() ?? '',
    private zeitMs = Number(process.env.REPLYR_LLM_TIMEOUT_MS || 180_000),
  ) {
    if (!url || !modell) throw new Error('Kein Modell konfiguriert (REPLYR_LLM_BASE_URL und REPLYR_LLM_MODEL).')
    this.url = url.replace(/\/+$/, '')
    this.name = modell
    this.schluessel = schluessel
  }

  async antworten(a: ModellAnfrage): Promise<string> {
    const senden = (format: object) => fetch(`${this.url}/chat/completions`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        ...(this.schluessel ? { authorization: `Bearer ${this.schluessel}` } : {}),
      },
      body: JSON.stringify({
        model: this.name,
        messages: a.nachrichten,
        temperature: 0,
        max_tokens: Number(process.env.REPLYR_LLM_MAX_TOKENS || 6000),
        response_format: format,
        // Qwen über vLLM: ohne Denkphase antworten (wie MAS). Abschaltbar mit REPLYR_LLM_DENKEN=1.
        ...(process.env.REPLYR_LLM_DENKEN === '1' ? {} : { chat_template_kwargs: { enable_thinking: false } }),
      }),
      signal: AbortSignal.timeout(this.zeitMs),
    })
    // Mit Schema: geführte Ausgabe (immer gültiges JSON); kennt der Server das nicht (4xx), wie bisher als freies JSON-Objekt
    let res = a.schema ? await senden({ type: 'json_schema', json_schema: { name: 'antwort', schema: a.schema } }) : await senden({ type: 'json_object' })
    if (a.schema && res.status >= 400 && res.status < 500) res = await senden({ type: 'json_object' })
    if (!res.ok) throw new Error(`Modell antwortet mit ${res.status}`)
    const daten = (await res.json()) as { choices?: { message?: { content?: string }; finish_reason?: string }[]; usage?: { completion_tokens?: number } }
    const text = daten.choices?.[0]?.message?.content
    // Nur Kennzahlen protokollieren, nie Inhalte (es können Patientendaten darin stehen)
    if (daten.choices?.[0]?.finish_reason !== 'stop') console.warn(`[replyr] Modell beendet mit ${daten.choices?.[0]?.finish_reason}, ${daten.usage?.completion_tokens ?? '?'} Tokens, ${text?.length ?? 0} Zeichen, Schema ${a.schema ? 'ja' : 'nein'}`)
    if (typeof text !== 'string') throw new Error('Modellantwort ohne Text')
    return text
  }
}
