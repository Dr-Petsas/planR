// Prüfstand: Fälle aus checkr/beispiele durch die Pipeline schicken und mit der Erwartung vergleichen.
//
//   npm run pruefstand                      # 60 Fälle, geschichtet, alle drei Mocks
//   npm run pruefstand -- --alle            # alle Fälle
//   npm run pruefstand -- --n 120 --modell orakel
//   npm run pruefstand -- --modell live --n 10 [--clara-frei-bestaetigt]   # NUR mit OK des Betreibers
//
// Bericht: berichte/<datum>-pruefstand[-live].md und .json
import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { beispieleLaden, eingabeAusBeispiel, type BeispielFall } from '../einlesen/fall.ts'
import { ChatModell, liveKonfiguriert, type Modell } from '../modell/adapter.ts'
import { BasisMock, GegenprobeMock, OrakelMock } from '../modell/mock.ts'
import { fallPruefen } from '../pipeline.ts'
import { wissenLaden } from '../wissen/laden.ts'
import { fallBewerten, zusammenfassen, type FallBewertung, type Zusammenfassung } from './auswerten.ts'
import { claraFrei } from './claraFrei.ts'
import { stichprobe } from './stichprobe.ts'
import { berichtMarkdown } from './bericht.ts'

const HIER = path.dirname(fileURLToPath(import.meta.url))
export const BERICHT_ORDNER = () => process.env.REPLYR_BERICHTE || path.resolve(HIER, '../../berichte')

export interface PruefstandOptionen {
  n: number
  alle: boolean
  modelle: ('basis' | 'orakel' | 'gegenprobe' | 'live')[]
  claraBestaetigt: boolean
  datum: string
  schreiben: boolean
  log?: (s: string) => void
}

export interface PruefstandErgebnis {
  datum: string
  stichprobe: string[]
  wissen: { eintraege: number; lesefehler: number }
  beispiele: { faelle: number; lesefehler: number }
  laeufe: { zusammenfassung: Zusammenfassung; faelle: FallBewertung[]; clara?: string[] }[]
  dateien: string[]
}

export async function pruefstand(o: PruefstandOptionen): Promise<PruefstandErgebnis> {
  const log = o.log ?? (() => {})
  const w = wissenLaden(undefined, true)
  const { faelle, fehler } = beispieleLaden()
  const auswahl = o.alle ? faelle : stichprobe(faelle, o.n)
  const nachId = new Map<string, BeispielFall>(faelle.map((f) => [f.id, f]))
  const erg: PruefstandErgebnis = {
    datum: o.datum,
    stichprobe: auswahl.map((f) => f.id),
    wissen: { eintraege: w.eintraege.length, lesefehler: w.fehler.length },
    beispiele: { faelle: faelle.length, lesefehler: fehler },
    laeufe: [],
    dateien: [],
  }
  const STAPEL = Number(process.env.REPLYR_BATCH || 10)

  for (const art of o.modelle) {
    let modell: Modell
    const gegenprobe = art === 'gegenprobe' ? new GegenprobeMock(nachId, w) : null
    if (art === 'basis') modell = new BasisMock()
    else if (art === 'orakel') modell = new OrakelMock(nachId, w)
    else if (gegenprobe) modell = gegenprobe
    else {
      if (!liveKonfiguriert()) throw new Error('Live-Lauf: REPLYR_LLM_BASE_URL und REPLYR_LLM_MODEL sind nicht gesetzt.')
      if (!process.env.REPLYR_CLARA_RAEUME_URL && !process.env.REPLYR_CLARA_VLLM_METRICS && auswahl.length > STAPEL) {
        throw new Error(`Live-Lauf über mehr als ${STAPEL} Fälle braucht den Statusabruf REPLYR_CLARA_RAEUME_URL oder REPLYR_CLARA_VLLM_METRICS (Prüfung vor jedem Stapel).`)
      }
      modell = new ChatModell()
    }
    log(`Lauf ${modell.name}: ${auswahl.length} Fälle`)
    const bw: FallBewertung[] = []
    const clara: string[] = []
    let suche = ''
    for (let i = 0; i < auswahl.length; i++) {
      if (modell.live && i % STAPEL === 0) {
        const c = await claraFrei({ bestaetigt: o.claraBestaetigt })
        clara.push(`Stapel ab Fall ${i + 1}: ${c.detail}`)
        if (!c.frei) {
          clara.push('Abbruch: Clara nicht frei.')
          log(`Abbruch vor Fall ${i + 1}: ${c.detail}`)
          break
        }
      }
      const f = auswahl[i]
      try {
        const lauf = await fallPruefen(eingabeAusBeispiel(f), modell, { w, fallId: f.id })
        suche = lauf.ergebnis.kontext.suche
        bw.push(fallBewerten(f, lauf, w, gegenprobe?.einspielungen.get(f.id) ?? []))
      } catch (e) {
        bw.push({ id: f.id, fehler: (e as Error).message } as FallBewertung)
      }
      if ((i + 1) % 20 === 0) log(`  ${i + 1}/${auswahl.length}`)
    }
    erg.laeufe.push({ zusammenfassung: zusammenfassen(modell.name, bw, suche), faelle: bw, ...(clara.length ? { clara } : {}) })
  }

  if (o.schreiben) {
    const ordner = BERICHT_ORDNER()
    mkdirSync(ordner, { recursive: true })
    const name = `${o.datum}-pruefstand${o.modelle.includes('live') ? '-live' : ''}`
    const md = path.join(ordner, `${name}.md`)
    const js = path.join(ordner, `${name}.json`)
    erg.dateien = [md, js]
    writeFileSync(js, JSON.stringify(erg, null, 1))
    writeFileSync(md, berichtMarkdown(erg))
  }
  return erg
}

