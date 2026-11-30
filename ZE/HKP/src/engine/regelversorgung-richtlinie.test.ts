/**
 * Regelversorgung nach Festzuschuss-Richtlinie und KZBV-Kompendium – feste Prüffälle mit Quelle.
 *
 * Teil 1: Befundlagen, die im Kompendium »Schwere Kost für leichteres Arbeiten« (KZBV, 3. Auflage, Stand 01.07.2022)
 *         als Beispiel stehen oder einem Beispiel nachgebildet sind. Die Erwartung steht hier ausgeschrieben und ist
 *         zusätzlich mit der Planungshilfe der KZBV (DPF 3.2.3) gegengerechnet (pruefsammlung/dpf-3.2.3.json).
 * Teil 2: Lagen, die an einer klinischen Angabe hängen und sich in der DPF nicht exakt nachstellen lassen
 *         (Stiftaufbau, disparallele Pfeiler, Stützstift, Metallbasis, Interimsversorgung, Sekundärteleskop).
 *         Erwartung aus dem Wortlaut der Festzuschuss-Richtlinie (G-BA, Befunde Stand 01.01.2026).
 * Teil 3: Die Fehler, die am 29.11.2026 behoben wurden, je mit der Regel, gegen die die Engine vorher verstieß.
 *
 * Alle Befunde sind erfunden. Wo Engine, Richtlinientext und Kompendium auseinandergehen, gilt nach Vorgabe der Praxis
 * das Ergebnis der DPF für den exakt nachgestellten Fall.
 */
import { describe, expect, it } from 'vitest'
import type { KlinischeAngaben } from '../types'
import { regelversorgungErmitteln, type RegelOptionen } from './regeln'
import { supraAlsRegelversorgung } from './implantat'
import { ALLE_ZAEHNE, OBERKIEFER, UNTERKIEFER } from './zahnschema'
import sammlung from './pruefsammlung/dpf-3.2.3.json'

type Befund = Record<string, string>
const f = (...z: string[]): Befund => Object.fromEntries(z.map((x) => [x, 'f']))
const alle = (reihe: readonly string[], k: string, ausser: string[] = []): Befund => Object.fromEntries(reihe.filter((z) => !ausser.includes(z)).map((z) => [z, k]))

function rechnen(befund: Befund, optionen: Partial<RegelOptionen> = {}) {
  const zaehne = Object.fromEntries(ALLE_ZAEHNE.map((z) => [z, { B: befund[z] ?? '', R: '', TP: '' }]))
  const e = regelversorgungErmitteln(zaehne, optionen as RegelOptionen)
  const fz: Record<string, number> = {}
  for (const b of e.befunde) fz[b.nr] = (fz[b.nr] ?? 0) + b.anzahl
  return { fz, R: e.R, hinweise: e.hinweise, fehler: e.fehler ?? [] }
}
const klinisch = (k: Partial<KlinischeAngaben>): Partial<RegelOptionen> => ({ klinisch: k })
const dpfFall = (id: string) => (sammlung.faelle as unknown as { id: string; befund: Befund; dpf: { festzuschuss?: Record<string, number>; fehlermeldung?: string } }[]).find((x) => x.id === id)

