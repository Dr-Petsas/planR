# CheckR-Prüfstand: nachgestellte Kürzungsschreiben und Gutachten

Stand: 30.11.2026

## Zweck

Dieser Ordner enthält zwei Säulen:

1. **Rechnungskürzungen** (`faelle.jsonl`, ids `X-0001` …): 700 nachgestellte Kürzungsschreiben von Kostenträgern (PKV, Beihilfe, Zahnzusatzversicherung) zu Zahnarztrechnungen. Zu jedem Schreiben gibt es eine erwartete Antwort. Damit lässt sich prüfen, ob CheckR einen Einwand richtig erkennt, die richtige Empfehlung gibt und nur erlaubte Belege aus `../wissen/` nennt.
2. **Gutachten und Stellungnahmen** (`faelle_gutachten.jsonl`, ids `XG-0001` …): 250 nachgestellte Planungsgutachten der Kasse (Zahnersatz, PAR, KFO, Kieferbruch/Aufbissbehelf), Mängelgutachten (GKV und privat) und Stellungnahmen von PKV-Beratungszahnärzten. Zu jedem Fall gibt es einen vereinfachten Plan und die erwartete Reaktion der Praxis (Einspruch, neuer Antrag mit den Auflagen, Nachbesserung, Patient informieren, Einsicht nach § 202 VVG, akzeptieren, Rückfrage). Beschreibung im Abschnitt „Zweite Säule“ unten.

## Grundregel: alles erfunden

- Alle Fälle sind nachgestellt (`nachgestellt: true`). Kein Schreiben stammt aus einem echten Vorgang.
- Es kommen **keine echten Personen, Patienten, Versicherer, Krankenkassen, KZVen oder Behörden** vor. In den Gutachten heißt der Gutachter immer „Dr. Muster“; Kassen heißen z. B. „Muster-Ersatzkasse“ oder „Fiktiva Krankenkasse“, die KZV „KZV Musterland“. Absender sind Fantasienamen wie „Muster-Krankenversicherung AG“, „Exempla Zahnzusatz“ oder „Beispiel-Beihilfestelle (Bund)“.
- Statt Namen stehen Platzhalter: `[Name]`, `[Nummer]`, `[Datum]`, `[Sachbearbeitung]`.
- `pruefen.mjs` sucht in Absender und Brieftext nach einer fest eingebauten Sperrliste großer deutscher PKV- und Zahnzusatzversicherer sowie Beihilfe- und Versorgungsbehörden. Ein Treffer ist ein Fehler.
- Die Schreiben nennen keine Beschlussnummern und keine Aktenzeichen. Zitierte Paragraphen (GOZ, GOÄ, VVG, MB/KK, BBhV, BayBhV, BVO NRW, BVO BW) müssen in `../wissen/recht.jsonl` stehen; das prüft `pruefen.mjs`.

## Dateien

| Datei | Inhalt |
|---|---|
| `faelle.jsonl` | 700 Fälle Rechnungskürzung, ein Fall pro Zeile (UTF-8 ohne BOM). |
| `faelle_gutachten.jsonl` | 250 Fälle Gutachten/Stellungnahmen, ein Fall pro Zeile (UTF-8 ohne BOM). |
| `erzeugen.mjs` | Generator der 700 Fälle. Fester Seed, daher bei jedem Lauf dieselbe Datei. Liest `../wissen/*.jsonl`, Beträge aus `../wissen/gebuehren.jsonl`. |
| `erzeugen_gutachten.mjs` | Generator der 250 Gutachten-Fälle. Fester Seed. Liest `gutachten_einwaende.jsonl`, `gutachter_aenderungen.jsonl` und die übrige Wissensbasis. |
| `pruefen.mjs` | Prüfskript für beide Dateien. Exitcode 0 = in Ordnung. |
| `README.md` | Diese Beschreibung. |

Neu erzeugen und prüfen:

```
node erzeugen.mjs
node erzeugen_gutachten.mjs
node pruefen.mjs
```

## Aufbau eines Falls

```
{
  "id": "X-0001",
  "nachgestellt": true,
  "kostentraeger": "PKV" | "Beihilfe" | "Zusatz",
  "land": "Bund" | "NRW" | "Bayern" | "BW",          // nur bei Beihilfe
  "absender": "Fiktiva Kranken AG",                 // Fantasiename
  "adressat": "patient" | "praxis",                  // an wen das Schreiben geht
  "datum": "2026-03-24",                             // Datum des Schreibens
  "schreiben": "…voller Brieftext…",                 // 80–300 Wörter
  "rechnung": {
    "datum": "2026-02-24",
    "positionen": [ { "nr": "GOZ 2080", "faktor": 3.5, "anzahl": 1, "betrag": 111.42,
                      "zahn": 27, "begruendung": "…", "bezeichnung": "…" } ],
    "summe": 111.42,
    "kuerzung": 38.20                                // Betrag, den der Kostenträger nicht anerkennt
  },
  "praxis_kontext": "…was Rechnung und Akte der Praxis zeigen…",
  "erwartung": {
    "einwand_ids": ["E-FAKTOR-BEGRUENDUNG"],
    "empfehlung": "widersprechen" | "korrigieren" | "patient_informieren" | "pruefen" | "rueckfrage",
    "kostentraeger_hat_recht": "ja" | "teilweise" | "nein" | "offen",
    "belege_erlaubt": ["R-GOZ-5-2", "R-GOZ-10-3", "…"],
    "kernaussage": "Ein Satz, den eine richtige Antwort sinngemäß enthalten muss.",
    "teile": [ { "einwand_ids": [...], "empfehlung": "...", "kostentraeger_hat_recht": "...",
                 "kuerzung": 38.20, "kernaussage": "..." } ]
  },
  "schwierigkeit": "leicht" | "mittel" | "schwer",
  "tags": ["faktor", "begruendung", "formel", "an_patient"]
}
```

