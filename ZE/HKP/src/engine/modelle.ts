import type { Position, ZahnZeilen } from '../types'
import { FESTSITZEND, GLIED } from './tpAmtlich'
import { ALLE_ZAEHNE, kieferVon } from './zahnschema'

type Kiefer = 'OK' | 'UK'
const KIEFER: readonly Kiefer[] = ['OK', 'UK']

const teile = (gebiet: string) => gebiet.split(/[,;\s-]+/)
/** Kiefer einer Zahn- oder Gebietsangabe: „16“, „14-16“, „43,36“, „OK“, „OK,UK“, „UK links“, „OK-Front“. Leer = ohne Kieferbezug. */
function kieferIm(gebiet: string): Kiefer[] {
  const out = new Set<Kiefer>()
  for (const teil of teile(gebiet)) {
    if (teil === 'OK' || teil === 'UK') out.add(teil)
    else if (ALLE_ZAEHNE.includes(teil)) out.add(kieferVon(teil))
  }
  return [...out]
}
const zaehneIm = (gebiet: string) => teile(gebiet).filter((t) => ALLE_ZAEHNE.includes(t))

/** Modelle der BEB-Liste, die die Planer setzen. BEB 0018 (Modell bei Implantatversorgung) kommt zum Arbeitsmodell dazu. */
const MODELL_BEB = new Set(['0001', '0002', '0004', '0009', '0021'])
const ARTIKULATOR_BEB = new Set(['0401', '0402', '0403', '0404', '0405'])
const istModell = (p: Position) => (p.ebene === 'BEL' && (p.nr === '0010' || p.nr === '0051')) || (p.ebene === 'BEB' && MODELL_BEB.has(p.nr))
const istArtikulator = (p: Position) => (p.ebene === 'BEL' && p.nr === '0120') || (p.ebene === 'BEB' && ARTIKULATOR_BEB.has(p.nr))
/** Wiederherstellungen (reparaturen.ts) brauchen kein Arbeitsmodell des Planers. */
const istReparatur = (p: Position) => p.id.startsWith('rep-')
/** Private zahntechnische Arbeit: jede BEB-Leistung außer Modell, Implantatmodell und Artikulator selbst */
const istPrivateArbeit = (p: Position) => p.ebene === 'BEB' && !istReparatur(p) && !MODELL_BEB.has(p.nr) && p.nr !== '0018' && !ARTIKULATOR_BEB.has(p.nr)

let zaehler = 0
const beb = (nr: string, zahn: string): Position =>
  ({ id: `modell-${Date.now().toString(36)}-${(zaehler++).toString(36)}`, ebene: 'BEB', nr, zahn, anzahl: 1, auto: true })

/**
 * Konventionelle Abformung (Abdruck oder noch offen): Jede private zahntechnische Arbeit braucht ihr Arbeitsmodell, das
 * Gegenkiefermodell und den Artikulator. Die Regelversorgung bringt sie als BEL mit (0010, 0051, 0120); ersetzt die private
 * Planung die Kassenprothese, steht der Zahn ohne Befund da (Veneer) oder ist nur Implantat-Zahnersatz geplant, fehlten sie
 * bis 02.12.2026 ganz (Prüfung „Fälle ohne Laborpositionen“, H1/H2; bestätigt von Michael Petsas).
 * Regel wie im Privat-ZE-Planer (planung.ts): je Kiefer mit festsitzender Arbeit das Sägemodell BEB 0021, sonst das Modell
 * BEB 0002; dazu das Gegenkiefermodell (BEB 0002 ohne Kieferangabe, wie beim festsitzenden Zahnersatz der Regelversorgung)
 * und der Mittelwertartikulator BEB 0402. Was schon im Plan steht, kommt nicht doppelt; Honorar und Befunde bleiben unberührt.
 * Beim Intraoralscan regelt abformung.ts die gedruckten Modelle.
 */
export function modelleErgaenzen(positionen: Position[], zaehne: Record<string, ZahnZeilen>): Position[] {
  const arbeit = positionen.filter(istPrivateArbeit)
  const arbeitsKiefer = KIEFER.filter((k) => arbeit.some((p) => kieferIm(p.zahn).includes(k)))
  if (!arbeitsKiefer.length) return positionen

  const kuerzel = (z: string) => (zaehne[z]?.TP.trim() || zaehne[z]?.R || '').toUpperCase()
  const festsitzend = new Set(arbeit.flatMap((p) => zaehneIm(p.zahn)).filter((z) => FESTSITZEND.test(kuerzel(z)) && !GLIED.test(kuerzel(z))).map(kieferVon))
  const modelle = positionen.filter(istModell)
  const hatModell = (k: Kiefer) => modelle.some((p) => kieferIm(p.zahn).includes(k))

  const neu: Position[] = []
  for (const k of arbeitsKiefer) if (!hatModell(k)) neu.push(beb(festsitzend.has(k) ? '0021' : '0002', k))

  // Gegenkiefer: ein Modell ohne Kieferangabe, ein Modell im anderen Kiefer oder das Modellpaar der Prothese (BEL 0010 je Kiefer zweimal)
  const mitNeu = [...modelle, ...neu]
  const gegenkiefer = mitNeu.some((p) => p.zahn === '') || KIEFER.every((k) => mitNeu.some((p) => kieferIm(p.zahn).includes(k))) ||
    mitNeu.some((p) => (p.zahn === 'OK' || p.zahn === 'UK') && p.anzahl >= 2)
  if (!gegenkiefer) neu.push(beb('0002', ''))

  if (!positionen.some(istArtikulator)) neu.push(beb('0402', ''))
  return neu.length ? [...positionen, ...neu] : positionen
}
