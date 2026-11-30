import { FEHLEND } from './zahnschema'

/**
 * Adhäsivbrücke in Zeile TP: Flügel A am Nachbarzahn, Brückenglied ABV (Metallgerüst) oder ABM (Keramikgerüst).
 *
 * Maßgeblich ist die Planungshilfe der KZBV (DPF 3.2.3), Entscheidung vom 30.11.2026: »im Zweifel die Lösung der
 * Planungshilfe für den exakt nachgestellten Fall«. Nachgestellt sind die erfundenen Lagen GA08, GA09, GA14–GA23, GA25,
 * GC01–GC43 in pruefsammlung/dpf-3.2.3-therapie.json. Danach nimmt die DPF eine Adhäsivbrücke an, wenn
 * - sie einen oder zwei nebeneinander fehlende Schneidezähne ersetzt (Befund f oder x) und die Lücke damit geschlossen ist,
 * - an beiden Nachbarzähnen ein Flügel sitzt, beim einzelnen Schneidezahn auch nur an einem (einflügelig),
 * - der Flügelzahn ohne Befund ist oder eine intakte Krone trägt (k), auch als Eckzahn,
 * - beim einflügeligen Ersatz der Nachbarzahn ohne Flügel ohne Befund ist (ZE-Richtlinie Nr. 22).
 * Mit Metallgerüst ist sie dann Regelversorgung (Zeile R: A, ABV; BEMA 93a oder 93b; Festzuschuss 2.7 nur für das Glied),
 * mit Keramikgerüst gleichartig (GOZ 5150 je Brücke). Das Alter des Versicherten ändert in der DPF nichts.
 *
 * Nicht angenommen – die DPF stellt still auf die übliche Brücke um oder gibt nichts zurück: Seitenzahn, fehlender Eckzahn,
 * drei Schneidezähne, unverblendetes Glied (AB), Flügelzahn mit ww oder kw, einflügelig über zwei Glieder, Erneuerung einer
 * alten Adhäsivbrücke (abw). In diesen Lagen und in jeder nicht nachgestellten setzt die Engine keine Regelversorgung.
 */
export interface AdhaesivBruecke {
  /** die ersetzten Zähne, in der Reihenfolge der Zahnreihe */
  glieder: string[]
  /** Zähne mit Flügel: einer oder zwei */
  fluegel: string[]
  /** Keramikgerüst (ABM) statt Metallgerüst (ABV) */
  keramik: boolean
}

export interface AdhaesivPlanung {
  bruecken: AdhaesivBruecke[]
  /** Gründe, aus denen die Planung so nicht angenommen wird (leer = angenommen) */
  fehler: string[]
}

const istSchneidezahn = (z: string) => z[1] === '1' || z[1] === '2'
const TEIL = /^(A|AB[VM]?)$/
const GLIED = /^AB[VM]?$/

/** Liest die Adhäsivbrücken eines Kiefers aus Zeile TP und prüft sie gegen das, was die DPF annimmt. */
export function adhaesivPlanung(sitz: readonly string[], befund: (z: string) => string, tp: (z: string) => string): AdhaesivPlanung {
  const B = (z: string) => befund(z).trim().toLowerCase()
  const T = (z: string) => tp(z).trim().toUpperCase()
  if (!sitz.some((z) => TEIL.test(T(z)))) return { bruecken: [], fehler: [] }
  const bruecken: AdhaesivBruecke[] = []
  const fehler: string[] = []
  const alsFluegel = new Set<string>()
  for (let i = 0; i < sitz.length; i++) {
    if (!GLIED.test(T(sitz[i])) || (i > 0 && GLIED.test(T(sitz[i - 1])))) continue
    let j = i
    while (j + 1 < sitz.length && GLIED.test(T(sitz[j + 1]))) j++
    const glieder = sitz.slice(i, j + 1)
    const nachbarn = [sitz[i - 1], sitz[j + 1]].filter((z): z is string => !!z)
    const fluegel = nachbarn.filter((z) => T(z) === 'A')
    for (const z of fluegel) alsFluegel.add(z)
    const gruende: string[] = []
    if (glieder.some((z) => T(z) === 'AB')) gruende.push('das Brückenglied ist ohne Verblendung eingetragen (AB), vorgesehen sind ABV mit Metallgerüst und ABM mit Keramikgerüst')
    else if (new Set(glieder.map(T)).size > 1) gruende.push('die Brückenglieder mischen Metall- und Keramikgerüst (ABV und ABM)')
    if (glieder.some((z) => B(z) === 'abw' || B(z) === 'ab')) gruende.push('dort sitzt schon eine Adhäsivbrücke – ihre Erneuerung plant die Planungshilfe als übliche Brücke')
    else {
      const steht = glieder.filter((z) => B(z) !== 'f' && B(z) !== 'x')
      if (steht.length) gruende.push(`Zahn ${steht.join(', ')} ist laut Befund keine Lücke (f oder x)`)
    }
    if (!glieder.every(istSchneidezahn)) gruende.push('sie ersetzt einen Eck- oder Seitenzahn, vorgesehen ist sie für Schneidezähne')
    else if (glieder.length > 2) gruende.push('sie ersetzt mehr als zwei nebeneinander fehlende Schneidezähne')
    if (nachbarn.length < 2) gruende.push('die Lücke liegt am Ende der Zahnreihe')
    if (!fluegel.length) gruende.push('an keinem Nachbarzahn ist ein Flügel (A) geplant')
    else if (glieder.length > 1 && fluegel.length < 2) gruende.push('zwei Brückenglieder brauchen an beiden Nachbarzähnen einen Flügel (A)')
    for (const z of fluegel) {
      if (FEHLEND.has(B(z))) gruende.push(`der Flügel ${z} sitzt auf einem fehlenden oder ersetzten Zahn (Befund ${B(z)})`)
      else if (B(z) !== '' && B(z) !== 'k') gruende.push(`der Flügelzahn ${z} hat den Befund ${B(z)}, ein Flügel braucht einen Zahn ohne Befund oder mit intakter Krone`)
    }
    for (const z of nachbarn.filter((x) => !fluegel.includes(x))) {
      if (FEHLEND.has(B(z))) gruende.push(`die Lücke reicht über die Brückenglieder hinaus (Zahn ${z}: ${B(z)})`)
      else if (B(z) !== '') gruende.push(`der Nachbarzahn ${z} ohne Flügel hat den Befund ${B(z)}, einflügelig geht es nur neben einem Zahn ohne Befund`)
    }
    if (gruende.length) fehler.push(`Adhäsivbrücke für Zahn ${glieder.join(', ')}: ${gruende.join('; ')}`)
    else bruecken.push({ glieder, fluegel, keramik: T(glieder[0]) === 'ABM' })
  }
  const lose = sitz.filter((z) => T(z) === 'A' && !alsFluegel.has(z))
  if (lose.length) fehler.push(`Flügel einer Adhäsivbrücke (A) an Zahn ${lose.join(', ')}: daneben ist kein Brückenglied (ABV oder ABM) geplant`)
  return { bruecken, fehler }
}

/** Satz, der an jede Ablehnung angehängt wird */
export const ADHAESIV_NICHT_ANGENOMMEN = 'Die Planungshilfe der KZBV (DPF 3.2.3) nimmt diese Planung nicht an. Angenommen wird die Adhäsivbrücke zum Ersatz von einem oder zwei nebeneinander fehlenden Schneidezähnen; für die übliche Brücke die Einträge A, ABV, ABM aus Zeile TP nehmen.'
