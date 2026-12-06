// Zitate entstehen nur hier, nur aus Datenbankfeldern. Das Modell nennt ids, nie Aktenzeichen.
import type { Eintrag } from '../typen.ts'
import { sekundaer } from './laden.ts'

const datumDe = (d: unknown) => {
  const s = String(d ?? '')
  const [j, m, t] = s.split('-')
  if (j && m && t && j.length === 4) return `${t}.${m}.${j}`
  return ''
}

/** Vor dem Gedankenstrich steht im Titel die Fundstelle, z. B. "GOZ § 5 Abs. 2". */
const titelKopf = (e: Eintrag) => String(e.titel).split(' – ')[0].trim()

/** Arten, die im Schreiben als Fundstelle erscheinen. Andere (Einwand, Textbaustein, Glossar …) sind interne Belege. */
const AUSSEN = new Set([
  'gesetz_wortlaut', 'zusammenfassung', 'urteil', 'beschluss_beratungsforum', 'kommentar', 'position', 'gebuehr',
  'gebuehr_abschnitt_bestimmungen', 'beihilfe_regel', 'frist_verfahren', 'leitlinie',
])

export function istAussenZitat(e: Eintrag) {
  return AUSSEN.has(e.art)
}

export function zitatText(e: Eintrag): string {
  switch (e.art) {
    case 'urteil': {
      const d = datumDe(e.datum)
      const art = e.entscheidungsart ? String(e.entscheidungsart) : 'Entscheidung'
      return `${e.gericht}, ${art}${d ? ` vom ${d}` : ''}, Az. ${e.aktenzeichen}`
    }
    case 'beschluss_beratungsforum':
      return `Beratungsforum für Gebührenordnungsfragen, Beschluss Nr. ${e.nummer}`
    case 'kommentar':
      return `${e.urheber ? `${e.urheber}: ` : ''}${titelKopf(e)}`
    case 'leitlinie':
      return `AWMF-Leitlinie ${e.register_nr}: ${titelKopf(e)}`
    default:
      return titelKopf(e)
  }
}

export function zitatMitHinweis(e: Eintrag): string {
  return sekundaer(e) ? `${zitatText(e)} [Sekundärquelle – vorsichtig formulieren]` : zitatText(e)
}
