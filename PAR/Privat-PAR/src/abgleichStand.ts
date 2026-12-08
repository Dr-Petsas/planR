/**
 * Stand der Abgleiche, die ein Planer beim Öffnen mit PlanR macht: Praxiskopf, Einstellungen der Praxis und der
 * Plan aus `?plan=`. Der Planer im unsichtbaren Rahmen (`?pdf=1`: PDF aus der Übersicht, PDF vom Server für Clara)
 * baut das Blatt erst, wenn alle durch sind und keiner die Seite neu lädt. Sonst zeigte es die Zahlen der
 * mitgelieferten Vorgaben statt die der Praxis.
 *
 * Quelle: F:\PlanR\_gemeinsam – Änderungen nur dort, dann `node tools/gemeinsam.mjs`.
 */

/** offen: läuft noch (oder die Seite lädt gleich neu) · frage: wartet auf eine Antwort am Bildschirm · fehler: PlanR nicht erreicht */
export type AbgleichStand = 'offen' | 'fertig' | 'frage' | 'fehler'
export type AbgleichLage = 'ruhig' | 'offen' | 'frage' | 'fehler'

const staende = new Map<string, AbgleichStand>()

export function abgleichMelden(name: string, stand: AbgleichStand) {
  staende.set(name, stand)
}

/** Alle Abgleiche zusammen: das Schlechteste zählt. Ohne gemeldeten Abgleich ist die Lage ruhig. */
export function abgleichLage(): AbgleichLage {
  const alle = [...staende.values()]
  return alle.includes('offen') ? 'offen' : alle.includes('fehler') ? 'fehler' : alle.includes('frage') ? 'frage' : 'ruhig'
}

/** Nur für Tests */
export function abgleichLeeren() {
  staende.clear()
}

/**
 * Planer im unsichtbaren Rahmen fürs PDF (`?pdf=1`). Dort bleibt `?plan=` in der Adresse stehen: Lädt ein Abgleich
 * die Seite neu, öffnet sie denselben Plan wieder.
 */
export const PDF_RAHMEN = (() => {
  try {
    return typeof window !== 'undefined' && window.parent !== window && new URLSearchParams(location.search).get('pdf') === '1'
  } catch { return false }
})()

/**
 * Derselbe Rahmen in einem Browser ohne Fenster auf dem PlanR-Server (`&server=1`, PDF für Clara): Dort sitzt
 * niemand. Es gilt der Stand der Praxis ohne Rückfrage, und der Planer lädt nichts hoch.
 */
export const OHNE_NUTZER = (() => {
  try {
    return PDF_RAHMEN && new URLSearchParams(location.search).get('server') === '1'
  } catch { return false }
})()
