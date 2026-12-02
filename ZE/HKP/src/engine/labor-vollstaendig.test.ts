import { describe, expect, it } from 'vitest'
import type { HkpPlan, Position, Preisliste } from '../types'
import { STANDARD_LISTEN } from '../store/preislisten'
import { leererPlan } from '../store/plan'
import { berechnen, type Listen } from './berechnung'
import { auftragVerstehen, planAusAuftrag, type Befund } from './auftrag'
import { regelOptionen, regelversorgungErmitteln, therapieAnwenden, type RegelOptionen } from './regeln'
import { REPARATUR_ARTEN } from './reparaturen'
import { regelUebernehmen } from './aufwertung'
import { BEFUND_KUERZEL, OBERKIEFER, THERAPIE_KUERZEL, UNTERKIEFER, kieferVon } from './zahnschema'

const liste = <T extends Preisliste['typ']>(typ: T, id: string) => STANDARD_LISTEN.find((l) => l.typ === typ && l.id === id) as Preisliste<T>
const LISTEN: Listen = {
  bema: liste('bema', 'bema-2026'), goz: liste('goz', 'goz-2012'), bel: liste('bel2', 'bel2-hessen-2026'),
  beb: liste('beb', 'beb-itz-2024'), fz: liste('festzuschuss', 'fz-2026'),
}
const FZ = new Map(LISTEN.fz!.eintraege.map((e) => [e.nr, e as { nr: string; mul?: number }]))
const istLabor = (p: Position) => p.ebene === 'BEL' || p.ebene === 'BEB'

/** Zähne eines Gebiets: „16“, „14,24“, „13-15“, „OK“ */
function zaehneIm(gebiet: string): string[] {
  if (gebiet === 'OK') return OBERKIEFER
  if (gebiet === 'UK') return UNTERKIEFER
  return gebiet.split(',').flatMap((teil) => {
    const [a, b] = teil.trim().split('-')
    if (!b) return [a]
    const reihe = kieferVon(a) === 'OK' ? OBERKIEFER : UNTERKIEFER
    return reihe.slice(Math.min(reihe.indexOf(a), reihe.indexOf(b)), Math.max(reihe.indexOf(a), reihe.indexOf(b)) + 1)
  })
}
const trifft = (p: Position, gebiet: string) => {
  const g = new Set(zaehneIm(gebiet))
  if (p.zahn === '') return false
  if (p.zahn === 'OK' || p.zahn === 'UK') return [...g].some((z) => kieferVon(z) === p.zahn)
  return zaehneIm(p.zahn).some((z) => g.has(z))
}

/** Befunde mit Laboranteil im Festzuschuss, zu denen der Plan keine zahntechnische Leistung führt */
function ohneLabor(befunde: { nr: string; zahnGebiet: string }[], positionen: Position[]): string[] {
  return befunde
    .filter((b) => (FZ.get(b.nr)?.mul ?? 0) > 0)
    .filter((b) => !positionen.some((p) => istLabor(p) && trifft(p, b.zahnGebiet)))
    .map((b) => `${b.nr}@${b.zahnGebiet}`)
}

const MODELL_BEB = new Set(['0001', '0002', '0004', '0021'])
const istModell = (p: Position) => (p.ebene === 'BEL' && (p.nr === '0010' || p.nr === '0051')) || (p.ebene === 'BEB' && MODELL_BEB.has(p.nr))
const istArtikulator = (p: Position) => (p.ebene === 'BEL' && p.nr === '0120') || (p.ebene === 'BEB' && /^040[1-5]$/.test(p.nr))
const kieferIm = (gebiet: string) => (['OK', 'UK'] as const).filter((k) => gebiet.split(/[,\s-]+/).some((t) => t === k || (/^\d\d$/.test(t) && kieferVon(t) === k)))

/**
 * Konventionelle Abformung: Zu privater zahntechnischer Arbeit (BEB am Zahn oder Kiefer, ohne Wiederherstellungen) gehören das
 * Arbeitsmodell im Kiefer, ein zweites Modell als Gegenkiefer und der Artikulator. Das Implantatmodell BEB 0018 allein reicht nicht.
 */
