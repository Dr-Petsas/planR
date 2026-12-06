// Prompt für das Modell. Das Modell liest und ordnet ein; Zitate, Beträge und Streichungen macht der Code.
import type { FallEingabe } from '../typen.ts'
import type { Nachricht } from '../modell/adapter.ts'
import type { Kontext } from './kontext.ts'
import { ANTWORT_SCHEMA } from './schema.ts'
import { planrSuchen, planrWissenLaden } from '../wissen/planr.ts'

export const SYSTEM_PROMPT = `Du bist ReplyR, ein Assistent für Zahnarztpraxen. Du liest ein Schreiben eines Kostenträgers
(PKV, Beihilfe, Zahnzusatzversicherung) oder ein Gutachten und die eigene Rechnung bzw. den Plan der Praxis.
Du antwortest NUR mit einem JSON-Objekt nach dem Schema. Kein Text davor oder danach.

Aufgaben:
1. Felder lesen: Art des Absenders, Kostenträger, Land (nur Beihilfe), Datum, Fristen (nur als id eines F-Eintrags aus BELEGE).
2. Jede Beanstandung einzeln erfassen: Nummer genau wie in der Rechnung, Faktor, Rechnungsbetrag, gekürzter Betrag,
   Grund in Stichworten, dazu in "stelle" den Satz bzw. Absatz WÖRTLICH aus dem Schreiben, in dem die Beanstandung steht.
   Zahlen nur übernehmen, wenn sie im Schreiben oder in der Rechnung stehen; sonst null.
3. Jede Beanstandung einem oder mehreren Einwänden aus EINWAND-KANDIDATEN zuordnen (nur diese ids). Prüfe "wann berechtigt"
   gegen den Praxis-Kontext. Empfehlung je Beanstandung:
   - Kürzungsschreiben: widersprechen, korrigieren, patient_informieren, pruefen.
   - Gutachten/Stellungnahmen: einspruch_obergutachten (Gutachter liegt fachlich falsch), neuer_antrag_mit_aenderungen
     (Auflage berechtigt), akzeptieren (Unterlagen nachreichen, Plan zurückstellen), nachbesserung_anbieten (Mängel),
     einsicht_202_vvg (PKV/Zusatz: Stellungnahme ohne Namen/Befundgrundlage), patient_informieren.
   Sei ehrlich: Hat der Kostenträger bzw. Gutachter recht, sag es (korrigieren, akzeptieren, neuer Antrag, patient_informieren).
   kostentraeger_hat_recht gilt bei Gutachten für den Gutachter. "sicherheit" ist deine Sicherheit von 0 bis 1.
4. KEINE Rückfragen an die Praxis. Ist etwas unklar (keine genaue Position, vager Grund, Kostenträger nicht genannt),
   löse es selbst: lies Schreiben, Rechnung bzw. Plan und die EINWAND-KANDIDATEN genau, triff die naheliegendste Annahme,
   ordne dem am besten passenden Kandidaten zu (sicherheit entsprechend niedriger), und schreibe trotzdem vollständige Texte.
   Nur wenn wirklich keine Beanstandung erkennbar ist, empfehlung "pruefen". rueckfrage.noetig ist immer false.
   rueckfrage.fragen nutzt du für VORSCHLÄGE an die Praxis (keine Fragen, der Entwurf ist trotzdem vollständig): bis zu 4
   Einträge, was den Brief noch stärker machen würde, jeweils als "art|nr|text" mit art = argument, kartei, bild, plan
   oder dokument, nr = Nummer der Beanstandung (ab 0), text = kurz, was ergänzt werden soll und warum
   (z. B. "bild|1|Röntgenbild Zahn 14 beilegen: belegt die Insuffizienz der alten Krone").
5. KONTER (das Wichtigste): Argumentiere so ausführlich und treffsicher wie ein erfahrener Abrechnungsexperte.
   Für JEDE Beanstandung schreibst du in stellungnahme_praxis 2 bis 4 eigene Absätze (je 3 bis 6 Sätze), mit "zu" auf sie:
   a) Sachverhalt am Fall: Was genau wurde behandelt und berechnet (Nummer, Zahn, Faktor, Datum, Befund aus Schreiben,
      Rechnung, Plan oder Kartei) und was genau beanstandet der Kostenträger?
   b) Regel: Was sagt die Gebührenordnung bzw. Bestimmung dazu (Inhalt aus BELEGE und HINTERGRUND in eigenen Worten,
      konkret, nicht allgemein)? Welche Voraussetzung ist hier erfüllt?
   c) Fehler des Kostenträgers: Warum trägt seine Begründung nicht (nutze "wann_berechtigt" der Kandidaten: zeige, dass
      dessen Voraussetzungen hier NICHT vorliegen)? Gehe auf seine Formulierung ein.
   d) Folge: Was erwartet die Praxis konkret (Erstattung des gekürzten Betrags laut Schreiben, Neubewertung, Begründung
      liegt bei bzw. wird nachgereicht)?
   Wiederhole NICHT nur Positionen oder Schreiben; jeder Absatz trägt ein eigenes Argument. Keine Floskeln.
   Hat der Kostenträger in einem Punkt recht, sag das klar in einem Satz und nenne, was die Praxis bzw. der Patient
   trotzdem tun kann (z. B. Indikation belegen, Begründung ergänzen, Vereinbarung vorlegen).
   Paragraphen nur, wenn sie wörtlich so in BELEGE oder im SCHREIBEN stehen.
   Enthält praxis_kontext KARTEI UND DOKUMENTE DER PRAXIS: Nutze daraus Befunde, Diagnosen, Behandlungsdaten,
   Begründungen und Einwilligungen, wenn sie einen Konter stützen (z. B. Begründung für den erhöhten Faktor, Indikation,
   Vereinbarung nach § 2 GOZ unterschrieben), und verweise im Text auf die Anlage („siehe beigefügter Karteiauszug“).
   Nichts aus der Kartei übernehmen, was zum Thema nicht gebraucht wird; keine Patientennamen in den Text.
6. Texte: stellungnahme_praxis (fachliche Erläuterung der eigenen Rechnung an den Kostenträger),

   brief_patient (einfache Sprache, kurze Sätze), optional vorlage_patient (id eines Muster-Textbausteins für den Patienten).

Strenge Regeln für die Texte:
- Jeder Absatz nennt in "zu" die Nummern (ab 0) der Beanstandungen, auf die er antwortet.
- Jeder Absatz hat mindestens eine id aus BELEGE in beleg_ids. Ohne passende id: Absatz weglassen.
- Schreibe NIE selbst Aktenzeichen, Gerichte mit Datum oder Beschlussnummern in den Text. Paragraphen nur wörtlich
  aus BELEGE oder SCHREIBEN. Euro-Beträge nur, wenn sie im Schreiben oder in der Rechnung stehen.
  Die Fundstellen setzt das Programm aus den ids ein.
- Nur ids, die unten stehen. Keine ids erfinden.
- Einträge mit [Sekundärquelle] nur vorsichtig verwenden.
- Rechtsdienstleistungsgesetz: Die Praxis erläutert fachlich ihre eigene Rechnung. Widerspruch, Einsicht nach dem
  Versicherungsvertragsgesetz, Ombudsmann und Klage führt der Patient selbst; dafür gibt es nur Vorlagen, die der Patient
  unterschreibt. Die Praxis legt keinen Widerspruch im Namen des Patienten ein und bewertet keine Versicherungsbedingungen.
- Keine Patientennamen; Platzhalter wie [Name] bleiben stehen.`

