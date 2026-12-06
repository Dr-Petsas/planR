# PlanR-Planformat und Format „gutachter_aenderung“

Stand: 30.11.2026. Nur Code gelesen, nichts geändert.
Ziel: Was ein GKV-Gutachter im Planungsgutachten verlangt, soll später mit einem Knopf auf den PlanR-Plan gehen.
Zuerst Zahnersatz (ZE/HKP), dazu kurz PAR, KFO, KB.

Zeilenangaben gelten für den Stand vom 30.11.2026. Pfade sind relativ zu `F:/PlanR`, außer sie beginnen mit `MAS-2/`
(= `F:/MAS-2`). **ungeprüft** heißt: im Code nicht bestätigt, nur fachlich angenommen oder aus der Aufgabe übernommen.

---

## 1. So sieht ein HKP-Plan aus

Der Plan ist ein JSON-Objekt `HkpPlan` (`ZE/HKP/src/types.ts:239-290`). Ein leerer Plan entsteht mit `leererPlan()`
(`ZE/HKP/src/store/plan.ts:12-48`). Beim Laden ergänzt `planNormalisieren()` fehlende Felder, macht Zeile R groß und
nimmt Brückenstriche aus Zeile TP heraus (`store/plan.ts:63-95`).

### 1.1 Zahnschema: Zeilen B, R und TP

`zaehne: Record<string, ZahnZeilen>` (`types.ts:260`), ein Eintrag für jeden der 32 Zähne (FDI 11–48, `engine/zahnschema.ts:2-4`).

| Feld | Bedeutung | Stelle |
|---|---|---|
| `B` | Zeile B (Befund), eHKP-Kürzel klein: `f`, `x`, `k`, `kw`, `ww`, `pw`, `b`, `bw`, `e`, `ew`, `t`, `tw`, `i`, `ix`, `sk`, `skw` … | `types.ts:153`, Liste `zahnschema.ts:14-49` |
| `R` | Zeile R (Regelversorgung), groß: `K`, `KV`, `B`, `BV`, `E`, `H`, `T`, `TV` … **Wird nur von der Regelengine gesetzt.** | `types.ts:154` |
| `TP` | Zeile TP (Therapieplanung). Leer heißt: Regelversorgung gilt. Gesetzt und ≠ R heißt: gleichartig oder andersartig. | `types.ts:155`, Liste `zahnschema.ts:51-116` |
| `bAnfang`, `bEnde` | Brückenanfang bzw. -ende in Zeile TP („-K“, „K-“) | `types.ts:157-158` |
| `labor` | Laborweg bei Kürzeln mit mehreren BEB-Wegen (Vollanatomie, Zirkon-Teleskop) | `types.ts:163` |

Wichtige Mengen: `FEHLEND` (Lücke, auch `x`), `VERSORGUNG_NOETIG` (`f`, `x`, `bw`, `ew`, `abw`), `KRONE_NOETIG`
(`ww`, `kw`, `aw`, `ur`), `TEILKRONE_NOETIG` (`pw`, `pkw`) in `zahnschema.ts:123-128`.

Dazu:
- `zeileR?: Record<string,string>`: Zeile R, wie sie auf dem HKP steht, wenn sie von der Rechengrundlage abweicht
  (Teilplanung). Setzt nur die Engine (`types.ts:282-286`, gesetzt in `engine/aufwertung.ts:46-48`).
- `unversorgt?: string[]`: Lücken, die in diesem Plan ausdrücklich ohne Ersatz bleiben (Teilplanung) (`types.ts:277-281`).
- Gespeicherte Pläne tragen bei reiner Regelversorgung Zeile R zusätzlich in TP (`planMitRegelInTp`,
  `engine/regelInTp.ts:47`); beim Laden wird diese Kopie wieder entfernt (`store/plan.ts:70-71`).

### 1.2 Festzuschuss-Befunde

`befunde: FestzuschussBefund[]` (`types.ts:272`, Typ `types.ts:141-150`):
`{ id, nr ("1.1", "2.1", "3.2" …), zahnGebiet ("14-16", "OK" …), anzahl, auto?, fakultativ?, nachtraeglich? }`.
`auto: true` = von der Engine. Beim Neurechnen werden alle `auto`-Befunde ersetzt, Hand-Befunde bleiben
(`aufwertung.ts:52`).

### 1.3 Positionen

`positionen: Position[]` (`types.ts:273`, Typ `types.ts:87-118`):
`{ id, ebene: 'BEMA'|'GOZ'|'BEL'|'BEB'|'MAT', nr, zahn, anzahl, faktor?, preis?, text?, auto?, fakultativ?, labor?,
nachtraeglich?, faktorBegruendung?, rolle? … }`.
- `auto: true` = aus der Regelengine. Beim Neurechnen ersetzt; Hand-Positionen bleiben (`aufwertung.ts:31-53`).
- `ausgeschlossen: string[]` (`types.ts:274-275`): bewusst entfernte Engine-Positionen als `"ebene|nr|zahn"`; sie kommen
  beim Neurechnen nicht wieder (`aufwertung.ts:35-36`).

### 1.4 Klinische Angaben (Zuschlagsbefunde)

`klinisch: KlinischeAngaben` (`types.ts:184-215`), steuert Zuschläge in `regeln.ts` (`zuschlaegeAnsetzen`, ab ca. Zeile 160):

