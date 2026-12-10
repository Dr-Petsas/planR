import { describe, expect, it } from 'vitest'
import { PDF_GILT_MS, PdfAuftraege, browserArgumente, pdfDarfLesen, pdfFassung, pdfEinstellung, pdfPruefen, pdfSeite, planerAdresse } from './pdfRender'

const EIN = { PLANR_PDF_BROWSER: '/usr/bin/chromium', PLANR_PDF_ADRESSE: 'https://planr.pickadoc.de/' }
const PDF = Buffer.from(`%PDF-1.4\n${'x'.repeat(200)}`).toString('base64')

describe('PDF vom Server: Einstellung', () => {
  it('ohne Browser oder ohne Adresse ist es aus – dann bleibt alles wie bisher', () => {
    expect(pdfEinstellung({})).toBeNull()
    expect(pdfEinstellung({ PLANR_PDF_BROWSER: '/usr/bin/chromium' })).toBeNull()
    expect(pdfEinstellung({ PLANR_PDF_ADRESSE: 'https://planr.pickadoc.de' })).toBeNull()
    expect(pdfEinstellung({ ...EIN, PLANR_PDF_ADRESSE: 'planr.pickadoc.de' })).toBeNull()
    expect(pdfEinstellung({ ...EIN, PLANR_PDF_ADRESSE: 'https://planr.pickadoc.de/unter/pfad' })).toBeNull()
  })

  it('mit beidem ist es an; Zusatzargumente als Wörter oder als Liste', () => {
    expect(pdfEinstellung(EIN)).toEqual({ browser: '/usr/bin/chromium', adresse: 'https://planr.pickadoc.de', argumente: [], planer: '' })
    expect(pdfEinstellung({ ...EIN, PLANR_PDF_ARGUMENTE: ' --no-sandbox  --disable-dev-shm-usage ' })?.argumente).toEqual(['--no-sandbox', '--disable-dev-shm-usage'])
    expect(pdfEinstellung({ ...EIN, PLANR_PDF_ARGUMENTE: '["C:\\\\mit leer\\\\probe.mjs","--x"]' })?.argumente).toEqual(['C:\\mit leer\\probe.mjs', '--x'])
    expect(pdfEinstellung({ ...EIN, PLANR_PDF_ARGUMENTE: '[kaputt' })?.argumente).toEqual([])
  })

  it('der Planer liegt auf dem Server unter /planer/<name>/, lokal an seinem Port, oder wo PLANR_PDF_PLANER sagt', () => {
    const server = pdfEinstellung(EIN)!
    expect(planerAdresse(server, 'privat-kv', 'KV-2026-A001')).toBe('/planer/privat-hkp/?plan=KV-2026-A001&pdf=1&server=1')
    expect(planerAdresse(server, 'privat-impl', 'IMPL-2026-A004')).toBe('/planer/implantologie/?plan=IMPL-2026-A004&pdf=1&server=1')
    const lokal = pdfEinstellung({ ...EIN, PLANR_PDF_ADRESSE: 'http://localhost:5189' })!
    expect(planerAdresse(lokal, 'privat-kv', 'KV-2026-A001')).toBe('http://localhost:5191/?plan=KV-2026-A001&pdf=1&server=1')
    const eigen = pdfEinstellung({ ...EIN, PLANR_PDF_ADRESSE: 'http://127.0.0.1:5999', PLANR_PDF_PLANER: 'http://127.0.0.1:5999/planer/' })!
    expect(planerAdresse(eigen, 'privat-kb', 'PKB-2026-A002')).toBe('http://127.0.0.1:5999/planer/privat-kb/?plan=PKB-2026-A002&pdf=1&server=1')
    expect(planerAdresse(server, 'gibt-es-nicht', 'X-1')).toBeNull()
  })

  it('Startargumente: Zusätze vorn, eigenes Profil, die Adresse zuletzt', () => {
    const e = pdfEinstellung({ ...EIN, PLANR_PDF_ARGUMENTE: '--no-sandbox' })!
    const a = browserArgumente(e, '/tmp/profil', 'https://planr.pickadoc.de/api/pdf-render?t=abc')
    expect(a[0]).toBe('--no-sandbox')
    expect(a).toContain('--headless=new')
    expect(a).toContain('--user-data-dir=/tmp/profil')
    expect(a.at(-1)).toBe('https://planr.pickadoc.de/api/pdf-render?t=abc')
  })
})