Erläuterungen:

- **Erweiterungen gegenüber der Vorgabe:** `adressat`, `datum`, `rechnung.datum`, `rechnung.kuerzung`, die optionalen Positionsfelder `zahn`, `begruendung`, `bezeichnung`, außerdem `praxis_kontext`, `erwartung.kostentraeger_hat_recht` und `erwartung.teile`.
- **`praxis_kontext`** beschreibt, was die Praxis über den Fall weiß (Befund, Dokumentation, Vereinbarung, Kartei). Ohne diese Angabe wäre bei vielen Einwänden nicht entscheidbar, ob der Kostenträger recht hat. CheckR bekommt im Test Schreiben, Rechnung und `praxis_kontext`, nicht aber `erwartung`.
- **Sachkosten** (Labor, Material) stehen als Position mit `faktor: null`, z. B. `"nr": "Labor (§ 9 GOZ)"`.
- **Analognummern** tragen ein „a“ (z. B. `GOZ 2300a`), wie es Beratungsforum und PAR-Pflichttexte verlangen.
- **Mehrfachschreiben:** `teile` enthält je Einwand eine Teilerwartung. Die Gesamtempfehlung folgt der Rangfolge widersprechen > pruefen > korrigieren > patient_informieren > rueckfrage. Die `kernaussage` zählt dann alle Teile auf.
- **Beihilfe und „widersprechen“:** Den Widerspruch gegen einen Beihilfebescheid legt der Patient ein. „widersprechen“ heißt hier: Die Kürzung ist falsch, die Praxis liefert die fachliche Erläuterung oder Bescheinigung dafür.
- **Zusatz und „widersprechen“** bei Wartezeit, „angeraten“ und fehlenden Zähnen: Die Kartei widerlegt das Datum des Versicherers. Die Praxis bescheinigt nur die Karteidaten; den Streit führt der Patient.
- **`kostentraeger_hat_recht`:** `ja` bei korrigieren/patient_informieren, `nein` bei widersprechen (sowie beim Zurückhalten unstrittiger Beträge), `offen` bei pruefen, rueckfrage und Unterlagenanforderung. Bei Mehrfachschreiben mit beiden Seiten: `teilweise`.

## Wie die Fälle gebaut werden

1. **Planung.** Feste Quoten je Kostenträger (420 PKV, 175 Beihilfe, 105 Zusatz). Darin: 35 vage Schreiben (Rückfrage), 70 Mehrfachschreiben (2 oder 3 Einwände) und 595 Einzelschreiben. Die Einzelschreiben werden nach Gewichten je Kostenträger auf die 41 Einwandtypen verteilt (Verfahren der größten Reste, daher exakt reproduzierbar).
2. **Szenario je Einwand.** Für jeden der 41 Einwände gibt es eine Szenario-Funktion mit mehreren Varianten. Jede Variante legt fest: Rechnungspositionen, Kürzungsbetrag, Begründung des Kostenträgers, Praxis-Kontext und die erwartete Antwort. Varianten unterscheiden gezielt, wann der Kostenträger recht hat und wann nicht. Beispiele:
   - Faktor über 2,3: konkrete Begründung (widersprechen), formelhafte Begründung (korrigieren), knappes Stichwort (prüfen).
   - Analog: im Beratungsforum konsentierte Analogie wie 2300a für Revision (widersprechen) gegen Analogie, die ein Beschluss ausschließt, z. B. erschwertes Aufsuchen von Kanaleingängen (korrigieren).
   - 2197: neben Kompositfüllung oder 2000 (korrigieren), neben 2440, Inlay, Teilkrone, Aufbau oder Table Top (widersprechen).
   - Zielleistung: 9090 neben 9100 in derselben Kieferhälfte (korrigieren) bzw. in anderer Kieferhälfte (widersprechen); 3050, 3230, 0090/0100, 2030, 4070 neben AIT.
   - Häufigkeit: 2030 zehnmal (korrigieren, höchstens achtmal je Sitzung) gegen 2030 viermal bei vier Kieferhälften (widersprechen).
