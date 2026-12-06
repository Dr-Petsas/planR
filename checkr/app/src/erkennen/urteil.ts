// Eigener Prüfschritt nur für das Urteil: Hat der Kostenträger bzw. Gutachter in diesem Punkt recht?
// Das Modell prüft jede Voraussetzung des Einwands einzeln und muss sie mit einem wörtlichen Zitat aus den Unterlagen der
// Praxis (Rechnung/Plan/Praxis-Kontext) belegen. Der Code prüft die Zitate. Belegte Fakten der Praxis, die eine Voraussetzung
// ausschließen, gehen vor. Weichen die Urteile voneinander ab, entscheidet eine dritte Prüfung (Mehrheit).
import type { Modell } from '../modell/adapter.ts'
import type { FallEingabe, ModellAntwort, Position } from '../typen.ts'
import type { Kontext } from './kontext.ts'
import { jsonAus } from './schema.ts'

export type Urteil = 'ja' | 'nein' | 'teilweise'

export const URTEIL_SCHEMA = {
  type: 'object',
  required: ['voraussetzungen', 'urteil'],
  properties: {
    voraussetzungen: {
      type: 'array',
      maxItems: 4,
      items: {
        type: 'object',
        required: ['voraussetzung', 'liegt_vor', 'zitat'],
        properties: {
          voraussetzung: { type: 'string', description: 'Bedingung, unter der der Einwand berechtigt wäre' },
          liegt_vor: { enum: ['ja', 'nein', 'unklar'] },
          zitat: { type: 'string', description: 'wörtlich aus RECHNUNG/PLAN/PRAXIS_KONTEXT, sonst leer' },
        },
      },
    },
    urteil: { enum: ['ja', 'nein', 'teilweise'] },
  },
} as const

const SYSTEM = `Du prüfst NUR, ob ein Einwand eines Kostenträgers bzw. Gutachters gegen eine Zahnarztpraxis berechtigt ist.
Antworte NUR als JSON nach SCHEMA. Kein Brieftext.

Vorgehen:
1. Nimm aus WANN_BERECHTIGT die Bedingungen, unter denen der Einwand berechtigt wäre (höchstens 4, die wichtigsten).
2. Prüfe jede Bedingung an den FAKTEN: liegt_vor = "ja", "nein" oder "unklar". Gib als zitat die Stelle WÖRTLICH an
   (zusammenhängend, mindestens 3 Wörter), die das zeigt. Zitate nur aus RECHNUNG, PLAN, PRAXIS_KONTEXT oder einer
   Begründung auf der Rechnung. Behauptungen des Kostenträgers bzw. Gutachters im SCHREIBEN sind KEIN Beleg.
   Rechtliche Bedingungen (z. B. „Beihilfe zahlt Material nur zu 60 %“) gelten als erfüllt, wenn der Fall darunter fällt.
3. urteil: "ja", wenn der Einwand nach den Fakten berechtigt ist (z. B. Erneuerung nur ästhetisch gewünscht, keine Indikation,
   Vorschrift der Beihilfe greift); "nein", wenn ein Fakt der Praxis eine nötige Bedingung ausschließt (z. B. andere Region,
   Begründung steht auf der Rechnung, Vereinbarung liegt vor, Messwerte über der Grenze); "teilweise", wenn beides.
Erfinde nichts. Was nicht in den Unterlagen steht, ist "unklar".`