describe('PDF vom Server: Aufträge', () => {
  const daten = { clientId: 'c1', mandant: 'p-c1', modul: 'privat-kv', nummer: 'KV-2026-A001', stand: '2026-12-08T10:00:00.000Z', betrag: 1234.56 }

  it('ein Auftrag gilt zwei Minuten, die Seite gibt es einmal, die Meldung einmal', async () => {
    const liste = new PdfAuftraege()
    const { auftrag, meldung } = liste.neu(daten, 1000)
    expect(auftrag.token).toMatch(/^[A-Za-z0-9_-]{40,}$/)
    expect(liste.finden(auftrag.token, 2000)?.nummer).toBe('KV-2026-A001')
    expect(liste.oeffnen(auftrag.token, 2000)?.modul).toBe('privat-kv')
    expect(liste.oeffnen(auftrag.token, 2500)).toBeNull()
    expect(liste.melden(auftrag.token, { nummer: 'KV-2026-A001' }, 3000)).toBe(true)
    expect(await meldung).toEqual({ nummer: 'KV-2026-A001' })
    expect(liste.melden(auftrag.token, { nummer: 'KV-2026-A001' }, 3100)).toBe(false)
    expect(liste.finden(auftrag.token, 3200)).toBeNull()
  })

  it('abgelaufen oder unbekannt: gibt es nicht', () => {
    const liste = new PdfAuftraege()
    const { auftrag } = liste.neu(daten, 1000)
    expect(liste.finden('', 1000)).toBeNull()
    expect(liste.finden('anderes', 1000)).toBeNull()
    expect(liste.finden(auftrag.token, 1000 + PDF_GILT_MS)).toBeNull()
    expect(liste.melden(auftrag.token, {}, 1000 + PDF_GILT_MS)).toBe(false)
  })

  it('zwei Aufträge haben verschiedene Kennungen; geschlossen ist geschlossen', () => {
    const liste = new PdfAuftraege()
    const a = liste.neu(daten).auftrag
    const b = liste.neu(daten).auftrag
    expect(a.token).not.toBe(b.token)
    liste.schliessen(a.token)
    expect(liste.finden(a.token)).toBeNull()
    expect(liste.finden(b.token)?.token).toBe(b.token)
  })
})

describe('PDF vom Server: was der Browser ohne Fenster lesen darf', () => {
  const a = { modul: 'privat-kv', nummer: 'KV-2026-A001' }
  const q = (s: string) => new URLSearchParams(s)

  it('den einen Plan, die Einstellungen seines Planers, den Praxiskopf und den Abgleich', () => {
    expect(pdfDarfLesen(a, 'GET', '/api/plaene', q('nur=inhalt&modul=privat-kv&nummer=KV-2026-A001&pm=p-c1'))).toBe(true)
    expect(pdfDarfLesen(a, 'GET', '/api/plaene', q('nur=abgleich&modul=privat-kv&pm=p-c1'))).toBe(true)
    expect(pdfDarfLesen(a, 'GET', '/api/planer-einstellungen', q('modul=privat-kv&pm=p-c1'))).toBe(true)
    expect(pdfDarfLesen(a, 'GET', '/api/praxisdaten', q(''))).toBe(true)
  })

  it('keinen anderen Plan, keine Liste, keinen anderen Planer', () => {
    expect(pdfDarfLesen(a, 'GET', '/api/plaene', q('nur=inhalt&modul=privat-kv&nummer=KV-2026-A002'))).toBe(false)
    expect(pdfDarfLesen(a, 'GET', '/api/plaene', q('nur=inhalt&modul=privat-impl&nummer=KV-2026-A001'))).toBe(false)
    expect(pdfDarfLesen(a, 'GET', '/api/plaene', q(''))).toBe(false)
    expect(pdfDarfLesen(a, 'GET', '/api/plaene', q('nur=abgleich'))).toBe(false)
    expect(pdfDarfLesen(a, 'GET', '/api/plaene', q('nur=schritte&modul=privat-kv&nummer=KV-2026-A001'))).toBe(false)
    expect(pdfDarfLesen(a, 'GET', '/api/planer-einstellungen', q('modul=privat-impl'))).toBe(false)
  })

  it('die Laborpreise der Praxis darf er lesen (nichts über Patienten), aber nicht ändern', () => {
    expect(pdfDarfLesen(a, 'GET', '/api/praxiskatalog', q('mandant=p-c1'))).toBe(true)
    expect(pdfDarfLesen(a, 'POST', '/api/praxiskatalog', q(''))).toBe(false)
  })

  it('nichts schreiben und nichts anderes holen', () => {
    expect(pdfDarfLesen(a, 'PUT', '/api/plaene', q('pm=p-c1'))).toBe(true)  // nur die DS-Win-Fassung dieses Plans (pdfFassung)
    expect(pdfDarfLesen(a, 'PUT', '/api/planer-einstellungen', q('pm=p-c1'))).toBe(false)
    expect(pdfDarfLesen(a, 'POST', '/api/versand/pdf', q(''))).toBe(false)
    expect(pdfDarfLesen(a, 'POST', '/api/praxisdaten', q(''))).toBe(false)
    for (const url of ['/api/einstellungen', '/api/benutzer', '/api/bridge-schluessel', '/api/versand', '/api/pvs/patienten', '/api/rechnungen', '/api/anmeldung', '/api/befund/live', '/api/plan/pruefen']) {
      expect(pdfDarfLesen(a, 'GET', url, q('modul=privat-kv')), url).toBe(false)
    }
  })
})