| Feld | Befund | Wirkung in der Engine |
|---|---|---|
| `stiftKonfektioniert: string[]` | 1.4 | BEMA 18a (`regeln.ts` ca. 179) |
| `stiftGegossen: string[]` | 1.5 | BEMA 18b + BEL 1050 |
| `stiftAdhaesiv: string[]` | 1.4 gleichartig | GOZ 2180/2195/2197 |
| `stiftNachtraeglich: string[]` | Kennzeichen „nach Bewilligung angefallen“ | `nachtraeglich` an Befund und Positionen |
| `disparallel: string[]` | 2.6 | BEMA 91e + BEL 1341, nur an Brückenankern |
| `metallbasisOK/UK: boolean` | 4.5 | nur bei Total- oder Deckprothese |
| `stuetzstift: boolean` | 4.9 | nur bei Total- oder Deckprothese |
| `atrophieOK/UK: boolean` | 7.6 | nur mit 7.5 |
| `deckprotheseOK/UK?: boolean` | Cover-Denture statt Modellguss | |
| `supraRegel?: string[]` | 7.1 Ausnahmefall Nr. 36 a | |

Weitere Eingaben der Engine: `weitere: WeitereAngaben` (`types.ts:168-181`: Unfall, Interim/Immediat OK/UK,
„unbrauchbar“, Alter der alten Prothese, NEM, Direktabrechnung) und `reparaturen: Reparatur[]`
(`types.ts:217-223`, Befundklasse 6/7.3/7.4/7.7).

### 1.5 Sonstige Felder

`verwaltung` (`types.ts:242-259`, u. a. `art: 'HKP'|'WE'`, `antragsnummer`, `antragsnummerUrspruenglich`,
`therapieschritt`), `bemerkungen`, `zuschuss: { bonus: '60'|'70'|'75', haertefall }` (`types.ts:276`),
`versorgungsart: 'auto'|'regel'|'gleichartig'|'andersartig'` (`types.ts:287`), Ausführung (`abformung`,
`abformungProthese`, `implantat`, `werkstoffe`, `einstellungen`).

**Kein Feld für das Gutachten.** Der HKP-Vordruck zeigt nur ein leeres Kästchen „Gutachterlich befürwortet“
(`ZE/HKP/src/components/Teil1.tsx:392-398`). Ergebnis, Datum und Auflagen des Gutachters speichert der Plan nicht.

### 1.6 Rechenweg der Engine

1. `regelversorgungErmitteln(zaehne, optionen)` (`engine/regeln.ts:263`): aus Zeile B → Zeile R, FZ-Befunde,
   BEMA/BEL-Positionen. Ergebnis `RegelErgebnis` (`regeln.ts:12-27`). Ist der Befund nicht schlüssig, ist `fehler`
   gesetzt und R, Befunde und Positionen bleiben leer.
2. `regelOptionen(plan)` (`regeln.ts:146-147`): nimmt `weitere`, `klinisch`, `reparaturen`, `unversorgt` mit.
3. `befundFehler(plan)` (`regeln.ts:154-166`): Gründe, warum aus B keine Regelversorgung folgt (mit Merkspeicher).
4. `therapieAnwenden(regel, zaehne, plan)` (`regeln.ts:901-915`) → `therapieplanAnwenden` (`engine/therapie.ts:189`):
   Zähne mit TP ≠ R bekommen GOZ statt BEMA und BEB statt BEL; dazu Implantat- und Abformungspositionen.
   Gleich-/andersartig: `andersartig()` (`therapie.ts:121`).
5. `regelUebernehmen(plan, regel)` (`aufwertung.ts:31-53`): schreibt R, `auto`-Befunde und `auto`-Positionen in den Plan.
6. `berechnen(plan, listen)` (`engine/berechnung.ts:486`): Preise, Summen, Festzuschuss, Eigenanteil, Hinweise
   (`Ergebnis`, `berechnung.ts:114-156`); Versorgungsart `versorgungsartErmitteln` (`berechnung.ts:300`).

Zusammengefasst als „wie der Knopf Berechnen“: `neuRechnen(plan)` in `ZE/HKP/src/kiPlan.ts:107-114`.

### 1.7 Speichern und Laden

- Im Browser: `localStorage` je Mandant (`store/plan.ts:109-121`).
- Register in MAS: Firestore `clients/{clientId}/hkp/{id}` mit `planJson` (String), `status`, `version`, `verlauf`,
  `offeneAenderung` (`MAS-2/backend/src/hkp/store.js:1-4, 54-114`). Änderungen nur mit passender `version`, sonst
  `KonfliktFehler` (`store.js:92-109`).
- Status: `wartet_auf_freigabe | freigegeben | eingereicht | genehmigt | abgelehnt | abgerechnet | verworfen`
  (`store/register.ts:24`, `store.js:9-11`). **Kein Status „zurückgestellt“ oder „Gutachten“.**
- PlanR-Planer → `/api/register/hkp…` im PlanR-Server (`Start/plaene-server.ts:669-697`, Weiche Zeile 4480), der an
  MAS `/planr/hkp…` weiterreicht. Client: `registerAnlegen`/`registerSpeichern`/`registerStatusSetzen`
  (`store/register.ts:240-247`). MAS `PUT /planr/hkp/:id` schreibt Plan und Status ohne Statusprüfung
  (`MAS-2/backend/src/routes/hkp.js:1068-1098`).
