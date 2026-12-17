# Wortschatz im Kontext

Ziel ist eine kurze Übung per Buchstabenauswahl oder Tastatur. Eine Aufgabe entsteht aus einer markierten Wortform. Die Grundform verbindet Wörterbuch, Verwaltung und Wiederholung.

## Tickets in Umsetzungsreihenfolge

- [x] FC-01 · Gemeinsamer Wortschatzindex. Sprachübergreifende Suche findet Grundformen, Artikel und gebeugte Formen. Beispiele und Übersetzungen sind in beiden Richtungen erreichbar.
- [x] FC-02 · Redaktion. Von der Vokabel zu den Beispielen und zurück wechseln, Text markieren und verknüpfen, verwandte Wörter pflegen, Lücken testen und abwählen. Änderungen automatisch über den lokalen Datenserver sichern.
- [x] FC-03 · Datenqualität. Lektionen, fehlende Übersetzungen, Beispiele, Aufgaben und Audios sowie fehlerhafte Verweise und mögliche Dubletten gezielt bearbeiten.
- [x] FC-04 · Einzelwortübung. Pro Aufgabe genau eine Lücke, beide Sprachrichtungen, gemischte Buchstaben inklusive Wiederholungen, Rücknahme, Hilfe, Auswertung und Audio. Vorschau ohne Lernbuchung.
- [x] FC-05 · Suche. Wörterbuch mit Beispielen, Audio, eigener Sammlung, Querverweisen und direktem Übungsstart. Die gesamte eigene Sammlung als PDF exportieren.
- [x] FC-06 · Lernfortschritt. Lokal pro Zielvokabel und Form speichern, pro Aufgabe genau einmal werten, fällige Wörter und wechselnde Kontexte priorisieren. Ergebnisse und Termine sichtbar machen.
- [x] FC-07 · Abnahme. Automatisierte Tests, Produktionsbuild und Browserprüfung mit realen Kursdaten. Bedienung und Grenzen dokumentieren.
- [x] FC-08 · Lernpacks. Freischaltung pro Richtung, Fortsetzen im Pack und direktes Wiederholen am Ende eines Packs. Die Packfreischaltung bleibt von selbst gewählten Wörtern unabhängig.
- [x] FC-09 · Themengebiete. Optionale Stichwörter in der vorhandenen Tag-Spalte pflegen und bei Übersetzungen anzeigen. Semesterangaben ins Kursarchiv verschieben.
- [x] FC-10 · Karten. Schwarz, Weiß und Gelb mit Tailwind, kompakte Karte und Fortschrittsanzeige.
- [x] FC-11 · Lernverlauf. Tageswerte lokal speichern, als interaktive Balken nach Zeitraum anzeigen und undatierte Altwerte getrennt ausweisen.
- [x] FC-12 · Eigene Vokabeln. Direkte Suchtreffer bündeln, per Plus hinzufügen und zusammen mit durchgearbeiteten Packwörtern üben. Frühere Favoriten übernehmen.
- [x] FC-13 · Tastatureingabe und Klicks gemeinsam auswerten. Fehlende Aufnahmen deaktivieren. Ausschließlich hinterlegte MP3s abspielen.
- [x] FC-14 · Lokaler Editor mit automatischem Speichern. Änderungen an Kursdateien ohne Seitenreload übernehmen und die Verwaltung aus dem Webbuild ausschließen.
- [x] FC-15 · Stabile Übungskarten mit reserviertem Platz für die Lösung. GSAP blendet die Auflösung ein und respektiert die Systemeinstellung für reduzierte Bewegung.
- [x] FC-16 · Unterschiedliche Beispielsätze pro Pack, auch nach einer Pause. In eigenen Runden und Wiederholungen jeden Beispielsatz höchstens einmal verwenden.
- [x] FC-17 · Direkt im aktuellen Pack üben und in „Meine Vokabeln“ die Anzahl richtiger Antworten pro Eintrag anzeigen.
- [x] FC-18 · Sechs Segmente zeigen den Fortschritt pro Wort. Nach dem sechsten Treffer bleibt der Haken sichtbar.
- [x] FC-19 · Im lokalen Editor nur sichtbare Listenausschnitte und einen kleinen Puffer rendern. Unveränderte Satzanalysen wiederverwenden.
- [x] FC-20 · Fehlende Wortverweise und Beispielsätze ergänzen und den gesprochenen Text vorhandener Sätze erhalten.
- [x] FC-21 · Suchtreffer über der aktuellen Ansicht öffnen und Wörter direkt hinzufügen.
- [x] FC-22 · Zufällige Packs, optionale Niveauwahl und bearbeitbare Einstufung im Editor.
- [x] FC-23 · Sieben Stufen, Themen und Wortkarten. Nach einem Fehler offene Wörter wiederholen. Suchtreffer direkt üben.

