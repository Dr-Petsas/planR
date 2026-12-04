import { describe, expect, it } from 'vitest'
import type { Einstellungen, Plan, Region, RegionOptionen, Zahn } from '../types'
import { STANDARD_EINSTELLUNGEN, STANDARD_GLOBAL, STANDARD_REGLER, neuerPlan } from '../store'
import { kalkulieren } from './berechnung'
import { regelwerkAnwenden } from './regelwerk'
import { analogWaehlen } from './analog'
import { goaeRahmen } from './listen'
import { analogFinden } from '../data/analog-katalog'
import { OP_ZUSCHLAEGE, opZuschlagStufe } from '../data/goz-sonderregeln'

const E: Einstellungen = { ...STANDARD_EINSTELLUNGEN }

function plan(opt: {
  zaehne?: Record<string, Zahn>
  implantate?: Plan['implantate']
  regionen?: Partial<Record<Region, RegionOptionen>>
  global?: Partial<Plan['global']>
  regler?: Partial<Plan['regler']>
}): Plan {
  const p = neuerPlan(1)
  return {
    ...p,
    zaehne: opt.zaehne ?? {},
    implantate: opt.implantate ?? {},
    regionen: opt.regionen ?? {},
    global: { ...STANDARD_GLOBAL, ...(opt.global ?? {}) },
    regler: { ...STANDARD_REGLER, ...(opt.regler ?? {}) },
  }
}

const gozNrs = (p: Plan, e = E) => kalkulieren(p, e).honorarGoz.map((z) => z.nr)
const goaeNrs = (p: Plan, e = E) => kalkulieren(p, e).honorarGoae.map((z) => z.nr)

describe('Implantat-Grundfall', () => {
  it('Einzelimplantat 36 mit DVT, Navigationsschablone und Freilegung', () => {
    const p = plan({
      zaehne: { '36': { B: 'f', TP: 'I' } },
      implantate: { '36': { system: 'durchschnitt', durchmesser: 4.1, laenge: 10, zeitpunkt: 'verzoegert', deckung: 'gedeckt', abutment: 'standard' } },
      global: { bildgebung: 'dvt' },
      regler: { schabloneStufe: 3 },
    })
    expect(gozNrs(p)).toEqual(expect.arrayContaining(['0010', '9000', '9010', '9040', '9005']))
    expect(goaeNrs(p)).toEqual(expect.arrayContaining(['3', '6', '34', '5370', '5377']))
  })
})

describe('Bohrschablone: GOZ je Kiefer, Labor als BEB', () => {
  const zwei = { '16': { B: 'f', TP: 'I' }, '26': { B: 'f', TP: 'I' }, '36': { B: 'f', TP: 'I' } }

  it('Orientierungsschablone: 9003 je Kiefer, Modell, Basis und Bohrhülse je Implantat', () => {
    const k = kalkulieren(plan({ zaehne: zwei, regler: { schabloneStufe: 1 } }), E)
    expect(k.honorarGoz.filter((z) => z.nr === '9003').map((z) => z.zahn).sort()).toEqual(['OK', 'UK'])
    const labor = k.labor.map((z) => `${z.nr} ${z.zahn} x${z.anzahl}`)
    expect(labor).toEqual(expect.arrayContaining(['0001 OK x1', '1223 OK x1', '1311 OK x2', '0001 UK x1', '1223 UK x1', '1311 UK x1']))
    expect(labor.some((z) => z.startsWith('0833'))).toBe(false)
    expect(k.labor.every((z) => z.einzel > 0)).toBe(true)
    expect(k.material.some((z) => z.nr === 'schablone')).toBe(false)
  })

  it('Messschablone: Röntgenkugel und Bohrhülse, Set-up je Implantat', () => {
    const k = kalkulieren(plan({ zaehne: zwei, regler: { schabloneStufe: 2 } }), E)
    const labor = k.labor.map((z) => `${z.nr} ${z.zahn} x${z.anzahl}`)
    expect(labor).toEqual(expect.arrayContaining(['1311 OK x4', '0833 OK x2', '0833 UK x1']))
  })

  it('Navigation: 9005, gedrucktes Modell, CAD-Auftragsdaten; Praxispreis aus dem Eigenlabor', () => {
    const eigenlabor = [{ nr: '01223', text: 'Basis für Bohrschablone bei Implantat', preis: 44.5, quelle: 'pvs' as const }]
    const k = kalkulieren(plan({ zaehne: { '36': { B: 'f', TP: 'I' } }, regler: { schabloneStufe: 3 } }), { ...E, eigenlabor })
    expect(k.honorarGoz.filter((z) => z.nr === '9005')).toHaveLength(1)
    expect(k.labor.map((z) => z.nr)).toEqual(expect.arrayContaining(['0009', '0901', '0833', '1223', '1311']))
    expect(k.labor.find((z) => z.nr === '1223')).toMatchObject({ eigen: '01223', einzel: 44.5 })
  })
})

