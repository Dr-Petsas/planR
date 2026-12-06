# ReplyR (Paket `replyr`, Ordner `checkr/app/`)

ReplyR standalone (früher „CheckR“): Kern (Suche, Erkennung, Entwurf, Prüfschicht, Prüfstand) **plus Oberfläche**
für den Praxis-PC. Läuft lokal, kein Server-Betrieb eingerichtet, **kein Live-Modell eingerichtet** (Testmodell).

Node 24, TypeScript über `tsx`, Tests mit `vitest`. Laufzeit-Bausteine: `pdfjs-dist` (PDF anzeigen/lesen),
`tesseract.js` + `@tesseract.js-data/deu` (Texterkennung lokal, ohne Netz), `jspdf` (PDF des Briefs), `nodemailer` (SMTP).

```
npm install
npm start             # Oberfläche auf http://127.0.0.1:8231 (eigener PC ohne Anmeldung, Testmodell)
npm test              # Unit-Tests (ohne Netz, ohne Ollama, mit Mock-Modellen)
npm run typecheck
npm run index         # Vektor-Index einmal bauen (lokales Ollama, bge-m3)
npm run pruefstand    # 60 Fälle geschichtet, drei Mocks → berichte/<datum>-pruefstand.md/.json
npm run pruefstand -- --alle
npm run server        # nur HTTP-API (ohne Lokal-Zugang), 127.0.0.1:8231
```

Für Michael: Doppelklick auf `checkr\ReplyR starten.cmd` (öffnet den Browser nach ein paar Sekunden).

## Oberfläche (`web/`, ohne Bauschritt)

| Datei | Aufgabe |
|---|---|
| `web/index.html`, `web/replyr.css` | Seite, Optik wie PlanR (Segoe UI, Karten, Schatten), Farbwelt Nachtblau mit Himmelblau/Apricot, Pink aus dem Logo; Druck nur des Briefs; Handy-Ansicht unter 900 px |
| `web/logo.svg` | PlanR-Zeichen umgefärbt (Nachtblau, Himmelblau), pinker Balken links |
| `web/einlesen.js` | PDF-Textebene mit Lage (pdf.js), gescannte PDF-Seiten und Fotos über `/api/ocr`, eingefügter Text als A4-Seite; Stelle → Kästen |
| `web/app.js` | Start/Upload, Arbeitsfläche (links Original mit Markierungen, rechts Brief), Verbinder (SVG), eigene Markierung + Kontern, Chatzeile mit Overlay, Rechtsklick „In Brief einfügen“, Dateibrowser, Speichern (auch automatisch), Drucken, PDF, Senden, PIN für Handy |

Ablauf: Datei → Zeilen mit Lage → Text → `POST /api/erkennen` → Beanstandungen mit `stelle` (wörtlich aus dem Schreiben,
vom Code nachgeprüft) → Markierungen links, Absätze mit `zu` (Beanstandungs-Nummern) → Verbinder.

Server-Teile: `src/api/akten.ts` (Ablage je Mandant, Papierkorb), `src/api/ocr.ts` (tesseract.js lokal),
`src/api/chat.ts` (Chat, Einfügen mit Sprachglättung, Kontern – gleiche Regeln gegen Erfinden),
`src/api/versand.ts` (SMTP oder Nadine, Testriegel), `src/api/server.ts` (Routen, Zugang, Auslieferung), `src/api/start.ts`.
Einstellungen: `replyr.env.beispiel` → `daten/replyr.env` (gitignored).

Sperren in der Oberfläche:
- **Versand:** nur an `REPLYR_TEST_EMPFAENGER`, solange `REPLYR_VERSAND_FREI` nicht `1` ist. Nadine ohne Freigabe nur
  als vorbereitete Datei (`daten/<mandant>/an-nadine/`). Zugangsdaten nur aus Umgebung bzw. `daten/replyr.env`.
- **Live-Modell:** nur wenn `REPLYR_LLM_BASE_URL`/`REPLYR_LLM_MODEL` gesetzt; vor jeder Anfrage Clara-Sperre über
  `REPLYR_CLARA_RAEUME_URL` (ohne Statusabruf: gesperrt).
