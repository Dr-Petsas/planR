/**
 * Amtliche Therapiezeile für die PVS-Übertragung.
 *
 * Dieselbe Zuordnung wie ZE/HKP/src/engine/tpAmtlich.ts. Sie liegt hier, weil der
 * Server auf dem Host nur /srv/planr/start hat und die Engine-Quellen dort nicht
 * liegen. Start/src/pvs.test.ts hält beide Fassungen gegeneinander.
 */
export type LaborWeg = 'vollanatomisch' | 'zirkon-teleskop' | 'zirkon-teleskop-verblendet'

const OBERKIEFER = ['18', '17', '16', '15', '14', '13', '12', '11', '21', '22', '23', '24', '25', '26', '27', '28']
const UNTERKIEFER = ['48', '47', '46', '45', '44', '43', '42', '41', '31', '32', '33', '34', '35', '36', '37', '38']
const IMPLANTAT_BEFUND = new Set(['i', 'ix', 'sk', 'skw', 'sb', 'sbw', 'se', 'sew', 'so', 'sow', 'st', 'stw'])

function reiheVon(zahn: string) {
  return zahn[0] === '1' || zahn[0] === '2' ? OBERKIEFER : UNTERKIEFER
}

function implantKuerzel(code: string) {
  const k = code.trim().toUpperCase()
  return k === 'ZAS' || k === 'STZ' || k === 'STZV' || k.startsWith('S')
}

function tpAmtlich(code: string, implantGlied: boolean): string {
  const k = code.trim().toUpperCase()
  if (k === 'ZA') return 'KM'
  if (k === 'ZAS') return 'SKM'
  if (k === 'ZAB') return implantGlied ? 'SBM' : 'BM'
  if (k === 'TZ' || k === 'TZV') return 'TM'
  if (k === 'STZ' || k === 'STZV') return 'STM'
  return code.trim()
}

function laborWeg(code: string): LaborWeg | undefined {
  const k = code.trim().toUpperCase()
  if (k === 'ZA' || k === 'ZAS' || k === 'ZAB') return 'vollanatomisch'
  if (k === 'TZV' || k === 'STZV') return 'zirkon-teleskop-verblendet'
  if (k === 'TZ' || k === 'STZ') return 'zirkon-teleskop'
  return undefined
}

export function planungAmtlich<T extends { B?: string; TP?: string; labor?: LaborWeg }>(zaehne: Record<string, T>): Record<string, T> {
  const tp = (z: string) => (zaehne[z]?.TP ?? '').trim().toUpperCase()
  const aus: Record<string, T> = {}
  for (const [z, zahn] of Object.entries(zaehne)) {
    const roh = tp(z)
    if (!roh) { aus[z] = zahn; continue }
    const reihe = reiheVon(z)
    const i = reihe.indexOf(z)
    const nachbar = [reihe[i - 1], reihe[i + 1]].some((n) => !!n && implantKuerzel(tp(n)))
    const befund = (zahn.B ?? '').trim().toLowerCase()
    const implantGlied = roh === 'ZAB' && (nachbar || IMPLANTAT_BEFUND.has(befund))
    const neu = tpAmtlich(zahn.TP ?? '', implantGlied)
    const weg = zahn.labor ?? laborWeg(roh)
    if (neu === (zahn.TP ?? '') && weg === zahn.labor) { aus[z] = zahn; continue }
    aus[z] = { ...zahn, TP: neu, ...(weg ? { labor: weg } : {}) }
  }
  return aus
}