function ohneModell(positionen: Position[]): string[] {
  const arbeit = positionen.filter((p) => p.ebene === 'BEB' && !p.id.startsWith('rep-') && !istModell(p) && !istArtikulator(p) && !/^(0009|0018)$/.test(p.nr))
  const kiefer = (['OK', 'UK'] as const).filter((k) => arbeit.some((p) => kieferIm(p.zahn).includes(k)))
  if (!kiefer.length) return []
  const modelle = positionen.filter(istModell)
  const out = kiefer.filter((k) => !modelle.some((p) => kieferIm(p.zahn).includes(k))).map((k) => `kein Arbeitsmodell ${k}`)
  if (modelle.reduce((s, p) => s + p.anzahl * Math.max(1, kieferIm(p.zahn).length), 0) < 2) out.push('kein Gegenkiefermodell')
  if (!positionen.some(istArtikulator)) out.push('kein Artikulator')
  return out
}

/** Wiederherstellungen ohne Labor: Klammer aktivieren, Krone, Brücke oder Implantatkrone wiedereinsetzen */
const OHNE_LABOR_RICHTIG = new Set(['6.0', '6.8-krone', '6.8-bruecke', '7.4'])

const funde: string[] = []
const melde = (wo: string, was: string[]) => { if (was.length) funde.push(`${wo}: ${was.join(' ')}`) }

function plan(befund: Record<string, string>, tp: Record<string, string> = {}): HkpPlan {
  const p = leererPlan()
  for (const [z, b] of Object.entries(befund)) p.zaehne[z].B = b
  for (const [z, t] of Object.entries(tp)) p.zaehne[z].TP = t
  return p
}
const alle = (reihe: string[], k: string) => Object.fromEntries(reihe.map((z) => [z, k]))

/**
 * Wächter (Chef 01.12.2026: „So etwas darf nicht passieren“): kein Plan geht ohne zahntechnische Leistungen hinaus, wenn
 * der Befund einen Laboranteil im Festzuschuss hat. Am 01.12.2026 fehlte bei der Interimsprothese das Labor ganz; der Scan
 * über alle Befundkürzel, Lagen, Wiederherstellungen, Kürzel der Zeile TP und Telefon-Aufträge fand dazu noch die privat
 * geplante Wurzelstiftkappe (TP R). Geprüft wird je Lage: Laborleistung am Gebiet, Preis vorhanden, richtiges Labor.
 */
