# Handbuch zum Französischkurs

[Zurück zur README](../README.md)

## Wortschatz und Quellen

Der Kurs umfasst 19.838 französische Einträge, darunter 3.339 Verben, und 16.633 deutsche Einträge. Ausdrücke, reflexive Varianten und einzelne Bedeutungen zählen mit. Es gibt 20.646 zweisprachige Satzpaare. Für 8.947 französische Einträge ohne Beispielsatz gibt es eine Wortkarte mit Übersetzung. Kurze Wörter und Wendungen kannst du auch dann nachschlagen, wenn sie sich nicht als einzelne Lücke eignen.

Für den erweiterten Wortschatz wurden [Lexique 3.83](https://www.lexique.org/databases/Lexique383/), [WikDict](https://www.wikdict.com/de-fr/) mit Daten aus Wiktionary sowie deutsche [Nomen](https://github.com/gambolputty/german-nouns) verwendet. Die bearbeiteten Wörterbuchdaten stehen unter [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).

Beim Import diente die [deutsche Verbtabelle von viorelsfetea](https://github.com/viorelsfetea/german-verbs-database) als Nachschlagewerk. Das Importskript ordnete damit gebeugte Verben in deutschen Sätzen möglichen Grundformen zu. Der Kurs enthält die Wortmarkierungen. Die Verbtabelle selbst wird nicht ausgeliefert. Im Repository ist keine eigene Lizenz ausgewiesen. Vor einer erneuten Nutzung oder Weitergabe der Tabelle die Rechte gesondert klären. Der französische Suchindex entsteht aus Lexique.

18.807 Satzpaare stammen aus [Tatoeba](https://tatoeba.org/de/downloads) unter [CC BY 2.0 FR](https://creativecommons.org/licenses/by/2.0/fr/). Davon waren 17.631 direkt miteinander verknüpft. Bei 1.176 Paaren ergab sich die Zuordnung über eine gemeinsame Übersetzung in einer weiteren Sprache. Auswahl und Wortmarkierungen erfolgten weitgehend automatisch. Besonders bei indirekten Paaren können Bedeutungen oder Anrede abweichen. Die Sätze und Übersetzungen sind nur teilweise von Hand geprüft.

Die übrigen 1.839 Satzpaare wurden selbst verfasst oder mit KI erstellt. Die Stimmen sind KI-generiert. Beim Anhören werden fertige MP3-Dateien abgerufen.

**Quellen & Lizenzen** führt von jeder Lernansicht zur [Übersicht](../src/rechtliches.html). Unter **Satzquelle** in der Wortansicht und nach dem Lösen einer Aufgabe stehen beide Tatoeba-Namen mit Links zu den Originalen. Unter **Fortschritt → Quellen (CSV)** findest du das [vollständige Verzeichnis](../public/data/quellen.csv) nach Satz-ID. Ergänze bei weiteren Importen die Einzelbelege, bevor du neue Sätze veröffentlichst. Sätze ohne Tatoeba-Eintrag behandelt die App als eigene Kursinhalte.

In der Wortansicht steht beim Beispiel das geschätzte französische Satzniveau von A1 bis C2. Die Auswahl berücksichtigt Wortschatz und Satzbau. Mit **Alle Belege anzeigen** kannst du auch schwierigere Verwendungen nachlesen. Im Lernweg, bei Einzelübungen und Wiederholungen verwendet die App passende Übungssätze oder eine Wortkarte.

## Wo finde ich den Editor?

Öffne in der **lokalen Lern-App** oben rechts das **Zahnrad „Editor“**. In der Wortansicht führt **„Im Editor bearbeiten“** direkt zur gewählten Vokabel. Auf GitHub Pages ist nur die Lern-App verfügbar.

| Lokaler Start | Lern-App | Editor |
| --- | --- | --- |
| `npm start` | [localhost:4200](http://localhost:4200/) | [localhost:4200/editor](http://localhost:4200/editor) |
| `npm start -- --port 4280` | [localhost:4280](http://localhost:4280/) | [localhost:4280/editor](http://localhost:4280/editor) |

### Frontend und Datenserver gemeinsam starten

Führe im Projektordner `npm run dev` aus. In IntelliJ genügt derselbe Befehl im Feld **Skripttext**. Du brauchst Node.js ab 22.12, npm, Python ab 3.10 mit `venv` und `ffmpeg`. Das [Startskript](../tools/start-local.sh) installiert beim ersten Start die Abhängigkeiten. Mit **Strg+C** beendest du beide Dienste. Falls Port 4200 bereits belegt ist, kannst du mit `npm run dev -- --port 4280` einen anderen Frontend-Port wählen.

### Dienste getrennt starten

Du brauchst Node.js (z. B. Version 22.12) und npm. Führe die Befehle im Projektverzeichnis aus. `npm ci` installiert die Abhängigkeiten beim ersten Start und nach Änderungen an der Lockdatei.

```bash
npm ci
npm start
```

Die Lern-App und der Editor laden Kursdaten und vorhandene Aufnahmen direkt über den Entwicklungsserver. Zum Speichern, Zusammenführen und manuellen Erzeugen von Audio starte zusätzlich in einem zweiten Terminal den **Datenserver**. Das Startskript benötigt Python 3.10 oder neuer mit `venv` und `ffmpeg`. Es legt die virtuelle Umgebung selbst an und installiert die Python-Pakete.

```bash
./tools/data_server/start_server.sh
```

Lass beide Terminals geöffnet. Unter [localhost:3001/health](http://localhost:3001/health) kannst du prüfen, ob der Datenserver läuft. Fehlt das Zahnrad, öffne die von `npm start` angezeigte Adresse über `localhost`. Der Editor ist nur im Entwicklungsmodus auf dem lokalen Rechner aktiv.

## Was die App bietet

| Bereich | So verwendest du ihn |
| --- | --- |
| **Üben** | Wähle Deutsch → Französisch oder Französisch → Deutsch. Ergänze die markierte Lücke mit den angebotenen Buchstaben. Nach dem Lösen kannst du die unterstrichenen Wörter im Satz öffnen. Die Wortansicht zeigt Übersetzungen und jeweils ein Beispiel. Mit den Pfeilen blätterst du durch die übrigen Sätze. |
| **Entdecken** | Verschiebe das Wortnetz frei und tippe einen Punkt an, um von diesem Wort aus weiterzusuchen. Mit **+** neben der Übersetzung übernimmst du das Wort in deine Sammlung. Über **Alle Bereiche** wählst du ein Thema oder eine Wortart. Die Zufallstaste bevorzugt neue Wörter. |
| **Lernweg** | Wähle eine von sieben Stufen anhand der Beispielwörter. Die Angaben A1 bis C2 sind Richtwerte. Die ersten fünf Stufen verwenden Sätze, die letzten beiden Beispielsätze und ergänzende Wortkarten. Jedes Pack enthält bis zu acht Zielwörter. Löse die offenen Wörter auf Anhieb, um weiterzukommen. Die App merkt sich deine Auswahl und deinen Fortschritt im Browser. |
| **Gezielt üben** | Unter **Lernweg** findest du auch zehn Themen, darunter Umgangssprache, Satzbau, Schule und Beruf. Für zufällige Packs wählst du **Gemischt** oder eine der drei Niveaugruppen. In diesen Themen- und Zufallspacks zählt auch eine aufgedeckte Lösung als bearbeitet. |
| **Suchleiste** | Suche nach einer Grundform oder einer gebeugten Form. So findet `peter` auch `péter` und `fanfaronnais` führt zu `fanfaronner`. Ein Klick öffnet Übersetzungen, verfügbare Beispiele und verwandte Wörter. Mit **Wort üben** startest du direkt eine Einzelübung. Mit **+** übernimmst du den Eintrag in deine Sammlung. |
| **Vokabeln** | Hier stehen deine selbst gewählten und die im Pack bearbeiteten Wörter. **3× richtig** bedeutet, dass du das Wort dreimal auf Anhieb gelöst hast. Beide Lernrichtungen zählen. Jeder Treffer füllt ein Kreissegment. Ab sechs Treffern erscheint ein Haken, der Zähler läuft weiter. Das PDF-Symbol exportiert die gesamte Sammlung mit Übersetzungen. Blättere durch jeweils sechs Einträge oder filtere nach Wort oder Übersetzung. Ein Klick öffnet Beispiele, Verknüpfungen und geübte Formen. Über **Üben** startest du eine Runde aus der Sammlung. |
| **Fortschritt** | Vergleiche die letzten 7 Tage, 8 Kalenderwochen oder 12 Kalendermonate einschließlich des aktuellen Zeitabschnitts. Tippe auf einen Balken für Details. Darunter siehst du die Gesamtstatistik und kannst fällige Wörter wiederholen. |

**Packvorschau.** Vor einem neuen Pack kannst du die Wörter und ihre Übersetzungen in Ruhe lesen. Die Vorschau bleibt offen, bis du **Jetzt üben** wählst oder **Enter** drückst. Sie zählt nicht als Versuch. Beim Fortsetzen oder Wiederholen eines Packs geht es direkt mit den Fragen weiter.

**Tastatur.** Tippe direkt los. Die Rücktaste entfernt den letzten Buchstaben, Enter geht nach dem Lösen weiter und startet auf der Abschlusskarte das nächste freigeschaltete Pack. Für „é“ kannst du auch „e“ tippen. Bindestriche und Apostrophe stehen schon an der richtigen Stelle.

**Audio.** Der Lautsprecher spielt vorhandene MP3-Aufnahmen aus dem Kurs ab. Fehlt eine Aufnahme, ist er grau. Nach dem Lösen hörst du den französischen Satz oder bei einer Wortkarte das französische Wort, sofern eine Aufnahme vorliegt.

**Lernstand.** Gelb steht im Diagramm für direkt richtige Antworten, Schwarz für Fehler oder aufgedeckte Lösungen. Beide Übungsrichtungen zählen. Nach einem Fehler oder dem Aufdecken wird das Wort nach zehn Minuten wieder fällig. Bei richtigen Antworten in Folge wachsen die Abstände auf 1, 3, 7, 14 und 30 Tage. Ältere Ergebnisse ohne Datum zählen nur zur Gesamtstatistik.

**Lokale Speicherung.** Sammlung und Fortschritt liegen im Browser unter `french-course.learning.v1`. Jedes Browserprofil und jede Adresse einschließlich Port haben ihren eigenen Lernstand. Nutze zum Weiterlernen dieselbe Adresse. Beim Löschen der Websitedaten geht der dort gespeicherte Stand verloren.

## Wörter im Netz entdecken

Öffne **Entdecken** und wähle einen Suchtreffer oder starte in einer Wortansicht über **Im Wortnetz entdecken**. Bei deutschen Treffern nutzt die App die erste verknüpfte französische Übersetzung.

- **Navigieren.** Ziehe das Netz mit der Maus oder einem Finger. Zoome mit dem Mausrad, mit zwei Fingern oder mit **+** und **−** im Netz. Die Zielscheibe holt das gewählte Wort und seine Umgebung wieder ins Bild. Wenn das Netz den Tastaturfokus hat, funktionieren auch die Pfeiltasten, **+**, **−** und **Pos1**.
- **Wörter auswählen.** Jeder Punkt steht für ein Wort. Fahre mit der Maus darüber, um die Übersetzung und die Beziehung zum nächsten Wort auf dem Weg zur Mitte zu sehen. Tippe auf einen Punkt, um ihn zum neuen Mittelpunkt zu machen. Der Pfeil oben führt zur vorherigen Auswahl zurück. Das gelb markierte Wort und die Übersetzung unten öffnen die Beispielsätze. Ein gelber Ring um einen Nachbarpunkt markiert ein Wort aus deiner Sammlung.
- **Umgebung eingrenzen.** Jede Linie zählt als ein Schritt. Standardmäßig siehst du bis zu **3** Schritte vom gewählten Wort aus. Mit **2** erhältst du eine kleinere Auswahl. Beim Hineinzoomen erscheinen weitere Beschriftungen.

Bei jeder Auswahl berechnet der Browser die Umgebung neu. Manuell gepflegte Beziehungen haben Vorrang. Weitere Verbindungen ergeben sich aus gemeinsamen Übersetzungen, ähnlichen Kontexten und Beispielsätzen. Bei wenigen Treffern ergänzen Themen und Wortarten das Netz. Pro Wort folgt die App einer begrenzten Zahl von Verbindungen und zeigt insgesamt höchstens 112 Punkte an. So bleibt das Netz auch bei einem großen Wortschatz bedienbar.

**Ähnlicher Kontext** kennzeichnet automatisch berechnete Vorschläge auf Basis [französischer fastText-Wortvektoren](https://fasttext.cc/docs/en/crawl-vectors.html) von Édouard Grave, Piotr Bojanowski, Prakhar Gupta, Armand Joulin und Tomas Mikolov. Solche Vorschläge können unterschiedliche Bedeutungen vermischen und auch Gegenteile enthalten. Die [berechnete Nachbarliste](../public/data/word_neighbors.csv) wird unter [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/) weitergegeben.

## Inhalte im Editor pflegen

**Offene Aufgaben** ist bei Vokabeln und Beispielsätzen vorausgewählt. Fehlende Angaben, Übersetzungen, Beispiele und unvollständige Verweise stehen vor fehlenden oder veralteten Aufnahmen. Themen, Bilder und eine als Übung geeignete Lücke sind optional. Sobald die letzte Aufgabe erledigt ist, verschwindet die Zeile aus der Liste. Die geöffnete Detailansicht bleibt zum Weiterbearbeiten stehen.

Während du suchst, enthält die Standardansicht auch fertige Einträge. Leere die Suche, um zu den offenen Aufgaben zurückzukehren. Manuell eingestellte Filter bleiben bei der Suche aktiv. Über **Datenqualität · Alle** kannst du den vollständigen Bestand durchblättern.

Mit **Alle Kategorien** filterst du Vokabeln und Beispielsätze nach Lernstufe, Übungsbereich oder Niveau. Die Auswahl bleibt beim Wechsel zwischen beiden Listen erhalten. Für Lernstufen und Übungsbereiche zeigt die Vokabelliste auch die deutschen Übersetzungen. In der Satzliste muss mindestens ein markiertes französisches Wort zur Auswahl passen. Du kannst zusätzlich nach Themengebiet und Wortart filtern. Die Stufen **Lesewortschatz** und **Vertiefung** zeigen die Beispielsätze zu den dort eingeordneten Vokabeln.

1. **Vokabeln** öffnen und ein Wort suchen oder anlegen. Verknüpfe Übersetzungen und verwandte Wörter. Schreibe Zusätze in geschweifte Klammern, zum Beispiel `{s'}inscrire {à qc.}`. Die App zeigt diese Zusätze und automatisch ergänzte Artikel kleiner und grau an. Optionale Themengebiete kannst du eintippen und mit Enter übernehmen. Unter **Niveau für Lernpacks** ordnest du jeder Sprachfassung eine grobe Stufe zu. **Nur gemischt** belässt neue Wörter in gemischten Packs, bis sie eingestuft sind. Die Einstufungen sind redaktionelle Schätzungen. Die Suche und die eigene Sammlung umfassen alle Stufen.
2. Unter **Verwendung** einen Beispielsatz öffnen oder hinzufügen. Prüfe beide Sprachen, markiere die Wortform im Satz und wähle **Markierung verknüpfen**. Ordne die passende Grundform zu. Wenn du eine verknüpfte Wortform änderst, verknüpfe sie erneut.
3. Unter **Lückenübungen** beide Richtungen testen. Die Vorschau verändert deinen Lernstand nicht. Deaktivierte Lücken bleiben als Wortverweise erhalten. Auch Ausdrücke ohne geeignete Einzelwortlücke lassen sich nachschlagen.
4. Über **Datenqualität** findest du zum Beispiel fehlende Übersetzungen, Beispiele oder Aufnahmen. Neue Sätze kannst du direkt unter **Beispielsätze** anlegen. Eine Lektionszuordnung ist nicht nötig.

Für das Wortnetz wähle unter **Verwandte Wörter** eine Beziehung, suche den zweiten Begriff und bestätige mit **+**. Die Verbindung gilt in beide Richtungen. Unter **Themengebiete** kannst du Kategorien ergänzen. Themen der Übersetzung werden mit berücksichtigt. Nach dem Speichern die Lern-App neu laden.

Für die Verb-Packs gib dem französischen Eintrag die Wortart **Verb** und das Themengebiet **Grundverben**. Verknüpfe die französische und die deutsche Wortform im Beispielsatz. Neue Einträge haben zunächst keine Aufnahme. Der Lautsprecher bleibt bis zur manuellen Audioerzeugung deaktiviert.

### Automatisches Speichern

Nach einer halben Sekunde Eingabepause speichert der Editor die geänderten Tabellen. Warte vor dem Schließen oben auf **Gespeichert**. Bei einem Fehler bleiben die Änderungen im offenen Tab und der Editor versucht es nach fünf Sekunden erneut. Arbeite immer nur in einem Editor-Tab.

Wenn während der Bearbeitung weitere Einträge in die CSV-Dateien importiert werden, behält der Datenserver sie beim Speichern anderer Zeilen bei. Bei unterschiedlichen Änderungen an derselben Zeile wird der Speichervorgang abgebrochen. Sichere in diesem Fall deine Eingabe vor dem Neuladen. Lade nach einem Import den gespeicherten Editor neu, bevor du weitere Wörter oder Sätze anlegst, damit er die neuen IDs kennt.

Änderungen an CSV-Dateien, Zeichnungen und Aufnahmen lösen keinen automatischen Seitenreload aus. Lade eine bereits geöffnete Lern-App einmal manuell neu, um den aktualisierten Kurs einzulesen.

### Zeichnungen zuordnen

1. Lege SVG- oder PNG-Dateien direkt in [public/illustrations/](../public/illustrations/) ab. Verwende für jedes Motiv einen eindeutigen Dateinamen, zum Beispiel `chat.svg`.
2. Öffne im lokalen Editor eine **Vokabel** oder einen **Satz**. Klicke neben **Zeichnung** auf den Aktualisierungspfeil und wähle die Datei. Die Vorschau zeigt das Bild. Mit **Keine Zeichnung** entfernst du die Zuordnung und behältst die Datei.
3. Unter **Lückenübungen** kannst du die Karte testen. Die Satzzeichnung erscheint beim Üben. Nach dem Lösen siehst du die Zeichnung des gesuchten Wortes oder, falls diese fehlt, die seiner Übersetzung. Die Wortansicht zeigt die Zeichnung der jeweiligen Vokabel und die Bilder ihrer Beispielsätze.

Der Editor speichert den Dateinamen automatisch in der Spalte `image`. Ältere Tabellen ohne diese Spalte bleiben lesbar. Beim Webdeploy werden alle SVG- und PNG-Dateien aus dem Ordner veröffentlicht. Nimm die Bilddateien zusammen mit den geänderten Tabellen ins Repository auf.

### Audio erzeugen

Der lokale Editor und das Stapelskript nutzen für Wörter und Sätze ausschließlich **Chirp 3 HD**. Die voreingestellte Stimme heißt in beiden Sprachen **Enceladus**. Über `TTS_VOICE_FR` und `TTS_VOICE_DE` kannst du vor dem Serverstart andere Chirp-3-HD-Stimmen für die jeweilige Sprache einstellen.

Erst **Erstellen**, **Erneuern** oder das entsprechende Audiosymbol starten im Editor einen [potenziell kostenpflichtigen Auftrag](https://cloud.google.com/text-to-speech/pricing). Eine erfolgreiche Erneuerung ersetzt die bisherige Aufnahme. Bei einem Fehler bleibt die Aufnahme erhalten und es gibt keinen automatischen zweiten Versuch.

Für die Erzeugung muss der Datenserver Zugriff auf Google-Zugangsdaten haben. Setze vor dem Start `GOOGLE_APPLICATION_CREDENTIALS` auf den Pfad zur Schlüsseldatei oder hinterlege sie lokal unter `keys/google-tts-service-account.json`. Halte Schlüsseldateien aus der Versionsverwaltung heraus.

Der Editor speichert zuerst den Text und nach der Erzeugung den Audiostatus. Die MP3-Dateien liegen in `public/sounds/`. Sätze verwenden `{lang}{id}.mp3`, Vokabeln `term_{lang}{id}.mp3`.

### Eine Aussprachekorrektur behalten

Du kannst ein Wort oder einen Satz für die Aussprache leicht umschreiben, die Aufnahme erstellen und anschließend die gewünschte Schreibweise wiederherstellen. Der Editor behält die Datei und zeigt **Audio veraltet** an. Bei Sätzen gilt das für jede Sprache einzeln.

- Mit **Anhören** prüfst du die vorhandene Aufnahme.
- Mit **Bestätigen** gibst du sie für den aktuellen Text frei. Der Editor speichert die Freigabe automatisch und stellt keine Anfrage an Google.
- Mit **Neu generieren** beauftragst du eine neue Aufnahme für den aktuellen Text. Dabei können Kosten entstehen.

Über **Datenqualität → Audio veraltet** findest du diese Aufnahmen auch nach einem Neustart. Bis zur Freigabe oder erfolgreichen Neuerstellung bleibt der Lautsprecher in der Lern-App deaktiviert. Lade eine bereits geöffnete Lern-App neu, damit sie den aktuellen Stand übernimmt.

## Entwicklung und Veröffentlichung

Die Oberfläche verwendet Angular 20, Signals, Tailwind CSS und Angular Material. Der PDF-Export verwendet jsPDF und AutoTable.

Jede Angular-Komponente hat eine eigene HTML-Datei neben der TypeScript-Datei. Angular CLI legt neue Komponenten mit externem Template an. `npm run format` formatiert TypeScript und HTML unter `src/`.

Die Tabellen in [public/data](../public/data/) sind UTF-8-kodierte CSV-Dateien mit Kopfzeile und Semikolon als Trennzeichen. Der [Leitfaden zum Datenformat](../src/shared/contract/contract.md) beschreibt die Spalten und die Markierungen im Satz.

| Dateien | Inhalt |
| --- | --- |
| `terms.csv`, `sentences.csv` | Vokabeln mit optionalem Niveau (`level` · A, B oder C), Beispielsätze, Zeichnungen (`image`) und Audiostatus |
| `term_links.csv`, `term_relations.csv` | Übersetzungspaare und weitere Wortbeziehungen |
| `exercise_overrides.csv` | Deaktivierte Lücken nach Satz- und Zielwort-ID |
| `reading.csv` | Reihenfolge der französischen Einträge und zusätzliche Wortformen für die Suche in der Lern-App |
| `word_neighbors.csv` | Automatisch abgeleitete Wortbeziehungen, die erst beim Öffnen von **Entdecken** geladen werden |
| `quellen.csv` | Quellenverzeichnis zum Herunterladen, getrennt von den fünf bearbeitbaren Kurstabellen |

[course-files.ts](../src/shared/course-files.ts) liest die Tabellen für App und Editor. [course.ts](../src/shared/course.ts) verknüpft die Inhalte und leitet Übungen ab. [course-search.ts](../src/shared/course-search.ts) verwaltet die Suchindizes. [course-export.ts](../src/features/editor/services/course-export.ts) schreibt geänderte Tabellen im CSV-Format.

### Lernweg und Suche aktualisieren

Mit `python3 tools/build_reading.py /Pfad/zu/Lexique383.tsv` erzeugst du den Leseindex nach Änderungen am Wortschatz neu. Der Kurs beginnt mit häufigen Alltagswörtern. Die weiteren Stufen starten jeweils mit einer kleinen thematischen Auswahl aus [reading-plan.json](../src/shared/reading-plan.json). Dort stehen auch die Grenzen innerhalb der Niveaugruppen. Die übrige Reihenfolge berücksichtigt Häufigkeiten in Büchern zu 75 % und in Filmen zu 25 %. Markierte Grundwörter und Grundverben bekommen einen kleinen Vorrang.

Die [Suchformen der Grundverben](../src/shared/verb-forms.json) lassen sich mit `python3 tools/build_verb_forms.py /Pfad/zu/Lexique383.tsv` aktualisieren. Wörter und markierte Formen aus Beispielsätzen findet die Suche auch vor dem nächsten Indexlauf.

### Wortformen in eigenen Texten prüfen

`python3 tools/check_reading.py roman.txt artikel.txt` vergleicht lokale UTF-8-Texte mit den französischen Grundformen und dem Leseindex. Die Prüfung zählt jedes Vorkommen, auch Eigennamen. Sie ignoriert Großschreibung, trennt an Apostrophen und Bindestrichen und berücksichtigt Akzente. Treffer können eine andere Bedeutung haben. Mehrteilige Ausdrücke werden nicht als Einheit geprüft.

In sechs Büchern waren 632.631 von 665.583 Wortvorkommen im Index enthalten (95,05 %). Verwendet wurden die französischen Textausgaben von [Le Horla](https://www.gutenberg.org/ebooks/10775), [Madame Bovary](https://www.gutenberg.org/ebooks/14155), [Les Misérables I](https://www.gutenberg.org/ebooks/17489), [Le Comte de Monte-Cristo I](https://www.gutenberg.org/ebooks/17989), [Germinal](https://www.gutenberg.org/ebooks/5711) und [Le Tour du monde en quatre-vingts jours](https://www.gutenberg.org/ebooks/800). Die Bücher selbst gehören nicht zum Kurs.

Eine zweite Prüfung mit `python3 tools/check_reading.py --tatoeba fra_sentences_detailed.tsv.bz2` verwendete den französischen Tatoeba-Export vom 12. Dezember 2026. Nach Ausschluss der im Kurs belegten Satz-IDs und textgleicher französischer Sätze blieben 714.259 Sätze. Von 5.673.721 Wortvorkommen erkannte der Index 5.473.179 (96,47 %). Die Aufteilung an Apostrophen zählt auch bekannte Wörter wie `aujourd’hui` in zwei Teilen. Aus beiden Stichproben lässt sich weder das Leseverständnis noch die Abdeckung anderer Textsorten ableiten.

### Wortnetz aktualisieren

Neue Einträge sind über ihre Beziehungen, Themen und Satzverweise direkt verfügbar. Nur die automatisch ermittelten Nachbarn benötigen gelegentlich einen neuen Export. Das optionale Skript braucht Python mit NumPy und die [komprimierte französische Vektordatei](https://dl.fbaipublicfiles.com/fasttext/vectors-crawl/cc.fr.300.vec.gz). Es vergleicht die passenden Kurswörter aus den ersten 135.000 Vektoren und speichert pro Grundform bis zu acht Nachbarn ab einer Kosinusähnlichkeit von 0,4. Die Vektordatei selbst bleibt außerhalb des Projekts.

```bash
python3 tools/build_word_neighbors.py /Pfad/zu/cc.fr.300.vec.gz
```

Die Lern-App ordnet die Nachbarn über die Grundform zu und ignoriert unbekannte Wörter. Bei einem Ladefehler bleiben die übrigen Kursverbindungen verfügbar. Weder der Editor noch der Produktionsbuild müssen die Vektordatei laden.

### Prüfen und bauen

Der Kurscheck läuft offline. Die Python-Tests verwenden die lokale Umgebung des Datenservers und simulieren TTS-Aufrufe. Für die Angular-Tests brauchst du eine lokale Chrome-Installation.

```bash
python3 tools/check_course.py
node --test tools/web-assets.test.cjs
.venv-data-server/bin/python -B -m unittest discover -s tools/data_server/python -t .
npm run format:check
npm test -- --watch=false --browsers=ChromeHeadless
npm run build -- --base-href /French/
```

### Seitenicon austauschen

Ersetze [`public/favicon.svg`](../public/favicon.svg) durch ein quadratisches SVG mit demselben Dateinamen. Lern-App, Editor und Rechtstexte verwenden diese Datei gemeinsam. Beim nächsten `npm run build` erhält ein geändertes Icon automatisch eine neue URL für den Browser-Cache.

### Veröffentlichung auf GitHub Pages

Der [GitHub-Workflow](../.github/workflows/deploy.yml) veröffentlicht bei einem Push auf `main` den Inhalt von `dist/browser/`. Der Produktionsbuild enthält keinen Editor und benötigt keinen Python-Server.

Die Kontaktadresse steht in [rechtliches.html](../src/rechtliches.html). Unter **Settings → Secrets and variables → Actions → Variables** kannst du mit `SITE_NAME` und `SITE_ADDRESS` den vollständigen Namen und die ladungsfähige Anschrift ergänzen. Beide Angaben werden öffentlich sichtbar. Fehlen sie, warnt der Build und zeigt nur den Mailkontakt. Prüfe das Impressum vor der Veröffentlichung.

Verwende für die Veröffentlichung **`npm run build`**. Das [Buildskript](../tools/build.cjs) ergänzt die von Angular ermittelten Softwarelizenzen um Schrift-, Icon- und CSS-Lizenzen und schreibt sie nach `dist/browser/3rdpartylicenses.txt`. Es übernimmt nur Aufnahmen mit aktiver Freigabe in `terms.csv` oder `sentences.csv`. Verwaiste und veraltete Aufnahmen bleiben in `public/sounds/` erhalten. Bei einem öffentlichen Repository bleiben dort eingecheckte Dateien auch außerhalb der Website einsehbar.

Für die manuelle Datenpflege gibt es außerdem das [Skript zur Stapelerzeugung von Audio](../tools/data_server/batch_generate_tts.sh) und das [Bereinigungsskript](../tools/data_server/python/cleanup_audio_and_refs.py). Die Stapelerzeugung kann Kosten verursachen. Das Bereinigungsskript löscht verwaiste Audiodateien und entfernt ungültige Verweise. Sichere die Kursdaten vor dem Einsatz.

[Umsetzungsplan, Tickets und Wiederholungsregeln](lernplan.md)
