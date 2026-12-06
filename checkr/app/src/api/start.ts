// Start auf dem Praxis-PC: Oberfläche ohne Anmeldung vom eigenen PC, Testmodell, solange kein Live-Modell
// (REPLYR_LLM_BASE_URL/REPLYR_LLM_MODEL) gesetzt ist. Einstellungen optional in daten/replyr.env.
import { envDateiLaden, starten } from './server.ts'

envDateiLaden()
process.env.REPLYR_LOKAL ??= '1'
process.env.REPLYR_MOCK ??= 'suche'
// Bedeutungssuche über das lokale Ollama nur auf Wunsch (dasselbe Ollama bedient lokale Clara-Modelle).
process.env.REPLYR_EMBED ??= '0'
starten()
