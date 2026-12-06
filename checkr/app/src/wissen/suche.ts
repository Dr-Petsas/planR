// Wissenssuche: Wortsuche (BM25) und, wenn vorhanden, Bedeutungssuche (bge-m3-Vektoren) gemischt.
// Filter: Kostenträger, Land, Bereich, Gebührennummer, Sicherheit, Datei.
// Die Zerlegung in Wörter dient nur dem Abruf (Ranking), nicht dem Verstehen eines Schreibens.
import type { Eintrag, Kostentraeger, Land, Sicherheit } from '../typen.ts'
import { passt, wissenLaden, type Wissen } from './laden.ts'
import { bedeutungAn, einbetten, kosinus, vektorenLaden } from './vektoren.ts'

export interface SuchFilter {
  kostentraeger?: Kostentraeger | null
  land?: Land | null
  /** gutachten_einwaende: planungsgutachten_kasse | maengelgutachten | beratungszahnarzt_pkv */
  bereich?: string | null
  /** z. B. "GOZ 2197"; Analognummern ohne "a" */
  gebuehren_nr?: string | null
  /** erlaubte Stufen; Standard: belegt und nur_sekundaerquelle (unsicher ist ausgeschlossen) */
  sicherheit?: Sicherheit[]
  /** Dateinamen ohne .jsonl, z. B. ["einwaende", "gutachten_einwaende"] */
  dateien?: string[]
}

export interface Treffer {
  eintrag: Eintrag
  score: number
  wort: number
  vektor: number | null
}

// ---- Wörter ----
const UMLAUT: Record<string, string> = { 'ä': 'ae', 'ö': 'oe', 'ü': 'ue', 'ß': 'ss' }
const STOP = new Set(
  ('aber alle allem also auch auf aus bei beim bis da dabei damit dann das dass dem den der des die dies diese diesem diesen ' +
    'dieser dieses doch durch ein eine einem einen einer eines es fuer hat ich ihr ihre ihren im in ist je kann man mit muss ' +
    'nach nicht noch nur ob oder ohne sich sie sind so soll ueber um und unter vom von vor was welche wenn werden wie wird ' +
    'wir uns unser unsere zu zum zur sehr geehrte geehrter damen herren freundlichen gruessen name nummer datum bezug ' +
    'als einer haben wurde wurden koennen').split(' '),
)
const ENDUNGEN = ['ungen', 'ung', 'en', 'er', 'es', 'e', 'n', 's']

function istZeichen(c: string) {
  return (c >= 'a' && c <= 'z') || (c >= '0' && c <= '9')
}

export function woerter(text: string): string[] {
  const klein = String(text ?? '').toLowerCase()
  let norm = ''
  for (const c of klein) norm += UMLAUT[c] ?? c
  const aus: string[] = []
  let w = ''
  const fertig = () => {
    if (w && !STOP.has(w)) {
      const ziffer = w[0] >= '0' && w[0] <= '9'
      if (ziffer) {
        if (w.length >= 3) aus.push(w) // Gebührennummern wie 2197, 0010, 5000
      } else if (w.length >= 3) {
        let s = w
        for (const e of ENDUNGEN) if (s.length - e.length >= 4 && s.endsWith(e)) { s = s.slice(0, -e.length); break }
        aus.push(s)
      }
    }
    w = ''
  }
  for (const c of norm) {
    if (istZeichen(c)) w += c
    else fertig()
  }
  fertig()
  return aus
}

function suchText(e: Eintrag) {
  const teile = [e.titel, e.kurz, ...(e.tags ?? []), ...(e.gebuehren_nr ?? [])]
  if (e.art === 'einwand') teile.push(String(e.typische_formulierung_versicherer ?? ''), String(e.einwand_typ ?? ''))
  if (e.art === 'gutachten_einwand') teile.push(String(e.typische_formulierung_gutachter ?? ''), String(e.einwand_typ ?? ''))
  return teile.join(' ')
}

interface WortIndex {
  w: Wissen
  docs: Map<string, { tf: Map<string, number>; len: number }>
  df: Map<string, number>
  avg: number
}
let index: WortIndex | null = null