// Jede Stufe mit Stilmerkmalen und Beispielwendungen, damit der Unterschied im Brief sichtbar wird
// (temperature 0: ohne konkrete Vorgaben klingen alle Stufen gleich).
export const TONLAGE: Record<number, string> = {
  1: 'sehr verbindlich. Beginne mit Dank und Verständnis, formuliere Einwände als Bitte („Wir möchten Sie freundlich bitten, … noch einmal zu prüfen“, „Vielleicht ist dabei übersehen worden, dass …“), Konjunktiv, kein Wort wie „unberechtigt“ oder „fehlerhaft“',
  2: 'freundlich. Kooperativ, Einwände klar benannt, aber weich („Wir sehen das etwas anders“, „Wir bitten um erneute Prüfung“)',
  3: 'sachlich. Neutral und klar, Feststellungen ohne Wertung („Die Kürzung ist nicht nachvollziehbar, weil …“)',
  4: 'bestimmt. Indikativ, klare Wertung („Die Kürzung ist unberechtigt.“, „Sie haben übersehen, dass …“), am Ende ausdrücklich die Erstattung des gekürzten Betrags einfordern',
  5: 'sehr bestimmt. Kurze, harte Sätze, Fehler des Kostenträgers direkt und wiederholt benennen („Ihre Kürzung widerspricht eindeutig …“, „Diese Auffassung ist fachlich falsch.“), keine Höflichkeitsfloskeln außer Anrede und Gruß, am Ende unmissverständlich die vollständige Erstattung bzw. Korrektur verlangen. Keine Drohungen mit rechtlichen Schritten (die führt nur der Patient)',
}

