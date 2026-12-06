// Geschichtete Stichprobe aus den Prüfstand-Fällen: Schichten nach Kostenträger, Empfehlung und Art
// (einzeln, mehrfach, vage). Reihum aus jeder Schicht, in id-Reihenfolge, daher bei jedem Lauf gleich.
import type { BeispielFall } from '../einlesen/fall.ts'

export function schicht(f: BeispielFall): string {
  const teile = f.erwartung.teile?.length ?? 1
  const art = f.erwartung.empfehlung === 'rueckfrage' ? 'vage' : teile > 1 ? 'mehrfach' : 'einzeln'
  const saeule = f.saeule === 'gutachten' ? `G:${f.bereich ?? '?'}` : 'K'
  return `${saeule}|${f.kostentraeger ?? '?'}|${f.erwartung.empfehlung}|${art}`
}

export function stichprobe(faelle: BeispielFall[], n = 60): BeispielFall[] {
  if (n >= faelle.length) return [...faelle]
  const schichten = new Map<string, BeispielFall[]>()
  for (const f of [...faelle].sort((a, b) => a.id.localeCompare(b.id))) {
    const s = schicht(f)
    if (!schichten.has(s)) schichten.set(s, [])
    schichten.get(s)!.push(f)
  }
  const schluessel = [...schichten.keys()].sort()
  const aus: BeispielFall[] = []
  for (let runde = 0; aus.length < n; runde++) {
    let neu = false
    for (const s of schluessel) {
      const liste = schichten.get(s)!
      // gleichmäßig über die Schicht verteilt statt nur die ersten Fälle
      const schritt = Math.max(1, Math.floor(liste.length / Math.max(1, Math.ceil(n / schluessel.length))))
      const f = liste[runde * schritt]
      if (f && aus.length < n && !aus.includes(f)) {
        aus.push(f)
        neu = true
      }
    }
    if (!neu) break
  }
  // Auffüllen, falls kleine Schichten erschöpft sind
  for (let i = 0; aus.length < n; i++) {
    let neu = false
    for (const s of schluessel) {
      const f = schichten.get(s)!.find((x) => !aus.includes(x))
      if (f && aus.length < n) {
        aus.push(f)
        neu = true
      }
    }
    if (!neu) break
  }
  return aus.sort((a, b) => a.id.localeCompare(b.id))
}