## Abgrenzung

Die erste Version verwendet ausschließlich die Buchstaben der Lösung. Zusätzliche Ablenkbuchstaben und ein eigener Diktatmodus bleiben Ideen für spätere Versionen. Persönliche Ergebnisse gehören ins Browserprofil und werden nicht mit den Kursdateien exportiert.

## Lernregeln

Ein Pack enthält je Richtung bis zu acht verschiedene Zielwörter. Im Lernweg und bei Themen bestimmt die Reihenfolge der französischen Einträge die Packfolge in beiden Richtungen. Die Zufallspacks verwenden das Niveau des Zielworts und einen im Browser gespeicherten Zufallswert. Teilen sich zwei Wörter einen möglichen Beispielsatz, kommen sie in unterschiedliche Packs. So dürfen Beispiele wechseln, ohne dass derselbe Satz innerhalb eines Packs mehrfach auftaucht.

Bei den sieben Stufen bleibt ein neues Wort nach einem Fehler oder Aufdecken im Pack offen. Es erscheint in der Sammlung und wird beim nächsten Durchgang möglichst mit einem anderen Beispiel abgefragt. Sobald alle Wörter auf Anhieb gelöst sind, folgt das nächste Pack oder die nächste offene Stufe. Bei Themen und Zufallspacks genügt auch eine korrigierte oder aufgedeckte Lösung. Bereits abgeschlossene Ziel-IDs gelten in allen Auswahlen. Einzelübungen, eigene Runden und Wiederholungen zählen nur für die Statistik. Neue oder deaktivierte Lücken können die Einteilung ändern.

Innerhalb einer Runde gilt die bisherige Priorisierung. Überfällige Wörter kommen zuerst, danach neue Wörter und bei Bedarf bereits geübte Wörter. Gibt es mehrere geeignete Beispiele, wird beim nächsten Mal ein anderes gewählt. Die separate Wiederholungsrunde im Fortschritt enthält fällige Wörter aus den bisherigen Übungen.

Als richtig gilt eine beim ersten vollständigen Versuch gelöste Aufgabe. Eine Korrektur vor dem letzten Buchstaben ist frei. Ein falscher Versuch oder Aufdecken setzt die Serie zurück und plant eine Wiederholung nach zehn Minuten. Erfolg verlängert den Abstand auf 1, 3, 7, 14 und maximal 30 Tage. Der Termin gilt für das Zielwort. Die Statistik unterscheidet zusätzlich die tatsächlich eingesetzten Formen.

„Meine Vokabeln“ zählt richtige Antworten über alle Runden und beide Lernrichtungen hinweg. Bei mehreren möglichen Übersetzungen zählt für die Gegenrichtung das tatsächlich geübte Wortpaar. Ältere Lernstände enthalten nur das Zielwort. Ihre Treffer zählen deshalb in der Gegenrichtung nur bei eindeutiger Zuordnung.

## Abnahme

- Die ursprüngliche Wortform setzt jede Satzlücke wieder zum vollständigen Satz zusammen. Wortkarten besitzen keine Satz-ID im Datenbestand und verweisen auf die Wortaufnahmen.
- Mindestens drei Buchstaben, genau ein Vorkommen der Ziel-ID und genau eine passende Übersetzungsstelle in der anderen Sprachfassung sind erforderlich. Satzvarianten und mehrteilige Ziele bleiben im Wörterbuch verfügbar. Bindestriche und Apostrophe stehen fest.
- Die Prüfung mit `python3 tools/check_course.py` ermittelt den aktuellen Umfang und prüft Übersetzungspaare, Verweise, Wortkarten, Leseindex und Quellen.
- Manuell geprüft wurden die mobile Buchstabenauswahl, Suche, eigene Vokabeln, Direktstart, Fortschritt nach Neuladen und der Wechsel von der Editorvorschau zum Beispielsatz. Speichern und Zusammenführen liefen auf einer Datenkopie.
- Die technische Prüfung bewertet die Verknüpfungen und die Lösbarkeit. Eine sprachliche Durchsicht jeder Aufgabe steht noch aus.