- Übersicht `/api/plaene` mit Aktionen `loeschen, zurueck, export, import, befund, pvs, pvs-import`
  (`plaene-server.ts:1760, 4486-4560`); HKPs kommen dort aus MAS.

---

## 2. Vorhandene Änderungs-Befehle

Es gibt **drei** Wege, einen Plan zu ändern. Für den Gutachter-Knopf passt Weg A am besten.

### Weg A: Schritte der KI-Zeile (`KiSchritt`) — bester Anknüpfungspunkt

Typ in `ZE/HKP/src/planKi.ts:103-109` (geteilt aus `_gemeinsam/src/planKi.ts`), ausgeführt am Kassen-HKP von
`hkpAnwenden(plan, schritte, praxis)` (`ZE/HKP/src/kiPlan.ts:176-308`). Das Sprachmodell liefert nur die Schritte;
der Planer prüft jeden Schritt selbst und rechnet danach neu.

| op | Felder | Was passiert im Kassen-HKP |
|---|---|---|
| `zahn` | `zahn`, `felder: { befund?, planung?, brueckeAnfang?, brueckeEnde?, werkstoff? }` | `zahnSetzen` (`kiPlan.ts:87-104`): setzt B und/oder TP. Wird nur B geändert und war TP = altes R, wird TP geleert. Lehnt Krone auf `f` ab. Werte werden gegen die Kürzellisten geprüft (`zahnWerte`, `planKi.ts:150-175`). Danach `neuRechnen`. Zeile R ist **kein** Feld. |
| `schalter` | `name`, `wert` | Liste in `schalter()` (`kiPlan.ts:41-70`): `bonus` (60/70/75), `haertefall`, `versorgungsart`, `abformung`, `abformungProthese`, `labor`, `kronenmaterial`, `verblendung`, `implantat.abformung/abutment/system`, `bemerkung` (Freitext, max. 600 Zeichen), `kronenDazu` (Zahnliste → Befund ww/kw), `reparatur.<art>` (Gebiet), `zielEigenanteil`. |
| `hinzu` | `ebene, nr, zahn, anzahl, faktor?` | über `positionAendern` (Hand-Position) (`kiPlan.ts:121-128`) |
| `setze` | `id, anzahl?, faktor?, begruendung?` | Anzahl, GOZ-Faktor, Begründung § 10 GOZ; kein eigener Preis (`kiPlan.ts:129-151`) |
| `weg` | `id` | Position entfernen; Engine-Position kommt nach `ausgeschlossen` (`kiPlan.ts:131-132`) |
| `zurueck` | – | letzte KI-Änderung zurücknehmen, bis zu 10 Stände (`planKi.ts:304-313`) |

Reihenfolge in `hkpAnwenden`: zuerst Zahnschema und einfache Schalter → `neuRechnen` → Ausführung → Material je Zahn
→ Einzelpositionen → Zielbetrag. Ergebnis `{ plan, getan[], nicht[] }`.

Sperre: Die KI-Zeile ist gesperrt, sobald der Plan im Register nicht mehr `wartet_auf_freigabe` ist
(`ZE/HKP/src/App.tsx:199`; `kiDienst` weist dann alles ab, `planKi.ts:303`).
**Ein Gutachten kommt aber erst nach „eingereicht“.** Siehe Abschnitt 4.

### Weg B: Clara-Engine für MAS (`src/clara/index.ts`)

- `positionAendern(plan, { aktion: 'entfernen'|'hinzufuegen'|'anzahl'|'faktor', ebene, nr, zahn?, anzahl?, faktor? })`
  (`clara/index.ts:236-312`). Spricht Positionen über **ebene/nr/zahn** an, nicht über die id. Das passt besser zu
  Gutachtertexten („BEMA 18b an 21 streichen“).
- `ausfuehrungAendern(plan, Ausfuehrung)` (`clara/index.ts:319-337`), `Ausfuehrung` =
  `{ werkstoff?, abformung?, labor?, implantatSystem?, privatStufe?, verblendung? }` (`engine/ausfuehrung.ts:13-23`),
  angewendet von `ausfuehrungAnwenden` (`ausfuehrung.ts:250-293`).
- In MAS mit Vorschlag und Bestätigung: `offeneAenderung { id, aenderung, version, ablauf }`, erst beim „ja“
  geschrieben (`MAS-2/backend/src/routes/hkp.js:3043-3100`). Auch hier: nur bei Status `wartet_auf_freigabe`
  (`hkp.js:3051-3053`, Text: „Für Änderungen bitte einen Änderungs-HKP in PlanR anlegen.“).

### Weg C: Sprachauftrag (`engine/auftrag.ts`)

`auftragVerstehen(text)` (`auftrag.ts:295`) → `HkpAuftrag` (`auftrag.ts:20-65`: `versorgung`, `kiefer`, `pfeiler`,
`glieder`, `entfernen`, `erhalten`, Ausführung …) → `planAusAuftrag(auftrag, befund, optionen)` (`auftrag.ts:854-897`)
→ `planRechnen` (`auftrag.ts:1244-1384`). Antwort ist ein ganzer neuer Plan oder eine `Rueckfrage`
(`auftrag.ts:70-77`, Gründe `versorgung | kiefer | pfeiler | befund_fehlt | … | adhaesiv`).
„Brücke von 14 auf 16“ wird über `BRUECKEN_SPANNE` (`auftrag.ts:465`) zu Pfeilern und Gliedern.
**Dieser Weg baut den Plan neu**, er ändert keinen bestehenden. Für Gutachter-Auflagen nur brauchbar, wenn man den
ganzen Plan neu bestellt; manuelle Positionen, Begründungen und Faktoren gingen dabei verloren. Daher: nicht der
Hauptweg. Brauchbar ist seine **Rückfrage-Liste** als Vorbild für `rueckfrage_wenn`.