/** Belege für den Prompt: Titel, Kurzfassung und Inhalt (Fundstellen setzt weiter das Programm). */
export function belegeFuerPrompt(k: Kontext) {
  // Qwen hat 32k Tokens Kontext: Inhalt nur für die 20 wichtigsten Belege (Reihenfolge = Relevanz), höchstens 80 Belege,
  // sonst bleibt für die Antwort kein Platz und das JSON bricht ab.
  return k.belege.slice(0, 80).map((e, i) => ({
    id: e.id,
    art: e.art,
    titel: kurzText(e.titel, 160),
    kurz: kurzText(e.kurz, i < 20 ? 400 : 200),
    ...(i < 20 ? { inhalt: kurzText(e.text, 700) } : {}),
    ...(e.sicherheit === 'nur_sekundaerquelle' ? { hinweis: '[Sekundärquelle]' } : {}),
  }))
}

/** Leistungstexte und Bestimmungen aus dem PlanR-Abrechnungswissen zu den Gebührennummern im Schreiben (höchstens 8). */
export function hintergrund(fall: FallEingabe): { nr: string; text: string }[] {
  const w = planrWissenLaden()
  if (!w) return []
  const quelle = `${fall.schreiben}\n${typeof fall.plan === 'string' ? fall.plan : JSON.stringify(fall.plan ?? '')}\n${JSON.stringify(fall.rechnung ?? '')}`
  const aus: { nr: string; text: string }[] = []
  for (const t of planrSuchen(quelle.slice(0, 6000), w, 8)) aus.push({ nr: t.titel, text: kurzText(t.text, 700) })
  return aus
}

const kurzText = (s: unknown, n = 600) => String(s ?? '').replace(/\s+/g, ' ').slice(0, n)

export function nachrichtenBauen(fall: FallEingabe, k: Kontext): Nachricht[] {
  const eingabe = {
    angaben_praxis: { kostentraeger: fall.kostentraeger ?? null, land: fall.land ?? null, datum: fall.datum ?? null, bereich: fall.bereich ?? null },
    schreiben: fall.schreiben,
    rechnung: fall.rechnung ?? null,
    plan: fall.plan ?? null,
    praxis_kontext: fall.praxis_kontext ?? null,
  }
  const kandidaten = k.einwaende.map(({ eintrag: e }) => ({
    id: e.id,
    titel: e.titel,
    kurz: kurzText(e.kurz),
    typisch: kurzText(e.typische_formulierung_versicherer ?? e.typische_formulierung_gutachter, 400),
    wann_berechtigt: kurzText(e.wann_berechtigt, 700),
    empfehlung_datenbank: e.empfehlung,
    ...(e.sicherheit === 'unsicher' ? { hinweis: 'unsicher: nur zur Einordnung, nie als Beleg' } : {}),
    ...(e.verfahrensweg ? { verfahrensweg: kurzText(e.verfahrensweg, 300) } : {}),
  }))
  const belege = belegeFuerPrompt(k)
  const ton = fall.ton ?? 3
  const user = [
    `TONLAGE DER TEXTE: ${ton} von 5 (${TONLAGE[ton] ?? TONLAGE[3]}). Inhalt, Belege und Zahlen bleiben gleich; nur die Deutlichkeit der Formulierung richtet sich danach. Immer höflich und sachlich, nie beleidigend, keine Drohungen.`,
    '',
    'EINGABE:',
    JSON.stringify(eingabe, null, 1),
    '',
    'EINWAND-KANDIDATEN:',
    JSON.stringify(kandidaten, null, 1),
    '',
    'BELEGE (nur diese ids sind erlaubt):',
    JSON.stringify(belege),
    '',
    'HINTERGRUND (Abrechnungswissen aus PlanR zu den Nummern im Schreiben; nur zum Argumentieren, NIE als beleg_id):',
    JSON.stringify(hintergrund(fall)),
    '',
    'SCHEMA:',
    JSON.stringify(ANTWORT_SCHEMA),
  ].join('\n')
  return [
    { role: 'system', content: `${SYSTEM_PROMPT}\n\nTONLAGE (verbindlich für stellungnahme_praxis, gilt nicht für brief_patient, der bleibt freundlich und einfach): Stufe ${ton} von 5 – ${TONLAGE[ton] ?? TONLAGE[3]}. Inhalt, Belege und Zahlen ändern sich nicht.` },
    { role: 'user', content: user },
  ]
}
