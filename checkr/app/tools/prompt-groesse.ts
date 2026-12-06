// Diagnose: Größe des Prompts für einen Beispielfall (Zeichen je Nachricht)
import { beispieleLaden, eingabeAusBeispiel } from '../src/einlesen/fall.ts'
import { kontextBauen } from '../src/erkennen/kontext.ts'
import { nachrichtenBauen } from '../src/erkennen/prompt.ts'
import { wissenLaden } from '../src/wissen/laden.ts'

const nr = Number(process.argv[2] ?? 0)
const f = { ...eingabeAusBeispiel(beispieleLaden().faelle[nr]), ton: 4 }
const k = await kontextBauen(f, wissenLaden())
const n = nachrichtenBauen(f, k)
console.log('Zeichen', n.map((x) => x.content.length), 'Belege', k.belege.length, 'Einwände', k.einwaende.length)