---

## 3. Vorschlag: Eintrag `gutachter_aenderung`

### 3.1 Aufbau

Angelehnt an die Einträge in `checkr/wissen/*.jsonl` (id, art, titel, kurz, quelle…, sicherheit). Eine Zeile JSONL
je Auflage-Typ. `operationen` nutzt **wo möglich wörtlich die `KiSchritt`-Form** (Weg A), damit `hkpAnwenden` sie
ohne Übersetzung ausführen kann. Was es dort nicht gibt, ist mit `"neu": true` markiert (siehe Abschnitt 4).

```json
{
  "id": "GA-ZE-X-STATT-ERHALT",
  "art": "gutachter_aenderung",
  "bereich": "ZE",                       // ZE | PAR | KFO | KB
  "auflage_typ": "zahn_nicht_erhaltungswuerdig",
  "titel": "Zahn nicht erhaltungswürdig",
  "ausloeser": ["Zahn {zahn} ist nicht erhaltungswürdig", "Extraktion von {zahn} angezeigt"],
  "parameter": { "zahn": "FDI, Pflicht" },
  "vorbedingung": { "plan_status": ["eingereicht"], "zahn_befund_vorher": ["k","kw","ww","pw","t","tw"] },
  "operationen": [
    { "op": "zahn", "zahn": "{zahn}", "felder": { "befund": "x", "planung": "" } }
  ],
  "folgen": "Engine rechnet Zeile R, Festzuschuss-Befunde und BEMA/BEL neu (neuRechnen). Zeile R wird nie gesetzt.",
  "rueckfrage_wenn": ["..."],
  "beleg_ids": [],                        // später: recht.jsonl / beschluesse.jsonl
  "sicherheit": "entwurf"
}
```

Regeln für alle Einträge:
- Platzhalter `{zahn}`, `{zaehne}`, `{kiefer}` füllt der Leser des Gutachtens; sie müssen **aus dem Gutachten** stammen,
  nie geraten werden.
- **Niemals `R` oder `befunde` (FZ) setzen.** Das tut nur die Engine.
- Positionen über `ebene/nr/zahn` ansprechen (wie `positionAendern`), nicht über die interne `id`; der Knopf löst die
  id erst beim Anwenden auf.
- Jede Anwendung zeigt vorher/nachher (Festzuschuss, Eigenanteil, Zeile R) und wartet auf das Ja der Praxis
  (wie `offeneAenderung` in MAS).

### 3.2 Zwölf durchgerechnete Beispiele (10 ZE, 2 andere Bereiche)

**1. Zahn nicht erhaltungswürdig (ZE)**
```json
{"id":"GA-ZE-X-STATT-ERHALT","art":"gutachter_aenderung","bereich":"ZE","auflage_typ":"zahn_nicht_erhaltungswuerdig",
 "ausloeser":["Zahn 26 ist nicht erhaltungswürdig, Befund x statt k"],
 "operationen":[{"op":"zahn","zahn":"{zahn}","felder":{"befund":"x","planung":""}}],
 "folgen":"Lücke an {zahn}: Engine bestimmt neu (z. B. 2.1 Brücke statt 1.1 Krone, oder Wechsel in Klasse 3 bei Freiend). Zeile R, FZ, BEMA/BEL neu; Extraktion selbst ist keine HKP-Position.",
 "rueckfrage_wenn":["an {zahn} oder einem Nachbarzahn steht eine eigene TP (Brücke, Teleskop, Implantat) – Planung muss neu besprochen werden",
   "befundFehler() meldet danach einen Fehler (Befund nicht schlüssig)",
   "durch die neue Lücke springt die Befundklasse (z. B. 2.x → 3.1) – Versorgungsform ändert sich, nicht nur der Zuschuss",
   "Gutachten nennt keinen Zahn"],
 "beleg_ids":[]}
```
Verwendet `zahnSetzen` wie vorhanden. Ob `planung: ""` bei einer eigenen TP richtig ist, entscheidet die Praxis, daher Rückfrage.

**2. Teleskop an 33 nicht befürwortet, Modellguss mit Halteelement (ZE)**
```json
{"id":"GA-ZE-TELESKOP-NICHT","bereich":"ZE","auflage_typ":"teleskop_nicht_befuerwortet",
 "ausloeser":["Teleskopkrone an 33 nicht befürwortet, Versorgung mit Modellgussprothese und gegossener Halte- und Stützvorrichtung"],
 "operationen":[{"op":"zahn","zahn":"{zahn}","felder":{"planung":""}}],
 "folgen":"TP an {zahn} leer = Regelversorgung des Befunds. Engine entscheidet, ob dort H, K oder nichts steht.",
 "rueckfrage_wenn":["Zeile R an {zahn} ist selbst T/TV (Engine hält das Teleskop für Regelversorgung): Gutachter und Engine widersprechen sich – nichts ändern, Hinweis 'Befund prüfen (z. B. Zahn nicht überkronungsbedürftig?)'",
   "nach dem Leeren von TP bleibt im Kiefer noch ein anderes Teleskop als TP: Kombiversorgung bleibt gleichartig, Praxis fragen",
   "Gutachter verlangt ausdrücklich H statt Regelversorgung – dann op zahn planung 'H' (ungeprüft, ob die Engine das als gleichartig wertet)"],
 "beleg_ids":[]}
```
**ungeprüft**: welche Zeile R die Engine bei Befund 3.1 an einem Klammerzahn schreibt (H oder leer).

