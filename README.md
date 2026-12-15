# FrenchCourse – Französisch im Kontext

[Zur Lern-App](https://joscco.github.io/French/)

Du lernst französische und deutsche Wörter mit Beispielsätzen. In jedem Satz fehlt genau ein Wort. Du kannst mit einem kleinen Pack anfangen oder deinen eigenen Wortschatz zusammenstellen.

## Wo finde ich den Editor?

Öffne in der **lokalen Lern-App** oben rechts das **Zahnrad „Editor“**. In der Wortansicht führt **„Im Editor bearbeiten“** direkt zur gewählten Vokabel. Auf GitHub Pages ist nur die Lern-App verfügbar.

| Lokaler Start | Lern-App | Editor |
| --- | --- | --- |
| `npm start` | [localhost:4200](http://localhost:4200/) | [localhost:4200/editor](http://localhost:4200/editor) |
| `npm start -- --port 4280` | [localhost:4280](http://localhost:4280/) | [localhost:4280/editor](http://localhost:4280/editor) |

### Lokal starten

Du brauchst Node.js (z. B. Version 22.12) und npm. Führe die Befehle im Projektverzeichnis aus. `npm ci` installiert die Abhängigkeiten beim ersten Start und nach Änderungen an der Lockdatei.

```bash
npm ci
npm start
```

Die Lern-App und der Editor laden Kursdaten und vorhandene Aufnahmen direkt über den Entwicklungsserver. Zum Speichern, Zusammenführen und manuellen Erzeugen von Audio starte zusätzlich in einem zweiten Terminal den **Datenserver**. Das Startskript benötigt Python 3 mit `venv` und `ffmpeg`. Es legt die virtuelle Umgebung selbst an und installiert die Python-Pakete.

```bash
./tools/data_server/start_server.sh
```

Lass beide Terminals geöffnet. Unter [localhost:3001/health](http://localhost:3001/health) kannst du prüfen, ob der Datenserver läuft. Fehlt das Zahnrad, öffne die von `npm start` angezeigte Adresse über `localhost`. Der Editor ist nur im Entwicklungsmodus auf dem lokalen Rechner aktiv.

## Was die App bietet

| Bereich | So verwendest du ihn |
| --- | --- |
| **Üben** | Wähle Deutsch → Französisch oder Französisch → Deutsch. Ergänze die markierte Lücke mit den angebotenen Buchstaben. Nach dem Lösen kannst du verknüpfte Wörter im Satz öffnen. |
| **Packs** | Du startest mit bis zu acht zufällig zusammengestellten Wörtern und unterschiedlichen Beispielsätzen. Neben der Lernrichtung kannst du **Gemischt**, **A1–A2**, **B1–B2** oder **C1–C2** wählen. Das Niveau gilt für die Zielwörter in den Packs. Die App merkt sich deine Auswahl und die Reihenfolge im Browser. Nach einer Pause geht es mit den offenen Wörtern weiter. Sobald du alle Wörter gelöst oder aufgedeckt hast, kannst du das Pack wiederholen oder zum nächsten wechseln. |
| **Suchleiste** | Tippe oben ein Wort oder eine Satzform ein. Die Treffer erscheinen über der aktuellen Ansicht. Mit Escape, dem Kreuz oder einem Klick daneben schließt du die Liste und kannst deine Antwort fortsetzen. Auch „les legumes“ findet „le légume“. Unter jedem Treffer steht die Übersetzung. Mit **+** übernimmst du das Wort in deine Sammlung. Ein Häkchen zeigt bereits enthaltene Wörter an. |
| **Vokabeln** | Hier stehen deine selbst gewählten und die im Pack bearbeiteten Wörter. **3× richtig** bedeutet, dass du das Wort dreimal auf Anhieb gelöst hast. Beide Lernrichtungen zählen. Jeder Treffer füllt ein Kreissegment. Ab sechs Treffern erscheint ein Haken, der Zähler läuft weiter. Das PDF-Symbol exportiert die gesamte Sammlung mit Übersetzungen. Blättere durch jeweils sechs Einträge oder filtere nach Wort oder Übersetzung. Ein Klick öffnet Beispiele, Verknüpfungen und geübte Formen. Über **Üben** startest du eine Runde aus der Sammlung. |
| **Fortschritt** | Vergleiche die letzten 7 Tage, 8 Kalenderwochen oder 12 Kalendermonate einschließlich des aktuellen Zeitabschnitts. Tippe auf einen Balken für Details. Darunter siehst du die Gesamtstatistik und kannst fällige Wörter wiederholen. |

**Packvorschau.** Vor einem neuen Pack erscheinen die Wörter und ihre Übersetzungen für wenige Sekunden. Mit **Pause** kannst du sie in Ruhe lesen, mit **Jetzt üben** direkt zur ersten Frage wechseln. Bei reduzierter Bewegung bleibt die Vorschau stehen, bis du die Übung startest. Die Vorschau zählt nicht als Versuch. Beim Fortsetzen oder Wiederholen eines Packs geht es direkt mit den Fragen weiter.

**Tastatur.** Tippe direkt los. Die Rücktaste entfernt den letzten Buchstaben, Enter geht nach dem Lösen weiter. Für „é“ kannst du auch „e“ tippen. Bindestriche und Apostrophe stehen schon an der richtigen Stelle.

**Audio.** Der Lautsprecher spielt vorhandene MP3-Aufnahmen aus dem Kurs ab. Fehlt eine Aufnahme, ist er grau. Nach dem Lösen hörst du den französischen Satz, sofern eine Aufnahme vorliegt.

**Lernstand.** Gelb steht im Diagramm für direkt richtige Antworten, Schwarz für Fehler oder aufgedeckte Lösungen. Beide Übungsrichtungen zählen. Nach einem Fehler oder dem Aufdecken wird das Wort nach zehn Minuten wieder fällig. Bei richtigen Antworten in Folge wachsen die Abstände auf 1, 3, 7, 14 und 30 Tage. Ältere Ergebnisse ohne Datum zählen nur zur Gesamtstatistik.

**Lokale Speicherung.** Sammlung und Fortschritt liegen im Browser unter `french-course.learning.v1`. Jedes Browserprofil und jede Adresse einschließlich Port haben ihren eigenen Lernstand. Nutze zum Weiterlernen dieselbe Adresse. Beim Löschen der Websitedaten geht der dort gespeicherte Stand verloren.

## Inhalte im Editor pflegen

1. **Vokabeln** öffnen und ein Wort suchen oder anlegen. Verknüpfe Übersetzungen und verwandte Wörter. Schreibe Zusätze in geschweifte Klammern, zum Beispiel `{s'}inscrire {à qc.}`. Die App zeigt diese Zusätze und automatisch ergänzte Artikel kleiner und grau an. Optionale Themengebiete kannst du eintippen und mit Enter übernehmen. Unter **Niveau für Lernpacks** ordnest du jeder Sprachfassung eine grobe Stufe zu. **Nur gemischt** belässt neue Wörter in gemischten Packs, bis sie eingestuft sind. Die Einstufungen sind redaktionelle Schätzungen. Die Suche und die eigene Sammlung umfassen alle Stufen.
2. Unter **Verwendung** einen Beispielsatz öffnen oder hinzufügen. Prüfe beide Sprachen, markiere die Wortform im Satz und wähle **Markierung verknüpfen**. Ordne die passende Grundform zu. Wenn du eine verknüpfte Wortform änderst, verknüpfe sie erneut.
3. Unter **Lückenübungen** beide Richtungen testen. Die Vorschau verändert deinen Lernstand nicht. Deaktivierte Lücken bleiben als Wortverweise erhalten. Auch Ausdrücke ohne geeignete Einzelwortlücke lassen sich nachschlagen.
4. Über **Datenqualität** findest du zum Beispiel fehlende Übersetzungen, Beispiele oder Aufnahmen. Ältere Lektionen und Gruppen findest du im **Kursarchiv**.

### Automatisches Speichern

Nach einer halben Sekunde Eingabepause speichert der Editor die geänderten Tabellen. Warte vor dem Schließen oben auf **Gespeichert**. Bei einem Fehler bleiben die Änderungen im offenen Tab und der Editor versucht es nach fünf Sekunden erneut. Bearbeite die Daten in nur einem Tab, weil der Server jeweils die gesamte geänderte Tabelle ersetzt.

Änderungen an CSV-Dateien, Zeichnungen und Aufnahmen lösen keinen automatischen Seitenreload aus. Lade eine bereits geöffnete Lern-App einmal manuell neu, um den aktualisierten Kurs einzulesen.

### Zeichnungen zuordnen

1. Lege SVG- oder PNG-Dateien direkt in [public/illustrations/](public/illustrations/) ab. Verwende für jedes Motiv einen eindeutigen Dateinamen, zum Beispiel `chat.svg`.
2. Öffne im lokalen Editor eine **Vokabel** oder einen **Satz**. Klicke neben **Zeichnung** auf den Aktualisierungspfeil und wähle die Datei. Die Vorschau zeigt das Bild. Mit **Keine Zeichnung** entfernst du die Zuordnung und behältst die Datei.
3. Unter **Lückenübungen** kannst du die Karte testen. Die Satzzeichnung erscheint beim Üben. Nach dem Lösen siehst du die Zeichnung des gesuchten Wortes oder, falls diese fehlt, die seiner Übersetzung. Die Wortansicht zeigt die Zeichnung der jeweiligen Vokabel und die Bilder ihrer Beispielsätze.

Der Editor speichert den Dateinamen automatisch in der Spalte `image`. Ältere Tabellen ohne diese Spalte bleiben lesbar. Beim Webdeploy werden alle SVG- und PNG-Dateien aus dem Ordner veröffentlicht. Nimm die Bilddateien zusammen mit den geänderten Tabellen ins Repository auf.

### Audio erzeugen

Die Audioerzeugung über Google Cloud Text-to-Speech kann **Kosten verursachen**. Nur der manuelle Klick auf das Mikrofon im Editor startet dort eine Erzeugung. Das automatische Speichern und die Lern-App lösen keine TTS-Anfragen aus.

Für die Erzeugung muss der Datenserver Zugriff auf Google-Zugangsdaten haben. Setze vor dem Start `GOOGLE_APPLICATION_CREDENTIALS` auf den Pfad zur Schlüsseldatei oder hinterlege sie lokal unter `keys/google-tts-service-account.json`. Halte Schlüsseldateien aus der Versionsverwaltung heraus.

Der Editor speichert zuerst den Text und nach der Erzeugung den Audiostatus. Die MP3-Dateien liegen in `public/sounds/`. Sätze verwenden `{lang}{id}.mp3`, Vokabeln `term_{lang}{id}.mp3`.

## Entwicklung und Veröffentlichung

Die Oberfläche verwendet Angular 20, Signals, Tailwind CSS und Angular Material. Der PDF-Export verwendet jsPDF und AutoTable.

Die Tabellen in [public/data](public/data/) sind UTF-8-kodierte CSV-Dateien mit Kopfzeile und Semikolon als Trennzeichen.

| Dateien | Inhalt |
| --- | --- |
| `terms.csv`, `sentences.csv` | Vokabeln mit optionalem Niveau (`level` · A, B oder C), Beispielsätze, Zeichnungen (`image`) und Audiostatus |
| `term_links.csv`, `term_relations.csv` | Übersetzungspaare und weitere Wortbeziehungen |
| `exercise_overrides.csv` | Deaktivierte Lücken nach Satz- und Zielwort-ID |
| `units.csv`, `groups.csv` | Lektionen und Gruppen im Kursarchiv |

Die Lernpacks verwenden weder Lektionen noch Gruppen. Im Kursarchiv verbindet `unit_id` einen Satz oder eine Vokabel mit einer Lektion und `group_id` eine Lektion mit einer Gruppe. Der Editor lädt beide Tabellen und benötigt eine Lektion zum Anlegen neuer Sätze. Die Satzimporte überspringen Zeilen ohne `unit_id`. Behalte daher beide Dateien und die vorhandenen Zuordnungen bei.

Für die Tests brauchst du eine lokale Chrome-Installation. Der zweite Befehl erstellt den Produktionsbuild für GitHub Pages.

```bash
npm test -- --watch=false --browsers=ChromeHeadless
npm run build -- --base-href /French/
```

Der [GitHub-Workflow](.github/workflows/deploy.yml) veröffentlicht bei einem Push auf `main` den Inhalt von `dist/browser/`. Der Produktionsbuild enthält keinen Editor und benötigt keinen Python-Server.

Für die manuelle Datenpflege gibt es außerdem das [Skript zur Stapelerzeugung von Audio](tools/data_server/batch_generate_tts.sh) und das [Bereinigungsskript](tools/data_server/python/cleanup_audio_and_refs.py). Die Stapelerzeugung kann Kosten verursachen. Das Bereinigungsskript löscht verwaiste Audiodateien und entfernt ungültige Verweise. Sichere die Kursdaten vor dem Einsatz.

[Umsetzungsplan, Tickets und Wiederholungsregeln](docs/lernplan.md)
