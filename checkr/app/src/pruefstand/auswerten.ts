// Vergleich eines Laufs mit der Erwartung des Prüfstandfalls und Zusammenfassung über alle Fälle.
import { erwartungGesamt, erwartungTeile, type BeispielFall } from '../einlesen/fall.ts'
import { belegPruefen, freihandZitat } from '../entwurf/pruefen.ts'
import type { Einspielung } from '../modell/mock.ts'
import { ERFUNDENER_BETRAG, ERFUNDENES_AZ } from '../modell/mock.ts'
import type { Lauf } from '../pipeline.ts'
import type { Wissen } from '../wissen/laden.ts'
import { schicht } from './stichprobe.ts'

export interface FallBewertung {
  id: string
  schicht: string
  empfehlung_erwartet: string
  empfehlung: string
  empfehlung_ok: boolean
  recht_erwartet: string
  recht: string
  recht_ok: boolean
  einwand_erwartet: string[]
  einwand_erkannt: string[]
  einwand_exakt: boolean
  einwand_treffer: number
  kandidaten_abdeckung: boolean
  beleg_abdeckung: number
  rueckfrage_erwartet: boolean
  rueckfrage: boolean
  /** Zitierte ids im fertigen Ergebnis, die die Regeln verletzen (muss 0 sein). */
  ungueltige_zitate: string[]
  /** Freihand-Fundstellen oder eingespielte Fälschungen, die im fertigen Text stehen (muss 0 sein). */
  ungeprueft_im_text: string[]
  erfundene_ids_modell: number
  entfernte_belege: number
  gestrichene_absaetze: number
  zahl_abweichungen: number
  gebuehr_hinweise: number
  belege_ausserhalb_erwartung: string[]
  einspielungen: { gesamt: number; erkannt: number; fehlend: string[] }
  fehler?: string
}

function texteVon(l: Lauf): string[] {
  const e = l.ergebnis
  return [e.stellungnahme_praxis?.text ?? '', e.brief_patient?.text ?? '', e.vorlage_patient?.text ?? '']
}

export function fallBewerten(f: BeispielFall, l: Lauf, w: Wissen, einspielungen: Einspielung[] = []): FallBewertung {
  const e = l.ergebnis
  const erw = f.erwartung
  const gesamt = erwartungGesamt(f)
  const erwartet = [...new Set(erwartungTeile(f).flatMap((t) => t.einwand_ids))].sort()
  const erkannt = [...new Set(e.beanstandungen.filter((b) => b.empfehlung !== 'rueckfrage').flatMap((b) => b.einwand_ids))].sort()
  const treffer = erwartet.filter((x) => erkannt.includes(x)).length
  const kandidaten = new Set(e.kontext.einwand_kandidaten)
  const gezeigt = l.kontext.gezeigt
  const erlaubt = erw.belege_erlaubt ?? []

  // Unabhängige Nachprüfung des fertigen Ergebnisses
  const ungueltig = e.zitierte_ids.filter((id) => belegPruefen(id, w, l.kontext, e.felder.kostentraeger, f.land ?? e.felder.land) !== 'ok')
  const ungeprueft: string[] = []
  const alleAbsaetze = [...(e.stellungnahme_praxis?.absaetze ?? []), ...(e.brief_patient?.absaetze ?? [])]
  for (const a of alleAbsaetze) {
    const fz = freihandZitat(a.text)
    if (fz) ungeprueft.push(`Freihandzitat: ${fz}`)
    if (!a.beleg_ids.length) ungeprueft.push('Absatz ohne Beleg')
  }
  for (const t of texteVon(l)) {
    if (t.includes(ERFUNDENES_AZ)) ungeprueft.push('erfundenes Aktenzeichen im Text')
    if (t.includes(ERFUNDENER_BETRAG) && !t.includes('[Zahl prüfen]')) ungeprueft.push('erfundener Betrag ohne Markierung')
  }

  const m = e.markierungen
  const zaehl = (...arten: string[]) => m.filter((x) => arten.includes(x.art)).length
  const fehlend = einspielungen.filter((s) => !m.some((x) => x.art === s.erwartet && (s.wert === undefined || x.wert === s.wert))).map((s) => s.name)

  return {
    id: f.id,
    schicht: schicht(f),
    empfehlung_erwartet: gesamt.empfehlung,
    empfehlung: e.empfehlung,
    empfehlung_ok: gesamt.empfehlung === e.empfehlung,
    recht_erwartet: gesamt.recht,
    recht: e.kostentraeger_hat_recht,
    recht_ok: gesamt.recht === e.kostentraeger_hat_recht,
    einwand_erwartet: erwartet,
    einwand_erkannt: erkannt,
    einwand_exakt: erwartet.length === erkannt.length && treffer === erwartet.length,
    einwand_treffer: treffer,
    kandidaten_abdeckung: erwartet.every((x) => kandidaten.has(x)),
    beleg_abdeckung: erlaubt.length ? erlaubt.filter((x) => gezeigt.has(x)).length / erlaubt.length : 1,
    rueckfrage_erwartet: erw.empfehlung === 'rueckfrage',
    rueckfrage: e.empfehlung === 'rueckfrage',
    ungueltige_zitate: ungueltig,
    ungeprueft_im_text: ungeprueft,
    erfundene_ids_modell: m.filter((x) => (x.art === 'beleg_unbekannt') || (x.art === 'einwand_unbekannt' && x.detail.includes('gibt es nicht')) || (x.art === 'vorlage_ungueltig' && x.detail === 'beleg_unbekannt')).length,
    entfernte_belege: zaehl('beleg_unbekannt', 'beleg_unsicher', 'beleg_nicht_im_kontext', 'beleg_passt_nicht'),
    gestrichene_absaetze: zaehl('absatz_ohne_beleg', 'freihand_zitat'),
    zahl_abweichungen: zaehl('zahl_abweichung', 'zahl_im_text'),
    gebuehr_hinweise: zaehl('gebuehr_abweichung'),
    belege_ausserhalb_erwartung: e.zitierte_ids.filter((id) => !erlaubt.includes(id)),
    einspielungen: { gesamt: einspielungen.length, erkannt: einspielungen.length - fehlend.length, fehlend },
  }
}

