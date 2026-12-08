import { existsSync } from 'node:fs'

/**
 * Summe eines Sprach-Entwurfs (Sophie/Clara über MAS) so, wie sie der Planer mit den Preisen und Faktoren der Praxis
 * rechnet. MAS rechnet beim Anlegen nur vorläufig ohne diese Einstellungen. Ohne Nachrechnen stand diese vorläufige
 * Summe in der Übersicht, bis jemand den Plan im Planer öffnete und der Planer sie nachspeicherte.
 *
 * Gerechnet wird mit dem Bundle, das auch Clara in MAS nutzt (Start/sprache, `vite build -c vite.sprache.config.ts`,
 * beim Deploy nach Start/dist-sprache gebaut). Fehlt es oder scheitert die Rechnung, bleibt es bei der Summe aus MAS.
 */
export type PlanerRechnung = { bewerten: (modul: string, plan: unknown, einst?: unknown) => { betrag: number } }

export function entwurfBetrag(rechnung: PlanerRechnung | null, modul: string, plan: Record<string, unknown>, einst: unknown, vorlaeufig: number): number {
  if (!rechnung) return vorlaeufig
  try {
    const betrag = Number(rechnung.bewerten(modul, plan, einst ?? undefined).betrag)
    return Number.isFinite(betrag) ? Math.round(betrag * 100) / 100 : vorlaeufig
  } catch {
    return vorlaeufig
  }
}

let geladen: Promise<PlanerRechnung | null> | null = null

/** Lädt das Rechen-Bundle einmal; ohne Datei (z. B. im Entwicklungsbetrieb ohne Bau) null. */
export function rechnungLaden(datei = process.env.PLANR_ENGINE?.trim() || `${process.cwd().replace(/\\/g, '/')}/dist-sprache/plan-ki-engine.mjs`): Promise<PlanerRechnung | null> {
  geladen ??= (existsSync(datei)
    ? import(/* @vite-ignore */ `file://${datei.startsWith('/') ? '' : '/'}${datei}`)
      .then((m: { bewerten?: unknown }) => (typeof m.bewerten === 'function' ? m as PlanerRechnung : null))
    : Promise.resolve(null)
  ).catch(() => null)
  return geladen
}