describe('Befund (01) und Planung', () => {
  const hinweise = (zaehne: Record<string, Zahn>) => kalkulieren(plan({ zaehne }), E).hinweise

  it('Implantat an einem vorhandenen bzw. nicht erhaltungswürdigen Zahn', () => {
    expect(hinweise({ '36': { B: '', TP: 'I' }, '37': { B: 'k', TP: '' } }).some((h) => h.startsWith('Zahn 36: Implantat geplant'))).toBe(true)
    expect(hinweise({ '36': { B: 'x', TP: 'I' } }).some((h) => h.includes('Sofortimplantat (IS) oder vorher Entfernung'))).toBe(true)
    expect(hinweise({ '36': { B: 'x', TP: 'IS' } }).some((h) => h.startsWith('Zahn 36'))).toBe(false)
  })

  it('Lücke, vorhandenes Implantat und Entfernung ohne Zahn', () => {
    expect(hinweise({ '36': { B: 'f', TP: 'I' } }).some((h) => h.startsWith('Zahn 36'))).toBe(false)
    expect(hinweise({ '36': { B: 'f', TP: 'IS' } }).some((h) => h.includes('Spätimplantat'))).toBe(true)
    expect(hinweise({ '36': { B: 'i', TP: 'I' } }).some((h) => h.includes('schon ein Implantat'))).toBe(true)
    expect(hinweise({ '36': { B: 'ix', TP: 'I' } }).some((h) => h.includes('Explantation'))).toBe(true)
    expect(hinweise({ '36': { B: 'e', TP: 'EX' } }).some((h) => h.includes('Entfernung geplant'))).toBe(true)
  })

  it('ohne Befund kein Abgleich', () => {
    expect(hinweise({ '36': { B: '', TP: 'I' } }).some((h) => h.startsWith('Zahn 36'))).toBe(false)
  })
})