**3. Brückenanker 14 statt 15 (15 nicht tragfähig) (ZE)**
```json
{"id":"GA-ZE-ANKER-WECHSEL","bereich":"ZE","auflage_typ":"brueckenanker_wechsel",
 "ausloeser":["15 als Brückenpfeiler nicht geeignet, Brücke 14–16 befürwortet"],
 "parameter":{"alt_anker":"15","neu_anker":"14","anderes_ende":"16"},
 "operationen":[
   {"op":"zahn","zahn":"{alt_anker}","felder":{"befund":"x","planung":""}},
   {"op":"zahn","zahn":"{neu_anker}","felder":{"brueckeAnfang":true}, "nur_wenn":"in TP steht eine eigene Brückenspanne"}
 ],
 "folgen":"15 wird Glied; Engine setzt die Anker der Lücke selbst aus Zeile B (Lücke 15 → Anker 14/16). FZ 2.1 bzw. 2.2 neu.",
 "rueckfrage_wenn":["Gutachten sagt nicht, ob 15 entfernt wird oder als Zahn bleibt – ohne Befund x kann die Engine 14 nicht zum Anker machen",
   "TP enthält eine Brücke mit bAnfang/bEnde: Spanne muss neu gesetzt werden; zahnSetzen löscht die Marken nur, wenn TP leer wird",
   "der neue Anker hat einen Befund, der keine Krone trägt (z. B. f)"],
 "beleg_ids":[]}
```
Grundsatz: Anker nicht „setzen“, sondern den Befund ändern, aus dem die Engine die Anker ableitet.
Die bedingte Operation (`nur_wenn`) gibt es in `KiSchritt` nicht, siehe Abschnitt 4.

**4. Krone nicht notwendig, Füllung reicht (ZE)**
```json
{"id":"GA-ZE-KRONE-NICHT-NOETIG","bereich":"ZE","auflage_typ":"ueberkronung_nicht_indiziert",
 "ausloeser":["Überkronung 24 nicht indiziert, konservierende Versorgung ausreichend"],
 "operationen":[{"op":"zahn","zahn":"{zahn}","felder":{"befund":"","planung":""}}],
 "folgen":"Versorgung an {zahn} entfällt ganz (so beschreibt es auch der Planer: 'Befund leeren', kiPlan.ts:349). FZ 1.1 dort weg.",
 "rueckfrage_wenn":["{zahn} ist Anker einer Brücke oder Teleskop einer Prothese – dann ändert sich die ganze Konstruktion",
   "an {zahn} hängt ein Stiftbefund in klinisch (1.4/1.5): muss mit raus (op neu, siehe Nr. 6)"],
 "beleg_ids":[]}
```

**5. Keine Erneuerung, vorhandene Krone intakt (ZE)**
```json
{"id":"GA-ZE-KW-STATT-K","bereich":"ZE","auflage_typ":"erneuerung_nicht_notwendig",
 "ausloeser":["Krone 36 klinisch suffizient, Erneuerung nicht befürwortet"],
 "operationen":[{"op":"zahn","zahn":"{zahn}","felder":{"befund":"k","planung":""}}],
 "folgen":"k = intakte Krone, keine Versorgung; als Brückenanker oder Klammerzahn kann der Zahn weiter Teil der Regelversorgung sein (Engine).",
 "rueckfrage_wenn":["vorher war der Befund nicht kw/tw/pkw (Gutachten passt nicht zum Plan)"],
 "beleg_ids":[]}
```
Für Teleskop `tw → t`, für Teilkrone `pkw → ''` (**ungeprüft**, ob `pk` als intakter Befund existiert; die Liste in `zahnschema.ts:14-49` kennt kein `pk`).

**6. Gegossener Stiftaufbau nicht befürwortet, konfektioniert reicht (ZE)**
```json
{"id":"GA-ZE-STIFT-GEGOSSEN-NICHT","bereich":"ZE","auflage_typ":"stiftaufbau_art",
 "ausloeser":["Gegossener Stiftaufbau 21 (1.5) nicht begründet, konfektionierter Aufbau ausreichend"],
 "operationen":[
   {"op":"klinisch","neu":true,"feld":"stiftGegossen","entfernen":["{zahn}"]},
   {"op":"klinisch","neu":true,"feld":"stiftKonfektioniert","hinzu":["{zahn}"]}
 ],
 "folgen":"FZ 1.5 → 1.4, BEMA 18b+BEL 1050 → BEMA 18a (regeln.ts, zuschlaegeAnsetzen).",
 "rueckfrage_wenn":["{zahn} steht nicht in stiftGegossen","Praxis plant einen adhäsiven Glasfaserstift (stiftAdhaesiv) statt konfektioniert"],
 "beleg_ids":[]}
```
**Fehlt heute**: Die KI-Zeile kann `klinisch` nicht setzen (kein Schalter, `kiPlan.ts:41-70`).

