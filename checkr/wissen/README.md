# CheckR-Wissensbasis

Stand: 30.11.2026

## Zweck

Diese Wissensbasis ist die Grundlage für CheckR. CheckR ist ein geplanter Agent. Er soll zwei Arten von Schreiben entwerfen:

- fachliche Stellungnahmen der Zahnarztpraxis, wenn private Krankenversicherer (PKV), Beihilfestellen oder Zahnzusatzversicherer eine Zahnarztrechnung kürzen;
- Briefe an Patienten in einfacher Sprache.

Seit dem 30.11.2026 gibt es eine **zweite Säule „Gutachten und Konter“**: Einwände von Gutachtern (GKV-Planungsgutachten, Mängelgutachten, Beratungszahnärzte von PKV, Beihilfe und Zusatzversicherung), die passenden Gegenargumente und Verfahrenswege sowie maschinell anwendbare Planänderungen für PlanR (`gutachter_aenderungen.jsonl`).

Ein lokales Sprachmodell (LLM) ruft die Einträge ab. Deshalb ist jeder Eintrag eine eigene JSON-Zeile mit festen Feldern, eigener Quelle und eigener Sicherheitsstufe.

Alle Inhalte stammen aus den fünf Recherche-Notizen in `F:/PlanR/checkr/research_notes/Ablehnungen Zahnarztrechnungen PKV Beihilfe/`:

- `einwaende_pkv.md`
- `rechtsgrundlagen.md`
- `urteile.md`
- `beihilfe_zusatz_wege.md`
- `positionen_begruendungen.md`

Hinzu kommt der amtlich heruntergeladene Volltext der Beratungsforum-Beschlüsse (Oktober 2023). Er diente nur dazu, die Kurzthemen der Beschlüsse zu prüfen. Neue Webrecherche fand dabei nicht statt.

**Nachtrag 30.11.2026:** `gebuehren.jsonl` sowie die neuen Wortlaute in `recht.jsonl` und die überarbeiteten Einträge in `fristen_verfahren.jsonl` stammen aus amtlichen Quellen, die an diesem Tag abgerufen wurden: gesetze-im-internet.de (XML-Downloads von GOZ, GOÄ, VwGO, BBhV, BGB, VVG, RDG, BeamtStG, BBG, SGB V), gesetze-bayern.de, recht.nrw.de und landesrecht-bw.de bzw. das Gesetzblatt BW. Bundesrecht wurde maschinell aus dem XML übernommen, nicht abgetippt. Für die RDG-Frage kamen der BGH-Volltext VII ZR 190/22, die BSG-Seite zu B 9 SB 2/18 R und eine BZÄK-Stellungnahme hinzu (siehe `F-RDG-PRAXIS`).

**Nachtrag 30.11.2026 (Säule „Gutachten und Konter“):** Grundlage sind die vier Notizen in `F:/PlanR/checkr/research_notes/Gutachten und Konter/` (`kasse_planungsgutachten.md`, `maengelgutachten.md`, `pkv_beratungszahnarzt.md`, `planr_planformat.md`). Am selben Tag neu abgerufen und gelesen:

- gesetze-im-internet.de, XML-Downloads (SGB V Stand 6.10.2026, SGG Stand 22.10.2026, VVG Stand 26.5.2026) für §§ 13 Abs. 3a, 27 Abs. 1, 28 Abs. 2, 29 Abs. 1, 87 Abs. 1c, 136a Abs. 4 SGB V, § 84 SGG, § 213 VVG – maschinell übernommen und mit der HTML-Lesefassung abgeglichen (gleich);
- G-BA (g-ba.de, aktuelle Fassungen laut Richtlinienseite): Zahnersatz-Richtlinie (zuletzt geändert 18.02.2016, in Kraft 04.05.2016), Festzuschuss-Richtlinie (zuletzt geändert 05.12.2025, in Kraft 01.01.2026), PAR-Richtlinie (zuletzt geändert 19.12.2024), dazu Kieferorthopädie-Richtlinien (Datei 2003) und Behandlungsrichtlinie (zuletzt geändert 16.12.2021);
- BMV-Z: Anlage 6 (GKV-Spitzenverband, Stand 01.04.2025) und die Gesamtausgabe der KZBV (Stand 01.07.2025) mit den Anlagen 1, 4, 5, 13, 15b und § 29.

Nicht abrufbar: das AWMF-Register (Bot-Schutz) – Leitlinien-Angaben stammen deshalb nur aus den Notizen.

**Nachtrag 30.11.2026 (Lückenschluss):** Am selben Tag zusätzlich gelesen: Webseiten, Rundschreiben, Vereinbarungen und Formulare der KZVen zum Einspruchsweg Zahnersatz (17 Einträge `F-KZV-<Land>-ZE-EINSPRUCH`); die Leitlinien-PDFs 083-015, 083-025, 083-026 und 007-007 direkt vom AWMF-Server (die Register-Seiten selbst bleiben wegen Bot-Schutz unlesbar) und die Leitlinienseite der DG PARO; die BSG-Entscheidung B 1 KR 9/18 R auf bsg.bund.de; Volltexte von B 6 KA 9/16 R, B 6 KA 5/14 R und BGH VI ZB 59/12 über gesetze.co (nicht amtlich, daher `nur_sekundaerquelle`); OLG Karlsruhe 12 U 127/12 bei IWW/Haufe; die BaFin-Seite „Bei der BaFin beschweren“; der Volltext der Zahnersatz-Richtlinie (Suche nach Stift-Kriterien und Wirtschaftlichkeit).

**Wichtig:** Kein Eintrag ist Rechtsberatung. Alle Textbausteine sind Entwürfe und müssen vom Zahnarzt geprüft werden.

## Dateien