describe('Sinuslift und Augmentation', () => {
  it('externer Sinuslift + 9100 nur zu einem Drittel', () => {
    const p = plan({
      zaehne: { '26': { B: 'f', TP: 'I' } },
      regionen: { 'OK-L': { sinusExtern: true, augmentation: true, material: 'xenogen' } },
    })
    const k = kalkulieren(p, E)
    expect(k.honorarGoz.map((z) => z.nr)).toEqual(expect.arrayContaining(['9120', '9100']))
    const p9100 = k.honorarGoz.find((z) => z.nr === '9100')!
    expect(p9100.gebuehrenanteil).toBeCloseTo(1 / 3, 5)
  })

  it('externer Sinuslift bringt anteiligen Kammaufbau, Membran als Material und die spätere Spülung', () => {
    const p = plan({
      zaehne: { '16': { B: 'f', TP: 'I' }, '14': { B: 'f', TP: 'I' } },
      regionen: { 'OK-R': { sinusExtern: true } },
    })
    const k = kalkulieren(p, E)
    expect(k.honorarGoz.map((z) => z.nr)).toEqual(expect.arrayContaining(['9120', '9100', '0530']))
    expect(k.honorarGoz.find((z) => z.nr === '9100')!.gebuehrenanteil).toBeCloseTo(1 / 3, 5)
    expect(k.honorarGoz.map((z) => z.nr)).not.toContain('4138')
    expect(k.honorarGoz.map((z) => z.nr)).not.toContain('3090')
    expect(k.honorarGoz.map((z) => z.nr)).not.toContain('3100')
    expect(k.honorarGoae.map((z) => z.nr)).toContain('1479')
    expect(k.material.map((z) => z.text).join(' ')).toMatch(/[Xx]enogen|Bio|Membran|Kollagen/)
  })

  it('ohne Kammaufbau bleibt die plastische Deckung, der Verschluss der Höhle nicht als 3090', () => {
    const p = plan({
      zaehne: { '26': { B: 'f', TP: 'I' } },
      regionen: { 'OK-L': { sinusExtern: true, augmentation: false } },
    })
    const nrs = gozNrs(p)
    expect(nrs).toContain('9120')
    expect(nrs).toContain('3100')
    expect(nrs).not.toContain('9100')
    expect(nrs).not.toContain('3090')
  })

  it('3090 fällt neben dem externen Lift weg', () => {
    const r = regelwerkAnwenden([
      { id: 'a', ebene: 'GOZ', nr: '9120', zahn: 'OK-R', anzahl: 1, sitzung: 3, auto: true },
      { id: 'b', ebene: 'GOZ', nr: '3090', zahn: 'OK-R', anzahl: 1, sitzung: 3, auto: true },
    ])
    expect(r.positionen.map((z) => z.nr)).toEqual(['9120'])
    expect(r.hinweise.join(' ')).toMatch(/3090/)
  })

  it('externer Sinuslift ohne Implantat bleibt die eigene Leistung', () => {
    const p = plan({
      zaehne: {},
      regionen: { 'OK-R': { sinusExtern: true, augmentation: false, material: 'xenogen' } },
    })
    const nrs = gozNrs(p)
    expect(nrs).toContain('9120')
    expect(nrs).not.toContain('9010')
    expect(nrs).not.toContain('9000')
    expect(nrs).not.toContain('9110')
  })

  it('interner Sinuslift ohne Implantat wird nicht berechnet', () => {
    const p = plan({ zaehne: {}, regionen: { 'OK-R': { sinusIntern: true, augmentation: false } } })
    expect(gozNrs(p)).not.toContain('9110')
    expect(kalkulieren(p, E).hinweise.join(' ')).toMatch(/nur zusammen mit einem Implantat/)
  })

  it('interner Sinuslift je Kavität', () => {
    const p = plan({
      zaehne: { '24': { B: 'f', TP: 'I' }, '26': { B: 'f', TP: 'I' } },
      regionen: { 'OK-L': { sinusIntern: true, augmentation: false } },
    })
    const zeile = kalkulieren(p, E).honorarGoz.find((z) => z.nr === '9110')!
    expect(zeile.anzahl).toBe(2)
    expect(goaeNrs(p)).toContain('1479')
  })

  it('zwei interne Sinuslifte + 9100 nur zur Hälfte', () => {
    const p = plan({
      zaehne: { '16': { B: 'f', TP: 'I' }, '26': { B: 'f', TP: 'I' } },
      regionen: { 'OK-R': { sinusIntern: true, augmentation: true }, 'OK-L': { sinusIntern: true } },
    })
    const k = kalkulieren(p, E)
    expect(k.honorarGoz.filter((z) => z.nr === '9110')).toHaveLength(2)
    expect(k.honorarGoz.find((z) => z.nr === '9100')!.gebuehrenanteil).toBeCloseTo(0.5, 5)
  })

  it('im Unterkiefer gibt es keinen Sinuslift: alte Haken laufen nicht in die Kosten', () => {
    const p = plan({
      zaehne: { '46': { B: 'f', TP: 'I' }, '36': { B: 'f', TP: 'I' } },
      regionen: { 'UK-R': { sinusExtern: true }, 'UK-L': { sinusIntern: true, augmentation: false } },
    })
    const k = kalkulieren(p, E)
    const nrs = k.honorarGoz.map((z) => z.nr)
    expect(nrs).not.toContain('9110')
    expect(nrs).not.toContain('9120')
    expect(nrs).not.toContain('9100')
    expect(nrs).not.toContain('3100')
    expect(goaeNrs(p)).not.toContain('1479')
    expect(k.hinweise.join(' ')).toMatch(/Unterkiefer rechts: Sinuslift.*nicht angesetzt/)
    expect(k.hinweise.join(' ')).toMatch(/Unterkiefer links: Sinuslift.*nicht angesetzt/)
  })
})