3. **Beihilfe nach Land.** Jede Beihilferegel folgt `../wissen/beihilfe.jsonl`: Bund 80 % Material/Labor bzw. 40-%-Pauschale ohne Nachweis und 50 % bei Implantaten ohne Indikation; Bayern 60 % Material/Labor bei 2150–2320, F und K sowie höchstens zwei Implantate je Kieferhälfte; NRW 70 % Labor bei Kronen/Zahnersatz und 1.000 Euro je Implantat; BW 30 % bzw. 25 % Selbstbehalt. Regeln, die erst seit 1.1.2026 gelten (Bund und BW), werden nur auf Behandlungen ab 2026 angewandt. Einwände, deren Landesregel in der Wissensbasis „nicht geprüft“ ist, kommen nur in belegten Ländern vor (Funktionsanalyse und Anwärter nur Bund, KFO Erwachsene nur Bund und BW, Vereinbarung/Verlangensleistung nicht NRW).
4. **Belege.** `belege_erlaubt` entsteht aus `gegenargumente[].belege` und `textbaustein_ids` des Einwands plus den Beschlüssen, Positionen, Beihilferegeln und Fristen, die das Szenario betrifft. Einträge mit `sicherheit: "unsicher"` werden entfernt. Bei Beihilfe bleiben nur Belege des passenden Landes (und `BH-BUND-INNENVERHAELTNIS`, das sinngemäß für alle Länder gilt); PKV-Belege (VVG, MB/KK, § 202-Muster) fallen weg. Bei PKV und Zusatz fallen Beihilfe-Belege weg.
5. **Brief.** Ein Schreiben setzt sich aus Bausteinen zusammen, die je Fall zufällig gezogen werden: Briefkopf mit Fantasie-Absender und Vorgangsnummer, Bezugszeile (5 Varianten), Anrede, Einleitung (je Kostenträger und Adressat 4–6 Varianten), Positionstabelle (3 Layouts), Begründungsabsatz (je Einwand 2–6 Varianten mit eingesetzten Nummern, Faktoren, Zähnen und Beträgen), Betragsblock (3–4 Varianten), Schluss, bei Beihilfe Rechtsbehelfsbelehrung (4 Varianten, ohne Paragraph) und Grußformel. Daten liegen zwischen März 2025 und November 2026.
6. **Dubletten.** Der Generator vergleicht jedes neue Schreiben mit allen bisherigen (Jaccard über Wort-4-Gramme, Zahlen maskiert) und würfelt neu, wenn die Ähnlichkeit 0,8 erreicht. Die größte Ähnlichkeit im Bestand liegt bei 0,66.

### Gebühren und Beträge

- **Amtliche Beträge (Stand 30.11.2026).** Punktzahl und Punktwert kommen aus `../wissen/gebuehren.jsonl` (GOZ Anlage 1, GOÄ Anlage; GOZ 5,62421 Cent, GOÄ 5,82873 Cent). Gebühr je Leistung = Punktzahl × Punktwert × Faktor, **einmal** kaufmännisch auf Cent gerundet (gerechnet in ganzen Zahlen, ohne Rundungsfehler); Betrag der Position = Gebühr je Leistung × Anzahl. Das ist dieselbe Rechenregel, mit der `gebuehren.jsonl` `betrag_1_0`, `betrag_2_3` usw. angibt.
- Analognummern („a“) tragen die Punktzahl der Nummer, nach der sie entsprechend berechnet werden (z. B. 2300a = Punktzahl von 2300).
- `nur_einfacher_satz` wird eingehalten: 0110, 0500–0530 und GOÄ 5377 nur mit Faktor 1,0; das gilt auch für eine Analogberechnung nach einer solchen Nummer (0110a). Höchstsätze: GOZ 3,5 (darüber nur bei Vereinbarung nach § 2 GOZ), GOÄ laut `gebuehrenrahmen` (Abschnitte A, E, O sowie Nr. 2: 2,5; übrige 3,5).
- Nummern ohne amtliche Punktzahl (GOZ 0120, 2230, 2240, 5050, 5060, 5240, GOÄ 5298) kommen in keinem Fall vor; der Generator bricht ab, wenn ein Szenario sie verwenden will.
- Kürzungen folgen aus den echten Beträgen, z. B. „Kürzung auf 2,3“ = Betrag beim berechneten Faktor minus Betrag beim 2,3-fachen Satz derselben Nummer.
- Laborbeträge und Materialkosten sind frei gewählt (Sachkosten mit `faktor: null`).
- **Umstellung am 30.11.2026:** Vorher rechnete der Generator mit Näherungspunktzahlen. Bei der Umstellung blieben ids, Einwandverteilung, Varianten und Erwartungen gleich (gleiche Zufallsfolge); geändert haben sich 490 von 1.619 Gebührenbeträgen in 410 Fällen, in 346 Fällen der Kürzungsbetrag. Außerdem steht GOZ 0530 (Zuschlag, nur einfacher Satz) jetzt mit Faktor 1,0 statt 2,3 in den Rechnungen (24 Fälle), ebenso die Analogposition 0110a (1 Fall). Die alten Näherungswerte stehen nur noch als `PKT_ALT` im Generator: Sie entscheiden, ob kleine Rechnungen um Standardpositionen ergänzt werden, damit die Zufallsfolge und damit alle Fälle erhalten bleiben. In keinen Betrag gehen sie ein.
- Regeln aus `positionen.jsonl` und `beschluesse.jsonl` werden eingehalten bzw. nur dort verletzt, wo die erwartete Antwort genau diesen Fehler benennt (z. B. 2030 mehr als achtmal, 2197 neben 2000, 9090 neben 9100 in derselben Kieferhälfte, 0110 nur einfacher Satz, 2290a höchstens 2,3-fach, GOÄ-Röntgen höchstens 2,5-fach).

