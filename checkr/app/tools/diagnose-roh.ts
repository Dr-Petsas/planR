// Einmaliger Diagnoselauf: Rohantwort von Qwen für ein Beispiel, nur wenn Clara frei ist.
import { writeFileSync } from 'node:fs'
import { beispieleLaden, eingabeAusBeispiel } from '../src/einlesen/fall.ts'
import { kontextBauen } from '../src/erkennen/kontext.ts'
import { nachrichtenBauen } from '../src/erkennen/prompt.ts'
import { ANTWORT_SCHEMA } from '../src/erkennen/schema.ts'
import { ChatModell } from '../src/modell/adapter.ts'
import { claraFrei } from '../src/pruefstand/claraFrei.ts'
import { envDateiLaden } from '../src/api/server.ts'
import { wissenLaden } from '../src/wissen/laden.ts'

envDateiLaden('F:/PlanR/checkr/app/daten/replyr.env')
const nr = Number(process.argv[2] ?? 4)
const fall = { ...eingabeAusBeispiel(beispieleLaden().faelle[nr]), ton: 4 }
let c = await claraFrei()
for (let i = 0; i < 20 && !c.frei; i++) c = await claraFrei()
if (!c.frei) { console.log('Clara nicht frei:', c.detail); process.exit(0) }
const w = wissenLaden()
const k = await kontextBauen(fall, w)
const m = new ChatModell()
const roh = await m.antworten({ nachrichten: nachrichtenBauen(fall, k), meta: { fall, kontext: k }, schema: ANTWORT_SCHEMA })
writeFileSync(process.argv[3], roh)
console.log('Ende:', JSON.stringify(roh.slice(-200)))
try { JSON.parse(roh); console.log('JSON ok, Länge', roh.length) } catch (e) { console.log('JSON kaputt:', (e as Error).message, 'Länge', roh.length) }