describe('Regelversorgung: Beispiele des KZBV-Kompendiums', () => {
  const BEISPIELE: [seite: string, was: string, befund: Befund, fz: Record<string, number>, r: Record<string, string>, dpf: string][] = [
    ['9-06', 'Lücke 15; der fehlende 17 ohne Versorgungsbedarf zählt nicht', { ...f('15', '17', '18') }, { '2.1': 1, '2.7': 2 }, { 14: 'KV', 15: 'BV', 16: 'K', 17: '' }, 'F05'],
    ['9-07', 'drei nebeneinander fehlende Zähne 14–16', f('14', '15', '16'), { '2.3': 1, '2.7': 3 }, { 13: 'KV', 14: 'BV', 15: 'BV', 16: 'B', 17: 'K' }, 'B04'],
    ['9-09', 'Lücke 15,14 und Lücke 12 mit gemeinsamem Pfeiler 13: 2.2 und 2.5', f('15', '14', '12'), { '2.2': 1, '2.5': 1, '2.7': 5 }, { 16: 'K', 13: 'KV', 11: 'KV' }, 'B11'],
    ['9-12', 'Restgebiss rechts bis 13, links bis 24: Befund 3.2 je Teleskop an 13 und 24', { ...f('14', '15', '16', '17', '18', '25', '26', '27', '28') }, { '3.1': 1, '3.2': 2, '4.7': 2 }, { 13: 'TV', 24: 'TV', 14: 'E' }, 'T02'],
    ['9-13', 'UK rechts bis 43 verkürzt, links 35,36 fehlen: 3.2 an 43 und 34', { ...f('44', '45', '46', '47', '48', '35', '36', '38') }, { '3.1': 1, '3.2': 2, '4.7': 2 }, { 43: 'TV', 34: 'TV', 37: 'H' }, 'T03'],
    ['9-14', 'UK beidseits unterbrochene Zahnreihe: 3.2 an 33 und 44', { ...f('34', '35', '36', '38', '45', '46', '48') }, { '3.1': 1, '3.2': 2, '4.7': 2 }, { 33: 'TV', 44: 'TV', 37: 'H', 47: 'H' }, 'T04'],
    ['9-15', 'Restzähne 15, 23, 26 im Oberkiefer: 4.1 und Teleskope', { ...alle(OBERKIEFER, 'f', ['15', '23', '26']) }, { '4.1': 1, '4.6': 3, '4.7': 2 }, { 15: 'TV', 23: 'TV', 26: 'T', 11: 'E' }, 'R06'],
    ['9-48', 'zwei Zweierlücken, nicht benachbart: 2.2 je Lücke', f('16', '15', '25', '26'), { '2.2': 2, '2.7': 4 }, { 14: 'KV', 17: 'K', 24: 'KV', 27: 'K' }, 'B35'],
    ['9-50', 'zwei Zweierlücken 21,22 und 24,25 mit gemeinsamem Pfeiler 23: Befund 3.1, die Brücke wäre andersartig', f('21', '22', '24', '25'), { '3.1': 1 }, { 21: 'E', 22: 'E', 24: 'E', 25: 'E' }, 'B30'],
    ['9-51', 'dreispannig 12–11, 22, 24: Befund 3.1, die Brücke wäre andersartig', f('12', '11', '22', '24'), { '3.1': 1 }, { 12: 'E', 11: 'E', 22: 'E', 24: 'E' }, 'B31'],
    ['9-57', 'UK beidseits Freiend und 41 fehlt: nur 3.1 (die Frontbrücke neben der Prothese gibt es nur im Oberkiefer)', { ...f('36', '37', '38', '46', '47', '48', '41') }, { '3.1': 1 }, { 41: 'E', 35: 'H', 45: 'H' }, 'F15'],
    ['9-58', '17 und 27 fehlen ohne Versorgungsbedarf, 11 fehlt: nur die Brücke', { ...f('17', '18', '27', '28', '11') }, { '2.1': 1, '2.7': 3 }, { 12: 'KV', 11: 'BV', 21: 'KV', 17: '' }, 'F06'],
    ['9-70', 'zwei benachbarte Implantatkronen 13,14 erneuern: 7.2 je Krone', { 13: 'skw', 14: 'skw' }, { '7.2': 2, '1.3': 2 }, {}, 'S04'],
    ['9-71', 'vier benachbarte Implantatkronen und eine einzelne im Unterkiefer: 7.2 viermal, 7.1 einmal', { 46: 'skw', 45: 'skw', 44: 'skw', 43: 'skw', 36: 'skw' }, { '7.2': 4, '7.1': 1, '1.3': 2 }, {}, 'S05'],
    ['9-72', 'implantatgetragene Brücke erneuern: 7.2 je Einheit, 2.7 für die Verblendung der Brücke', { 14: 'skw', 15: 'sbw', 16: 'skw' }, { '7.2': 3, '2.7': 2 }, {}, 'S07'],
  ]

  it.each(BEISPIELE)('Kompendium %s: %s', (_seite, _was, befund, fz, r, dpf) => {
    const e = rechnen(befund)
    expect(e.fz).toEqual(fz)
    for (const [z, k] of Object.entries(r)) expect(`${z}:${e.R[z] ?? ''}`).toBe(`${z}:${k}`)
    expect(e.fehler).toEqual([])
    // derselbe Befund steht mit demselben Festzuschuss in der DPF-Sammlung
    const d = dpfFall(dpf)
    expect(d?.befund).toEqual(befund)
    expect(d?.dpf.festzuschuss).toEqual(fz)
  })

  it('Kompendium 9-69: Ausnahmefall Nr. 36 a ZE-Richtlinie gilt nicht, wenn ein Nachbarzahn überkront ist', () => {
    // »Hier ist die Richtlinie Nr. 36 a) nicht erfüllt, da Zahn 22 überkront ist.« Der Festzuschuss bleibt 7.1 + 1.3, aber
    // die Suprakonstruktion ist dann keine Regelversorgung: Zeile R bleibt auf dem HKP leer, die Versorgung ist andersartig.
    // So rechnet auch die DPF 3.2.3 (Fälle Y01: Zeile R = SV; X60, Y02 mit überkrontem 22: Zeile R leer).
    const zeilen = (b: Befund) => Object.fromEntries(ALLE_ZAEHNE.map((z) => [z, { B: b[z] ?? '', R: '', TP: '' }]))
    const frei = rechnen({ 21: 'skw' }, klinisch({ supraRegel: ['21'] }))
    expect(frei.fz).toEqual({ '7.1': 1, '1.3': 1 })
    expect(supraAlsRegelversorgung(zeilen({ 21: 'skw' }), { supraRegel: ['21'] }, '21')).toBe(true)
    const ueberkront = rechnen({ 21: 'skw', 22: 'k' }, klinisch({ supraRegel: ['21'] }))
    expect(ueberkront.fz).toEqual({ '7.1': 1, '1.3': 1 })
    expect(supraAlsRegelversorgung(zeilen({ 21: 'skw', 22: 'k' }), { supraRegel: ['21'] }, '21')).toBe(false)
  })
})