function wortIndex(w: Wissen): WortIndex {
  if (index && index.w === w) return index
  const docs = new Map<string, { tf: Map<string, number>; len: number }>()
  const df = new Map<string, number>()
  for (const e of w.eintraege) {
    const toks = woerter(suchText(e))
    const tf = new Map<string, number>()
    for (const t of toks) tf.set(t, (tf.get(t) ?? 0) + 1)
    for (const t of tf.keys()) df.set(t, (df.get(t) ?? 0) + 1)
    docs.set(e.id, { tf, len: toks.length })
  }
  const avg = [...docs.values()].reduce((s, d) => s + d.len, 0) / Math.max(1, docs.size)
  index = { w, docs, df, avg }
  return index
}

function bm25(ix: WortIndex, anfrage: string[], id: string) {
  const d = ix.docs.get(id)
  if (!d) return 0
  const n = ix.docs.size
  let s = 0
  for (const t of new Set(anfrage)) {
    const f = d.tf.get(t)
    if (!f) continue
    const df = ix.df.get(t) ?? 0
    const idf = Math.log(1 + (n - df + 0.5) / (df + 0.5))
    s += (idf * f * 2.2) / (f + 1.2 * (0.25 + 0.75 * (d.len / ix.avg)))
  }
  return s
}

export function filterPasst(e: Eintrag, f: SuchFilter, w: Wissen): boolean {
  const erlaubt = f.sicherheit ?? ['belegt', 'nur_sekundaerquelle']
  if (!erlaubt.includes(e.sicherheit)) return false
  if (f.dateien && !f.dateien.includes(w.datei.get(e.id) ?? '')) return false
  if (f.bereich && e.art === 'gutachten_einwand' && e.bereich !== f.bereich) return false
  if (f.gebuehren_nr && !(e.gebuehren_nr ?? []).includes(f.gebuehren_nr)) return false
  if (!passt(e, f.kostentraeger ?? null, f.land ?? null, w)) return false
  return true
}

export interface SuchAnfrage {
  texte: string[]
  filter?: SuchFilter
  k?: number
}

/**
 * Sucht mit mehreren Anfragetexten (z. B. ganzes Schreiben und jeder Absatz) und nimmt je Eintrag
 * den besten Wert. Ergebnis absteigend, höchstens k.
 */
export async function suchen(a: SuchAnfrage, w: Wissen = wissenLaden()): Promise<{ treffer: Treffer[]; art: 'vektor+wort' | 'wort' }> {
  const filter = a.filter ?? {}
  const k = a.k ?? 10
  const ix = wortIndex(w)
  const kandidaten = w.eintraege.filter((e) => filterPasst(e, filter, w))
  const texte = a.texte.filter((t) => t && t.trim())
  const vk = bedeutungAn() ? vektorenLaden(w.eintraege) : new Map<string, Float32Array>()
  const qv = vk.size ? await einbetten(texte.map((t) => t.slice(0, 6000)), 30_000) : null
  const art = qv ? 'vektor+wort' : 'wort'
  const beste = new Map<string, Treffer>()
  texte.forEach((t, i) => {
    const toks = woerter(t)
    const roh = kandidaten.map((e) => ({ e, wort: bm25(ix, toks, e.id) }))
    const max = Math.max(1e-9, ...roh.map((r) => r.wort))
    for (const r of roh) {
      const v = qv && vk.get(r.e.id) ? kosinus(qv[i], vk.get(r.e.id)!) : null
      const wortN = r.wort / max
      // Mit Vektor: Bedeutung trägt, Wörter (v. a. Gebührennummern) geben Zuschlag. Ohne: nur Wörter.
      const score = v !== null ? v + 0.25 * wortN : wortN
      const alt = beste.get(r.e.id)
      if (!alt || score > alt.score) beste.set(r.e.id, { eintrag: r.e, score, wort: r.wort, vektor: v })
    }
  })
  const treffer = [...beste.values()].filter((t) => t.score > 0).sort((x, y) => y.score - x.score).slice(0, k)
  return { treffer, art }
}
