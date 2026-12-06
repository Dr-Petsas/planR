# Vergleich: Konter von Qwen (ReplyR) und von Claude – Beispielschreiben 02 (PKV, nachgestellt)

Schreiben: Nordmuster Kranken AG, 01.10.2026, Kürzung 383,48 € in drei Punkten:
1. Laborkosten 359,17 € (Vollkeramikkrone Zahn 42) „unangemessen hoch“
2. GOZ 2080, 4× – „Austausch intakter Füllungen auf Wunsch“
3. Anästhetikum (2 Zylinderampullen) 41,92 € – „allgemeine Praxiskosten“

Praxisangaben im Fall: Laborrechnung liegt vollständig bei; Sekundärkaries und Randspalten röntgenologisch dokumentiert; keine Verlangens-Vereinbarung.

Claudes Fassung: `claude-konter-beispiel-02.md` (daneben). Qwens Fassung: unten, wörtlich, Stufe 4, Stand 01.12.2026 08:50.

## Ergebnis auf einen Blick

| | Qwen (ReplyR heute) | Claude |
|---|---|---|
| Länge | 9 Absätze, ca. 640 Wörter | 3 Abschnitte + Ergebnis, ca. 620 Wörter |
| Aufbau | ein Absatz je Gedanke, ohne Einleitung und Schluss, Reihenfolge springt | Einleitung, je Kürzung ein Abschnitt (Sachverhalt → Regel → Fehler des Kostenträgers → Forderung), Ergebnis |
| Fakten richtig zugeordnet | **nein**: verbindet die Verlangensleistung mit der Krone Zahn 42 (gehört zu GOZ 2080), schreibt „GOZ 2080 für den Zahn 42“ (kein Zahn angegeben, 4×), „Anästhesie an Zahn 42 und 24“ (nur 24) | ja |
| Kern-Argument Labor | richtig (§ 9, Missverhältnis, Darlegungslast), allgemein | richtig, dazu: verlangt vom Kostenträger, die zu teure Position zu benennen; Tarif-Sachkostenliste trennt Erstattung von Rechnung |
| Kern-Argument Verlangensleistung | richtig (keine Vereinbarung nach § 2 Abs. 3), aber mit falschem Zahn | richtig, dazu Angebot, den Röntgenbefund vorzulegen |
| Kern-Argument Anästhetikum | richtig, dreimal fast gleich wiederholt | richtig, einmal, mit dem entscheidenden Halbsatz „soweit nicht im Gebührenverzeichnis etwas anderes bestimmt ist“ |
| Fundstellen | teils unpassend angehängt: VVG § 192, MB/KK § 5, BGH IV ZR 278/01, GOZ § 5 Abs. 2, § 10 Abs. 2 | nur die fünf, die tragen (GOZ §§ 1, 2, 4, 9 und Bestimmung 0090/0100) |
| Erfundenes | „Gutschrift innerhalb von 14 Tagen“ (keine Frist im Fall) | nichts |
| Sprachfehler | ein abgeschnittener Satz („Ist die Berechnung … zulässig, da …“) | keine |

## Was ReplyR daraus lernen muss (in dieser Reihenfolge)

1. **Fakten je Einwand festhalten:** Die Ausarbeitung bekommt künftig zu jedem Einwand nur dessen eigene Position (Nummer, Zahn, Anzahl, Betrag) und darf keine anderen Zähne oder Positionen nennen; der Code prüft Zahn- und Nummernangaben gegen die Position.
2. **Ein Abschnitt je Einwand statt loser Absätze**, mit Einleitung und Ergebnis wie oben; Doppelungen fallen weg.
3. **Fundstellen nur, wenn sie zum Absatz passen** (Thema des Belegs = Thema des Einwands), nicht alles, was Qwen nennt.
4. **Keine Fristen, Drohungen oder Zusagen**, die nicht im Fall stehen.
5. **Die gezielten Forderungen**, die Claude stellt (konkrete Position benennen lassen, Befund anbieten), in die Vorgaben aufnehmen.

Offene Grundsatzfrage: Ob die Qualität mit Qwen auf Claude-Niveau kommt, ist offen. Ein stärkeres Modell (z. B. Claude über die Anthropic-API) würde Patientendaten an einen externen Dienst geben; das ginge nur mit Auftragsverarbeitung und deiner Entscheidung.

## Qwens Fassung (wörtlich)

0) Die beanstandete Vollkeramikkrone an Zahn 42 wurde aufgrund von Sekundärkaries und Randspalten, die röntgenologisch dokumentiert sind, als medizinisch notwendig versorgt und nicht auf bloßes Verlangen des Patienten erstellt. Ist die Berechnung für zahnmedizinisch notwendige Leistungen zulässig, da keine Vereinbarung als Verlangensleistung vorliegt. Der Kostenträger hat hier fälschlicherweise die medizinische Notwendigkeit bestritten, obwohl der Befund die Indikation für den Austausch intakter Füllungen klar begründet. Eine Kürzung ist daher unberechtigt, da die Leistung der zahnärztlichen Regelversorgung entspricht. [GOZ § 1 Abs. 2; VVG § 192 Abs. 1]

1) Die Laborkosten in Höhe von 359,17 Euro für die Vollkeramikkrone sind als tatsächliche Auslagen erstattungsfähig, da die Rechnung des Fremdlabors vollständig vorliegt und die Preise angemessen sind. Eine Kürzung auf ein übliches Preisniveau ist nur zulässig, wenn ein auffälliges Missverhältnis besteht oder eine wirksame Sachkostenliste im Tarif greift, was hier nicht der Fall ist. Der Kostenträger hat die Darlegungslast für ein solches Missverhältnis nicht erfüllt und die Kosten pauschal reduziert. Die vollständige Erstattung der nachgewiesenen Laborkosten ist daher zu fordern. [GOZ § 9 Abs. 1]

