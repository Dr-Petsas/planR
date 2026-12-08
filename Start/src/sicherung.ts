import { gleicherPatient, planDateiAus, planDateiLesen, type PlanDatei, type PlanKarte } from './plaene'

/**
 * Sicherung der Pläne auf dem PC des Nutzers: alle Pläne der Praxis als eine Datei. Jeder Eintrag ist eine
 * Plandatei (wie beim Export eines einzelnen Plans) und lässt sich über den Import einzeln zurückholen.
 */
export interface SicherungPlan extends PlanDatei {
  /** Stand des Plans, als gesichert wurde */
  geaendert: string
  /** Papierkorb und ersetzte Pläne: wann gelöscht oder ersetzt */
  am?: string
}

/** Zeile eines Plans, dessen Inhalt beim Sichern nicht zu bekommen war */
export interface SicherungZeile { modul: string; kuerzel: string; nummer: string; patient: string; geaendert: string }

export interface Sicherung {
  format: 'planr-sicherung'
  version: 1
  erstellt: string
  /** Pläne der Übersicht */
  plaene: SicherungPlan[]
  /** Gelöschte Pläne, solange ihr Inhalt noch da ist */
  papierkorb: SicherungPlan[]
  /** Pläne, die unter ihrer Nummer von einem anderen Plan ersetzt wurden */
  ersetzt: SicherungPlan[]
  /** Pläne der Übersicht ohne Inhalt: stehen nur als Zeile hier und lassen sich nicht zurückholen */
  ohneInhalt: SicherungZeile[]
}

export interface SicherungTeil { karte: PlanKarte; plan?: unknown; am?: string }

const istObjekt = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x)

const eintrag = (t: SicherungTeil, jetzt: Date): SicherungPlan | null =>
  istObjekt(t.plan) ? { ...planDateiAus(t.karte, t.plan, jetzt), geaendert: t.karte.geaendert, ...(t.am ? { am: t.am } : {}) } : null

export function sicherungAus(teile: { plaene: SicherungTeil[]; papierkorb?: SicherungTeil[]; ersetzt?: SicherungTeil[] }, jetzt = new Date()): Sicherung {
  const mit = (liste: SicherungTeil[] = []) => liste.map((t) => eintrag(t, jetzt)).filter((p): p is SicherungPlan => !!p)
  return {
    format: 'planr-sicherung', version: 1, erstellt: jetzt.toISOString(),
    plaene: mit(teile.plaene), papierkorb: mit(teile.papierkorb), ersetzt: mit(teile.ersetzt),
    ohneInhalt: teile.plaene.filter((t) => !istObjekt(t.plan))
      .map(({ karte: k }) => ({ modul: k.modul, kuerzel: k.kuerzel, nummer: k.nummer, patient: k.patient, geaendert: k.geaendert })),
  }
}

/** Pläne mit Inhalt in der Sicherung */
export const sicherungZahl = (s: Sicherung): number => s.plaene.length + s.papierkorb.length + s.ersetzt.length

const KEINE = 'Die Datei ist keine PlanR-Sicherung.'

