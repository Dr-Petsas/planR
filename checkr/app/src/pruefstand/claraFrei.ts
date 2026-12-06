// Sperre für Live-Läufe: Das starke Modell teilt sich ReplyR mit dem Live-Telefonassistenten (Clara).
// Vor JEDEM Stapel muss feststehen, dass gerade 0 Clara-Räume aktiv sind.
//
// ReplyR greift dafür NICHT auf Clara-Schlüssel oder Clara-Dateien zu. Vorgesehen ist ein reiner
// Statusabruf, den der Betreiber bereitstellt:
//   REPLYR_CLARA_RAEUME_URL   GET-Adresse, Antwort JSON mit { "aktive_raeume": <Zahl> }
//   REPLYR_CLARA_RAEUME_TOKEN optional, nur für diesen Statusabruf (kein Modell-Schlüssel)
// Ist keine Adresse gesetzt, läuft ein Live-Stapel nur mit ausdrücklicher Bestätigung des Betreibers
// (--clara-frei-bestaetigt), die im Bericht vermerkt wird.

export interface ClaraPruefung {
  frei: boolean
  wie: 'status' | 'bestaetigt'
  detail: string
}

/** Summe aller Werte einer Prometheus-Kennzahl (alle Label-Kombinationen). */
export function kennzahl(text: string, name: string): number | null {
  let summe = 0
  let gefunden = false
  for (const zeile of text.split('\n')) {
    if (!zeile.startsWith(name) || (zeile[name.length] !== '{' && zeile[name.length] !== ' ')) continue
    const wert = Number(zeile.slice(zeile.lastIndexOf(' ') + 1))
    if (Number.isFinite(wert)) { summe += wert; gefunden = true }
  }
  return gefunden ? summe : null
}

/**
 * Ersatzweg ohne Clara-Statusabruf: die Kennzahlen des Qwen-Servers (vLLM /metrics).
 * Frei nur, wenn in einem Ruhefenster (Standard 15 s) keine Anfrage läuft, keine wartet und keine fertig wurde –
 * also niemand (Clara, Nadine) das Modell gerade benutzt. Führt Clara ein Gespräch, fragt sie das Modell alle paar
 * Sekunden; dann bleibt ReplyR gesperrt.
 */
export async function modellStill(url: string, opt: { fensterMs?: number; holen?: typeof fetch; warten?: (ms: number) => Promise<void> } = {}): Promise<ClaraPruefung> {
  const holen = opt.holen ?? fetch
  const warten = opt.warten ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)))
  const fenster = opt.fensterMs ?? Number(process.env.REPLYR_CLARA_RUHE_MS || 15_000)
  const probe = async () => {
    const r = await holen(url, { signal: AbortSignal.timeout(5000) })
    if (!r.ok) throw new Error(`Kennzahlen ${r.status}`)
    const t = await r.text()
    const laufend = kennzahl(t, 'vllm:num_requests_running')
    const wartend = kennzahl(t, 'vllm:num_requests_waiting')
    const fertig = kennzahl(t, 'vllm:request_success_total')
    if (laufend == null || wartend == null || fertig == null) throw new Error('Kennzahlen unvollständig')
    return { laufend, wartend, fertig }
  }
  try {
    const a = await probe()
    if (a.laufend || a.wartend) return { frei: false, wie: 'status', detail: `Qwen arbeitet gerade (${a.laufend} laufend, ${a.wartend} wartend)` }
    await warten(fenster)
    const b = await probe()
    if (b.laufend || b.wartend || b.fertig !== a.fertig) return { frei: false, wie: 'status', detail: `Qwen wurde in den letzten ${Math.round(fenster / 1000)} s benutzt` }
    return { frei: true, wie: 'status', detail: `Qwen ${Math.round(fenster / 1000)} s still (keine Anfrage von Clara oder Nadine)` }
  } catch (e) {
    return { frei: false, wie: 'status', detail: `Kennzahlen nicht lesbar: ${(e as Error).message}` }
  }
}

// ---------------- Wächter (Serverbetrieb): dieselbe Ruhe-Regel, aber ohne bei jeder Anfrage 15 s zu warten ----------------
// Ein Hintergrund-Abruf liest die Kennzahlen alle 2 s und merkt sich, wann zuletzt JEMAND ANDERES (Clara, Nadine) das
// Modell benutzt hat. Eigene ReplyR-Anfragen werden herausgerechnet. Frei = seit mindestens dem Ruhefenster keine
// fremde Nutzung. So entfällt die feste Wartezeit, Clara behält Vorrang.
interface Waechter { url: string; seit: number; letzteFremd: number; fertig: number | null; eigeneLaufend: number; eigeneFertig: number; vorab: number; fehler: string | null; timer: ReturnType<typeof setInterval> | null }
let waechter: Waechter | null = null