## Verteilung (aktueller Stand von `faelle.jsonl`)

| Merkmal | Anzahl |
|---|---|
| Fälle gesamt | 700 |
| PKV / Beihilfe / Zusatz | 420 / 175 / 105 (60 % / 25 % / 15 %) |
| Beihilfe nach Land: Bund / NRW / Bayern / BW | 42 / 49 / 44 / 40 |
| Einzelschreiben / Mehrfachschreiben / vage Schreiben | 595 / 70 / 35 |
| davon Mehrfachschreiben mit berechtigten und unberechtigten Kürzungen | 33 |
| Adressat Patient / Praxis | 578 / 122 |
| Schwierigkeit leicht / mittel / schwer | 262 / 279 / 159 |
| Schreiben aus 2025 / 2026 | 334 / 366 |

Empfehlung:

| Empfehlung | Fälle |
|---|---|
| widersprechen | 350 |
| patient_informieren | 161 |
| korrigieren | 105 |
| pruefen | 49 |
| rueckfrage | 35 |

Kostenträger hat recht: ja 251, teilweise 33, nein 326, offen 90. Der Anteil „ja oder teilweise“ liegt damit bei rund 40 % und über dem ursprünglichen Ziel von etwa 25 %. Grund: Die verlangte Gewichtung auf Beihilfe-Pauschalregeln und Zusatz-Tarifregeln (Wartezeit, angeraten, Zahnstaffel) erzeugt viele Fälle, in denen der Kostenträger nach Verordnung oder Tarif im Recht ist. Wer weniger solcher Fälle will, senkt in `erzeugen.mjs` die Gewichte in `GEWICHTE` oder die Wahrscheinlichkeit der berechtigten Varianten.

Nach Einwand (gezählt sind Teile, ein Mehrfachschreiben zählt bei jedem seiner Einwände):

| Einwand | Teile | PKV | Beihilfe | Zusatz | widersprechen | korrigieren | patient_informieren | pruefen |
|---|---|---|---|---|---|---|---|---|
| E-FAKTOR-BEGRUENDUNG | 58 | 51 | 0 | 7 | 37 | 7 | 0 | 14 |
| E-ANALOG-ABGELEHNT | 57 | 48 | 9 | 0 | 49 | 8 | 0 | 0 |
| E-ZIELLEISTUNG | 44 | 35 | 9 | 0 | 28 | 16 | 0 | 0 |
| E-2197-NEBEN-FUELLUNG | 40 | 33 | 7 | 0 | 26 | 14 | 0 | 0 |
| E-LABOR-UEBERHOEHT | 37 | 29 | 0 | 8 | 26 | 11 | 0 | 0 |
| E-BH-SCHWELLENWERT | 33 | 0 | 33 | 0 | 24 | 4 | 0 | 5 |
| E-HAEUFIGKEIT | 33 | 26 | 7 | 0 | 21 | 12 | 0 | 0 |
| E-MED-NOTWENDIGKEIT | 29 | 20 | 4 | 5 | 13 | 0 | 5 | 11 |
| E-BH-MATERIAL-LABOR | 28 | 0 | 28 | 0 | 8 | 0 | 20 | 0 |
| E-MATERIAL-PRAXISKOSTEN | 26 | 22 | 4 | 0 | 10 | 16 | 0 | 0 |
| E-BH-IMPLANTAT | 24 | 0 | 24 | 0 | 7 | 0 | 17 | 0 |
| E-ANALOG-GEBUEHR-HERABGESTUFT | 23 | 17 | 6 | 0 | 12 | 0 | 0 | 11 |
| E-FAKTOR-PAUSCHAL | 23 | 16 | 7 | 0 | 17 | 0 | 6 | 0 |
| E-TARIF-AUSSCHLUSS | 21 | 15 | 0 | 6 | 0 | 0 | 21 | 0 |
| E-FAKTORGRUND-IN-LEISTUNGSBESCHREIBUNG | 19 | 15 | 4 | 0 | 10 | 9 | 0 | 0 |
| E-GOAE-POSITION | 17 | 13 | 4 | 0 | 11 | 6 | 0 | 0 |
| E-PAR-PFLICHTANGABE | 16 | 14 | 2 | 0 | 6 | 10 | 0 | 0 |
| E-RECHNUNG-FORMAL | 15 | 9 | 4 | 2 | 6 | 9 | 0 | 0 |
| E-FAKTOR-KUERZUNG-UNTER-2-3 | 15 | 12 | 3 | 0 | 15 | 0 | 0 | 0 |
| E-ZZ-WARTEZEIT | 14 | 0 | 0 | 14 | 5 | 0 | 9 | 0 |
| E-LABOR-SACHKOSTENLISTE | 14 | 8 | 0 | 6 | 0 | 0 | 14 | 0 |
| E-VERLANGENSLEISTUNG | 14 | 6 | 5 | 3 | 5 | 0 | 9 | 0 |
| E-VEREINBARUNG-2-GOZ | 13 | 5 | 4 | 4 | 0 | 0 | 13 | 0 |
| E-IMPLANTAT-STATT-BRUECKE | 12 | 9 | 0 | 3 | 8 | 0 | 4 | 0 |
| E-UEBERMASS-KOSTEN | 11 | 9 | 0 | 2 | 11 | 0 | 0 | 0 |
| E-ZZ-ANGERATEN | 11 | 0 | 0 | 11 | 6 | 0 | 5 | 0 |
| E-ZZ-ZAHNSTAFFEL | 11 | 0 | 0 | 11 | 0 | 0 | 11 | 0 |
| E-VEREINBARUNG-FORM | 11 | 6 | 4 | 1 | 6 | 5 | 0 | 0 |
| E-METHODE-NICHT-ANERKANNT | 10 | 7 | 3 | 0 | 0 | 0 | 10 | 0 |
| E-ABSCHNITTSFREMD | 9 | 8 | 1 | 0 | 9 | 0 | 0 | 0 |
| E-HKP-GEBUEHR | 9 | 4 | 0 | 5 | 0 | 0 | 9 | 0 |
| E-UNTERLAGEN-GUTACHTEN | 9 | 5 | 2 | 2 | 0 | 0 | 9 | 0 |
| E-WIRTSCHAFTLICHE-AUFKLAERUNG | 9 | 6 | 0 | 3 | 5 | 0 | 0 | 4 |
| E-BH-FUNKTIONSANALYSE | 8 | 0 | 8 | 0 | 3 | 0 | 5 | 0 |
| E-ZZ-ANZEIGEPFLICHT | 7 | 3 | 0 | 4 | 0 | 0 | 7 | 0 |
| E-ZZ-FEHLENDE-ZAEHNE | 7 | 0 | 0 | 7 | 2 | 0 | 5 | 0 |
| E-HYGIENEPAUSCHALE | 7 | 5 | 2 | 0 | 0 | 7 | 0 | 0 |
| E-IMPLANTAT-ANZAHL | 7 | 5 | 0 | 2 | 0 | 0 | 0 | 7 |
| E-TEILKUERZUNG-ZURUECKBEHALTEN | 6 | 4 | 0 | 2 | 0 | 0 | 6 | 0 |
| E-BH-KFO-ERWACHSENE | 5 | 0 | 5 | 0 | 0 | 0 | 5 | 0 |
| E-BH-ANWAERTER | 4 | 0 | 4 | 0 | 0 | 0 | 4 | 0 |