describe('Knochenblock', () => {
  it('autologer Block: 9140 doppelt, 9150, zweizeitig mit 9170', () => {
    const p = plan({
      zaehne: { '46': { B: 'f', TP: 'I' } },
      regionen: { 'UK-R': { augmentation: true, blockEntnahme: true, fixierung: true, material: 'autolog' } },
    })
    const k = kalkulieren(p, E)
    const p9140 = k.honorarGoz.find((z) => z.nr === '9140')!
    expect(p9140.anzahl).toBe(2)
    expect(k.honorarGoz.map((z) => z.nr)).toEqual(expect.arrayContaining(['9150', '9170', '9100']))
  })

  it('allogener Block: keine 9140, dafür Hinweis', () => {
    const p = plan({
      zaehne: { '46': { B: 'f', TP: 'I' } },
      regionen: { 'UK-R': { augmentation: true, blockEntnahme: true, material: 'allogen' } },
    })
    const k = kalkulieren(p, E)
    expect(k.honorarGoz.map((z) => z.nr)).not.toContain('9140')
    expect(k.hinweise.some((h) => /9140/.test(h))).toBe(true)
  })
})

describe('Bone Splitting', () => {
  it('9130 ohne 9100/9150/4138', () => {
    const p = plan({
      zaehne: { '45': { B: 'f', TP: 'I' } },
      regionen: { 'UK-R': { boneSplitting: true, membran: 'resorbierbar' } },
    })
    const nrs = gozNrs(p)
    expect(nrs).toContain('9130')
    expect(nrs).not.toContain('9100')
    expect(nrs).not.toContain('9150')
    expect(nrs).not.toContain('4138')
  })
})

describe('Sofortimplantat / Socket', () => {
  it('Socket Shield: Implantat ohne Extraktionsziffer', () => {
    const p = plan({ zaehne: { '11': { B: 'x', TP: 'ISS' } }, regler: { analogStufe: 5 } })
    const nrs = gozNrs(p)
    expect(nrs).toContain('9010')
    expect(nrs).not.toContain('3000')
  })

  it('Socket Preservation autolog mit Kollektor (9090)', () => {
    const p = plan({ zaehne: { '11': { B: 'x', TP: 'XS' } }, regionen: { 'OK-F': { material: 'autolog', kollektor: true } } })
    expect(gozNrs(p)).toContain('9090')
  })

  it('Socket Preservation mit KEM: Analog GOÄ 2442 (Material einkalkuliert)', () => {
    const p = plan({ zaehne: { '11': { B: 'x', TP: 'XS' } }, regionen: { 'OK-F': { material: 'xenogen' } }, regler: { analogStufe: 5 } })
    const k = kalkulieren(p, E)
    expect(k.honorarGoae.some((z) => z.analog && z.nr === '2442')).toBe(true)
  })
})

