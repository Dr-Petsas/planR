// Prüfstand-Bericht als Markdown.
import type { PruefstandErgebnis } from './cli.ts'

const ERKLAERUNG: Record<string, string> = {
  'mock-basis': 'Nimmt den besten Einwand der Suche und dessen Belege. Misst die Wissenssuche allein und beweist den Durchlauf; keine Aussage über ein echtes Modell.',
  'mock-orakel': 'Kennt die Erwartung und antwortet richtig. Zeigt, dass die Prüfschicht richtige Antworten nicht verdirbt.',
  'mock-orakel-gegenprobe': 'Orakel plus eingespielte Fehler (erfundene id, Aktenzeichen, Beschlussnummer, unsichere id, id außerhalb des Kontexts, Absatz ohne Beleg, falsche Beträge, erfundener Einwand, erfundene Vorlage). Alle müssen gestrichen oder markiert sein.',
}

export function berichtMarkdown(e: PruefstandErgebnis): string {
  const z: string[] = []
  z.push(`# ReplyR-Prüfstand ${e.datum}`, '')
  z.push(`Fälle: ${e.stichprobe.length} von ${e.beispiele.faelle} (${e.stichprobe.length === e.beispiele.faelle ? 'alle' : 'geschichtete Stichprobe nach Kostenträger, Empfehlung, einzeln/mehrfach/vage'}).`)
  z.push(`Wissensbasis: ${e.wissen.eintraege} Einträge${e.wissen.lesefehler ? `, ${e.wissen.lesefehler} unlesbare Zeilen übersprungen` : ''}. Beispiele: ${e.beispiele.lesefehler} unlesbare Zeilen.`)
  z.push('', 'Kein Live-Modell, sofern unten nicht „live“ steht. Mock-Zahlen messen die Klempnerei (Suche, Prüfung, Streichen), nicht die Qualität eines Sprachmodells.', '')
  z.push('## Übersicht', '')
  z.push('| Kennzahl | ' + e.laeufe.map((l) => l.zusammenfassung.modell).join(' | ') + ' |')
  z.push('|---|' + e.laeufe.map(() => '---|').join(''))
  const zeile = (name: string, f: (s: PruefstandErgebnis['laeufe'][number]['zusammenfassung']) => string | number) =>
    z.push(`| ${name} | ${e.laeufe.map((l) => f(l.zusammenfassung)).join(' | ')} |`)
  zeile('Fälle (Fehler)', (s) => `${s.faelle} (${s.fehler})`)
  zeile('Suche', (s) => s.suche)
  zeile('Empfehlung richtig', (s) => `${s.empfehlung_richtig} %`)
  zeile('Kostenträger hat recht richtig', (s) => `${s.recht_richtig} %`)
  zeile('Einwand exakt (Menge gleich)', (s) => `${s.einwand_exakt} %`)
  zeile('Einwand-Trefferquote (erwartete gefunden)', (s) => `${s.einwand_trefferquote} %`)
  zeile('Erwarteter Einwand unter den Kandidaten', (s) => `${s.kandidaten_abdeckung} %`)
  zeile('Erlaubte Belege im Kontext (Mittel)', (s) => `${s.beleg_abdeckung} %`)
  zeile('Rückfrage richtig erkannt (tp/fp/fn)', (s) => `${s.rueckfrage.tp}/${s.rueckfrage.fp}/${s.rueckfrage.fn}`)
  zeile('**Ungültige Zitate im Ergebnis (muss 0)**', (s) => `**${s.ungueltige_zitate}**`)
  zeile('**Ungeprüfte Fundstellen im Text (muss 0)**', (s) => `**${s.ungeprueft_im_text}**`)
  zeile('Erfundene ids vom Modell (vor Prüfung)', (s) => s.erfundene_ids_modell)
  zeile('Entfernte Belege', (s) => s.entfernte_belege)
  zeile('Gestrichene Absätze', (s) => s.gestrichene_absaetze)
  zeile('Zahl-Abweichungen markiert', (s) => s.zahl_abweichungen)
  zeile('Gebühren-Hinweise (Rechnung ≠ Verzeichnis)', (s) => s.gebuehr_hinweise)
  zeile('Zitierte Belege außerhalb belege_erlaubt', (s) => s.belege_ausserhalb_erwartung)
  zeile('Eingespielte Fehler erkannt', (s) => (s.einspielungen.gesamt ? `${s.einspielungen.erkannt}/${s.einspielungen.gesamt}` : '–'))
  z.push('')
  for (const l of e.laeufe) {
    const s = l.zusammenfassung
    z.push(`## ${s.modell}`, '', ERKLAERUNG[s.modell] ?? 'Live-Modell.', '')
    if (l.clara?.length) z.push('Clara-Prüfung:', ...l.clara.map((c) => `- ${c}`), '')
    z.push('Empfehlung erwartet → erhalten:', '')
    for (const [erw, zu] of Object.entries(s.verwechslung)) z.push(`- ${erw}: ${Object.entries(zu).map(([k, v]) => `${k} ${v}`).join(', ')}`)
    const falsch = l.faelle.filter((f) => !f.fehler && !f.empfehlung_ok).slice(0, 15)
    if (falsch.length) {
      z.push('', 'Beispiele falscher Empfehlung (höchstens 15):', '')
      for (const f of falsch) z.push(`- ${f.id} (${f.schicht}): erwartet ${f.empfehlung_erwartet}, erhalten ${f.empfehlung}; Einwand erwartet ${f.einwand_erwartet.join(', ') || '–'}, erkannt ${f.einwand_erkannt.join(', ') || '–'}`)
    }
    const fehl = l.faelle.filter((f) => f.einspielungen?.fehlend?.length)
    if (fehl.length) {
      z.push('', 'Nicht erkannte Einspielungen:', '')
      for (const f of fehl) z.push(`- ${f.id}: ${f.einspielungen.fehlend.join(', ')}`)
    }
    const err = l.faelle.filter((f) => f.fehler)
    if (err.length) z.push('', 'Fehler:', '', ...err.map((f) => `- ${f.id}: ${f.fehler}`))
    z.push('')
  }
  z.push('## Hinweise zur Lesart', '')
  z.push('- „Gebühren-Hinweise“: Die Punktzahlen in `beispiele/` sind laut deren README Arbeitswerte des Generators; Abweichungen zum amtlichen Verzeichnis sind dort erwartet und nur Hinweis, kein Fehler.')
  z.push('- „Zitierte Belege außerhalb belege_erlaubt“: gültige, zitierbare ids, die die Erwartung nicht nennt. Kein Regelverstoß, aber für die fachliche Durchsicht interessant.')
  z.push('- Ungültige Zitate und ungeprüfte Fundstellen werden unabhängig von der Pipeline am fertigen Ergebnis nachgeprüft.')
  return z.join('\n') + '\n'
}