/** Liest eine Sicherung. Eine einzelne Plandatei gilt als Sicherung mit einem Plan. Kaputte Einträge fallen weg. */
export function sicherungLesen(roh: unknown): { sicherung?: Sicherung; fehler?: string } {
  if (!istObjekt(roh)) return { fehler: KEINE }
  if (roh.format === 'planr-plan') {
    const { datei } = planDateiLesen(roh)
    if (!datei) return { fehler: KEINE }
    const stand = typeof roh.geaendert === 'string' && roh.geaendert ? roh.geaendert : datei.exportiert
    return { sicherung: { format: 'planr-sicherung', version: 1, erstellt: datei.exportiert, plaene: [{ ...datei, geaendert: stand }], papierkorb: [], ersetzt: [], ohneInhalt: [] } }
  }
  if (roh.format !== 'planr-sicherung') return { fehler: KEINE }
  if (Number(roh.version) > 1) return { fehler: 'Diese Sicherung stammt aus einer neueren PlanR-Version.' }
  const erstellt = typeof roh.erstellt === 'string' ? roh.erstellt : ''
  const liste = (x: unknown): SicherungPlan[] => (Array.isArray(x) ? x : []).flatMap((e) => {
    if (!istObjekt(e) || e.format !== 'planr-plan') return []
    const { datei } = planDateiLesen(e)
    if (!datei) return []
    return [{ ...datei, geaendert: typeof e.geaendert === 'string' && e.geaendert ? e.geaendert : erstellt, ...(typeof e.am === 'string' && e.am ? { am: e.am } : {}) }]
  })
  const text = (x: unknown, laenge: number) => String(x ?? '').trim().slice(0, laenge)
  const zeilen = (Array.isArray(roh.ohneInhalt) ? roh.ohneInhalt : []).filter(istObjekt)
    .map((e) => ({ modul: text(e.modul, 40), kuerzel: text(e.kuerzel, 8), nummer: text(e.nummer, 80), patient: text(e.patient, 160), geaendert: text(e.geaendert, 40) }))
    .filter((z) => z.modul && z.nummer)
  return {
    sicherung: { format: 'planr-sicherung', version: 1, erstellt, plaene: liste(roh.plaene), papierkorb: liste(roh.papierkorb), ersetzt: liste(roh.ersetzt), ohneInhalt: zeilen },
  }
}

/** Wo steht der gesicherte Plan heute? `neuer`/`aelter` meinen den Plan in der Übersicht, `anderer` einen fremden Plan unter derselben Nummer. */
export type SicherungStand = 'fehlt' | 'gleich' | 'neuer' | 'aelter' | 'anderer'

export function sicherungStand(p: Pick<SicherungPlan, 'modul' | 'nummer' | 'patient' | 'geaendert'>, heute: Pick<PlanKarte, 'modul' | 'nummer' | 'patient' | 'geaendert'>[]): SicherungStand {
  const da = heute.find((k) => k.modul === p.modul && k.nummer === p.nummer)
  if (!da) return 'fehlt'
  if (!gleicherPatient(da.patient, p.patient)) return 'anderer'
  if (da.geaendert === p.geaendert) return 'gleich'
  return da.geaendert > p.geaendert ? 'neuer' : 'aelter'
}

/** Kalendertag in deutscher Zeit (JJJJ-MM-TT) */
export function tagIn(jetzt = new Date()): string {
  const t = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit' })
    .formatToParts(jetzt).map((x) => [x.type, x.value]))
  return `${t.year}-${t.month}-${t.day}`
}

/** Was sich dieser PC zur Sicherung merkt (Browser-Speicher, je Praxis) */
export interface SicherungMerk { auto?: boolean; zuletzt?: string }

/** Schlüssel im Browser-Speicher */
export const sicherungOrt = (mandant: string): string => `planr.sicherung.v1.${mandant}`

/** Liest den Merkzettel aus dem Browser-Speicher; Unlesbares gilt als „nichts gemerkt“. */
export function merkAus(text: string | null | undefined): SicherungMerk {
  try {
    const m = JSON.parse(text || '{}') as SicherungMerk | null
    return { auto: m?.auto === true, ...(typeof m?.zuletzt === 'string' && m.zuletzt ? { zuletzt: m.zuletzt } : {}) }
  } catch {
    return { auto: false }
  }
}

/** Einmal am Tag von selbst: nur wenn an diesem PC eingeschaltet und heute noch keine Sicherung lief */
export const sicherungFaellig = (merk: SicherungMerk, jetzt = new Date()): boolean => merk.auto === true && merk.zuletzt !== tagIn(jetzt)

export const sicherungName = (jetzt = new Date()): string => `PlanR-Sicherung-${tagIn(jetzt)}.json`