| Datei | Einträge | Inhalt |
|---|---|---|
| `recht.jsonl` | 254 | Neu (55): Wortlaute SGB V §§ 13 Abs. 3a, 27 Abs. 1, 28 Abs. 2, 29 Abs. 1, 87 Abs. 1c, 136a Abs. 4, SGG § 84, VVG § 213; Zusammenfassungen (`art: "zusammenfassung"`, ids `R-BMVZ-…`, `R-ZERL-…`, `R-FZRL-…`, `R-PARRL-…`, `R-KFORL-B2`, `R-BEHRL-ROE-AUFBISS`, `R-MBKK-9-3`) von BMV-Z (§§ 4, 29; Anlagen 1, 4, 5, 6, 13, 15b) und G-BA-Richtlinien mit kurzen Zitaten. Bisher (199): Amtliche Wortlaute je Absatz: GOZ §§ 1–12, GOÄ §§ 1, 2, 4, 5, 6, 12, VVG §§ 14, 15, 19–22, 86, 192, 197, 202, BBhV §§ 6, 14, 15, 15a, 15b, 16, 17, 46, 54, BayBhV §§ 7 (Auszug), 8, 14, 15, 16, 17, 48 Abs. 6, BayBG Art. 96 Abs. 3a, AGVwGO Bayern Art. 12, BVO NRW (Auszüge, u. a. § 4 Abs. 2 a–d, § 13 Abs. 1a und 3, Anlage 7 Teil B Nr. 2, 5, 27, 28, 32), LBG NRW § 103 Abs. 1, JustG NRW § 110 (Auszug), BVO BW §§ 2 Abs. 3, 5 Abs. 3, 11, 64 Abs. 12, 66 Abs. 4, AGVwGO BW § 15 Abs. 1, VwGO §§ 58, 68, 70, 74, BeamtStG § 54 Abs. 2, BBG § 126 Abs. 2, SGB V §§ 55, 56 (Abs. 1–2), RDG §§ 1–3, 5 und BGB §§ 195, 199, 630a–c, 630g. Dazu die MB/KK 2009, nur als eigene Zusammenfassung. |
| `urteile.jsonl` | 122 | Neu (26): BSG, LSG, SG, BGH, OLG, AG zu Genehmigungsfiktion, Mängeln, Nachbesserung, Regress, Einsicht nach § 202 VVG, Untersuchung nach § 9 Abs. 3 MB/KK und Kosten von Privatgutachten. Bisher: Alle Entscheidungen aus den Notizen, mit Gericht, Datum, Aktenzeichen, Ergebnis, Leitsatz in eigenen Worten und Prüfstatus. |
| `beschluesse.jsonl` | 62 | Beschlüsse 1–62 des Beratungsforums für Gebührenordnungsfragen. Nr. 45 ist aufgehoben. Alle in eigenen Worten. |
| `kommentare.jsonl` | 28 | Positionen von BZÄK, PKV-Verband, Kammern, Fachpresse, BVA und Verbraucherzentrale. Alle in eigenen Worten. |
| `positionen.jsonl` | 37 | Strittige GOZ- und GOÄ-Nummern: typische Einwände, Häufigkeits- und Nebeneinander-Regeln, anerkannte patientenbezogene Faktorgründe. |
| `einwaende.jsonl` | 41 | Einwandkatalog (der Kern): wann der Einwand berechtigt ist, Gegenargumente mit Belegen, Empfehlung. |
| `beihilfe.jsonl` | 38 | Beihilferegeln für Bund, NRW, Bayern und Baden-Württemberg nebeneinander. |
| `fristen_verfahren.jsonl` | 60 | Neu (17): Einspruchsweg Zahnersatz je KZV-Bezirk (`F-KZV-<Land>-ZE-EINSPRUCH`, Land = BW, BY, BE, BB, HB, HH, HE, MV, NI, NR, WL, RP, SL, SN, ST, SH, TH) mit `kzv_bezirk` und `weg_je_kassenart`; `F-PKV-BAFIN` jetzt belegt. Davor (43): Neu (18, ids `F-GA-…`, `F-GKV-…`, `F-MG-…` u. a.): Einspruch 1 Monat je Bereich, Obergutachten-Kosten, 6/4-Wochen-Fristen, Genehmigungsfiktion, Widerspruch SGG, neuer Antrag, Mängelgutachten 24/36 Monate, Gewähr 2 Jahre, Nachbesserung/Regress, § 213 VVG, § 9 Abs. 3 MB/KK, Kammergutachter, Mängel privat, Beihilfe-KFO-Gutachten; `F-PKV-202` um BGH IV ZR 418/02 ergänzt. Bisher: Fristen und Verfahrenswege, darunter Widerspruch/Klage je Land, Antragsfristen Bund/NRW/Bayern/BW und die RDG-Frage (`F-RDG-PRAXIS`). |
| `gebuehren.jsonl` | 247 | Gebührenverzeichnisse: alle 215 GOZ-Nummern (Anlage 1) mit Leistungsbeschreibung, Abrechnungsbestimmungen, Punktzahl und Beträgen; 9 Allgemeine Bestimmungen der GOZ-Abschnitte; 20 ausgewählte GOÄ-Nummern; Vorbemerkung und Allgemeine Bestimmungen der GOÄ-Abschnitte B und O. |
| `textbausteine.jsonl` | 31 | Bausteine für Schreiben an Kostenträger und an Patienten; neu (8): Stellungnahme an Gutachter, Einspruch (Obergutachten/Prothetik-Einigungsausschuss), Begleittext neuer Antrag, Begründungsbausteine Mängelgutachten, Angebot kostenfreier Nachbesserung, Muster Widerspruch Patient → Kasse, Muster Einsicht § 202 VVG mit Gutachtername, Gutachten-Erklärung in einfacher Sprache. Alle mit Status „entwurf, vom Zahnarzt zu prüfen“. |
| `glossar.jsonl` | 51 | Begriffe; neu (19) u. a. Planungsgutachten, Obergutachten, Mängelgutachten, Prothetik-Einigungsausschuss, Genehmigungsfiktion, Vordruck 6a/6b/6c, Nachbesserungsrecht, Gewähr, Befundklasse; `G-BERATUNGSZAHNARZT` erweitert. |
| `gutachten_einwaende.jsonl` | 55 | **Neu.** Einwandkatalog der Gutachter: 35 Planungsgutachten Kasse (ZE 25 inkl. Verfahren, PAR 6, KFO 3, KB 1), 9 Mängelgutachten (GKV 7, privat 2), 11 Beratungszahnarzt (PKV/Beihilfe/Zusatz). 51 davon normgestützt (`norm_gestuetzt`). |
| `gutachter_aenderungen.jsonl` | 34 | **Neu.** Maschinell anwendbare Planänderungen für PlanR (Format aus `planr_planformat.md`): Ablauf-Eintrag `GA-ABLAUF-GUTACHTEN`, die 14 durchgerechneten Beispiele (15 Einträge, Nr. 14 = KFO + KB) und 18 weitere Auflagen. |
| `leitlinien.jsonl` | 6 | AWMF-Leitlinien, nur Zusammenfassung: 083-043 (PAR Stadium I–III, abgelaufen 11/2025, kein Nachfolger gefunden), 083-056 (PAR Stadium IV, neu, nur DG-PARO-Angabe), 083-015 (Diabetes und Parodontitis, gültig bis 07/2029), 083-025 (Implantate bei Diabetes, gültig bis 12/2027), 083-026 (Implantate unter Antiresorptiva, neu, gültig bis 03/2031), 007-007 (Wurzelspitzenresektion, neu, abgelaufen 07/2025, in Überarbeitung). |
| `versicherer.jsonl` | 2 | Nur Einträge, die eine Quelle der Notizen mit einem namentlich genannten Versicherer verbindet (siehe unten). |
| `pruefen.mjs` | – | Prüfskript (siehe unten). |

## Grundfelder (in jedem Eintrag)

| Feld | Typ | Bedeutung |
|---|---|---|
| `id` | Text | Feste, eindeutige Kennung mit Präfix (siehe Schema der ids). |
| `art` | Text | Eintragsart, z. B. `gesetz_wortlaut`, `zusammenfassung`, `urteil`, `beschluss_beratungsforum`, `kommentar`, `position`, `einwand`, `beihilfe_regel`, `frist_verfahren`, `textbaustein`, `glossar`, `versicherer`. |
| `titel` | Text | Kurzer Titel. |
| `kurz` | Text | Ein bis zwei Sätze. Dieses Feld eignet sich zum Einbetten und Abrufen. |
| `text` | Text | Voller Inhalt: bei `gesetz_wortlaut` der amtliche Wortlaut, sonst eigene Worte. |
| `quelle_name` | Text | Name der Quelle. |
| `quelle_url` | Text | Adresse der Quelle. Leer ist nur in `textbausteine` und `glossar` erlaubt. |
| `stand_datum` | Text | Stand der Quelle oder Abrufdatum (JJJJ-MM-TT, JJJJ-MM oder JJJJ). |
| `sicherheit` | Text | `belegt`, `nur_sekundaerquelle` oder `unsicher`. |
| `einwand_ids` | Liste | Verweise auf Einwände. In `recht`, `urteile`, `beschluesse`, `kommentare`, `positionen` und `fristen` sind es Rückverweise. Sie entstehen aus den Belegen der Einwände. |
| `gebuehren_nr` | Liste | z. B. `["GOZ 2197"]` oder `["GOÄ 5298"]`. Analognummern stehen ohne „a“. |
| `tags` | Liste | Schlagworte in Kleinschreibung, ohne Umlaute. |

Bedeutung der Stufen in `sicherheit`:

- `belegt`: Die Notizen haben die Primärquelle oder die amtliche Quelle gelesen.
- `nur_sekundaerquelle`: Fachpresse, Kammer-Datenbank, PKV-Verband, Anwaltsseite oder Aggregator.
- `unsicher`: Nur ein Suchtreffer, die Notizen widersprechen sich, oder der Punkt ist ausdrücklich „nicht geprüft“.