describe('Regelversorgung: Lagen mit klinischer Angabe (Festzuschuss-Richtlinie, in der DPF nicht nachstellbar)', () => {
  const FAELLE: [quelle: string, was: string, befund: Befund, optionen: Partial<RegelOptionen>, fz: Record<string, number>, r: Record<string, string>][] = [
    ['Befund 1.4', 'Krone 11 mit konfektioniertem Stiftaufbau', { 11: 'ww' }, klinisch({ stiftKonfektioniert: ['11'] }), { '1.1': 1, '1.3': 1, '1.4': 1 }, { 11: 'KV' }],
    ['Befund 1.5', 'Krone 36 mit gegossenem Stiftaufbau', { 36: 'ww' }, klinisch({ stiftGegossen: ['36'] }), { '1.1': 1, '1.5': 1 }, { 36: 'K' }],
    ['Befund 2.6', 'Lücke 46 mit disparallelen Pfeilerzähnen: Zuschlag je Lücke', { 46: 'f' }, klinisch({ disparallel: ['45'] }), { '2.1': 1, '2.6': 1 }, { 46: 'B' }],
    ['Befund 3.1 je Kiefer', 'nur der Oberkiefer wird geplant: der Unterkiefer bleibt ohne Befund', { ...f('16', '17', '26', '27', '36'), 18: 'f', 28: 'f' }, { nurKiefer: ['OK'] } as Partial<RegelOptionen>, { '3.1': 1 }, { 15: 'H', 25: 'H', 36: '' }],
    ['Befund 4.9', 'beide Kiefer zahnlos mit Stützstiftregistrierung: Zuschlag je Gesamtbefund', { ...alle(OBERKIEFER, 'f'), ...alle(UNTERKIEFER, 'f') }, klinisch({ stuetzstift: true }), { '4.2': 1, '4.4': 1, '4.9': 1 }, {}],
    ['Befund 4.5', 'zahnloser Oberkiefer mit Metallbasis', alle(OBERKIEFER, 'f'), klinisch({ metallbasisOK: true }), { '4.2': 1, '4.5': 1 }, {}],
    ['Befund 5.1', 'Interimsversorgung, bis zu 4 fehlende Zähne', f('12', '11'), { interimOK: true } as Partial<RegelOptionen>, { '5.1': 1 }, { 12: 'E', 11: 'E' }],
    ['Befund 5.2', 'Interimsversorgung, 5 bis 8 fehlende Zähne', f('16', '15', '12', '11', '21'), { interimOK: true } as Partial<RegelOptionen>, { '5.2': 1 }, { 16: 'E' }],
    ['Befund 5.3', 'Interimsversorgung, mehr als 8 fehlende Zähne', f('47', '46', '45', '44', '34', '35', '36', '37', '41'), { interimUK: true } as Partial<RegelOptionen>, { '5.3': 1 }, { 41: 'E' }],
    ['Befund 5.4', 'Interimsversorgung im zahnlosen Kiefer', alle(OBERKIEFER, 'f'), { interimOK: true } as Partial<RegelOptionen>, { '5.4': 1 }, {}],
    ['Befund 5.1', 'Interimsversorgung: Zähne, die eine intakte Brücke ersetzt, zählen nicht als fehlend', { ...f('12', '11'), 24: 'k', 25: 'b', 26: 'b', 27: 'k', 14: 'k', 15: 'b', 16: 'k' }, { interimOK: true } as Partial<RegelOptionen>, { '5.1': 1 }, { 12: 'E', 11: 'E', 25: '', 15: '' }],
    ['Befund 6.10, Kompendium 9-31', 'Sekundärteleskope 33 und 43 erneuern, die Prothese bleibt', { 33: 't2w', 43: 't2w', ...alle(UNTERKIEFER, 'e', ['33', '43', '42', '41', '31', '32', '38', '48']), 38: 'f', 48: 'f' }, {}, { '6.10': 2, '4.7': 2, '6.3': 1 }, { 33: 'T2V', 43: 'T2V' }],
    ['Befunde 7.5 und 7.6, ZE-Richtlinie Nr. 36 b', 'implantatgetragene Prothese im atrophierten zahnlosen Unterkiefer erneuern', { ...alle(UNTERKIEFER, 'sew', ['38', '48', '44', '42', '32', '34']), 44: 'sow', 42: 'sow', 32: 'sow', 34: 'sow', 38: 'f', 48: 'f' }, klinisch({ atrophieUK: true }), { '7.5': 1, '7.6': 4 }, {}],
  ]

  it.each(FAELLE)('%s: %s', (_quelle, _was, befund, optionen, fz, r) => {
    const e = rechnen(befund, optionen)
    expect(e.fz).toEqual(fz)
    for (const [z, k] of Object.entries(r)) expect(`${z}:${e.R[z] ?? ''}`).toBe(`${z}:${k}`)
    expect(e.fehler).toEqual([])
  })
})