- **Zugang:** eigener PC ohne Anmeldung (`REPLYR_LOKAL=1`), andere Geräte nur mit `REPLYR_PIN` und `REPLYR_HOST=0.0.0.0`.
- Ohne Live-Modell: Testmodell `testmodell-suche` (Wortsuche je Absatz). Es zeigt den Ablauf, urteilt aber nicht fachlich;
  der Chat zeigt dann Datenbank-Einträge im Wortlaut, „Einfügen“ übernimmt ohne Sprachglättung.

## Aufbau

| Datei | Aufgabe |
|---|---|
| `src/wissen/laden.ts` | lädt `../wissen/*.jsonl` (unlesbare Zeilen werden übersprungen und gezählt); `zitierbar()`, `passt()` (Kostenträger/Land) |
| `src/wissen/suche.ts` | Suche: BM25-Wortsuche + bge-m3-Vektoren gemischt; Filter `kostentraeger`, `land`, `bereich`, `gebuehren_nr`, `sicherheit`, `dateien` |
| `src/wissen/vektoren.ts` | Vektoren wie MAS `hkp/wissen.js`: einmal vorberechnet (`index/vektoren.json`, Hash je Eintrag), Anfrage live über Ollama; ohne Ollama/Datei nur Wortsuche |
| `src/wissen/gebuehren.ts` | Gebührennummer nachschlagen, Betrag nach der Formel der Wissensbasis (ganzzahlig) |
| `src/wissen/zitat.ts` | Fundstellen (Aktenzeichen, §, Beschluss-Nr.) **nur** aus Datenbankfeldern |
| `src/einlesen/fall.ts` | Testweg: Fälle aus `../beispiele/faelle.jsonl` und `faelle_gutachten.jsonl` → `FallEingabe` (ohne Erwartung) |
| `src/einlesen/upload.ts` | Betriebsweg, **nicht angeschlossen**: Adapter für den PlanR-Einlese-Dienst (Docling/PaddleOCR), dokumentiert |
| `src/erkennen/kontext.ts` | Einwand-Kandidaten (einwaende + gutachten_einwaende) und Belege, die das Modell sehen darf |
| `src/erkennen/prompt.ts`, `schema.ts` | Prompt und strenges JSON-Schema; Prüfung der Felder |
| `src/entwurf/pruefen.ts` | „Nichts erfinden“: Belege, Freihand-Fundstellen, Zahlen, Rückfrage |
| `src/entwurf/rendern.ts` | Stellungnahme der Praxis, Brief an den Patienten, Vorlage für den Patienten |
| `src/pipeline.ts` | Kontext → Modell → Prüfung → Texte |
| `src/modell/adapter.ts` | OpenAI-kompatibler Chat-Adapter (nur über Umgebungsvariablen) |
| `src/modell/mock.ts` | `BasisMock`, `OrakelMock`, `GegenprobeMock` |
| `src/pruefstand/*` | Stichprobe, Auswertung, Bericht, Clara-Sperre, CLI |
| `src/api/*` | `POST /api/fall`, `GET /api/fall/:id`, Ablage je Mandant in `daten/` (gitignored) |

## Ablauf eines Falls

1. **Kontext:** Suche mit dem ganzen Schreiben und jedem Absatz; Einwand-Kandidaten (Standard 12) gefiltert nach
   Kostenträger und Bereich. Dazu deren Belege, Gebühreneinträge/Positionen/Beschlüsse zu den Nummern der
   Rechnung, Landesregeln (Beihilfe), Fristen, Patienten-Textbausteine, allgemeine Treffer. Nur zitierbare,
   zum Kostenträger/Land passende Einträge.
2. **Modell:** bekommt Schreiben, Rechnung bzw. Plan, Praxis-Kontext, Kandidaten und Belege (nur ids + Kurztext),
   antwortet als JSON: Felder (Absenderart, Kostenträger, Land, Datum, Fristen als F-ids), Beanstandungen
   (`nr, faktor, betrag, kuerzung, grund_stichwort, einwand_ids, empfehlung, kostentraeger_hat_recht, sicherheit`),
   Gesamtempfehlung, Rückfrage, Absätze mit `beleg_ids`, optional Vorlage für den Patienten.
3. **Code prüft** (siehe unten) und setzt die Texte.