## Zusatzfelder je Datei

- **recht**: `norm`, `paragraph`, `absatz`, `fassung`. Optional: `hinweis` und `hinweis_satznummern`. In Bayern stehen die Satznummern als vorangestellte Ziffern im Text, z. B. „1Beihilfefähig“.
- **urteile** (optional `fehler`: Az. existiert, aber Inhalt oder Zuordnung war falsch – nicht als Beleg verwenden):
  - `gericht`, `datum` (JJJJ-MM-TT oder `unbekannt`), `aktenzeichen` (zeichengenau aus den Notizen), `entscheidungsart`, `fundstelle`;
  - `ergebnis` und `ergebnis_hinweis`, `leitsatz_eigene_worte`, `einwandtyp_laut_quelle`;
  - `verifiziert` (Wahrheitswert) und `verifiziert_hinweis`;
  - `veraltet` (Wahrheitswert) und `veraltet_grund`;
  - `vorinstanzen` (Liste aus Gericht, Datum, Aktenzeichen), `weitere_quellen`.
- **beschluesse**: `nummer`, `thema`, `inhalt_eigene_worte`, `analog_empfehlung_pkv_beihilfe`, `wirkung` (`pro_praxis`, `contra_praxis` oder `neutral`), `verbindlichkeit`, `hinweis`, `aufgehoben`, `urteil_ids`, `weitere_quellen`.
- **kommentare**: `urheber`, `perspektive` (`zahnaerzteschaft`, `kostentraeger`, `konsens`, `verbraucher` oder `gemischt`), `beschluss_ids`, `urteil_ids`, optional `weitere_quellen`.
- **positionen**:
  - `nummer`, `leistung_kurz`, `typische_einwaende`;
  - `regeln` mit den Teilen `haeufigkeit`, `nebeneinander` und `sonstiges`;
  - `anerkannte_faktor_gruende` (nach den BZÄK-Listen „Zusätzlicher Aufwand“, in eigenen Worten);
  - `beschluss_ids`, `urteil_ids`, `kommentar_ids`.
- **einwaende**:
  - `einwand_typ`, `kostentraeger` (Werte aus `PKV`, `Beihilfe`, `Zusatz`);
  - `typische_formulierung_versicherer` (sinngemäß, nicht aus echten Bescheiden);
  - `wann_berechtigt`: Wann die Praxis korrigieren soll, statt zu widersprechen;
  - `gegenargumente` (Liste aus `argument` und `belege`);
  - `recht_ids`, `urteil_ids`, `beschluss_ids`, `kommentar_ids`, `positions_ids`, `textbaustein_ids`;
  - `empfehlung` (`widersprechen`, `korrigieren`, `patient_informieren` oder `pruefen`);
  - `benoetigte_unterlagen`, `adressat_hinweis`, `haeufigkeit_hinweis`.
- **beihilfe**: `land` (`Bund`, `NRW`, `Bayern` oder `Baden-Württemberg`), `thema`, `regel`, `recht_ids`, `urteil_ids`, `kommentar_ids`.
- **fristen_verfahren**: `kostentraeger`, `frist`, `wer_handelt`, `recht_ids`, `urteil_ids`. Optional: `weitere_quellen`, `sicherheit_hinweis` (warum die Stufe so gewählt ist). Nur bei `F-KZV-…`: `kzv_bezirk` (Name) und `weg_je_kassenart` (Objekt: Kassenart bzw. Kassengruppe → Weg). Steht dort „nicht belegt“ oder „vermutlich“, ist dieser Teil trotz `sicherheit` des Eintrags nicht gesichert.
- **gebuehren** (`art: "gebuehr"`):
  - `verzeichnis` (`GOZ` oder `GOÄ`), `nummer` (Text, z. B. `"0010"` oder `"5004"`), `abschnitt` (Buchstabe und Titel), bei GOÄ zusätzlich `unterabschnitt`;
  - `leistungsbeschreibung` (amtlicher Wortlaut; bei Teilleistungen mit der amtlichen Zwischenüberschrift, die auch in `zwischenueberschrift` steht);
  - `abrechnungsbestimmungen` (Liste, amtlicher Wortlaut, so wie sie im Verzeichnis **hinter dieser Nummer** stehen; sie können mehrere Nummern betreffen, z. B. stehen die Bestimmungen zu 2200–2220 hinter 2220);
  - `in_bestimmungen_von` (maschinell: Nummern, in deren Abrechnungsbestimmungen diese Nummer genannt wird oder in einem Bereich „X bis Y“ liegt);
  - `punktzahl` (ganze Zahl oder `null`, wenn das Verzeichnis keine nennt, z. B. 0120, 2230, 2240, 5050, 5060, 5240, GOÄ 5298), `punktwert_cent`;
  - Beträge in Euro: GOZ `betrag_1_0`, `betrag_2_3`, `betrag_3_5`; GOÄ `betrag_1_0` und je nach Gebührenrahmen `betrag_2_3`/`betrag_3_5`, `betrag_1_8`/`betrag_2_5` (Abschnitte A, E, O) oder `betrag_2_3`/`betrag_2_5` (Höchstsatz 2,5 laut Vorbemerkung, z. B. GOÄ 2); `null`, wenn keine Punktzahl;
  - `nur_einfacher_satz` (Wahrheitswert: laut Bestimmung nur 1,0-fach berechnungsfähig, z. B. 0110, 0500–0530, GOÄ 5377 – die höheren Beträge sind dann rein rechnerisch), `betrag_hinweis`;
  - `gebuehrenrahmen` und `goz_6_2` (nur GOÄ: maschineller Abgleich des Abschnitts mit der Liste in § 6 Abs. 2 GOZ: `ja`, `nein` oder die Einschränkung als Text), `hinweis_zahnarzt`;
  - `positions_ids`, `recht_ids`, `fassung`.
- **gebuehren** (`art: "gebuehr_abschnitt_bestimmungen"`): `verzeichnis`, `abschnitt`, `fassung`; `text` ist der amtliche Wortlaut der Allgemeinen Bestimmungen bzw. der GOÄ-Vorbemerkung.
- **textbausteine**:
  - `status` (immer „entwurf, vom Zahnarzt zu prüfen“), `zielgruppe` (`versicherer`, `beihilfe` oder `patient`);
  - `baustein_typ`, `platzhalter` (Liste der `{PLATZHALTER}` im Text), `belege`;
  - `rdg_hinweis`, optional `hinweis_fuer_praxis`.
- **glossar**: `begriff`, `synonyme`, `siehe_ids`.
- **Rückverweis `gutachten_einwand_ids`** (alle Dateien): entsteht maschinell aus den Verweisen und Belegen der Einträge in `gutachten_einwaende.jsonl`; das Prüfskript verlangt, dass er vollständig ist.
- **textbausteine**, neue Werte für `zielgruppe`: `gutachter`, `kzv_kzbv`, `krankenkasse`.
- **gutachten_einwaende** (`art: "gutachten_einwand"`):
  - `bereich` (`planungsgutachten_kasse`, `maengelgutachten`, `beratungszahnarzt_pkv`), `teilbereich` (z. B. `ZE`, `PAR`, `KFO`, `KB`, `privat`, `PKV`, `Beihilfe`);
  - `einwand_typ` (eindeutig), `kostentraeger` (Werte aus `GKV`, `PKV`, `Beihilfe`, `Zusatz`, `Privatpatient`);
  - `typische_formulierung_gutachter` (sinngemäß, nicht aus echten Gutachten), `wann_berechtigt`, `gegenargumente` (Liste aus `argument` und `belege`, jeweils mit mindestens einem Beleg);
  - `recht_ids`, `urteil_ids`, `leitlinie_ids` (maschinell um die Belege ergänzt), `einwand_ids` (verwandte PKV-Einwände), `textbaustein_ids`, `gutachter_aenderung_ids`;
  - `empfehlung` (`einspruch`, `neuer_antrag`, `korrigieren`, `nachbessern`, `widersprechen`, `patient_informieren`, `pruefen`);
  - `verfahrensweg` (z. B. Einspruch 1 Monat, neuer Antrag nach Anlage 15b Nr. 1.5, Einsicht § 202 VVG), `wer_handelt` (`Praxis` oder `Patient`);
  - `benoetigte_unterlagen`, `sicherheit_hinweis`, `norm_gestuetzt` (Wahrheitswert: mindestens ein `R-`-Beleg).
