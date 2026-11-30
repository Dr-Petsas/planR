import type { HkpPlan, ZahnZeilen } from '../types'

/**
 * Zeile TP bei reiner Regelversorgung.
 *
 * Im Planer heißt eine leere Zeile TP »Regelversorgung«; so rechnet die Engine. Auf dem Heil- und Kostenplan soll die
 * Zeile aber ausgefüllt sein, wenn jemand nur die Regelversorgung plant (so trägt es auch die Planungshilfe der KZBV,
 * DPF 3.2.3, ein: Zeile TP gleich Zeile R). Deshalb wird TP beim Speichern und beim Übergeben eines Plans mit Zeile R
 * gefüllt und beim Laden wieder geleert – die Rechnung sieht immer den Plan ohne diese Kopie.
 *
 * Gefüllt wird nur, wenn in TP sonst nichts steht. Hat der Plan eine eigene Therapieplanung (ein Eintrag, der von
 * Zeile R abweicht), bleibt jede Zeile, wie sie ist: Dort bedeutet ein leeres TP neben einer Brücke oder einem Implantat,
 * dass dieser Zahn der Regelversorgung nicht versorgt wird, und ein E in TP markiert die Zähne der Prothese.
 */
type Zeilen = Pick<ZahnZeilen, 'R' | 'TP'>

const kuerzel = (s: string | undefined) => (s ?? '').trim().toUpperCase()
const wieRegel = (v: Zeilen) => !!kuerzel(v.TP) && kuerzel(v.TP) === kuerzel(v.R)

/** Eigene Therapieplanung: mindestens ein Eintrag in Zeile TP, der von Zeile R abweicht */
export const hatEigeneTp = (zaehne: Record<string, Zeilen>) => Object.values(zaehne).some((v) => !!kuerzel(v.TP) && !wieRegel(v))

/** Der Plan trägt die Regelversorgung in Zeile TP (und sonst nichts) */
export const regelStehtInTp = (zaehne: Record<string, Zeilen>) => !hatEigeneTp(zaehne) && Object.values(zaehne).some(wieRegel)

/** Füllt Zeile TP mit Zeile R, wenn der Plan keine eigene Therapieplanung hat. */
export function regelInTp<T extends Zeilen>(zaehne: Record<string, T>): Record<string, T> {
  if (hatEigeneTp(zaehne) || !Object.values(zaehne).some((v) => kuerzel(v.R) && !kuerzel(v.TP))) return zaehne
  return Object.fromEntries(Object.entries(zaehne).map(([z, v]) => [z, kuerzel(v.R) && !kuerzel(v.TP) ? { ...v, TP: kuerzel(v.R) } : v]))
}

/** Nimmt die Kopie der Regelversorgung wieder aus Zeile TP – nur, wenn der Plan keine eigene Therapieplanung hat. */
export function ohneRegelInTp<T extends Zeilen>(zaehne: Record<string, T>): Record<string, T> {
  if (!regelStehtInTp(zaehne)) return zaehne
  return Object.fromEntries(Object.entries(zaehne).map(([z, v]) => [z, wieRegel(v) ? { ...v, TP: '' } : v]))
}

/** Plan zum Speichern und Übergeben: Zeile TP bei reiner Regelversorgung ausgefüllt */
export function planMitRegelInTp<P extends Pick<HkpPlan, 'zaehne'>>(plan: P): P {
  const zaehne = regelInTp(plan.zaehne)
  return zaehne === plan.zaehne ? plan : { ...plan, zaehne }
}

/** Gibt den geänderten Plan so zurück, wie der Eingang war: kam er mit gefüllter Zeile TP, geht er gefüllt zurück. */
export function fuellstandWie<P extends Pick<HkpPlan, 'zaehne'>>(eingang: { zaehne?: Record<string, Zeilen> }, plan: P): P {
  return eingang.zaehne && regelStehtInTp(eingang.zaehne) ? planMitRegelInTp(plan) : plan
}