**7. Disparallele Pfeiler (2.6) nicht anerkannt (ZE)**
```json
{"id":"GA-ZE-DISPARALLEL-NICHT","bereich":"ZE","auflage_typ":"zuschlag_nicht_anerkannt",
 "ausloeser":["Disparallelität der Pfeiler nicht nachvollziehbar, Zuschlag 2.6 entfällt"],
 "operationen":[{"op":"klinisch","neu":true,"feld":"disparallel","entfernen":["{zahn}"]}],
 "folgen":"FZ 2.6 und BEMA 91e/BEL 1341 fallen weg.",
 "rueckfrage_wenn":["Gutachten nennt keinen Zahn und mehrere Zähne stehen in disparallel"],
 "beleg_ids":[]}
```
Gleiches Muster für `metallbasisOK/UK` (4.5), `stuetzstift` (4.9), `atrophieOK/UK` (7.6): Feld auf `false`.

**8. Interimsprothese nicht notwendig (ZE)**
```json
{"id":"GA-ZE-INTERIM-NICHT","bereich":"ZE","auflage_typ":"interim_nicht_befuerwortet",
 "ausloeser":["Interimsversorgung OK nicht erforderlich"],
 "operationen":[{"op":"weitere","neu":true,"feld":"interim{kiefer}","wert":false}],
 "folgen":"Befundklasse 5 und ihre Positionen entfallen; Engine rechnet neu (interimOK/UK gehen über regelOptionen ein).",
 "rueckfrage_wenn":["Kiefer nicht genannt und beide Kiefer haben interim=true"],
 "beleg_ids":[]}
```
**Fehlt heute**: kein Schalter für `weitere` (interim, immediat, unbrauchbar, alter, unfall).

**9. Bonus nicht nachgewiesen (ZE)**
```json
{"id":"GA-ZE-BONUS","bereich":"ZE","auflage_typ":"bonus_korrektur",
 "ausloeser":["Bonusheft lückenhaft, Festzuschuss 60 %"],
 "operationen":[{"op":"schalter","name":"bonus","wert":"60"}],
 "folgen":"Nur der Festzuschuss-Prozentsatz ändert sich.",
 "rueckfrage_wenn":["Meist schreibt das die Kasse, nicht der Gutachter – Quelle prüfen"],
 "beleg_ids":[]}
```
Geht heute schon (Schalter `bonus`). Hinweis: `bonus` steht in `NIE_ABHILFE` (`planKi.ts:64`); das gilt nur für den
automatischen Korrekturlauf, nicht für einen ausdrücklichen Auftrag.

**10. PAR-Vorbehandlung erforderlich, Plan zurückstellen (ZE)**
```json
{"id":"GA-ZE-PAR-VORBEHANDLUNG","bereich":"ZE","auflage_typ":"vorbehandlung_erforderlich",
 "ausloeser":["Vor prothetischer Versorgung systematische PAR-Behandlung erforderlich; Neuplanung nach Abschluss"],
 "operationen":[
   {"op":"status","neu":true,"wert":"zurueckgestellt","grund":"PAR-Vorbehandlung"},
   {"op":"aufgabe","neu":true,"text":"PAR-Plan anlegen (Kassen-PAR), danach HKP neu planen","modul":"PAR"}
 ],
 "folgen":"Keine Änderung am Zahnschema. Festzuschuss und Summen bleiben, der Plan wird nicht eingegliedert.",
 "rueckfrage_wenn":["immer: ob der alte HKP verworfen oder später als neuer HKP geplant wird"],
 "beleg_ids":[]}
```
**Fehlt heute**: Status `zurueckgestellt` gibt es nicht (`register.ts:24`). Nächste vorhandene Wahl wäre `abgelehnt`.

**11. Röntgenbild nachreichen (ZE, keine Planänderung)**
```json
{"id":"GA-ZE-ROENTGEN-NACHREICHEN","bereich":"ZE","auflage_typ":"unterlagen_nachreichen",
 "ausloeser":["Aktuelles OPG/Einzelbild 46 nachreichen, Begutachtung bis dahin ausgesetzt"],
 "operationen":[{"op":"aufgabe","neu":true,"text":"Röntgenbild {was} an Gutachter senden","frist_tage":null}],
 "folgen":"Plan bleibt unverändert.",
 "rueckfrage_wenn":[],
 "beleg_ids":[]}
```
Alternativ heute schon möglich: `{"op":"schalter","name":"bemerkung","wert":"…"}`, aber die Bemerkung steht auf dem
HKP-Vordruck; für eine interne Aufgabe ist sie der falsche Ort.

**12. Teilkrone statt Krone (ZE)**
```json
{"id":"GA-ZE-TEILKRONE","bereich":"ZE","auflage_typ":"versorgungsumfang_kleiner",
 "ausloeser":["An 25 reicht eine Teilkrone"],
 "operationen":[{"op":"zahn","zahn":"{zahn}","felder":{"befund":"pw","planung":""}}],
 "folgen":"Engine setzt PK statt K; FZ 1.2 statt 1.1 (**ungeprüft**, welche FZ-Nr. die Engine für pw ansetzt).",
 "rueckfrage_wenn":["{zahn} ist Brückenanker"],
 "beleg_ids":[]}
```