- **gutachter_aenderungen** (`art: "gutachter_aenderung"`, für den Ablauf `"gutachter_ablauf"`):
  - `bereich` (`ZE`, `PAR`, `KFO`, `KB`, `alle`), `auflage_typ`, `ausloeser` (Beispielsätze mit `{platzhaltern}`), `parameter`, `vorbedingung`;
  - `operationen`: Liste im Format `KiSchritt` (`ZE/HKP/src/planKi.ts`), jede mit Feld `op`. Heute vorhanden: `zahn`, `schalter`, `hinzu`, `setze`, `weg`, `zurueck`. Alles andere (`klinisch`, `weitere`, `status`, `aufgabe`, `feld`, `unversorgt`, `verwaltung`, `gutachten`, `keine`, `kopie_als_aenderungsantrag`, `auflagen_anwenden`) und Zusätze wie `nur_wenn` oder `je` tragen `"neu": true`;
  - `folgen`, `rueckfrage_wenn`, `beleg_ids`, `status` (immer `entwurf`), optional `sicherheit_hinweis`.
  - **Regel:** Keine Operation setzt Zeile R, `zeileR` oder Festzuschuss-Befunde. Geändert werden nur Zeile B (Befund), TP, `klinisch`, `weitere`, `unversorgt`, `verwaltung`; danach rechnet die Engine neu (`neuRechnen`). Ist `befundFehler(plan)` danach nicht leer, wird nicht gespeichert, sondern zurückgefragt.
- **leitlinien** (`art: "leitlinie"`): `register_nr` (AWMF, Format 000-000), `klasse`, `stand`, `gueltig_bis`, `gueltigkeit_hinweis`, optional `recht_ids`, `weitere_quellen`. Nur Zusammenfassung, kein Leitlinientext.
- **versicherer**: `name`, `sparte`, `belegte_aussagen`, `verhalten_belegt` (Wahrheitswert), `recht_ids`.

### Ergebnis bei Urteilen

`ergebnis` ist aus Sicht der abrechnenden Praxis bewertet:

- `fuer_zahnarzt_patient`: Die Abrechnung bzw. der Erstattungsanspruch der Praxis- oder Versichertenseite wurde bestätigt.
- `fuer_versicherer`: Die Position des Kostenträgers oder des Zahlungspflichtigen setzte sich durch. Dazu zählt auch der Fall, dass ein Patient gegen den Zahnarzt gewann (z. B. AG Bremen, BGH III ZR 106/97).
- `gemischt`: teils, teils.
- `offen`: **Erweiterung gegenüber der Vorgabe.** Die Notizen nennen das Ergebnis nicht oder haben es nicht geprüft, oder es handelt sich um einen Verfahrensbeschluss. Ein Ergebnis zu erfinden wäre falsch gewesen. `offen`-Urteile nicht als Beleg für eine Richtung verwenden.

`verifiziert: true` steht nur dort, wo die Notizen „verifiziert“ sagen. Bezieht sich das nur auf Aktenzeichen und Datum, steht das in `verifiziert_hinweis`.

Stand der Nachprüfung (30.11.2026, Angaben des Koordinators nach Prüfung von `urteile.jsonl`):

- **BVerwG 5 C 8.19**: belegt; Urteil vom 05.03.2021, Thema Lingualretainer.
- **BVerwG 5 C 11.19**: belegt.
- **AG Köln 116 C 110/02**: Das Datum ist der 30.06.2003 (nicht 2023).
- **VGH Bayern 24 B 20.549**: belegt.
- **OLG Düsseldorf I-13 U 19/24**: Datum 24.06.2025.
- **BGH IV ZR 110/11** und **OLG Nürnberg 8 U 861/17**: Der bisher erfasste Inhalt ist falsch. **Nicht verwenden.**
- **BGH III ZR 117/06** betrifft die Fälligkeit nach der GOÄ.
- **BGH IV ZR 131/05**: Eine Feststellungsklage zum KFO-Heil- und Kostenplan ist zulässig.
- Weiter unsicher: LG Mannheim 1 S 141/05.
- Nachprüfung 30.11.2026 (Säule Gutachten): **BSG B 1 KR 9/18 R** belegt (bsg.bund.de); **B 6 KA 9/16 R**, **B 6 KA 5/14 R** und **BGH VI ZB 59/12** im Volltext gelesen (`nur_sekundaerquelle`; 5/14 R: Kosten grundsätzlich Kasse, bei vom Zahnarzt zu vertretenden Mängeln nach Ermessen der KZV beim Zahnarzt); **OLG Karlsruhe 12 U 127/12** betrifft die Vorvertraglichkeit, nicht den Verweis auf eine billigere Alternative – Feld `fehler`, Verweis aus `GE-BZ-GUENSTIGERE-ALTERNATIVE` entfernt.

Maßgeblich sind die Felder `verifiziert`, `veraltet` und `sicherheit` in `urteile.jsonl`.

## Schema der ids

| Präfix | Datei | Beispiel |
|---|---|---|
| `R-` | recht | `R-GOZ-5-2` (GOZ § 5 Abs. 2), `R-VVG-202`, `R-BVONRW-4-2-b`, `R-MBKK-5-2` |
| `U-` | urteile | `U-BGH-IV-ZR-278-01`, `U-BVERWG-2-C-10-92` |
| `B-` | beschluesse | `B-05`, `B-62` |
| `K-` | kommentare | `K-BZAEK-BEGRUENDUNG` |
| `P-` | positionen | `P-GOZ-2197` |
| `E-` | einwaende | `E-FAKTOR-BEGRUENDUNG` |
| `BH-` | beihilfe | `BH-BW-IMPLANTATE` |
| `F-` | fristen_verfahren | `F-PKV-192-8` |
| `T-` | textbausteine | `T-GEGEN-ANALOG` |
| `G-` | glossar | `G-SCHWELLENWERT` |
| `V-` | versicherer | `V-CONTINENTALE` |
| `GZ-` | gebuehren | `GZ-GOZ-2197`, `GZ-GOAE-5004`, `GZ-GOZ-ABSCHNITT-K`, `GZ-GOAE-ABSCHNITT-O`, `GZ-GOAE-VORBEMERKUNG` |
| `GE-` | gutachten_einwaende | `GE-ZE-PFEILER-NICHT-ERHALTUNGSWUERDIG`, `GE-MG-FRIST-ABGELAUFEN`, `GE-BZ-AKTENSTELLUNGNAHME` |
| `GA-` | gutachter_aenderungen | `GA-ZE-X-STATT-ERHALT`, `GA-ABLAUF-GUTACHTEN` |
| `L-` | leitlinien | `L-AWMF-083-043` |

In `recht.jsonl` neu: `R-SGBV-13-3a`, `R-SGG-84-1`, `R-VVG-213-1` (Wortlaut); `R-BMVZ-A6-5` (BMV-Z Anlage 6 §§ 5–5b), `R-ZERL-11` (Zahnersatz-Richtlinie Nr. 11), `R-FZRL-B2` (Festzuschuss-Richtlinie Befundklasse 2), `R-PARRL-4` (PAR-Richtlinie § 4) – Zusammenfassungen.