describe('Eigenblut', () => {
  it('PRF: GOÄ 250 einmal pro Sitzung, Röhrchen als Material', () => {
    const p = plan({
      zaehne: { '36': { B: 'f', TP: 'I' } },
      implantate: { '36': { system: 'durchschnitt', durchmesser: 4.1, laenge: 10, zeitpunkt: 'verzoegert', deckung: 'gedeckt', abutment: 'standard' } },
      regionen: { 'UK-L': { augmentation: true, eigenblut: true } },
      global: { blut: 'prf' },
      regler: { analogStufe: 4 },
    })
    const k = kalkulieren(p, E)
    // OP-Sitzungen: Implantation (mit 9100) + Freilegung
    expect(k.honorarGoae.filter((z) => z.nr === '250')).toHaveLength(2)
    expect(k.material.some((z) => z.nr.startsWith('roehrchen'))).toBe(true)
  })
})

describe('OP-Zuschlag', () => {
  it('nur der höchste je Sitzung', () => {
    const p = plan({
      zaehne: { '36': { B: 'f', TP: 'I' } },
      regionen: { 'UK-L': { augmentation: true } },
    })
    const k = kalkulieren(p, E)
    const zuschlaege = k.honorarGoz.filter((z) => ['0500', '0510', '0520', '0530'].includes(z.nr) && z.sitzung === 3)
    expect(zuschlaege).toHaveLength(1)
    expect(zuschlaege[0].nr).toBe('0530') // höchste Leistung 9100
  })

  it('nur zu den in Abschnitt L genannten Leistungen: Implantat 9010 → 0530, Freilegung 9040 ohne Zuschlag', () => {
    const k = kalkulieren(plan({ zaehne: { '36': { B: 'f', TP: 'I' } } }), E)
    const zuschlag = (nr: string) => {
      const s = k.honorarGoz.find((z) => z.nr === nr)?.sitzung
      return k.honorarGoz.filter((z) => OP_ZUSCHLAEGE.includes(z.nr as never) && z.sitzung === s).map((z) => z.nr)
    }
    expect(zuschlag('9010')).toEqual(['0530'])
    expect(zuschlag('9040')).toEqual([])
  })

  it('Zuordnung nach der amtlichen Liste: 9040 und 4120 nie, 4090 und 4130 lösen 0500 aus', () => {
    expect(opZuschlagStufe('3000')).toBeNull()
    expect(opZuschlagStufe('9040')).toBeNull()
    expect(opZuschlagStufe('4120')).toBeNull()
    expect(opZuschlagStufe('3200')).toBe('0510')
    expect(opZuschlagStufe('9170')).toBe('0510')
    expect(opZuschlagStufe('9120')).toBe('0530')
    expect(opZuschlagStufe('4090')).toBe('0500')
    expect(opZuschlagStufe('3020')).toBe('0500')
    expect(opZuschlagStufe('9140')).toBe('0510')
    expect(opZuschlagStufe('4133')).toBe('0520')
  })
})

describe('Mikroskop und Laser (0110/0120)', () => {
  it('ohne zuschlagsfähige Leistung kein 0120', () => {
    const p = plan({ zaehne: { '36': { B: 'f', TP: 'I' } }, regler: { begleitStufe: 4 } })
    expect(gozNrs(p)).not.toContain('0120')
  })

  it('bei 4133 (Bindegewebe) wird 0120 angesetzt', () => {
    const p = plan({
      zaehne: { '36': { B: 'f', TP: 'I' } },
      regionen: { 'UK-L': { weichgewebe: 'btt' } },
      regler: { begleitStufe: 4 },
    })
    expect(gozNrs(p)).toContain('0120')
  })
})

describe('Analogbewertung', () => {
  it('Stufe 0 < Stufe 1, Stufe 2 deckt die Praxiskalkulation', () => {
    const l = analogFinden('rfa-isq')!
    const basis = { gozFaktor: 2.3, goaeFaktor: 2.3, stundensatz: 450, materialBetrag: 0, materialEinkalkulieren: true }
    const s0 = analogWaehlen(l, { ...basis, bewertung: 0 })
    const s1 = analogWaehlen(l, { ...basis, bewertung: 1 })
    const s2 = analogWaehlen(l, { ...basis, bewertung: 2 })
    expect(s0.euro).toBeLessThan(s1.euro)
    const ziel = l.minuten / 60 * 450
    expect(s2.euro).toBeGreaterThanOrEqual(ziel - 0.01)
  })
})