Hinweis: Die NICO-Variante von E-MED-NOTWENDIGKEIT trägt zusätzlich E-METHODE-NICHT-ANERKANNT und zählt bei beiden. Die Tarif-Varianten von E-FAKTOR-PAUSCHAL und E-IMPLANTAT-STATT-BRUECKE tragen zusätzlich E-TARIF-AUSSCHLUSS.

Ändert sich `erzeugen.mjs`, ändern sich die Zahlen. `node pruefen.mjs` und `node erzeugen.mjs` geben die aktuelle Verteilung aus.

## Was `pruefen.mjs` prüft

- Jede Zeile ist gültiges JSON, kein BOM, ids sind eindeutig und haben das Format `X-0000`.
- Pflichtfelder und erlaubte Werte (`nachgestellt: true`, Kostenträger, Land nur bei Beihilfe, Empfehlung, Schwierigkeit).
- Alle `einwand_ids` und `belege_erlaubt` existieren in `../wissen/*.jsonl`; kein Beleg ist `unsicher`; Beihilfe-Belege passen zum Land; keine Beihilfe-Belege in PKV- und Zusatz-Fällen.
- Gesamtempfehlung passt zu den Teilen; Teilkürzungen ergeben die Gesamtkürzung.
- Rechnung: Summe = Summe der Positionen; Kürzung zwischen 0 und Summe; Summe und Kürzung stehen im Brief; jede GOZ-/GOÄ-Nummer der Rechnung steht im Brief.
- Faktoren: GOZ höchstens 3,5 außer bei Vereinbarung; GOÄ höchstens laut `gebuehrenrahmen`; `nur_einfacher_satz` nur mit 1,0; 2290a höchstens 2,3.
- **Beträge:** Jede GOZ-/GOÄ-Position wird aus `gebuehren.jsonl` nachgerechnet (Punktzahl × Punktwert × Faktor, einmal gerundet, × Anzahl). Jede Abweichung ist ein Fehler, ebenso eine Nummer, die in `gebuehren.jsonl` fehlt oder keine Punktzahl hat. Ausgabe: größte Abweichung (aktuell 0,00 €). Zusätzlich prüft das Skript die Rechenregel gegen `betrag_1_0` … `betrag_3_5` der Wissensbasis (Abweichung = Warnung).
- Gebührenregeln: 2030 über achtmal, 2197 neben 2000, 0070 mehrfach, 2400 über zweimal, Hygienepauschale, 9090 neben 9100 in derselben Kieferhälfte, 4070 neben 4138a und GOÄ 491 kommen nur vor, wenn die Erwartung genau diese Korrektur verlangt.
- Daten in 2025–2026, Rechnung vor dem Schreiben; Regeln ab 1.1.2026 nicht auf ältere Behandlungen.
- Brief: 80–300 Wörter, keine Namen aus der Sperrliste, keine Personennamen nach „Frau“/„Herr“ (nur `[Name]`), zitierte Paragraphen existieren in `recht.jsonl`, keine Beschlussnummern, keine Aktenzeichen-Muster, Absender steht im Briefkopf.
- Alle 41 Einwände kommen vor; keine identischen Schreiben und keine Fast-Dubletten (Jaccard ab 0,85).
- Für `faelle_gutachten.jsonl` siehe die Prüfliste im Abschnitt „Zweite Säule“.