## Beträge im Gebührenverzeichnis (Formel)

Grundlage ist § 5 Abs. 1 GOZ (`R-GOZ-5-1`) bzw. § 5 Abs. 1 GOÄ (`R-GOAE-5-1`):

- Betrag = Punktzahl × Punktwert × Steigerungsfaktor.
- Punktwert GOZ: **5,62421 Cent**. Punktwert GOÄ: **5,82873 Cent**.
- Gerundet wird erst nach der Multiplikation mit dem Faktor, kaufmännisch auf volle Cent (unter 0,5 ab, ab 0,5 auf). So schreibt es § 5 Abs. 1 Satz 4 GOZ vor. Die GOÄ spricht im Wortlaut noch von „Bruchteilen eines Pfennigs“ und sagt nichts zur Reihenfolge; die Wissensbasis rechnet dort genauso (Rundung auf Cent nach der Multiplikation).
- Rechnung ganzzahlig, ohne Gleitkomma: Cent = (Punktzahl × 562421 × Faktor·10 + 500000) ganzzahlig geteilt durch 1000000. Beispiel GOZ 0010: 100 × 5,62421 × 2,3 = 1293,57 Cent → 12,94 €.
- Die Beträge sind reine Rechenwerte. Ob ein Faktor über dem Schwellenwert zulässig ist, regeln § 5 Abs. 2 und § 10 Abs. 3 GOZ.

Prüfung beim Aufbau: Alle 215 GOZ-Nummern des amtlichen XML stimmen in Nummer und Punktzahl mit der HTML-Lesefassung auf gesetze-im-internet.de überein (Vollabgleich), 12 Nummern wurden zusätzlich einzeln verglichen (0010, 0500, 0530, 1040, 2197, 2390, 3020, 4070, 5120, 6100, 8000, 9010). Der Abgleich mit dem BZÄK-Kommentar (Nov. 2024, 215 Nummern) ergab gleiche Nummern und Punktzahlen; bei den Euro-Beträgen weicht der Kommentar nur in drei Druckfehlern ab (2160 1,0-fach, 5010 3,5-fach, 6190 1,0-fach) – maßgeblich ist die Formel. Die 20 GOÄ-Punktzahlen stimmen mit der HTML-Lesefassung überein.

ids werden nie umbenannt oder neu vergeben. Ein überholter Eintrag bleibt stehen und wird markiert (`veraltet`, `aufgehoben` oder `hinweis`).

## Quellen und Urheberrecht

- **Amtliche Werke** sind nach § 5 Abs. 1 UrhG gemeinfrei, z. B. Gesetze und Verordnungen. Ihr Wortlaut steht unverändert in `recht.jsonl`. Nur die Zeilenumbrüche sind angepasst. Beim Aufbau wurde jeder Wortlaut maschinell mit der Notiz abgeglichen: Kein Wortlaut weicht ab. Die Lesefassungen auf gesetze-im-internet.de sind nicht die verbindliche Verkündung. In Schreiben zusätzlich die Fundstelle im Bundesgesetzblatt (BGBl.) aus `fassung` nennen.
- **BMV-Z und G-BA-Richtlinien**: Ob sie amtliche Werke nach § 5 UrhG sind, wurde nicht abschließend geprüft (G-BA-Richtlinien sind im Bundesanzeiger veröffentlichte Normsetzung, der BMV-Z ein Vertrag der Selbstverwaltung). Deshalb stehen sie nur als eigene Zusammenfassung mit kurzen Zitaten und Fundstelle (Nummer, Paragraph) drin (`art: "zusammenfassung"`, `sicherheit: "belegt"`, weil der Primärtext gelesen wurde).
- **MB/KK** sind ein Verbandsmuster und kein amtliches Werk. Deshalb stehen sie nur als eigene Zusammenfassung mit Link drin (`art: "zusammenfassung"`). Maßgeblich sind immer die AVB des Patienten.
- **Kommentare und Fachtexte** sind nur in eigenen Worten zusammengefasst: BZÄK-Kommentar, PKV-Kommentierung, Kammern, Fachpresse und Beratungsforum-Beschlüsse. Es gibt keine längeren wörtlichen Zitate. Übernommen sind nur kurze amtliche Rechnungstexte, die verpflichtend sind (PAR-Pflichtangaben), und kurze Stichworte.
- **Leitsätze** von Urteilen sind in eigenen Worten formuliert.
- Es gibt keine erfundenen Statistiken, Aktenzeichen, Beschlussnummern oder Gesetzeswortlaute. Was die Notizen nicht belegen, steht als `unsicher` drin oder fehlt.
- Es gibt keine Patientendaten. Textbausteine arbeiten mit `{PLATZHALTERN}`. Die Beispiele für Faktorgründe sind allgemein formuliert.

## Hinweise für CheckR (Abruf und Anwendung)

1. Erst den Einwand bestimmen (`einwaende.jsonl`). Dann `wann_berechtigt` prüfen.
   - Ist der Einwand berechtigt, empfiehlt CheckR die Korrektur der Rechnung und keine Stellungnahme (`T-KORREKTUR-ALLGEMEIN`).
   - Spricht ein Beratungsforum-Beschluss gegen die Praxis (`wirkung: contra_praxis`), gilt dasselbe.
2. Belege nur aus `gegenargumente[].belege` verwenden. `sicherheit` beachten:
   - `unsicher` nie als Beleg in einem Schreiben verwenden;
   - `nur_sekundaerquelle` nur vorsichtig formulieren.
3. Bei Beihilfe das Land bestimmen (`beihilfe.jsonl`). Die Regeln weichen stark voneinander ab.
4. Tarif- und Beihilfekürzungen ändern nichts an der Rechnung (Beschluss 5). Patienten erhalten die Erklärung in einfacher Sprache (`T-PATIENT-*`).
5. Rolle der Praxis: Sie erläutert fachlich ihre eigene Rechnung. Widerspruch, Ombudsmann und Klage führt der Patient selbst. Zur Grenze nach dem Rechtsdienstleistungsgesetz siehe `F-RDG-PRAXIS` (Wortlaute belegt, Anwendung auf Zahnarztpraxen durch keine Entscheidung geklärt, daher `unsicher`) und `T-HINWEIS-RDG`.
6. Gebühren: Leistungstext, Punktzahl und Beträge aus `gebuehren.jsonl` nehmen (`GZ-GOZ-<nr>`), nicht aus dem Gedächtnis. Abrechnungsbestimmungen, die mehrere Nummern betreffen, stehen bei der Nummer, hinter der sie amtlich stehen; `in_bestimmungen_von` zeigt, wo sonst eine Nummer genannt wird. Bei GOÄ-Nummern erst `goz_6_2` prüfen.
7. Fristen: Für Beihilfe zuerst `F-BH-VORVERFAHREN-LAENDER` (Widerspruch oder direkte Klage) und die Antragsfrist des Landes (`F-BH-ANTRAGSFRIST`, `-NRW`, `-BY`, `-BW`).

### Gutachten und Konter (zweite Säule)

