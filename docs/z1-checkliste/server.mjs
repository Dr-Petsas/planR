// Kleine Auslieferung der Z1-Checkliste (nur diese zwei Dateien), lokal auf 127.0.0.1:8160.
// Erreichbar über den eigenen Cloudflare-Tunnel „planr-z1“. Nicht für Suchmaschinen.
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const ordner = dirname(fileURLToPath(import.meta.url))
const DATEIEN = {
  '/': ['index.html', 'text/html; charset=utf-8'],
  '/index.html': ['index.html', 'text/html; charset=utf-8'],
  '/daten.json': ['daten.json', 'application/json; charset=utf-8'],
}
const PORT = Number(process.env.PORT) || 8160

createServer(async (req, res) => {
  const kopf = { 'X-Robots-Tag': 'noindex, nofollow, noarchive', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' }
  const pfad = (req.url ?? '/').split('?')[0]
  if (pfad === '/robots.txt') { res.writeHead(200, { ...kopf, 'Content-Type': 'text/plain' }); return res.end('User-agent: *\nDisallow: /\n') }
  const datei = DATEIEN[pfad]
  if (req.method !== 'GET' || !datei) { res.writeHead(404, kopf); return res.end('Nicht gefunden') }
  try {
    res.writeHead(200, { ...kopf, 'Content-Type': datei[1] })
    res.end(await readFile(join(ordner, datei[0])))
  } catch {
    res.writeHead(500, kopf); res.end('Fehler')
  }
}).listen(PORT, '127.0.0.1', () => console.log(`Z1-Checkliste auf http://127.0.0.1:${PORT}`))