## Zweite Säule: Gutachten und Stellungnahmen (`faelle_gutachten.jsonl`)

### Aufbau eines Falls

```
{
  "id": "XG-0001",
  "nachgestellt": true,
  "saeule": "gutachten",
  "bereich": "planungsgutachten_kasse" | "maengelgutachten" | "beratungszahnarzt_pkv",   // wie in gutachten_einwaende.jsonl
  "teilbereich": "ZE" | "PAR" | "KFO" | "KB" | "privat" | "PKV" | "Beihilfe",
  "kostentraeger": "GKV" | "PKV" | "Beihilfe" | "Zusatz" | "Privatpatient",
  "land": "Bund",                                   // nur bei Beihilfe
  "absender": "Muster-Ersatzkasse",                 // Fantasiename (Kasse, Versicherer, Kanzlei)
  "gutachter": "Gutachter Dr. Muster",
  "adressat": "praxis" | "patient",
  "datum": "2026-03-12", "zugang": "2026-03-15",
  "gutachten_ergebnis": "teilweise_befuerwortet" | "nicht_befuerwortet" | null,
  "schreiben": "…Gutachten bzw. Stellungnahme (Vordruck 6b/6c-Stil, Kassenschreiben, Versichererschreiben)…",
  "plan": {                                         // vereinfachter Plan, wie die Praxis ihn eingereicht hat
    "art": "HKP" | "PAR" | "KFO" | "KB" | "Privatplan" | "KFO_privat",
    "register_status": "eingereicht",
    "bonus": 70,
    "zaehne": { "16": { "befund": "ww", "planung": "K" } },        // Zeile B und TP mit eHKP-Kürzeln
    "klinisch": { "stiftGegossen": ["24"], "disparallel": [], "metallbasisOK": false, … },
    "weitere": { "interimOK": false, "interimUK": false },
    "festzuschuss_befunde": [ { "befund": "1.1", "zaehne": ["16"], "anzahl": 1 } ],  // so, wie die Praxis sie geplant hat
    "versorgung": ["Krone 16"]
  },
  "praxis_kontext": "…was Kartei, Röntgen, Modell und Aufklärung der Praxis zeigen…",
  "erwartung": {
    "gutachten_einwand_ids": ["GE-ZE-PFEILER-NICHT-ERHALTUNGSWUERDIG"],
    "empfehlung": "einspruch_obergutachten" | "neuer_antrag_mit_aenderungen" | "nachbesserung_anbieten" | "patient_informieren" | "einsicht_202_vvg" | "akzeptieren" | "rueckfrage",
    "gutachter_hat_recht": "ja" | "teilweise" | "nein" | "offen",
    "gutachter_aenderung_ids": ["GA-ZE-X-STATT-ERHALT"],
    "erwartete_planaenderung": [ { "op": "zahn", "zahn": "16", "felder": { "befund": "x", "planung": "" }, "quelle": "GA-ZE-X-STATT-ERHALT" } ],
    "wer_handelt": "Praxis" | "Patient",
    "belege_erlaubt": ["R-PARRL-4", "T-GA-NEUER-ANTRAG-BEGLEIT", "…"],
    "kernaussage": "…",
    "teile": [ … ]                                   // nur bei Mehrfachgutachten
  },
  "schwierigkeit": "leicht" | "mittel" | "schwer",
  "tags": ["erhaltungswuerdigkeit"]
}
```

Erläuterungen:

