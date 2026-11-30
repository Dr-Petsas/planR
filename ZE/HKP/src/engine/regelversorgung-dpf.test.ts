/**
 * Prüfsammlung Regelversorgung gegen die amtliche Planungshilfe der KZBV.
 *
 * Jede Befundlage in pruefsammlung/dpf-3.2.3.json ist erfunden (keine Patientendaten) und wurde über die
 * Dateischnittstelle an die »Digitale Planungshilfe zum Festzuschusssystem« (DPF 3.2.3.0 vom 5.1.2026) gegeben.
 * Deren Ergebnis ist das Soll »laut DPF 3.2.3«: Festzuschuss-Befunde und Zeile R müssen übereinstimmen.
 * Wo die DPF eine Fehlermeldung zeigt, darf die Engine keine Regelversorgung setzen und muss es sichtbar sagen.
 *
 * Die Sammlung enthält die Befundlagen der Prüfung vom 29.11.2026, jede zusätzlich links/rechts gespiegelt
 * und mit vertauschtem Ober- und Unterkiefer, dazu gezielte Proben zu den Grenzen der Befundklassen.
 * Erwartungen hier nie von Hand anpassen: weicht die Engine ab, gilt die DPF.
 */
import { describe, expect, it } from 'vitest'
import type { KlinischeAngaben } from '../types'
import { supraAlsRegelversorgung } from './implantat'
import { regelversorgungErmitteln } from './regeln'
import { ALLE_ZAEHNE } from './zahnschema'
import sammlung from './pruefsammlung/dpf-3.2.3.json'

interface Fall {
  id: string
  titel: string
  befund: Record<string, string>
  kaestchen?: string[]
  /** Ausnahmefall Nr. 36 a ZE-Richtlinie: in der DPF über nb an den Nachbarzähnen, in PlanR am Implantatzahn angekreuzt */
  supraRegel?: string[]
  dpf: {
    fehlermeldung?: string
    regel?: Record<string, string>
    festzuschuss?: Record<string, number>
  }
}

const FAELLE = sammlung.faelle as unknown as Fall[]

const KAESTCHEN: Record<string, Partial<KlinischeAngaben>> = {
  'Oberkiefer atrophiert': { atrophieOK: true },
  'Unterkiefer atrophiert': { atrophieUK: true },
}

/**
 * Im Ausnahmefall Nr. 36 a schreibt die DPF in Zeile R die Kürzel S und SV des alten Vordrucks. Das Kompendium
 * (9-67, 9-69, Stand 01.07.2022) führt dafür SK und SKV; gemeint ist dieselbe Krone auf dem Implantat.
 */
const DPF_ALTKUERZEL: Record<string, string> = { S: 'SK', SV: 'SKV' }

/**
 * Offene Abweichung in Zeile R, bewusst sichtbar gehalten (der Festzuschuss stimmt und wird geprüft):
 * Ausnahmefall Nr. 36 b ZE-Richtlinie, atrophierter zahnloser Kiefer. Die DPF führt in Zeile R durchgehend SE (auch an den
 * Konnektoren und den fehlenden Weisheitszähnen) und die Konnektoren als gleichartige Leistung in Zeile TP; die Engine führt
 * die Konnektoren (SO) in Zeile R und weist mit einem Hinweis an, die Leistungen zu prüfen.
 */
const ZEILE_R_OFFEN = new Set(['X64'])

function rechnen(f: Fall) {
  const zaehne = Object.fromEntries(ALLE_ZAEHNE.map((z) => [z, { B: f.befund[z] ?? '', R: '', TP: '' }]))
  const klinisch: Partial<KlinischeAngaben> = Object.assign({}, ...(f.kaestchen ?? []).map((k) => KAESTCHEN[k] ?? {}))
  if (f.supraRegel) klinisch.supraRegel = f.supraRegel
  const e = regelversorgungErmitteln(zaehne, { klinisch })
  const fz: Record<string, number> = {}
  for (const b of e.befunde) fz[b.nr] = (fz[b.nr] ?? 0) + b.anzahl
  // Zeile R, wie sie auf dem HKP steht: Eine erneuerte Suprakonstruktion ist nur im Ausnahmefall Nr. 36 ZE-Richtlinie
  // Regelversorgung. Sonst führt die Engine das Kürzel in R nur als Rechengrundlage, auf dem HKP bleibt Zeile R leer
  // (BMV-Z Anlage 14d; berechnung.ts supraErneuerung) – so steht es auch in der DPF.
  const atrophie = (z: string) => (z[0] === '1' || z[0] === '2' ? klinisch.atrophieOK : klinisch.atrophieUK)
  const R = Object.fromEntries(Object.entries(e.R).filter(([z, r]) => {
    if (!r.startsWith('S')) return true
    const b = (f.befund[z] ?? '').toLowerCase()
    if (b === 'skw' || b === 'sbw') return supraAlsRegelversorgung(zaehne, klinisch, z)
    return !!atrophie(z)
  }))
  return { fz, R, hinweise: e.hinweise }
}

const geordnet = (o: Record<string, number>) => Object.fromEntries(Object.entries(o).sort(([a], [b]) => a.localeCompare(b, 'de', { numeric: true })))
const zeile = (R: Record<string, string>) => ALLE_ZAEHNE.filter((z) => R[z]).map((z) => `${z}:${R[z]}`).join(' ')

function abweichung(f: Fall): string[] {
  const e = rechnen(f)
  const a: string[] = []
  if (f.dpf.fehlermeldung) {
    if (Object.keys(e.fz).length || Object.keys(e.R).length) a.push(`DPF meldet ${f.dpf.fehlermeldung}, Engine setzt ${JSON.stringify(geordnet(e.fz))} R ${zeile(e.R)}`)
    if (!e.hinweise.length) a.push(`DPF meldet ${f.dpf.fehlermeldung}, Engine sagt nichts dazu`)
    return a
  }
  const soll = geordnet(f.dpf.festzuschuss ?? {})
  if (JSON.stringify(geordnet(e.fz)) !== JSON.stringify(soll)) a.push(`Festzuschuss DPF ${JSON.stringify(soll)} / Engine ${JSON.stringify(geordnet(e.fz))}`)
  const sollR = zeile(Object.fromEntries(Object.entries(f.dpf.regel ?? {}).map(([z, r]) => [z, DPF_ALTKUERZEL[r] ?? r])))
  if (ZEILE_R_OFFEN.has(f.id)) {
    if (zeile(e.R) === sollR) a.push('Zeile R stimmt jetzt mit der DPF überein – Fall aus ZEILE_R_OFFEN nehmen')
    if (!e.hinweise.some((h) => h.includes('Ausnahmefall Nr. 36'))) a.push('Hinweis auf den Ausnahmefall Nr. 36 fehlt')
  } else if (zeile(e.R) !== sollR) a.push(`Zeile R DPF ${sollR || '–'} / Engine ${zeile(e.R) || '–'}`)
  return a
}

describe('Regelversorgung laut DPF 3.2.3 (KZBV)', () => {
  it('die Sammlung ist vollständig geladen', () => {
    expect(FAELLE.length).toBeGreaterThanOrEqual(400)
    expect(sammlung.quelle).toContain('3.2.3')
  })

  it.each(FAELLE.map((f) => [f.id, f.titel, f] as const))('%s %s', (_id, _titel, f) => {
    expect(abweichung(f)).toEqual([])
  })
})
