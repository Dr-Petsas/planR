// Kopiert die Abrechnungswissensbasis, die PlanRs KI-Zeile nutzt (MAS), nach checkr/wissen-planr/.
// Nur lesen an der Quelle; ReplyR ändert die Kopie nicht. Aufruf: npx tsx tools/planr-wissen-holen.ts
import { copyFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const QUELLE = process.env.PLANR_WISSEN_QUELLE || 'F:/MAS-2/backend/src/hkp/wissen/abrechnung.json'
const ZIEL = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../wissen-planr/abrechnung.json')
if (!existsSync(QUELLE)) throw new Error(`Quelle fehlt: ${QUELLE}`)
const stand = (JSON.parse(readFileSync(QUELLE, 'utf8')) as { stand?: string }).stand
mkdirSync(path.dirname(ZIEL), { recursive: true })
copyFileSync(QUELLE, ZIEL)
console.log(`PlanR-Wissen (Stand ${stand}) nach ${ZIEL} kopiert`)