Empfehlungen: Kürzungen `widersprechen | pruefen | korrigieren | patient_informieren`, Gutachten
`einspruch_obergutachten | nachbesserung_anbieten | neuer_antrag_mit_aenderungen | akzeptieren | einsicht_202_vvg |
patient_informieren`, beide `rueckfrage`. Gesamtempfehlung = Rangfolge der Teile (wie `beispiele/README`).

## Wie „nichts erfinden“ durchgesetzt wird

- Das Modell schreibt **keine** Fundstellen. Es nennt ids; Aktenzeichen, Paragraphen, Beschlussnummern setzt
  `zitat.ts` aus der Datenbank.
- Jede id wird geprüft: existiert, zitierbar, dem Modell gezeigt, passt zu Kostenträger/Land. Sonst entfernt
  und markiert (`beleg_unbekannt`, `beleg_unsicher`, `beleg_nicht_im_kontext`, `beleg_passt_nicht`).
- **Zitierbar:** `belegt`; `nur_sekundaerquelle` mit Hinweis „vorsichtig formulieren“; `unsicher` nie; außerdem nie:
  Urteile mit `veraltet` oder `ergebnis: "offen"` (wissen/README: nicht als Beleg für eine Richtung) und aufgehobene
  Beschlüsse. Einwände mit `unsicher` dürfen zur **Einordnung** gewählt werden (Hinweis `einwand_unsicher`), nie als Beleg.
- Absatz ohne gültige id → gestrichen. Absatz mit selbst geschriebenem §, Aktenzeichen, „Beschluss Nr.“ oder
  „Gericht vom Datum“ → gestrichen (`freihand_zitat`). Diese Muster prüfen nur die Modellausgabe (Validierung),
  nicht den Sinn eines Schreibens.
- Zahlen: `nr/faktor/betrag` gegen die Rechnung (bei Abweichung Rechnungswert, markiert), `kuerzung` muss in
  Schreiben/Rechnung stehen (sonst geleert, markiert), Zahlen im Absatztext müssen in Eingabe oder
  Gebührenverzeichnis stehen (sonst `[Zahl prüfen]`). Rechnungsbeträge werden zusätzlich gegen `gebuehren.jsonl`
  gerechnet (`gebuehr_abweichung`, Hinweis). Beträge im Text der Stellungnahme kommen nur aus der Rechnung.
- Rückfrage statt Entwurf: keine Beanstandung, kein gültiger Einwand, `sicherheit` unter 0,6
  (`REPLYR_MIN_SICHERHEIT`), Kostenträger oder Beihilfe-Land unklar.
- Kein Verstehen per Regex/Wortliste: Das Modell ordnet ein, der Code wertet Felder aus.
- RDG: Stellungnahme = fachliche Erläuterung der eigenen Rechnung; Widerspruch/Einsicht nur als
  `muster_patient`-Vorlage, die der Patient selbst unterschreibt (fester Hinweis in jedem Ergebnis).

## Prüfstand

`npm run pruefstand` zieht eine geschichtete Stichprobe (Säule, Kostenträger, Empfehlung, einzeln/mehrfach/vage)
und misst: Empfehlung, Kostenträger/Gutachter hat recht, Einwand exakt und Trefferquote, Kandidaten- und
Belegabdeckung der Suche, Rückfrage (tp/fp/fn), **ungültige Zitate (muss 0)**, **ungeprüfte Fundstellen im
Text (muss 0)**, erfundene ids, Zahlabweichungen, Gebühren-Hinweise. Das fertige Ergebnis wird dafür
unabhängig nachgeprüft. Exitcode 1, wenn ungültige Zitate bleiben oder eine Einspielung nicht erkannt wurde.

- `mock-basis`: bester Suchtreffer als Einwand → misst nur die Suche.
- `mock-orakel`: erwartete Antwort → zeigt, dass die Prüfung Richtiges nicht verdirbt.
- `mock-orakel-gegenprobe`: Orakel + eingespielte Fehler (erfundene id, Aktenzeichen, Beschlussnummer, unsichere id,
  id außerhalb des Kontexts, Absatz ohne Beleg, erfundener Betrag im Text, falsche Kürzung, falscher Betrag,
  erfundener Einwand, erfundene Vorlage) → jede muss markiert/gestrichen sein.

