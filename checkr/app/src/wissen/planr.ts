// Zweiter Wissensbestand für die Chatzeile: die Abrechnungswissensbasis, die PlanRs eigene KI-Zeile nutzt
// (MAS: backend/src/hkp/wissen/abrechnung.json). ReplyR liest eine Kopie aus checkr/wissen-planr/abrechnung.json
// (holen mit `npx tsx tools/planr-wissen-holen.ts`), ändert sie nie und gibt nur Treffer im Wortlaut weiter.
import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const HIER = path.dirname(fileURLToPath(import.meta.url))
export const PLANR_WISSEN_DATEI = () => process.env.REPLYR_PLANR_WISSEN || path.resolve(HIER, '../../../wissen-planr/abrechnung.json')

export interface PlanrEintrag {
  id: string
  titel: string
  text: string
  quelle: string
}

interface Roh {
  stand?: string
  ziffern?: { k: string; n: string; t: string; h?: string }[]
  situationen?: { id: string; text: string }[]
  texte?: { q: string; s?: string; t: string }[]
}

export interface PlanrWissen {
  stand: string
  eintraege: PlanrEintrag[]
  nachId: Map<string, PlanrEintrag>
  woerter: Map<string, string[]>
  df: Map<string, number>
}

const norm = (s: string) => s.toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
const STOP = new Set('der die das und oder mit von auf im in zu zur zum ein eine einer einem einen ist sind wird werden nicht nur auch bei fuer wie was wann wer kann darf muss soll als an am des den dem es sich noch so dass'.split(' '))
function token(s: string): string[] {
  return norm(s).split(/[^a-z0-9]+/).filter((w) => w.length >= 3 && !STOP.has(w)).map((w) => (/^\d/.test(w) ? w : w.replace(/(en|er|e|n|s)$/, '')))
}

let cache: { datei: string; w: PlanrWissen | null } | null = null

export function planrWissenLaden(datei = PLANR_WISSEN_DATEI()): PlanrWissen | null {
  if (cache?.datei === datei) return cache.w
  let w: PlanrWissen | null = null
  if (existsSync(datei)) {
    const b = JSON.parse(readFileSync(datei, 'utf8')) as Roh
    const eintraege: PlanrEintrag[] = []
    for (const z of b.ziffern ?? []) {
      eintraege.push({ id: `PLANR-${z.k}-${z.n}`.replace(/[^A-Za-z0-9ÄÖÜäöü.-]/g, '_'), titel: `${z.k} ${z.n}`, text: z.h ? `${z.t}. Bestimmung: ${z.h}` : z.t, quelle: `PlanR-Abrechnungswissen (${z.k})` })
    }
    for (const s of b.situationen ?? []) eintraege.push({ id: `PLANR-S-${s.id}`, titel: `Versorgung: ${s.id}`, text: s.text, quelle: 'PlanR-Abrechnungswissen' })
    for (const t of b.texte ?? []) {
      const h = createHash('sha1').update(`${t.q}|${t.s ?? ''}|${t.t}`).digest('hex').slice(0, 10)
      eintraege.push({ id: `PLANR-T-${h}`, titel: `${t.q}${t.s ? `, ${t.s}` : ''}`, text: t.t, quelle: t.q })
    }
    const woerter = new Map<string, string[]>()
    const df = new Map<string, number>()
    for (const e of eintraege) {
      const ws = token(`${e.titel} ${e.text}`)
      woerter.set(e.id, ws)
      for (const x of new Set(ws)) df.set(x, (df.get(x) ?? 0) + 1)
    }
    w = { stand: b.stand ?? '', eintraege, nachId: new Map(eintraege.map((e) => [e.id, e])), woerter, df }
  }
  cache = { datei, w }
  return w
}

/** Einfache Wortsuche (BM25-artig). Gebührennummern in der Frage zählen besonders. */
export function planrSuchen(frage: string, w: PlanrWissen | null, k = 4): PlanrEintrag[] {
  if (!w) return []
  const q = [...new Set(token(frage))]
  if (!q.length) return []
  const n = w.eintraege.length
  const nummern = new Set(q.filter((x) => /^\d/.test(x)))
  const wertung: { e: PlanrEintrag; s: number }[] = []
  for (const e of w.eintraege) {
    const ws = w.woerter.get(e.id) ?? []
    if (!ws.length) continue
    let s = 0
    for (const x of q) {
      const tf = ws.filter((y) => y === x).length
      if (!tf) continue
      const idf = Math.log(1 + (n - (w.df.get(x) ?? 0) + 0.5) / ((w.df.get(x) ?? 0) + 0.5))
      s += idf * ((tf * 2.2) / (tf + 1.2 * (0.25 + 0.75 * ws.length / 40)))
    }
    if (nummern.size && e.titel.split(' ').some((t) => nummern.has(norm(t)))) s += 6
    if (s > 0) wertung.push({ e, s })
  }
  wertung.sort((a, b) => b.s - a.s)
  const best = wertung[0]?.s ?? 0
  return wertung.filter((x) => x.s >= best * 0.35).slice(0, k).map((x) => x.e)
}
