// Erzeugt aus den nachgestellten Prüffällen eine Handvoll Briefe als PDF (mit Textebene), zum Ausprobieren des Uploads.
// Ausgabe: checkr/beispiele/pdf/*.pdf und index.json. Deterministisch: immer dieselben Fälle.
// Aufruf: npx tsx tools/beispiel-pdfs.ts
import { mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { jsPDF } from 'jspdf'
import { beispieleLaden, type BeispielFall } from '../src/einlesen/fall.ts'

const HIER = path.dirname(fileURLToPath(import.meta.url))
const ZIEL = path.resolve(HIER, '../../beispiele/pdf')

type Auswahl = { datei: string; titel: string; passt: (f: BeispielFall & Record<string, unknown>) => boolean }
// Für die Vorführung: Fälle, in denen die Praxis kontern kann (Kürzung bzw. Gutachten fachlich angreifbar)
const KONTER = new Set(['widersprechen', 'einspruch_obergutachten', 'einsicht_202_vvg'])
const konter = (f: BeispielFall) => KONTER.has(f.erwartung.empfehlung)
const hatEinwand = (f: BeispielFall) => konter(f) && (f.erwartung.einwand_ids?.length ?? 0) + (f.erwartung.gutachten_einwand_ids?.length ?? 0) > 0
const AUSWAHL: Auswahl[] = [
  { datei: '01-pkv-kuerzung', titel: 'PKV: Kürzung einer Zahnarztrechnung', passt: (f) => f.kostentraeger === 'PKV' && !f.bereich && hatEinwand(f) && (f.rechnung?.kuerzung ?? 0) > 50 },
  { datei: '02-pkv-faktor', titel: 'PKV: Faktor über 2,3 nicht erstattet', passt: (f) => f.kostentraeger === 'PKV' && !f.bereich && hatEinwand(f) && /Faktor|Schwellenwert/i.test(f.schreiben) },
  { datei: '03-beihilfe-nrw', titel: 'Beihilfe NRW: Bescheid mit Kürzung', passt: (f) => f.kostentraeger === 'Beihilfe' && f.land === 'NRW' && !f.bereich && hatEinwand(f) },
  { datei: '04-beihilfe-bund', titel: 'Beihilfe Bund: Bescheid mit Kürzung', passt: (f) => f.kostentraeger === 'Beihilfe' && f.land === 'Bund' && !f.bereich && hatEinwand(f) },
  { datei: '05-beihilfe-bayern', titel: 'Beihilfe Bayern: Bescheid mit Kürzung', passt: (f) => f.kostentraeger === 'Beihilfe' && f.land === 'Bayern' && !f.bereich && hatEinwand(f) },
  { datei: '06-zusatzversicherung', titel: 'Zahnzusatzversicherung: Ablehnung', passt: (f) => f.kostentraeger === 'Zusatz' && !f.bereich && hatEinwand(f) },
  { datei: '07-gutachten-ze', titel: 'Gutachten Kasse: Zahnersatz nicht befürwortet', passt: (f) => f.bereich === 'planungsgutachten_kasse' && f.teilbereich === 'ZE' && hatEinwand(f) },
  { datei: '08-gutachten-par', titel: 'Gutachten Kasse: PAR-Behandlung abgelehnt', passt: (f) => f.bereich === 'planungsgutachten_kasse' && f.teilbereich === 'PAR' && hatEinwand(f) },
  { datei: '09-maengelgutachten', titel: 'Mängelgutachten Zahnersatz', passt: (f) => f.bereich === 'maengelgutachten' && f.teilbereich === 'ZE' && hatEinwand(f) },
  { datei: '10-beratungszahnarzt-pkv', titel: 'PKV: Stellungnahme Beratungszahnarzt', passt: (f) => f.bereich === 'beratungszahnarzt_pkv' && f.kostentraeger === 'PKV' && hatEinwand(f) },
]

function pdfBauen(f: BeispielFall & Record<string, unknown>): ArrayBuffer {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  const rand = 22
  const breite = 210 - 2 * rand
  const kopf = () => {
    doc.setFont('helvetica', 'bold').setFontSize(8).setTextColor(200, 60, 110)
    doc.text('NACHGESTELLTES BEISPIEL – keine echten Personen oder Daten', 210 - rand, 12, { align: 'right' })
    doc.setTextColor(20, 30, 50)
  }
  const zeilen = String(f.schreiben).replace(/\r/g, '').split('\n')
  kopf()
  // Briefkopf: erste Zeile (Absender) hervorgehoben
  doc.setFont('helvetica', 'bold').setFontSize(13)
  doc.text(zeilen[0] ?? '', rand, 26)
  doc.setDrawColor(27, 42, 74).setLineWidth(0.4).line(rand, 29, 210 - rand, 29)
  let y = 40
  doc.setFont('helvetica', 'normal').setFontSize(10.5)
  for (const z of zeilen.slice(1)) {
    const teile = z.trim() ? doc.splitTextToSize(z, breite) as string[] : ['']
    for (const t of teile) {
      if (y > 275) {
        doc.addPage()
        kopf()
        doc.setFont('helvetica', 'normal').setFontSize(10.5)
        y = 24
      }
      doc.text(t, rand, y)
      y += z.trim() ? 5.2 : 3.4
    }
  }
  const n = doc.getNumberOfPages()
  for (let i = 1; i <= n; i++) {
    doc.setPage(i)
    doc.setFont('helvetica', 'normal').setFontSize(8).setTextColor(120, 128, 145)
    doc.text(`Nachgestellter Prüffall ${f.id} · ReplyR · Seite ${i} von ${n}`, 105, 290, { align: 'center' })
  }
  return doc.output('arraybuffer')
}

const { faelle } = beispieleLaden()
mkdirSync(ZIEL, { recursive: true })
for (const d of readdirSync(ZIEL)) if (d.endsWith('.pdf') || d === 'index.json') rmSync(path.join(ZIEL, d))
const index: { datei: string; titel: string; id: string; nr: number }[] = []
const benutzt = new Set<string>()
for (const a of AUSWAHL) {
  // Möglichst viele Kürzungen je Schreiben: Fall mit den meisten Teilen (dann meisten Positionen) wählen
  const umfang = (f: BeispielFall) => (f.erwartung.teile?.length ?? 1) * 100 + (f.rechnung?.positionen?.length ?? 0)
  let nr = -1
  faelle.forEach((f, j) => { if (!benutzt.has(f.id) && a.passt(f as BeispielFall & Record<string, unknown>) && (nr < 0 || umfang(f) > umfang(faelle[nr]))) nr = j })
  if (nr < 0) {
    console.warn(`kein Fall für ${a.datei}`)
    continue
  }
  const f = faelle[nr] as BeispielFall & Record<string, unknown>
  benutzt.add(f.id)
  writeFileSync(path.join(ZIEL, `${a.datei}.pdf`), Buffer.from(pdfBauen(f)))
  index.push({ datei: `${a.datei}.pdf`, titel: a.titel, id: f.id, nr })
}
writeFileSync(path.join(ZIEL, 'index.json'), JSON.stringify(index, null, 1))
console.log(`${index.length} PDFs in ${ZIEL}`)