export function waechterStarten(url: string, holen: typeof fetch = fetch, takt = 2000): Waechter {
  if (waechter?.url === url) return waechter
  if (waechter?.timer) clearInterval(waechter.timer)
  const w: Waechter = { url, seit: Date.now(), letzteFremd: Date.now(), fertig: null, eigeneLaufend: 0, eigeneFertig: 0, vorab: 0, fehler: null, timer: null }
  const runde = async () => {
    try {
      const r = await holen(url, { signal: AbortSignal.timeout(4000) })
      if (!r.ok) throw new Error(`Kennzahlen ${r.status}`)
      const t = await r.text()
      const laufend = kennzahl(t, 'vllm:num_requests_running') ?? 0
      const wartend = kennzahl(t, 'vllm:num_requests_waiting') ?? 0
      const fertig = kennzahl(t, 'vllm:request_success_total') ?? 0
      const neuFertig = w.fertig == null ? 0 : fertig - w.fertig
      // Eigene Anfragen: schon gemeldete Abschlüsse zuerst. vLLM zählt eine Anfrage als fertig, bevor unsere Antwort
      // ankommt – Abschlüsse, solange eigene noch laufen, gehören deshalb vorläufig uns (vorab, später verrechnet).
      let rest = neuFertig
      const ausGemeldet = Math.min(rest, w.eigeneFertig)
      rest -= ausGemeldet
      w.eigeneFertig -= ausGemeldet
      const ausLaufend = Math.min(rest, Math.max(0, w.eigeneLaufend - w.vorab))
      rest -= ausLaufend
      w.vorab += ausLaufend
      w.fertig = fertig
      // Laufend/wartend: eigene Anfragen herausrechnen (auch eine eigene, die kurz in der Warteschlange steht)
      if (laufend + wartend - w.eigeneLaufend > 0 || rest > 0) w.letzteFremd = Date.now()
      w.fehler = null
    } catch (e) {
      w.fehler = (e as Error).message
      w.letzteFremd = Date.now()
    }
  }
  void runde()
  w.timer = setInterval(runde, takt)
  w.timer.unref?.()
  waechter = w
  return w
}

/** Eigene Anfrage an das Modell beginnt/endet (für die Herausrechnung im Wächter). */
export function eigeneAnfrage(beginn: boolean) {
  if (!waechter) return
  if (beginn) waechter.eigeneLaufend++
  else {
    waechter.eigeneLaufend = Math.max(0, waechter.eigeneLaufend - 1)
    // Schon vorab als eigen verrechnet? Dann nicht noch einmal zählen.
    if (waechter.vorab > 0) waechter.vorab--
    else waechter.eigeneFertig++
  }
}

function waechterUrteil(w: Waechter, fenster: number): ClaraPruefung {
  if (w.fehler) return { frei: false, wie: 'status', detail: `Kennzahlen nicht lesbar: ${w.fehler}` }
  const ruhe = Date.now() - w.letzteFremd
  if (ruhe >= fenster) return { frei: true, wie: 'status', detail: `Qwen seit ${Math.round(ruhe / 1000)} s nicht von Clara oder Nadine benutzt` }
  return { frei: false, wie: 'status', detail: `Clara oder Nadine hat Qwen vor ${Math.round(ruhe / 1000)} s benutzt` }
}

export async function claraFrei(opt: { bestaetigt?: boolean; holen?: typeof fetch } = {}): Promise<ClaraPruefung> {
  const metriken = process.env.REPLYR_CLARA_VLLM_METRICS?.trim()
  if (metriken && !process.env.REPLYR_CLARA_RAEUME_URL?.trim()) {
    const fenster = Number(process.env.REPLYR_CLARA_RUHE_MS || 15_000)
    // Wächter läuft lange genug: sofort entscheiden. Sonst (Start, Prüfstand): wie bisher das Ruhefenster abwarten.
    if (waechter?.url === metriken && Date.now() - waechter.seit >= fenster) {
      const u = waechterUrteil(waechter, fenster)
      if (u.frei) return u
      // Warten, bis Clara fertig ist (Standard bis 90 s); erst danach meldet der Server „bitte warten“, die App fragt dann selbst erneut
      const bis = Date.now() + Math.max(fenster, Number(process.env.REPLYR_CLARA_WARTEN_MS || 90_000))
      while (Date.now() < bis) {
        await new Promise((r) => setTimeout(r, 1000))
        const n = waechterUrteil(waechter, fenster)
        if (n.frei) return n
      }
      return waechterUrteil(waechter, fenster)
    }
    return modellStill(metriken, { holen: opt.holen })
  }
  const url = process.env.REPLYR_CLARA_RAEUME_URL?.trim()
  if (!url) {
    if (opt.bestaetigt) return { frei: true, wie: 'bestaetigt', detail: 'Betreiber hat 0 aktive Clara-Räume bestätigt (kein Statusabruf eingerichtet).' }
    return { frei: false, wie: 'status', detail: 'REPLYR_CLARA_RAEUME_URL fehlt und keine Bestätigung (--clara-frei-bestaetigt).' }
  }
  const token = process.env.REPLYR_CLARA_RAEUME_TOKEN?.trim()
  try {
    const r = await (opt.holen ?? fetch)(url, {
      headers: token ? { authorization: `Bearer ${token}` } : {},
      signal: AbortSignal.timeout(5000),
    })
    if (!r.ok) return { frei: false, wie: 'status', detail: `Statusabruf ${r.status}` }
    const d = (await r.json()) as { aktive_raeume?: unknown }
    if (typeof d.aktive_raeume !== 'number') return { frei: false, wie: 'status', detail: 'Antwort ohne aktive_raeume' }
    return d.aktive_raeume === 0
      ? { frei: true, wie: 'status', detail: '0 aktive Clara-Räume' }
      : { frei: false, wie: 'status', detail: `${d.aktive_raeume} aktive Clara-Räume` }
  } catch (e) {
    return { frei: false, wie: 'status', detail: `Statusabruf fehlgeschlagen: ${(e as Error).message}` }
  }
}