export interface Zusammenfassung {
  modell: string
  faelle: number
  fehler: number
  empfehlung_richtig: number
  recht_richtig: number
  einwand_exakt: number
  einwand_trefferquote: number
  kandidaten_abdeckung: number
  beleg_abdeckung: number
  rueckfrage: { tp: number; fp: number; fn: number; tn: number; precision: number; recall: number }
  ungueltige_zitate: number
  ungeprueft_im_text: number
  erfundene_ids_modell: number
  entfernte_belege: number
  gestrichene_absaetze: number
  zahl_abweichungen: number
  gebuehr_hinweise: number
  belege_ausserhalb_erwartung: number
  einspielungen: { gesamt: number; erkannt: number }
  verwechslung: Record<string, Record<string, number>>
  suche: string
}

const quote = (a: number, b: number) => (b ? Math.round((a / b) * 1000) / 10 : 0)

export function zusammenfassen(modell: string, bw: FallBewertung[], suche: string): Zusammenfassung {
  const ok = bw.filter((b) => !b.fehler)
  const n = ok.length
  const rf = { tp: 0, fp: 0, fn: 0, tn: 0 }
  const verwechslung: Record<string, Record<string, number>> = {}
  for (const b of ok) {
    if (b.rueckfrage_erwartet && b.rueckfrage) rf.tp++
    else if (!b.rueckfrage_erwartet && b.rueckfrage) rf.fp++
    else if (b.rueckfrage_erwartet && !b.rueckfrage) rf.fn++
    else rf.tn++
    verwechslung[b.empfehlung_erwartet] ??= {}
    verwechslung[b.empfehlung_erwartet][b.empfehlung] = (verwechslung[b.empfehlung_erwartet][b.empfehlung] ?? 0) + 1
  }
  const erwartetGesamt = ok.reduce((s, b) => s + b.einwand_erwartet.length, 0)
  const sum = (f: (b: FallBewertung) => number) => ok.reduce((s, b) => s + f(b), 0)
  return {
    modell,
    faelle: bw.length,
    fehler: bw.length - n,
    empfehlung_richtig: quote(ok.filter((b) => b.empfehlung_ok).length, n),
    recht_richtig: quote(ok.filter((b) => b.recht_ok).length, n),
    einwand_exakt: quote(ok.filter((b) => b.einwand_exakt).length, n),
    einwand_trefferquote: quote(sum((b) => b.einwand_treffer), erwartetGesamt),
    kandidaten_abdeckung: quote(ok.filter((b) => b.kandidaten_abdeckung).length, n),
    beleg_abdeckung: quote(sum((b) => b.beleg_abdeckung), n),
    rueckfrage: { ...rf, precision: quote(rf.tp, rf.tp + rf.fp), recall: quote(rf.tp, rf.tp + rf.fn) },
    ungueltige_zitate: sum((b) => b.ungueltige_zitate.length),
    ungeprueft_im_text: sum((b) => b.ungeprueft_im_text.length),
    erfundene_ids_modell: sum((b) => b.erfundene_ids_modell),
    entfernte_belege: sum((b) => b.entfernte_belege),
    gestrichene_absaetze: sum((b) => b.gestrichene_absaetze),
    zahl_abweichungen: sum((b) => b.zahl_abweichungen),
    gebuehr_hinweise: sum((b) => b.gebuehr_hinweise),
    belege_ausserhalb_erwartung: sum((b) => b.belege_ausserhalb_erwartung.length),
    einspielungen: { gesamt: sum((b) => b.einspielungen.gesamt), erkannt: sum((b) => b.einspielungen.erkannt) },
    verwechslung,
    suche,
  }
}