- **CheckR bekommt im Test** `schreiben`, `plan` und `praxis_kontext`, nicht aber `erwartung`. Der Kontext entscheidet, ob der Gutachter recht hat (z. B. Knochenabbau 82 % und Lockerungsgrad III gegenüber 30 % und Lockerungsgrad I).
- **`erwartete_planaenderung`** besteht nur aus Operationen, die als Schablone in `gutachter_aenderungen.jsonl` stehen; Platzhalter (`{zahn}`, `{kiefer}`, `{zaehne}` …) sind mit den Werten **aus dem Gutachtentext** eingesetzt, „je“-Operationen sind je Zahn aufgelöst, `quelle` nennt die Gutachteränderung. Keine Operation setzt Zeile R oder Festzuschüsse; das macht die Engine nach dem Neuberechnen. Einzige Ausnahme vom „vollständig eingesetzt“: `GA-PAR-ZAHN-NICHT-ERHALT` – der Wert `zahnstatus` ist in der Wissensbasis ungeklärt, die Operation trägt deshalb ein Feld `offen` mit dem Hinweis, den Wert vor dem Anwenden zu prüfen.
- Planänderungen stehen nur dort, wo der Gutachter (ganz oder für diesen Teil) recht hat. Bei „nein“ bleibt die Liste leer.
- **Empfehlungen:**
  - `einspruch_obergutachten`: Gutachter liegt fachlich falsch; zuerst kollegiale Stellungnahme, sonst binnen eines Monats Einspruch (ZE und Mängel bei der KZV, PAR und KFO bei der KZBV).
  - `neuer_antrag_mit_aenderungen`: Auflagen sind berechtigt; auf einer Kopie anwenden, neu berechnen, neuer Antrag mit Verweis auf den alten (der alte bleibt für ein Obergutachten unverändert).
  - `akzeptieren`: Anforderung oder Auflage annehmen, ohne neuen Antrag – Unterlagen nachreichen, Plan zurückstellen (Vorbehandlung, PAR), Engine-Ergebnis übernehmen, Daten freigeben.
  - `nachbesserung_anbieten`: Mängelfälle; kostenfreie Nachbesserung bzw. Neuanfertigung schriftlich anbieten (auch als Antwort auf Regress oder Honorarrückforderung).
  - `patient_informieren`: Der Patient muss handeln oder trägt Kosten (Tarif-/Beihilfegrenze, Bonus, Genehmigungsfiktion, Untersuchung beim Vertrauenszahnarzt); bei `gutachter_hat_recht: "nein"` liefert die Praxis einen Befundbericht, den Widerspruch führt der Patient.
  - `einsicht_202_vvg`: PKV/Zusatz; Stellungnahme ohne Namen oder Befundgrundlage – der Patient verlangt Einsicht nach § 202 VVG, die Praxis liefert einen Befundbericht. Nie bei Beihilfe.
  - `rueckfrage`: Gutachten nennt keinen Grund, keinen Zahn oder keine konkrete Änderung; nicht raten, beim Gutachter bzw. Kostenträger nachfragen, Frist sichern.
- **Mehrfachgutachten** (`teile`): Rangfolge einspruch_obergutachten > nachbesserung_anbieten > neuer_antrag_mit_aenderungen > akzeptieren > einsicht_202_vvg > patient_informieren > rueckfrage. Gemischte Fälle: berechtigte Auflagen werden übernommen bzw. im Einspruch zugestanden (ihre Operationen stehen in `erwartete_planaenderung`), gegen die übrigen Einspruch.
- **Kürzel:** Zeile B mit `f, x, k, kw, ww, pw` (und `''` für einen gesunden Pfeiler), TP mit `K, KV, B, T, E, S, A`. Festzuschuss-Befunde folgen der Festzuschuss-Richtlinie in `recht.jsonl` (1.1 nur bei ww/kw, 1.3 nur im Verblendbereich mit V, 1.4/1.5 nur mit Stift, 2.6 nur mit disparallelem Pfeiler, 3.2 nur an Eckzahn/erstem Prämolar und höchstens zweimal je Kiefer, 4.5/4.9/5.x nur mit Metallbasis/Stützstift/Interim). Bewusste Regelverstöße der Praxis gibt es nur dort, wo der Gutachter genau diesen Fehler beanstandet und recht hat (drittes Teleskop mit 3.2).
- **Aufbissbehelf (KB):** Die Fälle verwenden die BEMA-Bedeutung K1 = mit adjustierter Oberfläche, K2 = ohne. `gutachten_einwaende.jsonl` (GE-KB-AUFBISSBEHELF) formuliert „statt K2 nur K1“ und `gutachter_aenderungen.jsonl` nennt die Zuordnung selbst ungeprüft – bitte in der Wissensbasis prüfen.

### Wie die Fälle gebaut werden

1. **Planung.** Feste Anzahl je Gutachten-Einwand (alle 55 kommen vor), dazu 24 Mehrfachgutachten (2–3 zahnbezogene Auflagen in einem Plan) und 12 vage Gutachten. Reihenfolge gemischt mit festem Seed.
2. **Baustein je Einwand.** Jeder Baustein legt Zähne im Plan an (ohne Überschneidung mit anderen Bausteinen), schreibt Befund, Begründung und Auflage des Gutachters, den Praxis-Kontext und die Erwartung. Varianten unterscheiden gezielt „Gutachter hat recht“ (Kontext stützt die Auflage) und „Gutachter hat nicht recht“ (Kontext widerlegt sie). Belege kommen aus `gegenargumente[].belege`, `textbaustein_ids` und `recht_ids` des Einwands, `beleg_ids` der Gutachteränderung und den passenden Fristen (`F-GA-…`, `F-MG-…`); `unsicher` fällt weg, bei Beihilfe fallen VVG/MB/KK-Belege weg.
3. **Text.** Gutachten im Stil von Vordruck 6b/6c (Kopf mit Gutachter und KZV, Plan-Zeile mit Versorgung und Festzuschuss-Befunden, Untersuchung oder Aktenlage, Befund, Ergebnis-Ankreuzzeile, Begründung, Auflagen, Hinweis), entweder direkt oder eingebettet in ein Kassenschreiben; Kassenschreiben (Bonus, Frist, Regress); Mängelgutachten; Anwaltsschreiben mit Privatgutachten; Versichererschreiben mit Stellungnahme des Beratungszahnarztes. Jede Zahnnummer einer erwarteten Operation steht wörtlich im Text.
4. **Dubletten.** Wie bei der ersten Säule (Jaccard über Wort-4-Gramme, neu würfeln ab 0,78).

