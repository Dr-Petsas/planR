# ReplyR standalone: Bauplan für eine erste Version

> **Umbenennung 30.11.2026 (Michael):** Das Modul heißt jetzt **ReplyR** (vorher CheckR). Subdomain entsprechend replyr.pickadoc.de (nichts eingerichtet). Ordner `checkr\` und Zweig `checkr-wissen` bleiben vorerst so; der nächste Arbeitsstrang zieht die Umbenennung nach.

Stand 30.11.2026. Nur Plan, nichts gebaut, nichts eingerichtet. Richtung von Michael: ReplyR zuerst standalone auf eigener Subdomain (replyr.pickadoc.de), ohne Einbau in PlanR. Vorabprüfung beim Planen und Ein-Knopf in PlanR sind zurückgestellt.

## 1. Was Version 1 kann

1. **Hochladen:** Schreiben der Versicherung, Beihilfebescheid, Gutachten der Kasse, Mängelgutachten oder Stellungnahme eines Beratungszahnarztes (PDF, Scan, Foto). Dazu die eigene Rechnung bzw. den HKP der Praxis.
2. **Einlesen:** Text aus den Dateien holen (vorhandener Einlese-Dienst), danach liest Qwen daraus feste Felder: Kostenträger-Art, Datum, beanstandete Positionen (Nummer, Faktor, Betrag, Kürzung), Begründung in Stichworten, Fristhinweis.
3. **Einwand erkennen:** Qwen ordnet jede Beanstandung einem Einwandtyp aus `wissen/einwaende.jsonl` bzw. `gutachten_einwaende.jsonl` zu. Sicher nicht zuzuordnen → Rückfrage an die Praxis statt Entwurf.
4. **Einschätzen:** Je Einwand zeigt ReplyR die Empfehlung aus der Datenbank: widersprechen, korrigieren, Patient informieren, Einspruch/Obergutachten, neuer Antrag mit Änderungen, Nachbesserung anbieten. Auch ehrlich: "Hier hat die Versicherung recht."
5. **Entwurf:** zwei Texte, beide nur aus Datenbank-Einträgen belegt:
   - fachliche Stellungnahme der Praxis zur eigenen Rechnung bzw. zum eigenen Plan (an Versicherung, Gutachter oder Kasse),
   - Brief an den Patienten in einfacher Sprache, dazu bei Bedarf ein Musterschreiben, das der Patient selbst unterschreibt (Widerspruch, Einsicht nach § 202 VVG).
6. **Freigabe:** Der Arzt liest, ändert, gibt frei. Erst dann PDF oder Versand. Fristen (z. B. Einspruch 1 Monat, Widerspruch Beihilfe 1 Monat) erscheinen als Erinnerung.
7. **Ablage:** Fall mit Status (offen, versendet, erledigt, Ergebnis), damit später echte Erfolgsquoten entstehen (Grundlage für belegte Homepage-Zahlen, nur mit Einwilligung).

## 2. Was ReplyR ohne PlanR-Plandaten braucht

- Pflicht: das Schreiben/Gutachten und die Rechnung bzw. der HKP der Praxis als Datei.
- Hilfreich, als kurze Eingabefelder: Begründung des Faktors aus der Rechnung (steht meist schon drin), Kostenträger (PKV, Beihilfe mit Land, Zusatz, Kasse), Datum des Bescheids, bei Gutachten: Befund und geplante Versorgung (steht im HKP).
- Für Mängelgutachten: Eingliederungsdatum, ob Nachbesserung angeboten wurde.
- Keine Anbindung ans Praxisprogramm nötig. Patientennamen werden für den Entwurf nicht gebraucht und nicht an das Modell gegeben, soweit möglich (Platzhalter, Einsetzen erst beim Drucken).

## 3. Was mitgenutzt wird

| Teil | Woher | Bemerkung |
| --- | --- | --- |
| Anmeldung, Konto, Abo | Pickadoc-Konto wie PlanR (`Start\anmeldung.ts`, Abo-Prüfung über MAS `planrBerechtigung.js`) | Für alle Subdomains gemeinsame Anmeldung einmal sauber lösen, nicht je Modul |
| Einlesen von PDF/Scan | vorhandener Einlese-Dienst (Docling, PaddleOCR) | ReplyR ruft ihn wie PlanR auf |
| Modell | Qwen über MAS, wie die KI-Zeile | kein direkter Zugriff auf Kr02 |
| Wissenssuche | Vorbild MAS `hkp/wissen.js` mit Vektoren | eigene Wissensbasis aus `checkr\wissen\` |
| Versand, PDF | `Start\mail.ts`, PDF-Bausteine der Planer | |
| Server, Caddy, Rückweg | wie PlanR (`deploy.ps1`, `.alt`-Fassungen) | eigener Dienst, eigener Ordner |
| Homepage-Bausteine | `homepage-notizen.md` | später |

## 4. Wie "nichts erfinden" abgesichert ist

1. Das Modell sieht nur das eingelesene Schreiben, die Rechnung und die gefundenen Datenbank-Einträge mit ihren IDs.
2. Es schreibt nie selbst Aktenzeichen, Paragraphen, Beschlussnummern oder Beträge. Es nennt IDs; der Code setzt die Zitate und Beträge aus Datenbank und Rechnung ein.
3. Jeder Absatz braucht mindestens eine gültige ID, sonst streicht der Code ihn.
4. Beträge und Nummern werden gegen Schreiben und Rechnung geprüft; Abweichung → markiert.
5. Unklar → Rückfrage statt Brief.
6. Nur Einträge mit Sicherheit "belegt" dürfen zitiert werden; "nur Sekundärquelle" nur mit Hinweis, "unsicher" nie.
7. Rechtsdienstleistungsgesetz: Die Praxis erläutert fachlich; Widerspruch und Einsicht schreibt ReplyR als Vorlage, die der Patient selbst unterschreibt.
8. Prüfstand: 700 Kürzungsfälle plus Gutachten-Fälle. Ziel: 0 erfundene Belege, richtige Empfehlung messbar.

## 5. Schritte

1. **Prüfstand zuerst (ohne Oberfläche):** kleines Programm, das einen Fall aus `beispiele\` durch Einlesen → Einwand erkennen → Entwurf schickt und mit der Erwartung vergleicht. Messen: Trefferquote Einwand, Empfehlung, erfundene Belege. Erst wenn das gut ist, weiter.
2. **Wissenssuche:** Datenbank als Index (Vektoren wie in MAS) mit Filter nach Kostenträger, Land und Sicherheit.
3. **Entwurfsschicht:** feste Felder vom Modell, Zitate und Beträge aus dem Code, Streichen ungedeckter Absätze.
4. **Oberfläche:** eine Seite: Hochladen, erkannte Beanstandungen mit Ampel, Entwurf bearbeiten, Freigabe, PDF/Versand, Fristen. Fallliste. **Gestaltung (Michael, 30.11.):** dasselbe CSS wie PlanR, gleiche Bausteine und Optik. **Nachtrag 30.11. 22:36:** ReplyR bekommt erkennbar eigene Farbnuancen, nicht nur einen minimalen Unterschied ("nimm aber für replyR andere farbnuancen"). Also PlanR-Stylesheet und Bausteine übernehmen, Farbwerte aus dem PlanR-CSS ablesen und für ReplyR eine eigene, deutlich unterscheidbare Abwandlung festlegen (gleiche Helligkeits- und Kontrastlogik). **Logo (Michael, 30.11. 22:36):** "logo nimmst du das gleiche wie bei planR" – dasselbe Zeichen und dieselbe Machart wie das PlanR-Logo, mit dem Namen ReplyR und in den ReplyR-Farbtönen. Kein neues Zeichen erfinden. **Farbwahl 30.11. 22:47 (Michael): Nachtblau** – Nachtblau als Grundton, Himmelblau und Apricot als Akzente, Pink (Logo-Punkt) bleibt. Dieselben Farben wie die ReplyR-Homepage, die ein anderer Arbeitsstrang gebaut hat; Farbwerte von dort übernehmen. Präzisierung 22:36: "nur farblich anpassen . pinker punkt bleibt. der kann wo anders sitzen" – Logo nur farblich anpassen, der pinke Punkt bleibt pink, darf an anderer Stelle sitzen; Name ReplyR.
   **Verbindliche Vorgabe Oberfläche (Michael, 30.11.2026 22:34, wörtlich):**

   > dieoptik muss so sein..... links ist der scan oder pdf  also die originaldatei und rechts der antwortbrief.
   > es muss verbinder geben zwischen links und rechts. also links wird irgendwas automatisch markiert, ein einwand und rechts kommt zu diesem einwand die antwort.
   > darüberhinaus kann ich selber bereiche markieren, die ich gekontert haben will und ich habe eine chatzeile über die ich ebenfalls kommunizieren kann . chatzeile ist zentral unten mit einem antwort overlay, hoher index  und verschwindet wenn ich auf etwas anderes klicke. erscheint sofort wenn ich wieder in die chatzeile klicke
   >
   > wenn ich etwas geschrieben habe und eine antwort bekommen habe, z.b. nach einer recherche kann ich bereiche  markeiren in der antwort und mit rechter masutaste einfügen in meinen brief. das passiert automatisch und die ki wacht darüber, dass der brief in ordentlichem deutsch geschrieben bleibt.
   >
   > am ende speichern ausdrucken senden etc ( senden ggf per nadine anbinung vorberieten bzw übertragen anch nadine=

   Umsetzung, wie gelesen:
   - Zwei Spalten: links die Originaldatei (Scan/PDF, als Bild/Seite mit Textebene), rechts der Antwortbrief (bearbeitbar).
   - Einwände werden links automatisch markiert (Bereich im Original); sichtbare Verbinder (Linien) führen von jeder Markierung zum zugehörigen Absatz rechts. Klick auf eine Seite hebt die andere hervor.
   - Der Arzt kann links selbst Bereiche markieren → "kontern" → neuer Absatz rechts (mit Belegen aus der Datenbank).
   - Chatzeile zentral unten; Antwort als Overlay mit hohem z-index; verschwindet bei Klick woanders, erscheint sofort wieder bei Klick in die Chatzeile.
   - In einer Chat-Antwort Text markieren → Rechtsklick → "In Brief einfügen": die KI fügt es passend ein und hält den Brief in ordentlichem Deutsch. Regeln gegen Erfinden gelten auch hier: Belege nur aus der Datenbank, Code rendert Zitate, ungedeckte Aussagen werden markiert.
   - Am Ende: Speichern, Drucken, Senden. Senden über Nadine: zunächst vorbereitete Anbindung / Übergabe an Nadine, nicht live ohne Michaels Wort.
   - Optik: PlanR-CSS, gleiche Farben, leichte eigene Nuance.

5. **Anmeldung und Abo** mit dem Pickadoc-Konto, ReplyR als eigenes Paket.
6. **Server:** eigener Dienst und Caddy-Eintrag für replyr.pickadoc.de, Rückweg wie bei PlanR. Erst nach Michaels Wort.
7. **Probelauf** mit nachgestellten Fällen in Michaels eigener Praxis, dann echte Fälle nur mit Freigabe.
8. **Vor dem Start:** kurze anwaltliche Prüfung (Rechtsdienstleistungsgesetz, Homepage-Aussagen).

Später, als Upgrade: Plandaten direkt aus PlanR, Vorabprüfung beim Planen, Ein-Knopf "Änderungen laut Gutachter übernehmen".
