# Qwen gegen die Musterbriefe – Runden 5 bis 10 (01.12.2026)

Maßstab: `musterbriefe.md` (= 5 Punkte) und `kernpunkte.json`. Alle Läufe online über replyr.pickadoc.de mit dem Live-Qwen
(qwen3.6:35b-a3b), nur die 10 nachgestellten Beispielfälle, immer erst wenn Clara frei war.

## Was geändert wurde

- Zweiter Schritt urteilt zuerst („Hat der Kostenträger hier recht?“), dann schreibt er: bei „ja“ ein kurzer anerkennender Absatz,
  sonst Fakten-Absatz + Regel-Absatz. Stil-Vorbild aus dem Musterbrief im Prompt.
- Angaben der Praxis (Kartei, Kontext) gehen allgemeinen Datenbankeinträgen vor.
- Code baut den Schlusssatz („Ergebnis:“ bzw. bei Gutachten „Vorgehen:“), Beträge nur, wenn sie so im Schreiben stehen.
- Schutzfilter je Satz: interne Kennungen, Gerichte/Beratungsforum/Kammer/KZBV ohne passenden Beleg, Forderungen mit Betrag
  (stehen im Ergebnis), bei Gutachten „Erstattung/Kürzung“, fremde Zähne, Fristen. Gestrichene Sätze stehen als Markierung im Ergebnis.
- Zweiter Anlauf, wenn das Urteil der ersten Einordnung widerspricht oder der Konter nach den Filtern zu dünn ist.
- Schlusssatz folgt dem Text, wenn der Text dem Kostenträger recht gibt. Fortlaufende Nummern. Erste Stufe wird bei kaputtem JSON einmal wiederholt.
- „§ 10 Abs. 3 GOZ verlangt …“ wird bei nicht gedecktem Paragraphen zu „Die GOZ verlangt …“ statt zu einem kaputten Satz.

## Zahlen

| Runde | Kernpunkte | Ø Wörter | Ø Sekunden | falsch zugeordnet | JSON-Fehler |
|---|---|---|---|---|---|
| 4 (vorher) | 34/35 | 629 | 17 | 5 | 0 |
| 5 | 31/35 | 249 | 11 | 2 | 0 |
| 6 | 28/35 | 249 | 12 | 3 | 0 |
| 7 | 31/35 | 246 | 13 | 0 | 0 |
| 8 | 28/35 | 228 | 16 | 6 | 1 |
| 9 | 31/35 | 240 | 15 | 3 | 0 |
| 10 | 33/35 | 275 | 13 | 2 | 0 |

Musterbriefe haben 80 bis 300 Wörter. Die Briefe sind jetzt etwa so lang wie die Muster (vorher mehr als doppelt so lang).

## Bewertung Runde 10 je Brief (1–5, Musterbrief = 5)

| Fall | Urteil je Punkt | Fakten | Argument | Sprache | Gesamt | Was fehlt / falsch |
|---|---|---|---|---|---|---|
| 01 PKV Kürzung | richtig | gut (regio 26/35) | gut | 3 | 4 | „im dritten Kalenderjahr“ statt „dritter Index im Jahr“ |
| 02 PKV Faktor | richtig | gut | gut | 3 | 4 | etwas wiederholend |
| 03 Beihilfe NRW | richtig | gut | gut | 3 | 4 | – |
| 04 Beihilfe Bund | 1 Punkt falsch | mittel | widersprüchlich | 3 | 2 | GOZ 8000 gegen die Beihilfe verteidigt, 8010 aber anerkannt |
| 05 Beihilfe Bayern | richtig | mittel | mittel | 3 | 3,5 | Begründung „sehr harter Knochen“ nicht wörtlich genannt |
| 06 Zusatz | richtig | gut | gut | 3 | 4 | – |
| 07 Gutachten ZE | 2 Punkte falsch | erfunden | falsch | 3 | 1,5 | Zahn 27 angeblich überkronungsbedürftig (steht so nicht in der Kartei), Krone 14 ästhetisch verteidigt |
| 08 Gutachten PAR | richtig | Zahl falsch | gut | 3 | 3,5 | „5 bis 7 mm“ statt 5 bis 6 mm |
| 09 Mängel | richtig | gut | dünn | 3 | 3 | Regress/Pflichtverletzung fehlt |
| 10 Beratungszahnarzt | richtig | gut | mittel | 3 | 3 | § 202 VVG falsch eingesetzt (Patient fordert an, nicht die Praxis), „All-on-6“ |

Durchschnitt Runde 10: etwa 3,3 von 5. In Runde 9 war 07 richtig (4), dafür 04 in sich widersprüchlich.

## Ehrliches Fazit

- Sprache: klar, sachlich, keine Floskeln mehr, keine internen Kennungen, kaum noch erfundene Gerichte. Aber steifer und
  wiederholender als der Musterbrief („Die Praxis …“, „Der Kostenträger hat übersehen …“), gelegentlich falsche Wörter.
- Argument: In 7 bis 8 von 10 Briefen liegt Qwen inhaltlich richtig und trifft die Kernpunkte. In jedem Lauf sind aber 1 bis 2 Briefe
  dabei, in denen Qwen einen Punkt falsch beurteilt oder einen Fakt verdreht – und welcher es ist, wechselt von Lauf zu Lauf.
- Grenze: Das Modell (35B, davon 3B aktiv je Wort) hält das Urteil nicht stabil. Das lässt sich mit Prompt und Filtern nicht
  ganz beheben; die Filter können nur streichen, nicht richtig denken. Auf Musterbrief-Niveau kommt Qwen damit nicht verlässlich.
- Was weiter helfen würde: (a) ein größeres Modell auf pickadoc1, (b) ein zweiter Prüfdurchgang nur fürs Urteil mit
  Gegenprobe gegen die Kartei, (c) Pflicht-Durchsicht durch die Praxis vor dem Versand (die Markierungen zeigen, wo).
