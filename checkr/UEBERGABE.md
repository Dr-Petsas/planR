# ReplyR (früher CheckR): Übergabe an den nächsten Arbeitsstrang

Stand: Montag, 30.11.2026, 23:05 Uhr Berliner Zeit. Alles liegt lokal auf Michaels PC unter `F:\PlanR\checkr\`, **nicht eingecheckt** (siehe Abschnitt 6). Keine Patientendaten, keine Schlüssel in diesen Dateien.

**Umbenennung:** Das Modul heißt **ReplyR** (Michael, 30.11. 22:35). Ordner `checkr\` und geplanter Zweig `checkr-wissen` tragen noch den alten Namen; der nächste Arbeitsstrang zieht die Umbenennung nach (Ordner `replyr\`, Zweig `replyr`), sobald nichts mehr parallel daran arbeitet. Subdomain später `replyr.pickadoc.de`.

## 0b. Nachtrag 01.12.2026, ca. 02:15: Online auf dem Strato-Server (Michaels Ja im Thread)

- Homepage https://replyr.pickadoc.de, App https://replyr.pickadoc.de/app/ (Anmeldung mit Passwort, Passwort nur lokal in `app\daten\server-zugang.txt`).
- Lokal: `checkr\homepage\` (Homepage-Quelle, früher F:\pickadoc-live-base-main\replyr-homepage), `checkr\app\`, `checkr\server\` (`deploy.ps1`, Caddy, Dienst, `qwen-tunnel\`).
- Server: `/srv/replyr/homepage` (Caddy liest), `/srv/replyr/prog` (app, wissen, beispiele), `/srv/replyr/daten`, Dienst `replyr` auf 127.0.0.1:8231, Einstellungen `/etc/replyr/replyr.env`.
- Qwen online über Rücktunnel von pickadoc1 (Container `replyr-qwen-tunnel`, Server-Port 127.0.0.1:40215, Schlüssel nur für diesen Port). Clara-Sperre wie lokal über /metrics.
- Neu ausrollen: `powershell -ExecutionPolicy Bypass -File F:\PlanR\checkr\server\deploy.ps1` (Tests + tsc vorher, Paket ohne `app\daten`).

- **01.12. ca. 02:25:** Startansicht in voller Breite mit zwei Spalten (links Upload, rechts Fortschritt; danach Markierungen links, Antwort rechts mit Linien). „Beispiel wählen“: 10 nachgestellte PDF-Schreiben (`beispiele\pdf\`, erzeugt mit `app\tools\beispiel-pdfs.ts`). Geräte-Link für die Entwicklungszeit (`/api/dev-zugang?t=…`, Token nur in `app\daten\server-zugang.txt` und `/etc/replyr/replyr.env`; meldet ein Gerät ein Jahr an, ohne Passwortabfrage). Vor echten Nutzern: Link-Token entfernen und Pickadoc-Anmeldung einbauen. Chatzeile: Qwen mit ReplyR-Wissen UND PlanR-Abrechnungswissen (Kopie von `F:\MAS-2\backend\src\hkp\wissen\abrechnung.json` in `checkr\wissen-planr\`, holen mit `app\tools\planr-wissen-holen.ts`; Treffer-ids `PLANR-…`).

## 0a. Nachtrag 01.12.2026, ca. 00:15: Qwen angeschlossen und gemessen

Michaels Ja im Thread (30.11., 23:05: „ja mach das mit qwen“). Qwen (vLLM, `qwen3.6:35b-a3b`, Tailscale 100.77.30.98:8000,
kein Schlüssel) ist in `app\daten\replyr.env` eingetragen; die Oberfläche nutzt es beim Start. Clara-Sperre ohne
Clara-Statusabruf über die Kennzahlen des Qwen-Servers (`REPLYR_CLARA_VLLM_METRICS`): vor jeder Anfrage 15 s ohne
laufende, wartende oder fertig gewordene Anfrage, sonst gesperrt (`src/pruefstand/claraFrei.ts`, `modellStill`).
Messlauf 60 nachgestellte Fälle, nur Wortsuche (Ollama aus): Bericht `app\berichte\2026-11-30-pruefstand-live.md`.
Ergebnis: 0 ungültige Zitate, 0 ungeprüfte Fundstellen; Empfehlung richtig 53,3 %, Einwand exakt 56,7 %, Trefferquote
79,7 %, Rückfrage 6 richtig / 6 unnötig / 1 übersehen, 29 Absätze gestrichen (v. a. selbst geschriebene Paragraphen).
Clara war bei keinem Fall aktiv. Nächste Schritte: Prompt nachschärfen (Paragraphen nicht selbst schreiben,
Gutachten-Empfehlungen), Empfehlungswerte in `gutachten_einwaende.jsonl` (z. B. „widersprechen“) mit den Prüffällen abgleichen.
Chat: Fundstellen im Text nur, wenn jede Zahl darin im Wortlaut der genannten Belege steht.

## 0. Nachtrag 30.11.2026, ca. 23:45: Oberfläche fertig (lokal, Testmodell)

Gebaut und auf Michaels PC im Browser geprüft (Desktop und Handy-Ansicht): Upload (PDF mit Textebene, gescanntes PDF,
Foto – Texterkennung lokal mit tesseract.js, kein Netz), Erkennung mit Markierung der Stelle im Original, Antwortbrief
rechts mit Verbindern, eigene Markierung + „Kontern“, Chatzeile mit Overlay, Rechtsklick „In Brief einfügen“,
Dateibrowser (Speichern, Laden, Umbenennen, Kopie, Papierkorb), automatisches Speichern, Drucken, PDF, Senden
(SMTP oder Nadine, mit Testriegel), Rückfrage mit „neu prüfen“. Start: Doppelklick `checkr\ReplyR starten.cmd`.
Details: `app\README.md` Abschnitt „Oberfläche“. Tests: 50/50 grün (12 neue), `tsc` fehlerfrei, Prüfstand-Gegenprobe
weiter 629/629, 0 ungültige Zitate.

Noch offen (braucht Michaels Wort): Messlauf mit Qwen; Testempfänger + SMTP-Zugang in `app\daten
eplyr.env` eintragen
(Vorlage `app
eplyr.env.beispiel`); Nadine-Zugang; Handy im WLAN (REPLYR_HOST + REPLYR_PIN); Commit; Umbenennung
Ordner `checkr` → `replyr`; Anmeldung mit Pickadoc-Konto und Server erst beim Online-Gang.
Ohne Qwen ist die fachliche Qualität der Erkennung nicht gemessen; das Testmodell zeigt nur den Ablauf.

Zuerst lesen: diese Datei, dann `bauplan-standalone.md` (Bauplan mit allen Vorgaben Michaels, wörtlich), `app\README.md`, `wissen\README.md`, `beispiele\README.md`.

## 1. Auftrag (Michael, 30.11. 22:58, wörtlich)

> ich erwarte jetzt die Fertigstelung des replyRs ink lusive komplettenm upload, erkennung, bearbeitung wie besprochen, file browser zum speichern und laden derBriefe. schick mir die sms wenn das steht. sieh zu dass du die homepage und alles responsive für handy haältst.....ich will ein optisch hervorragendes produkt, versenden  über standard email account oder über nadine nicht vergessen

Dazu gehört (alles in `bauplan-standalone.md`, Schritt 4, mit Michaels Wortlaut):
- **Standalone zuerst** (kein Einbau in PlanR; Vorabprüfung beim Planen und Ein-Knopf "Änderungen laut Gutachter" in PlanR sind zurückgestellt).
- **Kompletter Ablauf:** Upload (Scan, PDF, Foto) → Einlesen → Erkennung der Einwände → Bearbeitung → Speichern, Drucken, Senden.
- **Oberfläche:** links die Originaldatei (Scan/PDF), rechts der Antwortbrief. Sichtbare **Verbinder** zwischen automatisch markierten Einwänden links und den Antworten rechts. Eigene Markierungen links ("das will ich gekontert haben"). **Chatzeile zentral unten**, Antwort als Overlay mit hohem z-index, verschwindet bei Klick woanders, erscheint sofort wieder bei Klick in die Chatzeile. In einer Chat-Antwort Text markieren → **Rechtsklick "In Brief einfügen"**; die KI fügt ein und hält den Brief in ordentlichem Deutsch (Belege trotzdem nur aus der Datenbank).
- **Dateibrowser** zum Speichern und Laden der Briefe/Fälle.
- **Senden (Nachtrag 22:59):** wahlweise über einen **Standard-E-Mail-Account** der Praxis (SMTP, wie PlanR `Start\mail.ts`) **oder über Nadine** (vorbereitete Übergabe). Kein echter Versand an echte Empfänger in Tests; live erst nach Michaels Wort.
- **Handy:** alles responsive, gut bedienbar auf dem Handy (zwei Spalten → umschaltbar/gestapelt; Verbinder dort als Nummern/Sprungmarken).
- **Optik:** "optisch hervorragend". PlanR-Aufbau und PlanR-CSS-Bausteine, **Farbvariante Nachtblau** (Grundton Nachtblau, Akzente Himmelblau und Apricot, **Pink bleibt**). Farbwerte von der ReplyR-Homepage übernehmen, die ein anderer Arbeitsstrang gebaut hat. **Logo:** das PlanR-Logo, nur farblich angepasst, pinker Punkt bleibt pink, darf an anderer Stelle sitzen, Name ReplyR.
- **Homepage:** baut ein anderer Arbeitsstrang; sie geht als statische Seite über Michaels Strato-Hosting online (nicht über den PlanR-Server, kein Caddy nötig).

## 2. Was fertig ist

| Teil | Wo | Stand |
| --- | --- | --- |
| Wissensdatenbank, 1273 Einträge (JSON Lines) | `wissen\` | fertig, `node pruefen.mjs` fehlerfrei. Sicherheit: 1108 belegt, 125 nur Sekundärquelle, 40 unsicher |
| Säule 1: Kürzungen PKV, Beihilfe (Bund + alle 16 Länder), Zusatzversicherung | `wissen\einwaende.jsonl` (41 Typen), `recht.jsonl` (341), `urteile.jsonl`, `beschluesse.jsonl` (Beratungsforum 1–62), `positionen.jsonl`, `beihilfe.jsonl` (156), `fristen_verfahren.jsonl`, `textbausteine.jsonl`, `glossar.jsonl`, `kommentare.jsonl`, `versicherer.jsonl` | fertig |
| Amtliches Gebührenverzeichnis | `wissen\gebuehren.jsonl` (215 GOZ + benötigte GOÄ, Beträge 1,0/2,3/3,5, nachgerechnet) | fertig |
| Säule 2: Gutachten und Konter (Planungsgutachten Kasse ZE/PAR/KFO/KB, Mängelgutachten, PKV-Beratungszahnarzt) | `wissen\gutachten_einwaende.jsonl` (55), `gutachter_aenderungen.jsonl` (34, Format für späteren Ein-Knopf in PlanR), `leitlinien.jsonl` (6), KZV-Wege je Bezirk in `fristen_verfahren.jsonl` | fertig |
| Prüfstand-Fälle | `beispiele\faelle.jsonl` (700 Kürzungen, Beträge cent-genau amtlich), `beispiele\faelle_gutachten.jsonl` (250 Gutachten-Fälle) | fertig, `node pruefen.mjs` fehlerfrei, deterministisch erzeugt |
| ReplyR-Kern (ohne Oberfläche) | `app\` (Paket `replyr`, TypeScript, tsx, vitest) | gebaut: Wissen laden, Suche (BM25 + bge-m3-Vektoren über lokales Ollama), Erkennen (feste JSON-Felder), Entwurf (Stellungnahme Praxis, Brief Patient, Vorlage zum Unterschreiben durch den Patienten), Prüf- und Streichschicht, Prüfstand-CLI, kleine HTTP-API (`POST /api/fall`, `GET /api/fall/:id`, Ablage je Mandant) |
| Recherchebericht | `reports\Ablehnungen Zahnarztrechnungen PKV Beihilfe.md`, Rohnotizen in `research_notes\` | fertig |
| Bauplan | `bauplan-standalone.md` | aktuell, mit allen Vorgaben |
| Homepage-Notizen | `homepage-notizen.md` | Michaels Bausteinliste + Warnung zur 40/60-Aussage (keine gemessene Zahl) |

### Wie "nichts erfinden" durchgesetzt ist (im Code, `app\src\entwurf\`)
- Das Modell nennt nur ids. Aktenzeichen, Paragraphen, Beschlussnummern setzt der Code aus der Datenbank ein.
- Jede id muss existieren, zitierbar sein, dem Modell gezeigt worden sein, zu Kostenträger und Land passen; sonst entfernt und markiert.
- Zitierbar: "belegt" ja; "nur_sekundaerquelle" mit Hinweis; "unsicher", veraltete Urteile, Urteile mit Ergebnis "offen", aufgehobene Beschlüsse nie.
- Absatz ohne gültige id oder mit selbst geschriebenem §/Aktenzeichen/Beschluss → gestrichen (das prüft nur die Modellausgabe, nicht den Sinn des Schreibens; Regel `keine-neuen-regex` eingehalten: das Modell klassifiziert, der Code wertet Felder aus).
- Zahlen gegen Rechnung und Gebührenverzeichnis geprüft; ungedeckte Zahlen "[Zahl prüfen]".
- Unklar → Rückfrage statt Entwurf.
- Rechtsdienstleistungsgesetz: Praxis erläutert fachlich; Widerspruch und Einsicht nach § 202 VVG nur als Vorlage, die der Patient selbst unterschreibt.

## 3. Messwerte (nur Testmodell, KEIN echtes Sprachmodell)

Bericht: `app\berichte\2026-11-30-pruefstand.md`. 60 Fälle, geschichtet aus 950.

| Kennzahl | Basis-Mock (nur Suche) | Orakel-Mock | Gegenprobe (eingespielte Fehler) |
| --- | --- | --- | --- |
| Empfehlung richtig | 20 % | 96,7 % | 96,7 % |
| Einwand exakt | 45 % | 93,3 % | 93,3 % |
| Erwarteter Einwand unter den Suchkandidaten | 95 % | 95 % | 95 % |
| **Ungültige Zitate im Ergebnis** | **0** | **0** | **0** |
| **Ungeprüfte Fundstellen im Text** | **0** | **0** | **0** |
| Eingespielte Fehler erkannt | – | – | **629 / 629** |

Bedeutung: Die Schutzschicht hält (0 erfundene Belege kommen durch, alle eingespielten Fehler erkannt). **Wie gut Qwen erkennt und schreibt, ist noch nicht gemessen.** Unit-Tests: 38/38 grün, `tsc` fehlerfrei.

## 4. Was fehlt (Reihenfolge-Vorschlag)

1. **Echter Messlauf mit Qwen** (siehe Abschnitt 5, Sperren). Erst 10 Fälle, dann Stichprobe 60, dann alle 950. Prompts/Schema nach Ergebnis nachschärfen.
2. **Upload und Einlesen:** `app\src\einlesen\upload.ts` an den PlanR-Einlese-Dienst (Docling/PaddleOCR) anschließen; für die Markierungen links braucht es Text **mit Positionen** (Seite, Box), damit Verbinder auf die Stelle im Original zeigen.
3. **Oberfläche** nach Abschnitt 1 (links Original mit Markierungen, rechts Brief-Editor, Verbinder, eigene Markierungen, Chatzeile mit Overlay, Rechtsklick "In Brief einfügen" mit Sprachglättung, Speichern/Drucken/Senden, Dateibrowser, Handy). Optik PlanR + Nachtblau, Logo wie oben.
4. **Dateibrowser** (Fälle/Briefe je Mandant speichern, laden, umbenennen, löschen in Papierkorb) auf Basis `app\src\api\speicher.ts`.
5. **Anmeldung und Abo** mit dem Pickadoc-Konto (Hook `zugang()` in der API ist vorbereitet); für alle Module gemeinsame Anmeldung bedenken.
6. **Senden:** PDF/Druck; Versand über Standard-E-Mail-Account (SMTP) oder Übergabe an Nadine.
7. **Fristen** als Datumserinnerung (bisher nur Text).
8. **Clara-Sperre auch in der HTTP-API** (bisher nur im Prüfstand).
9. Server/Subdomain für die Anwendung: erst auf Michaels ausdrückliches Wort.

### Offene Datenbank-Punkte
- README und `fristen_verfahren.jsonl` nachziehen für die 13 neuen Länder: Widerspruch vor Klage in allen 13 nötig (recht_ids u. a. `R-LBGBE-93-1`, `R-BREMBG-102-1`, `R-HMBVWGOAG-6`, `R-HBGHE-105`, `R-NBG-105-1`, `R-LBGRP-121`, `R-THUERAGVWGO-9-1`, `R-LBGSH-102`), Antragsfristen der 13 Länder (Werte in `BH-<KZ>-ANTRAGSFRIST`), README-Zahlen (beihilfe 156, recht 341) und Hinweis "nur Bund/NRW/Bayern/BW" anpassen.
- KZV-Wege unsicher: Hessen, Mecklenburg-Vorpommern, Rheinland-Pfalz, Saarland; Weg der Ersatzkassen in BW, HB, NI, SH; HH und TH nur Quellen von 2016.
- **K1/K2 beim Aufbissbehelf prüfen:** `GE-KB-AUFBISSBEHELF` sagt "statt K2 nur K1"; die KB-Prüffälle sind nach der Lesart K1 = adjustierte Oberfläche, K2 = ohne gebaut. Am BEMA-Wortlaut prüfen und eine Seite angleichen.
- Beispiel-Belege mit Urteilen, deren Ergebnis "offen" ist (z. B. U-BGH-IV-ZR-175-77, U-AG-KLEVE-35-C-133-16, U-BGH-VII-ZR-182-73): Ergebnis nachtragen oder aus `belege_erlaubt` nehmen.
- `GA-PAR-ZAHN-NICHT-ERHALT`: Bedeutung von `zahnstatus` offen.
- Ohne Norm (unsicher): Stiftaufbau gegossen/konfektioniert (BEMA 18a/18b im Wortlaut fehlt), Verschleiß vs. Ausführungsmangel, "Gesamtplanung unwirtschaftlich".
- PAR-Leitlinie 083-043 abgelaufen, Nachfolger nicht gefunden; 083-056 nur sekundär.
- Thüringen-Beihilfe nur Stand 2019 im Portal; Bremen Stand 2023; Niedersachsen-Runderlass 2023 ungeprüft.
- Rechtsdienstleistungsgesetz (`F-RDG-PRAXIS`) bleibt unsicher → vor dem Start kurz anwaltlich prüfen lassen (auch Homepage-Aussagen).
- Keine belegte Statistik, wie oft Kürzungen unberechtigt sind (einzige Zahl: PKV-Ombudsmann 2025, siehe `homepage-notizen.md`).

## 5. Regeln und Sperren

- **Alles lokal auf Michaels PC.** Keine Cloud-Sitzung.
- **Kein Server, keine Subdomain, kein DNS, kein Caddy, kein Deploy, kein Push** ohne Michaels ausdrückliches Wort.
- **Live-Modell:** Qwen (`strongLlm` in MAS, `F:\MAS-2\backend\src\mail\llm.js`) ist **dasselbe Modell, das live für Clara am Telefon spricht**. Messläufe nur, wenn Clara 0 aktive Räume hat, eine Anfrage nach der anderen, nur nachgestellte Fälle. Michael hat den Messlauf am 30.11. 22:25 über den Koordinator freigegeben; die automatische Rechteprüfung hat aber das Lesen der Zugangsdaten (MAS-/Clara-`.env`) und den Zugriff blockiert ("Unauthorized Access"). **Nicht umgehen.** Wege: Michael gibt es direkt im Thread frei, oder er setzt `REPLYR_LLM_BASE_URL` / `REPLYR_LLM_MODEL` / `REPLYR_CLARA_RAEUME_URL` selbst. Start: `npm run pruefstand -- --modell live --n 10` (Details `app\README.md`).
- **Commit:** Michael hat das lokale Einchecken auf eigenem Zweig erlaubt (nur lokal, kein Push); die Rechteprüfung hat zwei Versuche gesperrt, weil das Ja nur weitergereicht war. Entweder Michael schreibt das Ja direkt in den Thread, oder er führt aus (Zweig dann besser schon `replyr` nennen):
  ```powershell
  git -C F:\PlanR worktree add -b checkr-wissen F:\PlanR-checkr main
  Copy-Item -Recurse F:\PlanR\checkr F:\PlanR-checkr\
  git -C F:\PlanR-checkr add checkr; git -C F:\PlanR-checkr commit -m "ReplyR: Wissensdatenbank, Prüffälle, Kern"
  ```
  Vorher `app\node_modules`, `app\index\`, `app\daten\`, `app\cache\` ausschließen (gitignored).
- **F:\PlanR\AGENTS.md** gilt (Gate, geteilter Code nur über `_gemeinsam`, keine Golden-Master-Updates, Bridge nur mit Freigabe). Bestehenden PlanR-Code nicht ändern; wo geteilter Code (z. B. PlanR-CSS) gebraucht wird, kopieren oder vorher fragen.
- **`.cursor\rules\keine-neuen-regex.mdc`:** keine Regex/Wortlisten zur Erkennung von Sinn oder Absicht; das Modell entscheidet, der Code wertet Felder aus.
- **Quellenregeln der Datenbank:** amtliche Texte im Wortlaut, Kommentare nur zusammengefasst mit Link, keine erfundenen Aktenzeichen/Zahlen, jede Angabe mit `sicherheit`.
- **Keine Patientendaten** in Dateien, Tests, Commits. Absender in Beispielen immer erfunden.
- Michaels Umgang: Deutsch, "Sie", kurz, einfache Worte; Zwischenstände in den Projekt-Chat (über den Koordinator), nicht in Threads.

## 6. Befehle

```powershell
cd F:\PlanR\checkr\wissen; node pruefen.mjs
```
```powershell
cd F:\PlanR\checkr\beispiele; node pruefen.mjs
```
```powershell
cd F:\PlanR\checkr\app; npm test; npx tsc --noEmit
```
```powershell
cd F:\PlanR\checkr\app; npm run pruefstand -- --modell orakel --n 60
```
```powershell
cd F:\PlanR\checkr\app; npm run index
```
(`npm run index` baut den Vektor-Index neu, braucht lokales Ollama mit `bge-m3`; dieses Ollama bedient auch lokale Clara-Modelle, also nur in Ruhe.) Server lokal: `npm run server` (Port siehe `app\README.md`).

Beispiele neu erzeugen: `node erzeugen.mjs` bzw. `node erzeugen_gutachten.mjs` in `beispiele\` (deterministisch).