describe('PDF vom Server: das gemeldete Blatt prüfen', () => {
  const a = { nummer: 'KV-2026-A001', betrag: 1234.56 }
  const gut = { nummer: 'KV-2026-A001', dateiname: 'Kostenvoranschlag KV-2026-A001 Meier.pdf', base64: PDF, betrag: 1234.56, abgleich: 'ruhig' }

  it('passt alles, wird es übernommen', () => {
    const p = pdfPruefen(a, gut)
    expect(p.ok).toBe(true)
    if (p.ok) {
      expect(p.dateiname).toBe('Kostenvoranschlag KV-2026-A001 Meier.pdf')
      expect(p.inhalt.subarray(0, 4).toString('latin1')).toBe('%PDF')
    }
  })

  it('die Summe muss auf den Cent zum Plan passen – Rechenrauschen zählt nicht', () => {
    expect(pdfPruefen(a, { ...gut, betrag: 1234.5600000001 }).ok).toBe(true)
    const p = pdfPruefen(a, { ...gut, betrag: 1234.57 })
    expect(p).toMatchObject({ ok: false, grund: 'summe' })
    if (!p.ok) expect(p.meldung).toBe('Im PDF steht eine andere Summe als im Plan: 1.234,57 Euro statt 1.234,56 Euro. Bitte den Plan einmal in PlanR öffnen.')
    expect(pdfPruefen(a, { ...gut, betrag: undefined })).toMatchObject({ ok: false, grund: 'summe' })
    expect(pdfPruefen(a, { ...gut, betrag: 'viel' })).toMatchObject({ ok: false, grund: 'summe' })
  })

  it('nur mit den Zahlen der Praxis: Abgleiche müssen durch sein', () => {
    for (const abgleich of ['offen', 'frage', 'fehler', undefined]) {
      expect(pdfPruefen(a, { ...gut, abgleich }), String(abgleich)).toMatchObject({ ok: false, grund: 'abgleich' })
    }
  })

  it('anderer Plan, Fehler im Planer, keine Meldung, keine PDF-Datei', () => {
    expect(pdfPruefen(a, { ...gut, nummer: 'KV-2026-A002' })).toMatchObject({ ok: false, grund: 'nummer' })
    expect(pdfPruefen(a, { nummer: 'KV-2026-A001', fehler: 'Keine Seite in der Vorschau.' })).toMatchObject({ ok: false, grund: 'fehler' })
    expect(pdfPruefen(a, null)).toMatchObject({ ok: false, grund: 'fehler' })
    expect(pdfPruefen(a, { ...gut, base64: Buffer.from(`<html>${'x'.repeat(200)}`).toString('base64') })).toMatchObject({ ok: false, grund: 'datei' })
    expect(pdfPruefen(a, { ...gut, base64: 'kurz' })).toMatchObject({ ok: false, grund: 'datei' })
  })

  it('der Dateiname wird entschärft und endet auf .pdf', () => {
    const p = pdfPruefen(a, { ...gut, dateiname: '../../böse<name>' })
    expect(p.ok && p.dateiname).toBe('.._.._b_se_name_.pdf')
    const ohne = pdfPruefen(a, { ...gut, dateiname: '' })
    expect(ohne.ok && ohne.dateiname).toBe('KV-2026-A001.pdf')
  })
})

describe('PDF vom Server: die Seite für den Browser ohne Fenster', () => {
  it('lädt den Planer im Rahmen und gibt das Blatt an PlanR; der Auftrag steht nicht in der Seite', () => {
    const html = pdfSeite('/planer/privat-hkp/?plan=KV-2026-A001&pdf=1&server=1')
    expect(html).toContain('rahmen.src = "/planer/privat-hkp/?plan=KV-2026-A001&pdf=1&server=1"')
    expect(html).toContain("fetch('/api/pdf-render/fertig'")
    expect(html).toContain("'planr-pdf-datei'")
    expect(html).not.toMatch(/[?&]t=/)
  })

  it('eine Adresse mit Sonderzeichen bricht nicht aus dem Skript aus', () => {
    const html = pdfSeite('/planer/x/?plan=</script><script>alert(1)</script>')
    expect(html).not.toContain('</script><script>alert(1)')
    expect(html).toContain('\\u003c/script>')
  })
})

describe('DS-Win-Fassung aus dem unsichtbaren Planer (Freigabe per Sprache wie am PC)', () => {
  const a = { modul: 'privat-impl', nummer: 'IMPL-1' }
  it('nimmt nur die Fassung genau dieses Plans', () => {
    const pvs = [{ art: 'impl', zeilen: [] }]
    expect(pdfFassung(a, { modul: 'privat-impl', plaene: [{ nummer: 'IMPL-1', pvs, betrag: 1 }] })).toEqual(pvs)
    expect(pdfFassung(a, { modul: 'privat-impl', plaene: [{ nummer: 'IMPL-2', pvs }] })).toBeNull()
    expect(pdfFassung(a, { modul: 'privat-kv', plaene: [{ nummer: 'IMPL-1', pvs }] })).toBeNull()
    expect(pdfFassung(a, { modul: 'privat-impl', plaene: [{ nummer: 'IMPL-1' }] })).toBeNull()
    expect(pdfFassung(a, { modul: 'privat-impl', plaene: [{ nummer: 'IMPL-1', pvs: ['x'] }] })).toBeNull()
  })
})