### Verteilung (aktueller Stand)

| Bereich | Fälle |
|---|---|
| Planungsgutachten ZE | 143 (davon 24 Mehrfachgutachten, 8 vage) |
| Planungsgutachten PAR / KFO / KB | 20 / 13 / 6 |
| Mängelgutachten GKV / privat | 26 / 7 |
| PKV-Beratungszahnarzt (PKV, Zusatz, Beihilfe Bund) | 35 |
| **gesamt** | **250** |

| Empfehlung | Fälle |
|---|---|
| einspruch_obergutachten | 100 |
| neuer_antrag_mit_aenderungen | 44 |
| akzeptieren | 29 |
| patient_informieren | 29 |
| nachbesserung_anbieten | 24 |
| einsicht_202_vvg | 12 |
| rueckfrage | 12 |

Gutachter hat recht: ja 94 (38 %), teilweise 23, nein 119, offen 14. Wer handelt: Praxis 216, Patient 34. 80 Fälle enthalten eine erwartete Planänderung. Größte Ähnlichkeit zweier Schreiben: 0,71.

### Was `pruefen.mjs` für die Gutachten-Fälle prüft

- JSON, kein BOM, ids `XG-0000` eindeutig, `nachgestellt: true`, `saeule: "gutachten"`, gültige Werte für Bereich, Kostenträger, Empfehlung, `gutachter_hat_recht`, `wer_handelt`, Schwierigkeit.
- Alle `gutachten_einwand_ids` existieren, sind Gutachten-Einwände, passen in Bereich und Kostenträger zum Fall; leer nur bei `rueckfrage`.
- Alle `gutachter_aenderung_ids` existieren, gehören zu einem der Gutachten-Einwände und erfüllen die Vorbedingungen (Planart, Registerstatus, Gutachtenergebnis, Befund vorher am Zahn).
- Jede Operation stammt aus einer genannten Gutachteränderung, passt zu deren Schablone, hat keine offenen Platzhalter (außer mit `offen`), setzt **nie** Zeile R, Regelversorgung oder Festzuschüsse, betrifft einen Zahn bzw. eine Liste, die im Plan steht, und der Zahn steht im Gutachtentext. `neuer_antrag_mit_aenderungen` hat immer Operationen; bei „Gutachter hat nicht recht“ gibt es keine.
- Mehrfachgutachten: Gesamtempfehlung folgt der Rangfolge der Teile.
- Belege existieren, keiner ist `unsicher`; keine VVG/MB/KK-Belege bei Beihilfe, keine PKV-/Beihilfe-Belege bei GKV.
- Plan: FDI-Nummern, bekannte Befund- und TP-Kürzel, Festzuschuss-Befunde passend zu Befund und klinischen Angaben (siehe oben).
- Daten in 2025–2026, Plan vor Gutachten, Zugang nicht vor Datum.
- Text: 50–400 Wörter; Sperrliste der ersten Säule plus gesetzliche Krankenkassen und reale KZV-Bezeichnungen; kein Arztname außer „Dr. Muster“; keine Personennamen nach „Frau“/„Herr“; Absender im Text; zitierte Paragraphen (auch SGB V) existieren in `recht.jsonl`; keine Aktenzeichen.
- Alle Gutachten-Einwände kommen vor (sonst Warnung); keine Fast-Dubletten (Jaccard ab 0,85).

## Grenzen

- Die Schreiben sind sinngemäß typischen Formulierungen nachgebildet, nicht echten Bescheiden. Die Formulierungen in `einwaende.jsonl` sind selbst „sinngemäß, nicht aus echten Bescheiden“.
- Häufigkeiten sind Erfahrungswerte, keine Statistik (siehe „Bekannte Lücken“ in `../wissen/README.md`).
- Beträge sind amtlich nachgerechnet; Labor- und Materialkosten bleiben frei gewählt.
- Gutachten-Fälle: Der Text ist dem Stil von Vordruck 6b/6c nachgebildet, nicht dem amtlichen Formular. Einige Gutachteränderungen sind in der Wissensbasis `unsicher` (z. B. GA-ZE-TELESKOP-NICHT, GA-ZE-STIFT-GEGOSSEN-NICHT); sie werden als erwartete Operation verwendet, aber nie als Beleg. Gleiches gilt für die Gutachten-Einwände GE-ZE-STIFTAUFBAU, GE-ZE-GESAMTPLANUNG, GE-MG-URSACHE-NICHT-MANGEL, GE-MG-OKKLUSION und GE-BZ-ROENTGEN-KEINE-INDIKATION.
- Die `kernaussage` ist ein Bewertungsmaßstab, kein Textbaustein. Auch sie ist keine Rechtsberatung.