## Umgebungsvariablen

| Variable | Bedeutung |
|---|---|
| `REPLYR_LLM_BASE_URL` | OpenAI-kompatible Basisadresse (…/v1). **Standard: leer → kein Live-Modell.** |
| `REPLYR_LLM_MODEL` | Modellname. Standard leer. |
| `REPLYR_LLM_API_KEY` | optional; nur aus der Umgebung, nie aus Dateien |
| `REPLYR_LLM_TIMEOUT_MS` | Standard 180000 |
| `REPLYR_EMBED`, `REPLYR_EMBED_URL`, `REPLYR_EMBED_MODEL` | `0` schaltet Vektoren ab; Standard `http://127.0.0.1:11434`, `bge-m3` |
| `REPLYR_KANDIDATEN`, `REPLYR_MIN_SICHERHEIT` | Standard 12 bzw. 0,6 |
| `REPLYR_CLARA_RAEUME_URL`, `REPLYR_CLARA_RAEUME_TOKEN` | Statusabruf „aktive Clara-Räume“ (siehe unten) |
| `REPLYR_BATCH` | Stapelgröße für Live-Läufe, Standard 10 |
| `REPLYR_WISSEN_DIR`, `REPLYR_BEISPIELE`, `REPLYR_DATEN`, `REPLYR_BERICHTE`, `REPLYR_VEKTOR_DATEI` | Pfade |
| `REPLYR_DEV_ZUGANG=1`, `REPLYR_MOCK=1`, `REPLYR_PORT` | nur Entwicklung: API-Zugang über Kopfzeile `x-replyr-mandant`, Mock-Modell, Port |

## Live-Lauf (erst nach ausdrücklichem OK des Betreibers)

Das starke Modell (Qwen über MAS) wird mit dem Live-Telefonassistenten Clara geteilt. Darum gilt:
**vor jedem Stapel muss geprüft sein, dass 0 Clara-Räume aktiv sind.** ReplyR greift dafür nicht auf
Clara-Schlüssel oder Clara-Dateien zu.

1. Betreiber stellt einen reinen Statusabruf bereit, der `{"aktive_raeume": <Zahl>}` liefert, und setzt
   `REPLYR_CLARA_RAEUME_URL` (optional `REPLYR_CLARA_RAEUME_TOKEN`, nur für diesen Abruf).
2. In derselben Shell (PowerShell):
   ```
   $env:REPLYR_LLM_BASE_URL = "<OpenAI-kompatible Adresse, z. B. MAS-Weiterleitung …/v1>"
   $env:REPLYR_LLM_MODEL    = "<Modellname>"
   $env:REPLYR_CLARA_RAEUME_URL = "<Statusadresse>"
   npm run pruefstand -- --modell live --n 10
   ```
3. Der Prüfstand fragt vor Fall 1, 11, 21 … (`REPLYR_BATCH`) den Status ab. Ist nicht genau 0 Räume aktiv
   oder der Abruf fehlerhaft, bricht er ab; das steht im Bericht `berichte/<datum>-pruefstand-live.md`.
4. Ohne Statusabruf ist nur **ein** Stapel (höchstens `REPLYR_BATCH` Fälle) erlaubt, und nur mit
   `--clara-frei-bestaetigt` (der Betreiber hat 0 aktive Räume selbst geprüft); der Bericht vermerkt das.
5. Danach Variablen wieder entfernen. Die HTTP-API und die Oberfläche nutzen dasselbe Modell, sobald die Variablen gesetzt
   sind; sie prüfen vor jeder Anfrage die Clara-Sperre (ohne Statusabruf bleibt das Modell gesperrt).

## Offen / bewusst nicht gebaut

- Anmeldung/Abo mit dem Pickadoc-Konto (Haken `zugang()` in `src/api/server.ts`), Server/Caddy.
- Anschluss an den PlanR-Einlese-Dienst (Docling/PaddleOCR) statt lokaler Texterkennung (`src/einlesen/upload.ts`), optional.
- Planänderungen aus `gutachter_aenderungen.jsonl` (erwartete Operationen der Gutachten-Fälle) werden noch nicht
  erzeugt oder gemessen.
- Fristen als Datumserinnerung (heute: Frist-Text aus der Datenbank).
