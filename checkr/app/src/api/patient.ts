// Patient und Fall aus Kartei/Dokumenten erkennen (Plus in der KI-Zeile).
// Das Modell liest und gibt feste Felder zurück; der Code behält nur Werte, die wörtlich in den Texten stehen.
// Ohne Sprachmodell: nichts erkannt (keine Regex-Erkennung von Namen, Regel keine-neuen-regex).
import { jsonAus } from '../erkennen/schema.ts'
import type { Modell } from '../modell/adapter.ts'
import { leerraumEinheitlich } from '../entwurf/pruefen.ts'

export interface PatientAngaben {
  name: string | null
  geburtsdatum: string | null
  fall: string | null
  aktenzeichen: string | null
  datum: string | null
}

const FELDER: (keyof PatientAngaben)[] = ['name', 'geburtsdatum', 'fall', 'aktenzeichen', 'datum']
const leer = (): PatientAngaben => ({ name: null, geburtsdatum: null, fall: null, aktenzeichen: null, datum: null })

export async function patientErkennen(
  schreiben: string,
  dokumente: { name: string; text: string }[],
  modell: Modell | null,
): Promise<{ patient: PatientAngaben; hinweis: string | null }> {
  if (!modell?.live) return { patient: leer(), hinweis: 'Ohne Sprachmodell wird der Patient nicht erkannt; Dokumente sind trotzdem angehängt.' }
  const texte = [schreiben, ...dokumente.map((d) => d.text)]
  const system = `Du liest das Schreiben eines Kostenträgers und Unterlagen einer Zahnarztpraxis (Kartei, Dokumente).
Finde heraus, um welchen Patienten und welchen Behandlungsfall es geht. Antworte NUR als JSON:
{"name":"Vor- und Nachname wie geschrieben oder null","geburtsdatum":"wie geschrieben oder null","fall":"kurze Bezeichnung des Falls mit Worten aus den Texten, z. B. Rechnung vom … oder Heil- und Kostenplan vom …, oder null","aktenzeichen":"Aktenzeichen, Vorgangs-, Beleg- oder Schadennummer des Kostenträgers wie geschrieben oder null","datum":"Datum des Schreibens wie geschrieben oder null"}
Übernimm Werte WÖRTLICH aus den Texten. Erfinde nichts. Platzhalter wie [Name] sind kein Name.`
  const nutzer = [`SCHREIBEN:\n${schreiben.slice(0, 8000)}`, ...dokumente.map((d) => `DOKUMENT ${d.name}:\n${d.text.slice(0, 8000)}`)].join('\n\n')
  const roh = await modell.antworten({ nachrichten: [{ role: 'system', content: system }, { role: 'user', content: nutzer }], meta: { fall: { schreiben }, kontext: { kostentraeger: null, land: null, einwaende: [], belege: [], gezeigt: new Set(), suche: 'wort' } } })
  const aus = leer()
  let verworfen = 0
  try {
    const d = jsonAus(roh) as Record<string, unknown>
    const alle = leerraumEinheitlich(texte.join('\n'))
    for (const f of FELDER) {
      const v = typeof d[f] === 'string' ? leerraumEinheitlich(d[f] as string).slice(0, 160) : ''
      if (!v || v.startsWith('[') || v.toLowerCase() === 'null') continue
      // "fall" darf eine kurze eigene Bezeichnung sein; alle anderen Werte müssen wörtlich in den Texten stehen
      if (f === 'fall' || alle.includes(v)) aus[f] = v
      else verworfen++
    }
  } catch {
    return { patient: leer(), hinweis: 'Die Antwort des Modells war nicht lesbar.' }
  }
  return { patient: aus, hinweis: verworfen ? `${verworfen} Angabe(n) verworfen, weil sie so nicht in den Unterlagen stehen.` : null }
}