const norm = (s: string) => s.toLowerCase().replace(/[„“"'‚‘’»«]/g, '').replace(/\s+/g, ' ').trim()

/** Zitat steht wörtlich (Leerraum/Anführungszeichen egal) in einer der Quellen. */
export function zitatBelegt(zitat: string, quellen: string[]): boolean {
  const z = norm(zitat)
  if (z.split(' ').length < 3) return false
  return quellen.some((q) => norm(q).includes(z))
}

interface Pruefung { urteil: Urteil | undefined; praxisWiderlegt: boolean; praxisStuetzt: boolean }

async function einmal(user: string, modell: Modell, fall: FallEingabe, k: Kontext, quellen: string[]): Promise<Pruefung> {
  const roh = await modell.antworten({ nachrichten: [{ role: 'system', content: SYSTEM }, { role: 'user', content: user }], meta: { fall, kontext: k }, schema: URTEIL_SCHEMA })
  const d = jsonAus(roh) as { voraussetzungen?: { liegt_vor?: unknown; zitat?: unknown }[]; urteil?: unknown }
  const urteil = d.urteil === 'ja' || d.urteil === 'nein' || d.urteil === 'teilweise' ? d.urteil : undefined
  const belegt = (d.voraussetzungen ?? []).filter((v) => typeof v.zitat === 'string' && zitatBelegt(v.zitat, quellen))
  return {
    urteil,
    // Belegter Fakt der Praxis schließt eine Bedingung aus
    praxisWiderlegt: belegt.some((v) => v.liegt_vor === 'nein'),
    // Belegter Fakt der Praxis bestätigt eine Bedingung (z. B. „ästhetisch gewünscht“). Nur Kartei/Praxis-Kontext und Plan
    // zählen hier: eine Rechnungszeile zeigt nur, was berechnet wurde, nicht, dass der Einwand stimmt.
    praxisStuetzt: belegt.some((v) => v.liegt_vor === 'ja' && zitatBelegt(String(v.zitat), quellen.slice(0, 2))),
  }
}

/**
 * Die Prüfung entscheidet nur, wenn sie ihr Urteil mit einem wörtlich belegten Fakt der Praxis stützt
 * (Bedingung belegt erfüllt → „ja“, belegt ausgeschlossen → „nein“). Sonst bleibt die erste Einordnung.
 */
export function entscheiden(p: Pruefung, erst: Urteil | undefined): Urteil | undefined {
  if (p.urteil === 'ja' && p.praxisStuetzt && !p.praxisWiderlegt) return 'ja'
  if (p.urteil === 'nein' && p.praxisWiderlegt && !p.praxisStuetzt) return 'nein'
  if (p.urteil === 'teilweise' && p.praxisStuetzt && p.praxisWiderlegt) return 'teilweise'
  return erst ?? p.urteil
}

export async function urteilPruefen(opt: {
  fall: FallEingabe
  k: Kontext
  modell: Modell
  b: ModellAntwort['beanstandungen'][number]
  position: Position | null
  kandidaten: unknown[]
}): Promise<{ urteil: Urteil | undefined; pruefung: Urteil | undefined; belegtJa: boolean; belegtNein: boolean; notiz: string }> {
  const { fall, k, modell, b, position, kandidaten } = opt
  const plan = fall.plan ? (typeof fall.plan === 'string' ? fall.plan : JSON.stringify(fall.plan)) : ''
  // Belegquellen: Unterlagen der Praxis (Praxis-Kontext, Plan, Rechnungszeile, Rechnungs-/Begründungszeilen im Schreiben)
  const rechnungsteil = fall.schreiben.split('\n').filter((z) => /\|\s*Zahn|Begründung|GOZ|GOÄ|BEMA|€/.test(z)).join('\n')
  const quellen = [fall.praxis_kontext ?? '', plan, JSON.stringify(position ?? ''), rechnungsteil]
  const user = [
    `SCHREIBEN (Behauptungen des Kostenträgers, kein Beleg):\n${fall.schreiben.slice(0, 6000)}`,
    plan ? `PLAN:\n${plan.slice(0, 3000)}` : '',
    fall.praxis_kontext ? `PRAXIS_KONTEXT (Kartei, Dokumente, Hinweise der Praxis):\n${fall.praxis_kontext.slice(0, 6000)}` : '',
    `EINWAND: ${JSON.stringify({ nr: b.nr, faktor: b.faktor, grund: b.grund_stichwort, stelle: b.stelle })}`,
    `POSITION: ${JSON.stringify(position ?? 'keine eigene Rechnungszeile')}`,
    `WANN_BERECHTIGT:\n${JSON.stringify(kandidaten)}`,
    `SCHEMA:\n${JSON.stringify(URTEIL_SCHEMA)}`,
  ].filter(Boolean).join('\n\n')
  const erst = b.kostentraeger_hat_recht === 'ja' || b.kostentraeger_hat_recht === 'nein' || b.kostentraeger_hat_recht === 'teilweise' ? b.kostentraeger_hat_recht : undefined
  const p = await einmal(user, modell, fall, k, quellen)
  const urteil = entscheiden(p, erst)
  return { urteil, pruefung: p.urteil, belegtJa: p.praxisStuetzt, belegtNein: p.praxisWiderlegt, notiz: `erst=${erst ?? '-'} prüfung=${p.urteil ?? '-'} belegt_ja=${p.praxisStuetzt} belegt_nein=${p.praxisWiderlegt} → ${urteil ?? '-'}` }
}