**13. PAR: Zahn nicht erhaltungswürdig / Gutachten nicht befürwortet (PAR)**
```json
{"id":"GA-PAR-ZAHN-NICHT-ERHALT","bereich":"PAR","auflage_typ":"zahn_nicht_erhaltungswuerdig",
 "ausloeser":["17 nicht erhaltungswürdig, aus der PAR-Therapie herausnehmen"],
 "operationen":[
   {"op":"zahn","zahn":"{zahn}","felder":{"zahnstatus":"2"}},
   {"op":"feld","neu":true,"name":"gutachten","wert":"befuerwortet"}
 ],
 "folgen":"Diagnose, Prüfung und Strecke rechnen neu (PAR/Kassen-PAR/src/kiPlan.ts:23-43).",
 "rueckfrage_wenn":["Gutachten insgesamt 'nicht befürwortet' – keine Planänderung, nur Feld gutachten"],
 "beleg_ids":[]}
```
`zahnstatus` gibt es (`PAR/Kassen-PAR/src/kiPlan.ts:12-20`, Werte 0–6). Das Feld `gutachten`
(`'offen'|'befuerwortet'|'nicht_befuerwortet'`, `PAR/Kassen-PAR/src/types.ts:89, 178`) setzt heute nur die Seite
(`components/AntragReiter.tsx:261`), nicht die KI-Zeile (`FELDER`, `kiPlan.ts:47-58`).

**14. KFO: KIG-Einstufung niedriger (KFO) / KB: Leistung tauschen (KB)**
```json
{"id":"GA-KFO-KIG-NIEDRIGER","bereich":"KFO","auflage_typ":"einstufung_korrektur",
 "ausloeser":["Einstufung KIG D4 nicht nachvollziehbar, D3"],
 "operationen":[{"op":"feld","neu":true,"name":"angaben.kigGrad","wert":3}],
 "folgen":"Unter Grad 3 keine Kassenleistung; Engine (KFO/Kassen-KFO/src/engine/kfo.ts) rechnet Kassenleistung/Eigenanteil neu (ungeprüft im Einzelnen).",
 "rueckfrage_wenn":["Gruppe (kigGruppe) ändert sich mit","Plan ist kein Erstplan (planArt aenderung/verlaengerung)"],
 "beleg_ids":[]}
{"id":"GA-KB-LEISTUNG-TAUSCH","bereich":"KB","auflage_typ":"leistung_ersetzen",
 "ausloeser":["Statt K2 nur K1 befürwortet"],
 "operationen":[{"op":"weg","ebene":"BEMA","nr":"K2"},{"op":"hinzu","ebene":"BEMA","nr":"K1","zahn":"","anzahl":1}],
 "folgen":"Rechnung neu (KB/Kassen-KB/src/engine/kb.ts).",
 "rueckfrage_wenn":["K2 steht nicht im Plan"],
 "beleg_ids":[]}
```
KFO: KI-Zeile kennt nur `hinzu/setze/weg/zurueck`, **keine Schalter** (`KFO/Kassen-KFO/src/kiPlan.ts`, kein `schalter`).
KB: Schalter für Angaben, Labor, Abformung, Bemerkung (`KB/Kassen-KB/src/kiPlan.ts:14-24`); `weg` braucht dort die id.
Die BEMA-Nummern K1/K2 als Beispiel; **ungeprüft**, ob die KB-Liste sie genau so führt.

---

## 4. Was für den Ein-Knopf-Weg fehlt, und Risiken

### 4.1 Fehlende Bausteine

1. **Änderung nach „eingereicht“ ist gesperrt.** KI-Zeile nur bei `wartet_auf_freigabe` (`App.tsx:199`), Clara ebenso
   (`MAS-2/.../routes/hkp.js:3051`). Ein Gutachten kommt danach. Nötig: Knopf „Gutachten übernehmen“, der (a) eine
   neue Version bzw. einen Änderungs-HKP anlegt (Antragsnummer in `antragsnummerUrspruenglich`, `types.ts:256`), oder
   (b) eine eigene erlaubte Änderung nur mit Gutachter-Operationen. Einen „Änderungs-HKP anlegen“ gibt es im Code nicht
   (nur der Hinweistext in MAS). Der MAS-`PUT /planr/hkp/:id` selbst prüft den Status nicht (`hkp.js:1068-1098`) – das
   ist eher eine Lücke als ein Weg.
2. **Keine Operation für `klinisch`** (Stift 1.4/1.5, disparallel 2.6, Metallbasis 4.5, Stützstift 4.9, Atrophie 7.6,
   Deckprothese, supraRegel). Gutachter streichen genau diese Zuschläge oft (**ungeprüft**, aus Fachwissen).
3. **Keine Operation für `weitere`** (Interim/Immediat, unbrauchbar, Alter, Unfall).
4. **Keine Operation für `unversorgt`** (Teilplanung) und keine für `verwaltung` (Therapieschritt, Antragsnummern).
5. **Kein Gutachten-Feld im HKP**: Ergebnis, Datum, Gutachter, Auflagen-Liste, angewandte `gutachter_aenderung`-ids.
   Vorschlag: `HkpPlan.gutachten?: { datum, ergebnis: 'befuerwortet'|'teilweise'|'nicht_befuerwortet', auflagen: {id, parameter, angewandt}[] }`.
   In PAR gibt es das Feld schon, aber ohne KI-Schritt.
