import type { EigenPosition } from './eigenlabor'
import { ROLLEN, rolleFinden, type Ablauf } from './zuordnung'

/**
 * Standardpreise in Euro (netto, je Zahn bzw. je Kiefer oder Auftrag) für Material, das der Katalog der Praxis bzw.
 * die Preisliste des Fremdlabors nicht führt. Die einzige Stelle für diese Beträge.
 *
 * Herkunft: Median der Preise, die die Eigenlabor-Kataloge am Server am 02.12.2026 für die jeweilige Rolle führen
 * (ein Preis je Katalog; Konfektionszähne 4 Kataloge, Alginat und Präzisionsabformung 5, Funktionsabformung 4,
 * Registrat 2). Steht die Rolle im Katalog, gilt immer dessen Preis.
 */
export const STANDARDPREIS = {
  'zahn-front': 5.18,
  'zahn-seite': 5.17,
  'abform-alginat': 3,
  'abform-praezision': 18.2,
  'abform-funktion': 15,
  registrat: 5.43,
} as const

export type StandardRolle = keyof typeof STANDARDPREIS
export const hatStandardpreis = (rolle: string | undefined): rolle is StandardRolle => !!rolle && Object.hasOwn(STANDARDPREIS, rolle)

export type Kiefer = 'OK' | 'UK'
type Labor = 'eigen' | 'fremd'

/** Kürzel der Planung, hinter denen ein aufgestellter Prothesenzahn steht: ersetzter Zahn, auch auf Implantaten und am Steg */
const PROTHESENZAHN = new Set(['E', 'SE', 'SEO', 'EO'])
export const istProthesenzahn = (kuerzel: string | undefined) => PROTHESENZAHN.has((kuerzel ?? '').trim().toUpperCase())
/** Frontzahn 13–23 bzw. 33–43 */
export const istFront = (zahn: string) => zahn.length === 2 && '123'.includes(zahn[1])

export interface ProthesenKiefer {
  kiefer: Kiefer
  /** aufgestellte Zähne (FDI) */
  zaehne: string[]
  /** Funktionsabformung in diesem Kiefer (zahnlos) */
  funktionsabformung: boolean
  /** der herausnehmbare Teil wird konventionell abgeformt */
  abdruck: boolean
  /** Labor, das die Prothese fertigt: ihm gehören die Zähne */
  labor?: Labor
}

export interface RollenLage {
  prothesen: ProthesenKiefer[]
  /** Kiefer mit präparierten Zähnen (Kronen, Teleskope) */
  kronenKiefer: Kiefer[]
  /** die präparierten Zähne werden konventionell abgeformt */
  abdruck: boolean
}

export interface RollenBedarf {
  rolle: StandardRolle
  /** Kiefer, '' = je Auftrag */
  zahn: string
  anzahl: number
  /** Zähne gehören dem Labor der Prothese; Abformmaterial und Registrat sind Material der Praxis */
  labor?: Labor
}

/**
 * Material, das die Arbeit braucht: Konfektionszähne je aufgestelltem Zahn, Funktionsabformung je zahnlosem Kiefer,
 * Alginat für Situations- bzw. Gegenkiefermodell, Präzisionsabformung je präpariertem Kiefer und ein Registrat –
 * Abformmaterial und Registrat nur bei Abdruck.
 */
export function rollenBedarf(lage: RollenLage): RollenBedarf[] {
  const out: RollenBedarf[] = []
  const dazu = (rolle: StandardRolle, zahn: string, anzahl: number, labor?: Labor) => {
    if (anzahl > 0) out.push({ rolle, zahn, anzahl, ...(labor ? { labor } : {}) })
  }
  for (const p of lage.prothesen) {
    dazu('zahn-front', p.kiefer, p.zaehne.filter(istFront).length, p.labor)
    dazu('zahn-seite', p.kiefer, p.zaehne.filter((z) => !istFront(z)).length, p.labor)
    if (p.funktionsabformung) dazu('abform-funktion', p.kiefer, 1)
  }
  if (lage.abdruck) {
    for (const k of lage.kronenKiefer) dazu('abform-praezision', k, 1)
    if (lage.kronenKiefer.length) dazu('registrat', '', 1)
  }
  const gegenkiefer = lage.abdruck && lage.kronenKiefer.length ? (['OK', 'UK'] as const).filter((k) => !lage.kronenKiefer.includes(k)) : []
  for (const k of new Set([...lage.prothesen.filter((p) => p.abdruck).map((p) => p.kiefer), ...gegenkiefer])) dazu('abform-alginat', k, 1)
  return out
}

export interface RollenPreis {
  preis: number
  text: string
  /** Nummer der Katalogposition; fehlt beim Standardpreis */
  nr?: string
  /** Betrag stammt nicht aus dem Katalog der Praxis bzw. der Preisliste des Fremdlabors */
  standard: boolean
}

export const STANDARD_KENNUNG = 'Standardpreis'

/** Preis einer Rolle: die Katalogposition, sonst der Standardpreis mit sichtbarer Kennzeichnung im Text */
export function rollenPreis(katalog: readonly EigenPosition[] | undefined, rolle: StandardRolle, ablauf: Ablauf, labor?: Labor): RollenPreis {
  const e = rolleFinden(katalog, rolle, ablauf)
  if (e) return { nr: e.nr, text: e.text, preis: e.preis, standard: false }
  const quelle = labor === 'fremd' ? 'der Preisliste des Fremdlabors' : 'dem Katalog der Praxis'
  return { text: `${ROLLEN[rolle].titel} (${STANDARD_KENNUNG}, nicht aus ${quelle})`, preis: STANDARDPREIS[rolle], standard: true }
}

/** Hinweis für den Plan, wenn Zeilen mit Standardpreis gerechnet sind */
export function standardHinweis(zeilen: readonly { rolle?: string; labor?: Labor }[]): string | undefined {
  const mit = zeilen.filter((z) => hatStandardpreis(z.rolle))
  const namen = [...new Set(mit.map((z) => z.rolle).filter(hatStandardpreis))].map((r) => ROLLEN[r].titel)
  if (!namen.length) return undefined
  const fremd = mit.some((z) => z.labor === 'fremd')
  const eigen = mit.some((z) => z.labor !== 'fremd')
  const quelle = [eigen ? 'dem Katalog der Praxis' : '', fremd ? 'der Preisliste des Fremdlabors' : ''].filter(Boolean).join(' bzw. ')
  return `${STANDARD_KENNUNG} für ${namen.join(', ')}: Der Betrag stammt nicht aus ${quelle}. Dort eine Position mit dem eigenen Preis anlegen, dann gilt sie.`
}
