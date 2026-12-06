# Qwen schärfen mit Musterbriefen – 4 Runden über alle 10 Beispiele (01.12.2026)

Maßstab: musterbriefe.md (Claude) und kernpunkte.json (Kernargumente je Brief, automatisch geprüft).

| Runde | Änderung |
|---|---|
| vorher | zweistufig (erkennen, je Einwand ausarbeiten) |
| nachher | Fakten je Einwand an die eigene Position gebunden, fremde Zähne und erfundene Fristen gestrichen, Fundstellen nach Thema, Abschnitt je Einwand |
| runde3 | Fakten aus Kartei/Praxisangaben ausdrücklich nutzen, Unterlagen anbieten, bei Gutachten Beurteilung ausdrücklich bewerten |
| runde4 | Urteil je Einwand aus der Ausarbeitung, Empfehlung folgt dem Text |

```
== daten\vergleich\vorher
  09-maengelgutachten fehlt: Randschluss bei Eingliederung fotodokumentiert | Einspruch / Obergutachten binnen eines Monats
  10-beratungszahnarzt-pkv fehlt: Praxis bietet Befundbericht an
ok 10/10 · Ø Wörter 576 · Doppelungen 0 · Fristen 1 · fremde Zähne 0 Fälle · falsch zugeordnete Absätze 16 · JSON-Fehler 0 · Ø s 14 · Kernpunkte 32/35
== daten\vergleich\nachher
  09-maengelgutachten fehlt: Randschluss bei Eingliederung fotodokumentiert | kein Ausführungsmangel / keine schuldhafte Pflichtverletzung
  10-beratungszahnarzt-pkv fehlt: Praxis bietet Befundbericht an
ok 10/10 · Ø Wörter 592 · Doppelungen 0 · Fristen 0 · fremde Zähne 0 Fälle · falsch zugeordnete Absätze 7 · JSON-Fehler 0 · Ø s 13 · Kernpunkte 32/35
== daten\vergleich\runde3
  02-pkv-faktor fehlt: 2080: keine schriftliche Vereinbarung als Verlangensleistung (§ 2 Abs. 3)
  09-maengelgutachten fehlt: Randschluss bei Eingliederung fotodokumentiert
ok 10/10 · Ø Wörter 635 · Doppelungen 0 · Fristen 0 · fremde Zähne 0 Fälle · falsch zugeordnete Absätze 7 · JSON-Fehler 0 · Ø s 14 · Kernpunkte 33/35
== daten\vergleich\runde4
  09-maengelgutachten fehlt: Randschluss bei Eingliederung fotodokumentiert
ok 10/10 · Ø Wörter 629 · Doppelungen 0 · Fristen 0 · fremde Zähne 0 Fälle · falsch zugeordnete Absätze 5 · JSON-Fehler 0 · Ø s 17 · Kernpunkte 34/35

```

Empfehlung je Teil laut Prüffall-Erwartung: 19 von 22 getroffen (Runde 3 und 4).

Ehrliche Einordnung: Die Kernpunkte-Prüfung sucht Schlüsselwörter. Sie zeigt, ob Qwen das Argument anspricht, nicht ob es sauber ausgeführt ist. Bei Gutachten (07–09) zählt die Zahnprüfung auch richtige Zähne aus dem Plan als „falsch zugeordnet“.