6. **Kein Status `zurueckgestellt`** und keine Aufgaben/Wiedervorlage am HKP (Register kennt nur `verlauf`).
7. **Positionen nur über id** in `KiSchritt` (`weg`/`setze`). Für Gutachtertexte braucht der Knopf die Auflösung
   `ebene/nr/zahn → id`; `positionAendern` (Weg B) kann das, aber nur für `entfernen/hinzufuegen/anzahl/faktor`.
8. **Keine bedingten Schritte und keine Vorbedingungen** (`nur_wenn`, `vorbedingung`): `hkpAnwenden` führt alle
   Schritte aus und meldet nur `nicht[]`. Der Knopf muss Vorbedingungen selbst prüfen und bei Abweichung abbrechen,
   nicht teilweise anwenden.
9. **Keine Plan-Differenz als Ergebnis**: `hkpAnwenden` gibt Sätze (`getan`), keinen strukturierten Vorher/Nachher-Vergleich
   von Zeile R und FZ. `positionAendern` und `ausfuehrungAendern` liefern `vorher/nachher` als Zusammenfassung – das
   wäre auch hier nötig.
10. **KFO hat keine Schalter** in der KI-Zeile; **PAR** kann keine einzelnen Positionen; **KB/KFO** haben kein
    Zahnschema in der KI-Zeile.
11. **Undo** gibt es nur im Browser-Speicher der KI-Zeile (10 Stände, `planKi.ts:293-313`), nicht im Register.

### 4.2 Risiken

- **Regelversorgung nie von Hand.** Zeile R, `zeileR` und die `auto`-FZ-Befunde setzt allein die Engine
  (`regelUebernehmen`, `aufwertung.ts:31-53`). Eine Auflage „Regelversorgung ist X“ wird **immer** über Zeile B,
  `klinisch` oder `weitere` ausgedrückt. Widerspricht der Gutachter der Engine bei gleichem Befund, wird nichts
  geändert, sondern gefragt. (Die Regel steht so nicht wörtlich in `AGENTS.md`; sie folgt aus dem Code und den Tests,
  siehe nächster Punkt.)
- **DPF-Regel.** Die Prüfsammlungen sagen: „weicht die Engine ab, gilt die DPF“, und wo die DPF einen Fehler zeigt,
  darf die Engine keine Regelversorgung setzen (`engine/regelversorgung-dpf.test.ts:1-12`,
  `regelversorgung-dpf-therapie.test.ts:7`). Daher: Nach jeder Gutachter-Änderung `befundFehler()` prüfen; ist es nicht
  leer, nicht speichern. Golden-Master und DPF-Tests dürfen für diese Funktion nie mit `-u` angepasst werden
  (`AGENTS.md`, Regel 3).
- **TP bleibt beim Befundwechsel oft stehen.** `zahnSetzen` leert TP nur, wenn TP gleich dem alten R war
  (`kiPlan.ts:95`). Eine eigene Krone (TP `KM`) auf einem neuen Befund `x` würde bleiben; nur `f` + Krone wird
  abgelehnt (`kiPlan.ts:99-101`), `x` + Krone nicht. Deshalb setzen die Beispiele `planung: ""` ausdrücklich und fragen
  bei eigener TP nach.
- **Teilplanung geht verloren**, wenn statt `neuRechnen` „Regelversorgung planen“ läuft (`aufwertung.ts:17-29` wirft
  `unversorgt` weg). Der Knopf muss `neuRechnen` nehmen.
- **Ausgeschlossene Positionen** (`ausgeschlossen`) bleiben nach dem Neurechnen weg. Hat die Praxis eine Engine-Position
  früher entfernt, die der Gutachter jetzt verlangt, kommt sie nicht von selbst wieder.
- **Hand-Positionen und Faktor-Begründungen** bleiben beim Neurechnen erhalten (`aufwertung.ts:33-53`), passen aber
  nach einer Befundänderung evtl. nicht mehr (z. B. GOZ an einem Zahn, der jetzt `x` ist). Nach dem Anwenden das
  Prüfmodul laufen lassen.
- **Sprachmodell darf nichts erfinden.** Zahnnummern und Kürzel müssen wörtlich aus dem Gutachten kommen; die
  KI-Regel 8 in `MAS-2/backend/src/hkp/planKi.js:31` sagt das schon für Messwerte. Fehlt ein Zahn: Rückfrage.
- **Versionskonflikt**: Register schreibt nur mit passender `version` (`store.js:102`). Der Knopf muss den Plan mit
  `version` lesen, anwenden und mit derselben `version` schreiben.
- **Engine-Gleichstand MAS/PlanR**: Wird der Knopf in MAS gebaut, muss `npm run build:engine` mitgezogen werden
  (`AGENTS.md`, Regel 6).

### 4.3 Ungeprüft (Sammlung)

- Welche Zeile R / FZ-Nr. die Engine bei Klammerzahn (Bsp. 2) und bei `pw` (Bsp. 12) setzt.
- Ob es einen intakten Teilkronen-Befund gibt (Bsp. 5; `pk` steht nicht in `BEFUND_KUERZEL`).
- Wie die KFO-Engine `kigGrad` auswertet (Bsp. 14) und ob die KB-Liste K1/K2 so führt.
- Dass PAR/KFO/KB „gesperrt“ sind (aus der Aufgabe übernommen; im Code nicht nachgesehen).
- Welche Auflagen Gutachter in der Praxis am häufigsten schreiben (Fachannahme, kein Beleg; `beleg_ids` leer).