describe('Zuschläge nur einfacher Satz', () => {
  it('OP-Zuschlag bleibt bei 1,0, auch wenn der Plan mit 3,5 rechnet', () => {
    const p = plan({ zaehne: { '36': { B: 'f', TP: 'I' } }, regler: { gozFaktor: 3.5 } })
    const k = kalkulieren(p, { ...E, gozFaktor: 3.5 })
    const zuschlag = k.honorarGoz.find((z) => z.nr === '0530')!
    expect(zuschlag.faktor).toBe(1)
    const leistung = k.honorarGoz.find((z) => z.nr === '9010')!
    expect(leistung.faktor).toBeCloseTo(3.5, 5)
  })
})

describe('GOÄ-Faktorgrenzen', () => {
  it('Röntgen höchstens 2,5, Zuschlag 5377 fest 1,0', () => {
    expect(goaeRahmen('5000').max).toBe(2.5)
    expect(goaeRahmen('5377').max).toBe(1)
    const p = plan({ zaehne: { '36': { B: 'f', TP: 'I' } }, global: { bildgebung: 'dvt' } })
    const k = kalkulieren(p, { ...E, goaeFaktor: 3.5 })
    const dvt3d = k.honorarGoae.find((z) => z.nr === '5377')!
    expect(dvt3d.faktor).toBe(1)
    const kontrolle = k.honorarGoae.find((z) => z.nr === '5000')!
    expect(kontrolle.faktor).toBeLessThanOrEqual(2.5)
  })
})

describe('Vereinbarung über 3,5', () => {
  const basis = plan({
    zaehne: { '36': { B: 'f', TP: 'I' } },
    implantate: { '36': { system: 'durchschnitt', durchmesser: 4.1, laenge: 10, zeitpunkt: 'verzoegert', deckung: 'gedeckt', abutment: 'standard' } },
  })
  it('ohne Erlaubnis wird auf 3,5 begrenzt', () => {
    const p = { ...basis, anpassungen: { 'auto:9010:36:3': { faktor: 4.5 } } }
    const z = kalkulieren(p, { ...E, erlaubeUeber35: false }).honorarGoz.find((x) => x.nr === '9010')!
    expect(z.faktor).toBeLessThanOrEqual(3.5)
  })
  it('mit Erlaubnis bleibt 4,5 erhalten und erzeugt § 2-Hinweis', () => {
    const p = { ...basis, anpassungen: { 'auto:9010:36:3': { faktor: 4.5 } } }
    const k = kalkulieren(p, { ...E, erlaubeUeber35: true })
    const z = k.honorarGoz.find((x) => x.nr === '9010')!
    expect(z.faktor).toBeCloseTo(4.5, 5)
    expect(k.hinweise.some((h) => /§ 2/.test(h))).toBe(true)
  })
})

describe('Abwählen', () => {
  it('abgewählte Position bleibt entfernt', () => {
    const p = plan({ zaehne: { '36': { B: 'f', TP: 'I' } } })
    expect(gozNrs(p)).toContain('9010')
    const p2 = { ...p, regler: { ...p.regler, aus: ['GOZ|9010|36'] } }
    expect(gozNrs(p2)).not.toContain('9010')
  })
})

describe('9150 ohne 9100', () => {
  it('wird entfernt und als Hinweis gemeldet', () => {
    const p = plan({
      zaehne: { '45': { B: 'f', TP: 'I' } },
      regionen: { 'UK-R': { fixierung: true } },
    })
    const k = kalkulieren(p, E)
    expect(k.honorarGoz.map((z) => z.nr)).not.toContain('9150')
    expect(k.hinweise.some((h) => /9150/.test(h))).toBe(true)
  })
})