8. Erst bestimmen, wer begutachtet hat: GKV-Gutachter nach BMV-Z (Planung oder Mängel) oder Beratungszahnarzt von PKV/Beihilfe/Zusatz. Dann den Einwand in `gutachten_einwaende.jsonl` suchen (`bereich`, `teilbereich`, `einwand_typ`) und `wann_berechtigt` prüfen.
9. Ist die Auflage berechtigt, die passende Planänderung aus `gutachter_aenderung_ids` vorschlagen (Ablauf: `GA-ABLAUF-GUTACHTEN`) – Vorschau vorher/nachher, der Zahnarzt bestätigt, dann neuer Antrag mit Verweis auf die ursprüngliche Antragsnummer (Anlage 15b Nr. 1.5; Anlage 6 § 1 Abs. 6 BMV-Z). Zeile R und Festzuschuss-Befunde nie selbst setzen.
10. Sonst: kollegiale Stellungnahme (`T-GA-STELLUNGNAHME-GUTACHTER`), dann Einspruch des Vertragszahnarztes binnen eines Monats nach Zugang (`T-GA-EINSPRUCH-OBERGUTACHTEN`, `F-GA-EINSPRUCH-ZE`/`-PAR`/`-KFO`). Kostenrisiko beachten (`F-GA-OBERGUTACHTEN-KOSTEN`).
11. **Rollen (RDG):** Den Einspruch gegen das Gutachten gibt der BMV-Z dem Vertragszahnarzt – den legt die Praxis ein. Widerspruch gegen den Bescheid der Kasse (§ 84 SGG), Einsicht nach § 202 VVG, Widerspruch beim Versicherer und Ombudsmann sind Sache des Patienten (`wer_handelt: "Patient"`); die Praxis liefert dafür nur Muster und fachliche Stellungnahmen.
12. Mängelgutachten: zuerst Fristen (24/36 Monate, `F-MG-24-36-MONATE`) und Verfahren prüfen, sofort kostenfreie Nachbesserung anbieten (`T-MG-NACHBESSERUNG-ANGEBOT`).
13. Die Rangfolge „häufigster Einwand“ ist Fachwissen, keine Statistik (`sicherheit_hinweis`).

## So wird die Wissensbasis erweitert

1. Neue Zeile in der passenden `.jsonl` anlegen. Gültiges JSON, UTF-8 ohne BOM, ein Eintrag pro Zeile. Alle Grundfelder ausfüllen.
2. Neue id mit dem richtigen Präfix vergeben. Keine id wiederverwenden.
3. Verweise nur auf vorhandene ids setzen. Bei neuen Einwänden die Rückverweise (`einwand_ids`) in den belegten Einträgen von Hand nachtragen.
4. Ein Aktenzeichen in Einwänden oder Textbausteinen nur verwenden, wenn das Urteil vorher in `urteile.jsonl` steht.
5. Quelle, Stand und `sicherheit` ehrlich angeben. Amtliche Wortlaute nur aus der amtlichen Quelle übernehmen, Kommentare nur in eigenen Worten.
6. `node pruefen.mjs` ausführen. Die Datei muss ohne Fehler durchlaufen (Exitcode 0).

Die Dateien wurden am 30.11.2026 einmalig aus den Notizen erzeugt. Ab jetzt sind die `.jsonl`-Dateien selbst die Quelle.

## Prüfskript

`node pruefen.mjs` (Node.js) prüft Folgendes:

- Jede `.jsonl` lässt sich parsen und hat kein BOM.
- Die Grundfelder sind vorhanden und nicht leer. `quelle_url` darf nur in `textbausteine` und `glossar` leer sein. `sicherheit` hat einen erlaubten Wert.
- Die ids sind über alle Dateien eindeutig und haben das richtige Präfix.
- Jeder Verweis zeigt auf eine vorhandene id. Geprüft werden `einwand_ids`, `recht_ids`, `urteil_ids`, `beschluss_ids`, `kommentar_ids`, `positions_ids`, `textbaustein_ids`, `siehe_ids` und `belege`, auch verschachtelt.
- Jedes Urteil hat Gericht, Datum und Aktenzeichen sowie gültige Werte für `ergebnis`, `verifiziert` und `veraltet`.
- Einwände und Beschlüsse haben gültige Werte für `empfehlung`, `kostentraeger` und `wirkung`.
- Jeder Textbaustein hat den Entwurfsstatus.
- Aktenzeichen-ähnliche Muster in Textbausteinen und Einwänden kommen in `urteile.jsonl` vor (einschließlich Vorinstanzen). Das ist eine reine Datenprüfung per regulärem Ausdruck.
- `gebuehren.jsonl`: id passt zu Verzeichnis und Nummer (`GZ-GOZ-<nr>`, `GZ-GOAE-<nr>`), jede Nummer nur einmal je Verzeichnis, `gebuehren_nr` enthält die eigene Nummer, Punktwert stimmt (5,62421 bzw. 5,82873), `punktzahl` ist eine positive ganze Zahl oder `null`, jedes Betragsfeld ist eine Zahl und gleich dem nach der Formel neu berechneten Wert (ganzzahlige Rechnung), ohne Punktzahl sind die Beträge `null` und `betrag_hinweis` ist gesetzt, `in_bestimmungen_von` nennt nur vorhandene GOZ-Nummern, und die Zahl der GOZ-Nummern ist genau 215.

- Zweite Säule:
  - `gutachten_einwaende.jsonl`: gültige Werte für `bereich`, `kostentraeger`, `empfehlung`, `wer_handelt`; Pflichttexte (`einwand_typ` eindeutig, `typische_formulierung_gutachter`, `wann_berechtigt`, `verfahrensweg`); jedes Gegenargument mit mindestens einem Beleg; `gutachter_aenderung_ids` nur `GA-`; jeder Rückverweis `gutachten_einwand_ids` im Ziel vorhanden; Aktenzeichen-Prüfung wie bei Einwänden.
  - `gutachter_aenderungen.jsonl`: `art`, `bereich`, `status: entwurf`, `ausloeser`, `parameter`/`vorbedingung` als Objekt, `beleg_ids` nicht leer; jede Operation hat ein Feld `op` aus der bekannten Liste; Operationen außerhalb von `KiSchritt` brauchen `"neu": true`; `op: "zahn"` nur mit den Feldern `befund`, `planung`, `brueckeAnfang`, `brueckeEnde`, `werkstoff`, `zahnstatus`; **keine Operation darf Zeile R oder Festzuschuss direkt schreiben** (Schlüssel oder `feld`/`name` wie `r`, `zeileR`, `zeile_r`, `regelversorgung`, `festzuschuss`, `befunde` werden abgelehnt); ZE-Planänderungen müssen eine Rückfrage bei `befundFehler` enthalten.
  - `leitlinien.jsonl`: `register_nr` im Format 000-000, id = `L-AWMF-<register_nr>`, `klasse`, `stand`, `gueltig_bis` gesetzt.
  - Aktenzeichen-Muster für BSG/LSG/SG (z. B. „B 6 KA 15/16 R“) ergänzt.

Das Skript gibt die Zahl der Einträge je Datei aus. Bei Fehlern beendet es sich mit Exitcode 1.

## Versicherer

Die Notizen verbinden nur zwei namentlich genannte Versicherer mit einer Quelle:

- **Continentale:** Ihre AVB bestehen aus den MB/KK und eigenen Tarifbedingungen. Das ist eine Strukturaussage.
- **Allianz:** Eine eigene Informationsseite zu fehlenden Zähnen ist nur als Suchtreffer erfasst und deshalb `unsicher`.

Über das Erstattungsverhalten eines bestimmten Versicherers belegen die Quellen **nichts** (`verhalten_belegt: false`). Die ARAG wird in den Notizen nur ohne eigene Quelle erwähnt und ist deshalb nicht aufgenommen.

## Bekannte Lücken (aus den Gaps-Abschnitten der Notizen)

**Statistik**

- Es gibt keine öffentliche Statistik zur Häufigkeit nach Einwandtyp oder GOZ-Position. Rangfolgen sind Erfahrungswerte und `unsicher`.
- Die Tätigkeitsberichte des PKV-Ombudsmanns 2024 und 2025 wurden nicht im Volltext ausgewertet (PDF 2024: 404).
- Ombudsmann-Statut, BaFin-Beschwerdeverfahren und Umfragen von Kammern oder Abrechnungsdiensten wurden nicht ausgewertet.

**Rechtsprechung**

