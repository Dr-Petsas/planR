// Kontext aus dem PVS der Praxis für ReplyR – über PlanR, nur lesend.
// PlanR spricht über die PlanR-Bridge mit dem Praxisprogramm. ReplyR nutzt dafür die vorhandene interne PlanR-Schnittstelle
// (/api/intern/pvs/*, dieselbe, die Clara/MAS nutzt) mit Schlüssel und clientId aus der Umgebung:
//   REPLYR_PLANR_URL (z. B. http://127.0.0.1:5189), REPLYR_PLANR_KEY, REPLYR_PLANR_CLIENT.
// ReplyR ruft ausschließlich GET-Abfragen auf (Patientensuche, Pläne, abgerechnete Leistungen); es schreibt nichts ins PVS.

export interface PvsAntwort { status: number; daten: Record<string, unknown> }

export const pvsEingerichtet = () => Boolean(process.env.REPLYR_PLANR_URL?.trim() && process.env.REPLYR_PLANR_KEY?.trim() && process.env.REPLYR_PLANR_CLIENT?.trim())

const ERLAUBT = new Set(['patienten', 'patient', 'hkps', 'leistungen', 'kartei', 'dokumente', 'dokument'])

/** `praxis`: clientId aus der Pickadoc-Anmeldung; ohne sie die fest eingetragene Praxis (Betrieb auf dem Praxis-PC). */
export async function planrPvs(art: string, params: Record<string, string>, holen: typeof fetch = fetch, praxis = ''): Promise<PvsAntwort> {
  if (!ERLAUBT.has(art)) return { status: 400, daten: { ok: false, meldung: 'Unbekannte Abfrage.' } }
  if (!pvsEingerichtet()) return { status: 501, daten: { ok: false, meldung: 'Noch keine Verbindung zum PVS eingerichtet.' } }
  const basis = process.env.REPLYR_PLANR_URL!.trim().replace(/\/+$/, '')
  const q = new URLSearchParams({ clientId: praxis || process.env.REPLYR_PLANR_CLIENT!.trim(), ...params })
  try {
    const r = await holen(`${basis}/api/intern/pvs/${art}?${q}`, {
      headers: { 'x-planr-key': process.env.REPLYR_PLANR_KEY!.trim() },
      signal: AbortSignal.timeout(60_000),
    })
    const daten = (await r.json().catch(() => ({ ok: false, meldung: 'PlanR hat nicht lesbar geantwortet.' }))) as Record<string, unknown>
    return { status: r.status, daten }
  } catch {
    return { status: 503, daten: { ok: false, meldung: 'PlanR bzw. die PlanR-Bridge der Praxis ist gerade nicht erreichbar.' } }
  }
}

/** Leistungen auf einen Zeitraum (JJJJ-MM-TT, beide einschließlich) begrenzen und als Karteiauszug-Text setzen. */
export function karteiText(leistungen: { date: string; nr: string; text: string; zahn?: string; anzahl?: number }[], von: string, bis: string): string {
  const imZeitraum = leistungen.filter((l) => (!von || l.date >= von) && (!bis || l.date <= bis))
  const de = (d: string) => (/^\d{4}-\d{2}-\d{2}/.test(d) ? `${d.slice(8, 10)}.${d.slice(5, 7)}.${d.slice(0, 4)}` : d)
  return imZeitraum.map((l) => `${de(l.date)}  ${l.nr}${l.zahn ? ` Zahn ${l.zahn}` : ''}${l.anzahl && l.anzahl > 1 ? ` ${l.anzahl}x` : ''}  ${l.text}`).join('\n')
}

/** Pläne aus dem PVS als Anlage-Text. */
export function planText(h: { nummer: number; datum: string; planart: string; bezeichnung: string; status: string; betrag: number }): string {
  const euro = (n: number) => `${n.toFixed(2).replace('.', ',')} €`
  return [`Plan Nr. ${h.nummer}${h.planart ? ` (${h.planart})` : ''}`, h.datum && `vom ${h.datum}`, h.bezeichnung, h.status && `Status: ${h.status}`, h.betrag ? `Betrag: ${euro(h.betrag)}` : '']
    .filter(Boolean).join(', ')
}

/** Karteikarte (Notizen + Leistungen) im Zeitraum, nach Datum sortiert, als Text für Anlage und Kontext. */
export function karteiGesamtText(
  notizen: { date: string; time?: string; text: string }[],
  leistungen: { date: string; nr: string; text: string; zahn?: string; anzahl?: number }[],
  von: string,
  bis: string,
): string {
  const de = (d: string) => (/^\d{4}-\d{2}-\d{2}/.test(d) ? `${d.slice(8, 10)}.${d.slice(5, 7)}.${d.slice(0, 4)}` : d)
  const im = (d: string) => (!von || d >= von) && (!bis || d <= bis)
  const zeilen = [
    ...notizen.filter((n) => im(n.date)).map((n) => ({ d: n.date, t: `${de(n.date)}  Notiz: ${n.text}` })),
    ...leistungen.filter((l) => im(l.date)).map((l) => ({ d: l.date, t: `${de(l.date)}  ${l.nr}${l.zahn ? ` Zahn ${l.zahn}` : ''}${l.anzahl && l.anzahl > 1 ? ` ${l.anzahl}x` : ''}${l.text ? `  ${l.text}` : ''}` })),
  ]
  return zeilen.sort((a, b) => a.d.localeCompare(b.d)).map((z) => z.t).join('\n')
}