2) Die gesonderte Berechnung des Anästhetikums (2 Zylinderampullen) ist gemäß GOZ 0090 und 0100 explizit erlaubt, da die Gebühren für Infiltrations- und Leitungsanästhesie die Materialkosten nicht abdecken. Der Hinweis des Kostenträgers, dies gehöre zu den allgemeinen Praxiskosten, ist für Anästhetika unzutreffend, da das Gebührenverzeichnis eine gesonderte Berechnung vorsieht. Eine Kürzung dieser Position widerspricht den geltenden Abrechnungsregeln und ist daher aufzuheben. Wir erwarten die vollständige Erstattung des gekürzten Betrags. [Zahl prüfen] [GOZ 0090 / 0100; GOZ § 4 Abs. 3]

3) Die beanstandete GOZ 2080 für den Zahn 42 wurde aufgrund von Sekundärkaries und Randspalten berechnet, was eine medizinisch notwendige Behandlung rechtfertigt. Der Kostenträger behauptet fälschlicherweise, es handele sich um einen Austausch intakter Füllungen auf Wunsch, ohne dies durch konkrete Befunde zu belegen. Eine solche Pauschalierung widerspricht der Rechtsprechung, wonach die medizinische Notwendigkeit ohne Kostengesichtspunkte zu beurteilen ist. Da die Behandlung indiziert war, liegt keine Verlangensleistung vor, die eine Kürzung rechtfertigen würde. [GOZ § 1 Abs. 2; BGH, Urteil vom 12.03.2003, Az. IV ZR 278/01]

4) Selbst wenn der Kostenträger eine Verlangensleistung unterstellen würde, fehlt die zwingende Voraussetzung einer vorherigen schriftlichen Vereinbarung. Eine solche Vereinbarung muss vor Leistungserbringung erstellt werden und die Nicht-Erstattung klar kennzeichnen, was hier nicht vorlag. Zudem ist die Berechnung mit dem Faktor 2,3 die durchschnittliche Leistung und keine über das Maß hinausgehende Behandlung. Die pauschale Ablehnung ohne Prüfung der individuellen Umstände ist daher unbegründet. [GOZ § 2 Abs. 3; GOZ § 5 Abs. 2]

5) Wir fordern die vollständige Erstattung der gekürzten Position GOZ 2080 in Höhe von 287,68 Euro, da die Leistung medizinisch notwendig und korrekt abgerechnet wurde. Der Kostenträger hat die medizinische Notwendigkeit zu Unrecht verneint und damit seine Leistungspflicht verletzt. Eine Neubewertung und Nachzahlung ist unverzüglich zu veranlassen, da die Kürzung auf einer fehlerhaften Tatsachenfeststellung beruht. Wir erwarten eine entsprechende Gutschrift innerhalb von 14 Tagen. [Zahl prüfen] [VVG § 192 Abs. 1; MB/KK 2009 § 5 Abs. 2]

6) Die Praxis hat für die Behandlung an Zahn 42 und 24 die Infiltrationsanästhesie nach GOZ 0090 sowie die Kosten für das Anästhetikum (2 Zylinderampullen) als Materialauslage berechnet. Der Kostenträger stuft diese Materialkosten pauschal als nicht erstattungsfähige allgemeine Praxiskosten ein und kürzt den Betrag von 41,92 Euro. Dabei übersieht der Kostenträger, dass die GOZ für die Leistungen nach GOZ 0090 und 0100 explizit vorsieht, dass die Kosten der verwendeten Anästhetika gesondert berechnungsfähig sind. Eine pauschale Einordnung als allgemeine Praxiskosten widerspricht somit der speziellen Regelung der Gebührenordnung. [Zahl prüfen] [GOZ § 4 Abs. 3; GOZ 0090 / 0100]

7) Nach der gesetzlichen Regelung sind Praxiskosten wie Füllungsmaterial, Sprechstundenbedarf und Instrumente mit den Gebühren abgegolten, soweit das Gebührenverzeichnis nichts anderes bestimmt. Das Gebührenverzeichnis macht für die Anästhesieleistungen jedoch eine ausdrückliche Ausnahme und erlaubt die gesonderte Abrechnung der Anästhetika. Die Einwendung des Kostenträgers, es handele sich um allgemeine Praxiskosten, greift daher nicht, da die spezifische Berechnungsmöglichkeit im Verzeichnis enthalten ist und die allgemeine Abgeltungsklausel hier nicht eingreift. [GOZ § 4 Abs. 3; GOZ § 10 Abs. 2]

8) Da die Kürzung der Materialkosten für das Anästhetikum rechtlich nicht haltbar ist, weil die gesonderte Berechnung ausdrücklich gestattet ist, fordert die Praxis die vollständige Erstattung des gekürzten Betrags von 41,92 Euro. Der Kostenträger hat die Besonderheit der Anästhesieabrechnung nicht beachtet und die Position zu Unrecht gestrichen. Wir erwarten eine Neubewertung der Rechnung und die Auszahlung des Differenzbetrags, da die Leistung medizinisch notwendig und die Abrechnung korrekt erfolgt ist. [GOZ § 1 Abs. 2; VVG § 192 Abs. 1]