function argumente(argv: string[]): PruefstandOptionen {
  const hat = (s: string) => argv.includes(s)
  const wert = (s: string) => {
    const i = argv.indexOf(s)
    return i >= 0 ? argv[i + 1] : undefined
  }
  const m = wert('--modell') ?? 'mocks'
  const modelle = m === 'mocks' ? (['basis', 'orakel', 'gegenprobe'] as const) : ([m] as const)
  for (const x of modelle) if (!['basis', 'orakel', 'gegenprobe', 'live'].includes(x)) throw new Error(`unbekanntes Modell: ${x}`)
  return {
    n: Number(wert('--n') ?? 60),
    alle: hat('--alle'),
    modelle: [...modelle] as PruefstandOptionen['modelle'],
    claraBestaetigt: hat('--clara-frei-bestaetigt'),
    datum: wert('--datum') ?? new Date().toISOString().slice(0, 10),
    schreiben: !hat('--ohne-bericht'),
    log: (s) => console.log(s),
  }
}

const direkt = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (direkt) {
  pruefstand(argumente(process.argv.slice(2)))
    .then((e) => {
      for (const l of e.laeufe) {
        const z = l.zusammenfassung
        console.log(
          `${z.modell}: Empfehlung ${z.empfehlung_richtig} %, Einwand exakt ${z.einwand_exakt} %, Treffer ${z.einwand_trefferquote} %, ` +
            `Kandidaten ${z.kandidaten_abdeckung} %, ungültige Zitate ${z.ungueltige_zitate}, Einspielungen ${z.einspielungen.erkannt}/${z.einspielungen.gesamt}`,
        )
      }
      for (const d of e.dateien) console.log(`Bericht: ${d}`)
      const schlecht = e.laeufe.some((l) => l.zusammenfassung.ungueltige_zitate > 0 || l.zusammenfassung.ungeprueft_im_text > 0 || l.zusammenfassung.einspielungen.erkannt < l.zusammenfassung.einspielungen.gesamt)
      process.exitCode = schlecht ? 1 : 0
    })
    .catch((e) => {
      console.error(e.message)
      process.exitCode = 2
    })
}