describe('Labor vollständig: Befunde mit Laboranteil führen zahntechnische Leistungen', () => {
  it('Regelversorgung über Befundkürzel und Lagen', () => {
    const lagen: [string, Record<string, string>, RegelOptionen?][] = []
    for (const k of Object.keys(BEFUND_KUERZEL)) for (const z of ['16', '11', '36', '43']) lagen.push([`${k}@${z}`, { [z]: k }])
    const mehr: [string, Record<string, string>][] = [
      ['Schaltlücke 1', { 15: 'f' }], ['Schaltlücke 2', { 15: 'f', 14: 'f' }], ['Schaltlücke 3', { 14: 'f', 15: 'f', 16: 'f' }],
      ['Front 4', { 12: 'f', 11: 'f', 21: 'f', 22: 'f' }], ['Freiend eins', { 36: 'f', 37: 'f', 38: 'f' }],
      ['Freiend beide', { 36: 'f', 37: 'f', 38: 'f', 46: 'f', 47: 'f', 48: 'f' }],
      ['zahnlos OK', alle(OBERKIEFER, 'f')], ['zahnlos UK', alle(UNTERKIEFER, 'f')],
      ['Rest 13 23', { ...alle(OBERKIEFER, 'f'), 13: '', 23: '' }], ['Rest 33 43', { ...alle(UNTERKIEFER, 'f'), 33: '', 43: '' }],
      ['Rest 13', { ...alle(OBERKIEFER, 'f'), 13: '' }], ['Rest 3 Zähne', { ...alle(UNTERKIEFER, 'f'), 33: '', 43: '', 44: '' }],
      ['UK Front fehlt', { 42: 'f', 41: 'f', 31: 'f', 32: 'f', 33: 'f', 34: 'f', 35: 'f' }],
      ['x und f', { 16: 'x', 15: 'f', 26: 'x' }], ['Kappen', { ...alle(UNTERKIEFER, 'f'), 33: 'r', 43: 'rw' }],
      ['Implantat zahnlos', { ...alle(UNTERKIEFER, 'f'), 33: 'sow', 43: 'sow' }], ['t2w', { 13: 't2w', 23: 't2w', 14: 'e', 15: 'e' }],
      ['Brücke alt', { 14: 'kw', 15: 'bw', 16: 'kw' }], ['Krone und Lücke', { 16: 'ww', 14: 'f' }],
    ]
    for (const [name, b] of mehr) {
      lagen.push([name, b])
      lagen.push([`${name} · Interim`, b, { interimOK: true, interimUK: true }])
      lagen.push([`${name} · Immediat`, b, { immediatOK: true, immediatUK: true } as RegelOptionen])
    }
    for (const [name, b, opt] of lagen) {
      const p = plan(b)
      const r = regelversorgungErmitteln(p.zaehne, { ...regelOptionen(p), ...opt })
      melde(`Regel ${name}`, ohneLabor(r.befunde, r.positionen))
      // Erneuerte implantatgetragene Prothese (7.5): Verbindungselement und Sekundärteleskop haben ihr Laborstück am Implantat
      for (const [z, k] of Object.entries(b)) {
        const stueck = k === 'sow' ? '3027' : k === 'stw' ? '3001' : ''
        if (stueck && !r.positionen.some((x) => x.ebene === 'BEB' && x.nr === stueck && x.zahn === z)) funde.push(`Regel ${name}: ${k} an ${z} ohne BEB ${stueck}`)
      }
    }
  })

  it('Wiederherstellungen', () => {
    for (const a of REPARATUR_ARTEN) {
      const labor = a.labor(2)
      const mul = a.befunde(2).some(([nr]) => (FZ.get(nr)?.mul ?? 0) > 0)
      if (mul && !labor.length && !OHNE_LABOR_RICHTIG.has(a.id)) funde.push(`Reparatur ${a.id} ${a.titel}: Festzuschuss mit Laboranteil, keine Laborleistung`)
    }
  })

  it('Therapieplanung: jedes Kürzel in Zeile TP', () => {
    // Lückenschluss und die bloße Klammer am Zahn sind keine zahntechnische Arbeit am Zahn
    for (const k of Object.keys(THERAPIE_KUERZEL).filter((x) => x !== ')(' && x !== 'H')) {
      for (const [z, b] of [['16', 'ww'], ['11', 'ww'], ['15', 'f'], ['36', 'f']] as const) {
        const p = plan({ [z]: b }, { [z]: k })
        for (const labor of ['praxis', 'gewerbe'] as const) for (const abformung of ['abdruck', 'scan'] as const) {
          p.einstellungen = { ...p.einstellungen, labor }
          p.abformung = abformung
          const r = therapieAnwenden(regelversorgungErmitteln(p.zaehne, regelOptionen(p)), p.zaehne, p)
          if (r.fehler?.length) continue
          const fertig = regelUebernehmen(p, r)
          const e = berechnen(fertig, LISTEN)
          const ohnePreis = e.positionen.filter((x) => istLabor(x) && !x.betrag).map((x) => `${x.ebene} ${x.nr}`)
          const honorar = e.positionen.some((x) => (x.ebene === 'BEMA' || x.ebene === 'GOZ') && x.zahn.includes(z) && !/^(7b|19|0065)$/.test(x.nr))
          const hatLabor = e.positionen.some((x) => istLabor(x) && trifft(x, z))
          if (honorar && !hatLabor) funde.push(`TP ${k}@${z} (B ${b}, ${labor}, ${abformung}): Honorar am Zahn, kein Labor`)
          melde(`TP ${k}@${z} (B ${b}, ${labor}, ${abformung}) ohne Preis`, [...new Set(ohnePreis)])
          melde(`TP ${k}@${z} (B ${b}, ${labor}, ${abformung})`, ohneLabor(fertig.befunde, fertig.positionen))
          if (abformung === 'abdruck') melde(`TP ${k}@${z} (B ${b}, ${labor}, Abdruck)`, ohneModell(fertig.positionen))
        }
      }
    }
  })

  it('Aufträge, wie sie am Telefon gesagt werden', () => {
    const UK_FRONT: Befund = { 42: 'f', 41: 'f', 31: 'f', 32: 'f', 33: 'f', 34: 'f', 35: 'f' }
    const ZAHNLOS: Befund = { ...alle(OBERKIEFER, 'f'), ...alle(UNTERKIEFER, 'f') }
    const faelle: [string, Befund][] = [
      ['Interimsprothese Unterkiefer', UK_FRONT], ['Interimsprothese Oberkiefer', alle(OBERKIEFER, 'f')],
      ['Interimsprothese Oberkiefer und Unterkiefer', ZAHNLOS], ['Totalprothese Oberkiefer und Unterkiefer', ZAHNLOS],
      ['Vollprothese Oberkiefer', alle(OBERKIEFER, 'f')],
      ['Teleskopprothese Unterkiefer auf 36 und 43', UK_FRONT],
      ['Wurzelstiftkappen auf 33 und 43 und Deckprothese Unterkiefer', { ...alle(UNTERKIEFER, 'f'), 33: '', 43: '' }],
      ['Krone an 16', { 16: 'ww' }], ['vollverblendete Krone an 11', { 11: 'ww' }], ['Zirkonkrone an 16', { 16: 'ww' }],
      ['Teilkrone an 16', { 16: 'pw' }], ['Inlay an 16', { 16: 'ww' }], ['Veneer an 11', { 11: 'ww' }],
      ['Brücke von 14 auf 16', { 15: 'f' }], ['Zirkonbrücke von 14 auf 16', { 15: 'f' }], ['Adhäsivbrücke von 11 auf 22', { 21: 'f' }],
      ['Implantatkrone an 36', { 36: 'f' }], ['Implantatbrücke 34 bis 36', { 34: 'f', 35: 'f', 36: 'f' }],
      ['Locatorprothese Unterkiefer auf zwei Implantaten 33 und 43', alle(UNTERKIEFER, 'f')],
      ['Stegprothese Unterkiefer auf Implantaten 33 und 43', alle(UNTERKIEFER, 'f')],
      ['All-on-4 Unterkiefer', alle(UNTERKIEFER, 'f')], ['Stiftaufbau und Krone an 16', { 16: 'ww' }],
    ]
    for (const [satz, befund] of faelle) {
      for (const zusatz of ['Eigenlabor', 'Fremdlabor', 'Intraoralscan, Eigenlabor', 'Intraoralscan, Fremdlabor']) {
        const text = `${satz}, ${zusatz}`
        let r
        try { r = planAusAuftrag(auftragVerstehen(text), befund, { bonus: '70' }) } catch (f) { funde.push(`Auftrag „${text}“: Absturz ${(f as Error).message}`); continue }
        if (r.status !== 'ok') { funde.push(`Auftrag „${text}“: kein Plan (${r.status})`); continue }
        const e = berechnen(r.plan, LISTEN)
        const honorar = e.summen.bemaHonorar + e.summen.gozHonorar
        if (honorar > 0 && !e.summen.materialUndLabor) funde.push(`Auftrag „${text}“: Honorar ${honorar.toFixed(2)} €, Labor 0,00 €`)
        const ohnePreis = [...new Set(e.positionen.filter((x) => istLabor(x) && !x.betrag).map((x) => `${x.ebene} ${x.nr}`))]
        melde(`Auftrag „${text}“ ohne Preis`, ohnePreis)
        melde(`Auftrag „${text}“`, ohneLabor(r.plan.befunde, r.plan.positionen))
        if (r.plan.abformung !== 'scan') melde(`Auftrag „${text}“`, ohneModell(r.plan.positionen))
        const soll = /Eigenlabor/.test(zusatz) ? 'praxis' : 'gewerbe'
        if (r.plan.einstellungen.labor !== soll) funde.push(`Auftrag „${text}“: Labor ${r.plan.einstellungen.labor} statt ${soll}`)
        const falsch = /Eigenlabor/.test(zusatz) ? e.summen.fremdNetto : e.summen.eigenNetto
        if (falsch) funde.push(`Auftrag „${text}“: ${falsch.toFixed(2)} € im falschen Labor`)
      }
    }
  })

  it('kein Fund: jeder Befund mit Laboranteil führt eine zahntechnische Leistung mit Preis im genannten Labor', () => {
    expect(funde).toEqual([])
  })
})