describe('Regelversorgung: am 29.11.2026 behobene Fehler', () => {
  it('benachbarte Lücken: 2.5 gehört zur Einzelzahnlücke, auch wenn sie in der Zahnreihe vor der größeren Lücke steht', () => {
    // Festzuschuss-Richtlinie Befund 2.5: »an eine Lücke unmittelbar angrenzende weitere zahnbegrenzte Lücke mit einem
    // fehlenden Zahn«. Vorher: 2.1 + 2.2 (bzw. 2.1 + 2.3), also zwei eigenständige Brückenbefunde. DPF 3.2.3: B13, B32.
    expect(rechnen(f('16', '14', '13')).fz).toEqual({ '2.2': 1, '2.5': 1, '2.7': 4 })
    expect(rechnen(f('16', '14', '13', '12')).fz).toEqual({ '2.3': 1, '2.5': 1, '2.7': 5 })
    // gespiegelt war es schon vorher richtig
    expect(rechnen(f('26', '24', '23')).fz).toEqual({ '2.2': 1, '2.5': 1, '2.7': 4 })
  })

  it('mehr als zwei Lücken in einer Kette oder zwei Mehrzahnlücken an einem Pfeiler: Befund 3.1 statt Brücken', () => {
    // Kompendium 9-50 und 9-51 (Beispiele oben). Vorher: 2.2 + 2.2 bzw. 2.2 + 2.5 + 2.5. DPF 3.2.3: B15, B30, B31.
    expect(rechnen(f('16', '14', '12')).fz).toEqual({ '3.1': 1 })
    expect(rechnen(f('21', '22', '24', '25')).fz).toEqual({ '3.1': 1 })
  })

  it('Oberkiefer, beidseitig verkürzte Zahnreihe und Schneidezahnlücke: 3.1 und daneben die Frontbrücke 2.1 oder 2.2', () => {
    // Festzuschuss-Richtlinie, Befunde 2.1 und 2.2: »Bei gleichzeitigem Vorliegen eines Befundes im Oberkiefer für eine
    // Brückenversorgung zum Ersatz von bis zu zwei nebeneinander fehlenden Schneidezähnen und für herausnehmbaren Zahnersatz
    // ist bei beidseitigen Freiendsituationen neben dem Festzuschuss nach dem Befund Nummer 2.1 zusätzlich ein Festzuschuss
    // nach dem Befund Nummer 3.1 ansetzbar.« Vorher: nur 3.1.
    // DPF 3.2.3: F11, F12; mit drei fehlenden Schneidezähnen (F13), einseitigem Freiend (F14) oder im Unterkiefer (F15) nicht.
    const eins = rechnen({ ...f('16', '17', '18', '26', '27', '28', '11') })
    expect(eins.fz).toEqual({ '3.1': 1, '2.1': 1, '2.7': 3 })
    expect([eins.R['12'], eins.R['11'], eins.R['21']]).toEqual(['KV', 'BV', 'KV'])
    expect(rechnen({ ...f('16', '17', '18', '26', '27', '28', '11', '21') }).fz).toEqual({ '3.1': 1, '2.2': 1, '2.7': 4 })
    expect(rechnen({ ...f('16', '17', '18', '26', '27', '28', '12', '11', '21') }).fz).toEqual({ '3.1': 1 })
    expect(rechnen({ ...f('16', '17', '18', '11') }).fz).toEqual({ '3.1': 1 })
    expect(rechnen({ ...f('36', '37', '38', '46', '47', '48', '41') }).fz).toEqual({ '3.1': 1 })
  })

  it('Zähne mit Wurzelstiftkappe sind Restzähne: 4.1 (Restzahnbestand bis 3 Zähne), nicht 4.2 (zahnlos)', () => {
    // Festzuschuss-Richtlinie Befunde 4.1/4.3 und 4.8. Vorher zählten r und rw als fehlend. DPF 3.2.3: R09, R14.
    const kappenNeu = { ...alle(OBERKIEFER, 'ew', ['13', '23', '18', '28']), 13: 'rw', 23: 'rw', 18: 'f', 28: 'f' }
    expect(rechnen(kappenNeu).fz).toEqual({ '4.1': 1, '4.8': 2 })
    const kappenIntakt = { ...alle(OBERKIEFER, 'ew', ['13', '23', '18', '28']), 13: 'r', 23: 'r', 18: 'f', 28: 'f' }
    expect(rechnen(kappenIntakt).fz).toEqual({ '4.1': 1 })
  })

  it('intakter Zahnersatz ist kein fehlender Zahn: neben intakten Brücken oder einer intakten Prothese entsteht keine Modellgussprothese', () => {
    // Festzuschuss-Richtlinie A Nr. 1: »Bei der Feststellung der Befunde wird Zahnersatz einschließlich Suprakonstruktionen
    // natürlichen Zähnen gleichgestellt, soweit der vorhandene Zahnersatz noch funktionstüchtig ist.« Vorher zählten ersetzte
    // Zähne (b, e, sb) als fehlend, aus zwei Einzelzahnlücken wurde Befund 3.1. DPF 3.2.3: G01, G02, G03, G05.
    expect(rechnen({ ...f('12', '22'), 14: 'k', 15: 'b', 16: 'k', 24: 'k', 25: 'b', 26: 'b', 27: 'k' }).fz).toEqual({ '2.1': 2, '2.7': 6 })
    expect(rechnen({ 34: 'sk', 35: 'sb', 36: 'sk', ...f('44', '45', '46', '41') }).fz).toEqual({ '2.3': 1, '2.1': 1, '2.7': 5 })
    expect(rechnen({ 13: 'k', 12: 'b', 11: 'b', 21: 'b', 22: 'b', 23: 'k', 15: 'f' }).fz).toEqual({ '2.1': 1, '2.7': 2 })
    const prothese = rechnen({ 36: 'e', 37: 'e', 46: 'e', 47: 'e', 38: 'f', 48: 'f', 41: 'f' })
    expect(prothese.fz).toEqual({ '2.1': 1, '2.7': 3 })
    expect([prothese.R['36'], prothese.R['46']]).toEqual([undefined, undefined])
  })

  it('gesetztes Implantat ohne Krone: der Befund ist der vor der Implantation (fehlender Zahn)', () => {
    // Festzuschuss-Richtlinie A Nr. 6: Bei Erstversorgung mit Implantaten besteht Anspruch auf den Festzuschuss »zur
    // Versorgung der Befundsituation, die vor dem Setzen der Implantate bestand«.
    // Vorher: »kein Versorgungsbedarf«, also kein Festzuschuss. DPF 3.2.3: S12, S13.
    const einzeln = rechnen({ 36: 'i' })
    expect(einzeln.fz).toEqual({ '2.1': 1 })
    expect([einzeln.R['35'], einzeln.R['36'], einzeln.R['37']]).toEqual(['K', 'B', 'K'])
    expect(rechnen({ 36: 'i', 37: 'i', 46: 'i', 47: 'i', 38: 'f', 48: 'f' }).fz).toEqual({ '3.1': 1 })
  })

  it('Klammern der Modellgussprothese: Zeile R nennt die Zähne, an denen die Prothese hält (DPF 3.2.3)', () => {
    // 15–17 und 26,27 fehlen, die Weisheitszähne stehen: Klammern an den Zähnen, die die Sättel begrenzen (DPF-Fall B20b).
    const befund = f('15', '16', '17', '26', '27')
    const e = rechnen(befund)
    expect(e.fz).toEqual({ '3.1': 1 })
    expect(ALLE_ZAEHNE.filter((z) => e.R[z] === 'H')).toEqual(['18', '14', '25', '28'])
    expect(ALLE_ZAEHNE.filter((z) => e.R[z] === 'H')).toEqual(dpfKlammern(befund))
  })

  it('unbestimmbare Lagen: keine Regelversorgung, sondern eine Meldung (DPF 3.2.3 meldet hier ebenfalls einen Fehler)', () => {
    const LAGEN: [string, Befund, RegExp][] = [
      ['Teleskop erneuern ohne Zahnersatz im Kiefer', { 15: 'tw' }, /herausnehmbaren Zahnersatz/],
      ['unzureichende Retention ohne Zahnersatz im Kiefer', { 44: 'ur' }, /herausnehmbaren Zahnersatz/],
      ['Brückenglied erneuern ohne erneuerungsbedürftigen Anker', { 45: 'k', 46: 'bw', 47: 'k' }, /Brücke|Anker/],
      ['Lücke neben dem Anker einer intakten Brücke', { 14: 'k', 15: 'b', 16: 'k', 13: 'f' }, /intakt/],
    ]
    for (const [was, befund, text] of LAGEN) {
      const e = rechnen(befund)
      expect(e.fz, was).toEqual({})
      expect(Object.keys(e.R), was).toEqual([])
      expect(e.fehler.length, was).toBeGreaterThan(0)
      expect(e.fehler.join(' '), was).toMatch(text)
      expect(e.hinweise.join(' '), was).toContain('nicht sicher bestimmen')
    }
  })
})

/** Klammerzähne desselben Befunds laut DPF-Sammlung (Zeile R = H) */
function dpfKlammern(befund: Befund): string[] {
  const d = (sammlung.faelle as unknown as { befund: Befund; dpf: { regel?: Record<string, string> } }[])
    .find((x) => JSON.stringify(Object.entries(x.befund).sort()) === JSON.stringify(Object.entries(befund).sort()))
  if (!d) throw new Error('Befund steht nicht in der DPF-Sammlung')
  return ALLE_ZAEHNE.filter((z) => d.dpf.regel?.[z] === 'H')
}