- Kein BGH-Urteil entscheidet speziell eine GOZ-Position.
- Volltexte bzw. Leitsätze nicht selbst geprüft: III ZR 344/03, III ZR 264/03, IV ZR 244/04, IV ZR 151/90, BVerwG 5 C 11.19, AG Düsseldorf 27 C 3179/14.
- Keine Urteile mit Aktenzeichen zu GOZ 0090, 2030, 4138, 0120 (Laser), 2040 (Kofferdam), zur Corona-Hygienepauschale 3010 analog und zur 9000er-Reihe im PKV-Verhältnis.
- Die BZÄK-Urteilsdatenbank wurde nur auf Seite 1 ausgewertet.
- Keine BVerwG-Entscheidung zu Labor- und Materialkosten (§ 9 GOZ) in der Beihilfe.
- Das Aktenzeichen des VGH Bayern zur Bestätigung von VG München M 17 K 19.6109 fehlt.
- Ob eine Faktorbegründung nachgebessert werden darf, ist uneinheitlich (VGH Bayern 24 B 20.549, BeckRS 2023, 7322).
- Keine Urteile zur Zahnstaffel und zur Wirksamkeit von Wartezeitklauseln (Wortlaut § 197 VVG jetzt in `R-VVG-197-1`).
- Keine BGH- oder OLG-Entscheidung zu § 192 Abs. 8 VVG. Zu § 202 VVG gibt es nur LG/OLG-Entscheidungen.
- BGH III ZR 117/06 (GOÄ-Fälligkeit) und IV ZR 131/05 (Feststellungsklage zum KFO-HKP): Inhalt laut Koordinator geklärt, Einträge in `urteile.jsonl` prüfen.
- RDG: BGH VII ZR 190/22 (Architekt, 09.11.2023), BGH I ZR 88/15 (dort zitiert) und BSG B 9 SB 2/18 R stehen nur im Text von `F-RDG-PRAXIS`, noch nicht in `urteile.jsonl`. Eine Entscheidung zu Schreiben von (Zahn-)Arztpraxen an Versicherer wurde nicht gefunden.
- Rechtsprechung zur Wirkung fehlender wirtschaftlicher Aufklärung (§ 630c Abs. 3 BGB) wurde nicht recherchiert.

**Beratungsforum und Kommentare**

- Beschlüsse nach Nr. 62 (2024–2026) wurden nicht gefunden. Vor Nutzung die aktuelle Liste der BZÄK prüfen.
- Die BZÄK-Originalseiten (bzaek.de) wurden nicht direkt abgerufen. Es ist offen, ob es einen neueren Kommentar (nach November 2024) oder Analogkatalog (nach Oktober 2023) gibt.
- Die PKV-Kommentierung der Analogabrechnungen (29.01.2025) wurde nicht im Volltext ausgewertet.
- Nicht ausgewertet: BZÄK-GOÄ-Kommentar, Informationsblätter von BLZK, ZÄK Westfalen-Lippe und ZÄK Niedersachsen, die LZK-Thüringen-Merkblätter (404) und die kostenpflichtigen IWW-Beispielformulierungen.
- Ohne eigene geprüfte Quelle:
  - Kofferdam 2040, 0060/0065, Ä1/Ä5 neben 0010;
  - 4138 außerhalb der PAR-Analogie, Mehrfachberechnung je Sitzung außer 2030;
  - Verlangensleistungen allgemein, formale Anforderungen an Vereinbarungen im Detail;
  - Indikations- und Fachkunde-Einwände zur DVT, Einzelheiten zu Ä2697;
  - vollständiger § 9-Labortext (BEB/BEL, Eigenlabor), Einmal-Implantatbohrer, Knochenersatzmaterial (KEM).
- Der BZÄK-Text zu 2197 neben 2060 ff. fehlt. Die Ergebnisse von LG Hildesheim, VG Stuttgart, LG Düsseldorf und VG München (2023) sind nicht einzeln geprüft.

**Gesetze und Beihilfe**

- Erledigt am 30.11.2026: GOZ-Gebührenverzeichnis (`gebuehren.jsonl`), §§ 15, 20–22, 197 VVG, §§ 195, 199 BGB, §§ 58, 68, 70, 74 VwGO, §§ 17, 46, 54 BBhV, § 54 Abs. 2 BeamtStG, § 126 Abs. 2 BBG, Art. 12 AGVwGO Bayern, § 15 Abs. 1 AGVwGO BW, § 103 Abs. 1 LBG NRW, § 110 JustG NRW (Auszug), Antragsfristen NRW/Bayern/BW, SGB V §§ 55, 56, RDG §§ 1–3, 5. Die Beihilfe-Länder-Lücke (Funktionsanalyse, KFO, Anwärter) ist laut Koordinator geschlossen.
- **Korrektur:** Die Antragsfrist der Bundesbeihilfe beträgt drei Jahre nach Rechnungsdatum (§ 54 Abs. 1 BBhV), nicht ein Jahr wie in den Notizen.
- **Widerspruch in BW:** § 15 Abs. 1 Satz 2 Nr. 3 AGVwGO BW lässt das Vorverfahren vor Klagen von Beamten bestehen. `BH-BW-WIDERSPRUCH-KLAGE` (Datei `beihilfe.jsonl`) ist trotzdem noch `unsicher` markiert; der Eintrag kann mit `R-AGVWGOBW-15-1` und `F-BH-VORVERFAHREN-LAENDER` nachgeprüft werden.
- Nicht abgerufen:
  - §§ 630d–630f und 630h BGB;
  - VV-BBhV zu Schwellenwert und Analogleistungen sowie Anlage 1 BBhV (Zahnteil);
  - §§ 44, 48, 51 VwVfG (Nichtigkeit, Rücknahme, Wiederaufgreifen) – deshalb bleibt `F-BH-BESTANDSKRAFT` unsicher;
  - Beschwerdeverfahren der BaFin (Seite am 30.11.2026: 404) – `F-PKV-BAFIN` bleibt unsicher;
  - § 204 BGB (Hemmung durch Schlichtung/Ombudsmann).
- GOÄ: Nur 20 Nummern übernommen (die in `positionen.jsonl` und `beispiele/faelle.jsonl` vorkommen) sowie Vorbemerkung und Allgemeine Bestimmungen der Abschnitte B und O. Allgemeine Bestimmungen der Abschnitte C, D und L stehen im XML nicht als eigener Block und fehlen. GOÄ 490–494 liegen in Abschnitt D, der in § 6 Abs. 2 GOZ nicht genannt ist (`goz_6_2: "nein"`).
- GOÄ-Rundung: Der Wortlaut nennt noch „Pfennig“; die Wissensbasis rundet auf Cent (siehe Formel).
- Bayern: „innerhalb von drei Jahren nach Entstehen der Aufwendungen oder der Ausstellung der Rechnung“ (Art. 96 Abs. 3a BayBG) – ob der spätere Zeitpunkt gilt, sagt der Wortlaut nicht.
- Das Inkrafttreten der Zahnänderungen der BBhV am 1.1.2026 ist nur aus Sekundärquellen belegt. Die Übergangsregeln der BBhV für laufende Implantatbehandlungen sind nicht geprüft.
- Landesrecht nur in Auszügen:
  - Gesamtstand der BayBhV nicht ermittelt (Einzelnormen „Text gilt ab 01.09.2026“; die Änderungsverordnung selbst wurde nicht abgerufen);
  - BVO NRW Anlage 7: Stand im PDF nicht angegeben (laut Fußnote zuletzt geändert 2021); nur Teil B Nr. 2, 5, 27, 28, 32 übernommen;
  - andere Länder nicht recherchiert.
- GOÄ-Reform: Nach Juli 2026 wurde kein Referentenentwurf bestätigt.

**Zusatzversicherung und Verfahren**

- Konkrete Beträge der Zahnstaffel und Daten der Stiftung Warentest fehlen.
- Abtretung und Factoring wurden nicht recherchiert (Einwilligung, § 203 StGB, DSGVO, Abtretungsverbote in AVB).
- RDG: Wortlaut und allgemeine Rechtsprechung sind erfasst (`F-RDG-PRAXIS`). Es fehlt eine Entscheidung oder Kammeraussage, die ausdrücklich klärt, ob eine Zahnarztpraxis für den Patienten Widerspruch einlegen oder Kürzungen rechtlich bewerten darf. Musterbriefe von Verbraucherzentralen oder Kammern wurden nicht gefunden.

**Gutachten und Konter (zweite Säule, Stand 30.11.2026)**

- **Einwandkatalog:** Dass ein Einwand „typisch“ oder „häufig“ ist, beruht auf Fachwissen. Die einzige Zahl (KZV Berlin, 11.271 ZE-Planungsgutachten: 32,5 % befürwortet, 18,8 % eingeschränkt, 48,7 % abgelehnt) stammt aus einem Suchtreffer einer Dissertation (MLU Halle 2022, Volltext nicht abrufbar) und ist nicht übernommen. Keine KZBV-Statistik zum Gutachterwesen gefunden.
- **Normbelege:** Die Gegenargumente der Planungsgutachten stützen sich jetzt auf Zahnersatz-, Festzuschuss-, PAR-, KFO- und Behandlungsrichtlinie sowie BMV-Z (51 von 55 Einwänden `norm_gestuetzt`). Fachlich bleiben ohne Norm: Kriterien für gegossenen vs. konfektionierten Stiftaufbau (Zahnersatz-Richtlinie am 30.11.2026 durchsucht: keine Kriterien; FZ-RL nur „Notwendigkeit“; BEMA 18a/18b nicht im Original gelesen), Abgrenzung Verschleiß/Ausführungsmangel (keine Norm gefunden), Toleranzwerte (z. B. Randspalt), „Gesamtplanung unwirtschaftlich“ (Maßstab § 12 Abs. 1 SGB V und Zahnersatz-Richtlinie Nr. 1 – Wortlaute fehlen noch in `recht.jsonl`) – dort `sicherheit: "unsicher"`.
- **BMV-Z:** Anlage 6 in der Fassung ab 01.04.2025 und die Gesamtausgabe 01.07.2025 sind gelesen; spätere Änderungen bis Ende 2026 nicht geprüft. Welche KZV-Bezirke Obergutachten (§ 5a) und welche den Prothetik-Einigungsausschuss (§ 5b) nutzen, steht jetzt in `F-KZV-…-ZE-EINSPRUCH`: belegt für 11 Bezirke (BW, BY, BE, BB, HB, NI, NR, WL, SN, ST, SH – teils nur für einen Teil der Kassen, meist PEA für AOK/BKK/Knappschaft und Obergutachten für Ersatzkassen), nur Sekundärquelle für HH und TH (Stand 2016), nicht gefunden für Hessen, Mecklenburg-Vorpommern, Rheinland-Pfalz und Saarland (`unsicher`). Ersatzkassen-Weg in BW, HB, NI, SH nur erschlossen. Regionale KB-Regeln nur für Sachsen gelesen. § 4 Abs. 9 Satz 2 BMV-Z (Ausschluss des anderen Begutachtungswegs) nur nach Notiz (Fassung 2023). Anlage 2 Nr. 6 (Sechs-Monats-Frist) nicht selbst gelesen. Die KZBV-Broschüre Gutachterwesen (2018) wurde nicht ausgewertet.
- **Urheberrecht:** Ob BMV-Z und G-BA-Richtlinien amtliche Werke sind, ist nicht geprüft – daher nur Zusammenfassungen. KFO-Richtlinien: Datei von 2003, mögliche spätere Änderungen nicht geprüft. Befund 7.6 der Festzuschuss-Richtlinie wegen PDF-Layout nicht eigens gelesen.
- **Rechtsprechung:** BSG B 1 KR 9/18 R (keine Sachleistung aus Fiktion) seit 30.11.2026 belegt (bsg.bund.de); B 6 KA 9/16 R (genehmigter HKP bindet die Kasse gegen spätere Berichtigung) und B 6 KA 5/14 R im Volltext über Urteilsdatenbank gelesen (`nur_sekundaerquelle`); B 6 KA 35/11 R und B 6 KA 15/16 R nur Fachpresse (Datum 35/11 R in Quellen uneinheitlich). Nicht aufgenommen, weil die Notizen sie als zweifelhaft markieren oder Inhalt/Datum fehlen: „28 U 176/19“, OLG Oldenburg 5 U 2/14, BGH IV ZR 323/18 und IV ZR 437/22 (ohne Datum), BSG B 6 KA 83/17 B, B 6 KA 9/19 R, B 6 KA 9/24 R, LSG Nds.-Bremen L 3 KA 20/09, LSG Berlin-Brandenburg L 1 KR 135/24, SG München S 38 KA 5028/21, OLG Dresden 4 U 1562/19, BVerfG 2 BvR 2419/13, VG Regensburg RN 12 K 23.320, BGH VI ZB 8/16, OLG München 11 W 294/23 e. Keine Entscheidung zum Beweiswert zahnärztlicher Aktenstellungnahmen, zur Bindung der Kasse an ein positives Gutachten oder zur Anfechtbarkeit des Obergutachtens durch den Zahnarzt gefunden. LSG Bayern L 5 KR 324/22: Revision zugelassen – Ausgang beim BSG prüfen.
- **Gesetze nicht abgerufen:** §§ 630d–630f, 630h, 634a, 628 BGB; SGB X (Akteneinsicht im Widerspruchsverfahren); § 29 VwVfG (Beihilfe); § 204 BGB (Hemmung durch Schlichtung). Aussagen dazu stehen nur als Notiz-Hinweis im Text.
- **Leitlinien:** AWMF-Registerseiten wegen Bot-Schutz nicht lesbar (PDFs teils direkt abrufbar). 083-043 abgelaufen (11/2025); keine Nachfolgefassung oder angemeldete Überarbeitung gefunden – vor Zitat erneut prüfen. 083-056 (Stadium IV) nur nach DG-PARO-Seite, PDF nicht gefunden. Keine AWMF-Leitlinie zur Implantatindikation allgemein und keine zur Wurzelkanalbehandlung gefunden (nur 007-007 Wurzelspitzenresektion, abgelaufen; DGZMK/DGET-Stellungnahmen nicht erfasst). Nicht aufgenommen, weil nur Suchtreffer: 083-034 (Implantate bei Immundefizienz, abgelaufen 06/2024), 083-010 (zahnloser Oberkiefer, abgelaufen 10/2025), 083-053 (vollkeramische implantatgetragene Restaurationen, gültig bis 08/2029).
- **PlanR-Anbindung (`gutachter_aenderungen.jsonl`):** 31 von 43 Operationen gibt es heute noch nicht (`"neu": true`): u. a. Änderungen nach Status „eingereicht“, Gutachten-Feld im HKP, Status „zurückgestellt“, Aufgaben, Operationen für `klinisch`, `weitere`, `unversorgt`, `verwaltung`, Schleifen über mehrere Zähne, bedingte Schritte, Vorher/Nachher-Differenz. Ungeprüft im Code: Zeile R am Klammerzahn, Festzuschuss-Nr. bei `pw`, intakter Teilkronen-Befund, Feldnamen `immediatOK/UK`, Werte von `reparatur.<art>`, PAR-`zahnstatus`, KFO-`kigGrad`, KB-Nummern K1/K2. Daher sind 24 von 34 Einträgen `unsicher`.
- **Kammer und privat:** Verfahrensordnungen, Kosten und Fristen der Kammer-Gutachter- und Schlichtungsstellen nicht recherchiert; Quellen zu Kosten widersprechen sich.
