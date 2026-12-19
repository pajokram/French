# Datenformat des Französischkurses

Die fünf bearbeitbaren Tabellen liegen in [public/data](../../../public/data/). Sie verwenden UTF-8, eine Kopfzeile und das Semikolon als Feldtrenner. Felder mit Semikolon, Anführungszeichen oder Zeilenumbruch brauchen doppelte Anführungszeichen. Ein Anführungszeichen im Feld wird verdoppelt.

Wort- und Satz-IDs sind positive ganze Zahlen. Jeder Typ hat einen eigenen Nummernkreis. Bestehende IDs bleiben stabil, damit Verweise, Aufnahmen, Lernstände und Quellen weiter zum richtigen Eintrag gehören. Beim Anlegen vergibt der Editor die nächste freie ID oberhalb des bisherigen Maximums.

## Wörter und Übersetzungen

In `terms.csv` hat jede Sprachfassung eine eigene Zeile. Französisch und Deutsch teilen sich den Nummernkreis.

```csv
id;lang;term_text;category;genus;needs_vowel_article;unit_id;ref;tags;has_audio;level;image
2585;fr;être;verb;;;;;Grundverben;false;A;
2586;de;sein;verb;;;;;;false;A;
```

| Feld | Bedeutung |
| --- | --- |
| `lang` | `fr` oder `de` |
| `term_text` | Grundform. Zusatzteile wie bei `{s'}inscrire {à qc.}` erscheinen optisch zurückgenommen. |
| `category` | `verb`, `noun`, `expression`, `adjective` oder `other` |
| `genus` | Bei Nomen `m`, `f`, `n`, `m/f`, `pl`, `mpl`, `fpl` oder `npl` |
| `needs_vowel_article` | `true` für den französischen Artikel l’ vor Vokal oder stummem h |
| `unit_id`, `ref` | Optionale Angaben aus älteren Beständen. Für neue Wörter können beide Felder leer bleiben. |
| `tags` | Durch Komma getrennte Themen. `Grundverben` bei französischen Verben schaltet sie für die entsprechenden Packs frei, sobald passende Übungen vorhanden sind. |
| `level` | `A` für A1–A2, `B` für B1–B2, `C` für C1–C2. Leere Werte sind keiner Niveaustufe zugeordnet. |
| `has_audio` | `true` für eine freigegebene Aufnahme unter `public/sounds/term_{lang}{id}.mp3`. Neue Einträge beginnen mit `false`. |
| `image` | Optionaler Dateiname einer SVG- oder PNG-Datei unter `public/illustrations/` |

In `term_links.csv` steht links immer die französische ID. Pro Übersetzung gibt es genau eine Zeile, die für beide Richtungen gilt. Kleinere Prioritäten erscheinen zuerst. Ein leerer Wert wird beim Sortieren wie 999 behandelt.

```csv
fr_id;de_id;priority
2585;2586;
```

Weitere Beziehungen wie Wortfamilien stehen in `term_relations.csv`. Die Felder `source` und `target` enthalten Wort-IDs, `kind` die Art der Beziehung. Solche Verweise erzeugen keine Übersetzungslücke.

## Lernweg und Wortkarten

`reading.csv` enthält je französischer ID eine Zeile mit den Spalten `fr_id` und `forms`. Die Zeilenfolge bestimmt die Reihenfolge im Lernweg. Die zweite Spalte enthält zusätzliche, durch Leerzeichen getrennte Suchformen. [build_reading.py](../../../tools/build_reading.py) erzeugt die Datei aus `terms.csv` und Lexique 3.83. Lern-App und Editor verwenden Reihenfolge und Wortformen auch zur Schätzung des Satzniveaus. Der Editor speichert den Index getrennt von den bearbeitbaren Kursdaten.

Für eine Wortkarte ohne Satz braucht ein französischer Eintrag das Thema `Lesewortschatz` und genau eine deutsche Übersetzung. Beide Grundformen dürfen nur Buchstaben und verbindende Bindestriche enthalten. Markiere deutsche Einträge ohne eigenen Satz ebenfalls mit `Lesewortschatz`. Artikel ergeben sich aus dem Genus. Die App erzeugt beide Übungsrichtungen und nutzt vorhandene Wortaufnahmen. Die interne negative Nummer der Karte wird nie als Satz-ID exportiert.

Das Thema `Lesewortschatz` bestimmt zusammen mit dem Leseindex die Zuordnung zu den beiden späteren Lernstufen. Es bleibt beim Ergänzen von Beispielen erhalten. Die App verwendet den verknüpften Satz in derselben Stufe. Bei einer freien Übersetzung kann ein Wort im Beispielsatz verlinkt sein, auch wenn auf der Gegenseite kein einzelnes Wort passt. Für Übungsrichtungen ohne geeignete Satzlücke bleibt die Wortkarte verfügbar.

## Automatische Wortbeziehungen

`word_neighbors.csv` enthält `word` und `neighbors`. Links steht eine französische Grundform in Kleinschreibung ohne geklammerte Zusätze, rechts eine durch Leerzeichen getrennte Rangliste einzelner Wörter. Der [Generator](../../../tools/build_word_neighbors.py) erzeugt diese Tabelle getrennt von den fünf editierbaren Tabellen. Halte redaktionelle Beziehungen in `term_relations.csv` fest, damit sie bei einer Neuberechnung erhalten bleiben. Das Wortnetz kennzeichnet automatische Treffer als „Ähnlicher Kontext“.

## Sätze und Lücken

In `sentences.csv` stehen beide Sprachfassungen zusammen. `unit_id`, `note` und `image` sind optional. Die Audiofelder geben die Aufnahmen unter `public/sounds/fr{id}.mp3` und `public/sounds/de{id}.mp3` für die jeweilige Sprache frei.

Für Vokabeln und Sätze gilt dieselbe Regel. Nach einer Änderung des gesprochenen Textes bleibt die MP3 erhalten und das zugehörige Audiofeld wechselt auf `false`. Der lokale Editor gleicht die Felder mit dem Dateibestand unter `/sounds/index.json` ab. Eine vorhandene MP3 mit `false` erscheint als **Audio veraltet** und kann nach Prüfung wieder freigegeben werden. Die Lern-App verwendet nur Aufnahmen mit `true`.

```csv
id;unit_id;fr;de;note;has_audio_fr;has_audio_de;image
876;;Je {suis|#2585} déjà là.;Ich {bin|#2586} schon da.;;false;false;
```

- `{suis|#2585}` zeigt „suis“ an und verweist auf „être“. Die Form bleibt im Satz erhalten und wird von der Suche erfasst. Eine Markierung ohne ID ist ein offener Verweis im Editor.
- Eine Lücke erfordert ein einzelnes, abgegrenztes Wort mit mindestens drei Buchstaben. Innere Apostrophe und Bindestriche sind erlaubt. Die Ziel-ID muss genau einmal vorkommen. Auf der Gegenseite muss genau eine passende Übersetzung markiert sein.
- In `[Variante A|Variante B]` ist die erste Variante die Anzeigefassung. Sätze mit Alternativen bleiben als Beispiele verfügbar und erzeugen keine Lücken.
- Eine Zeile in `exercise_overrides.csv` mit `sentence` und `term` deaktiviert die Lücke für genau diesen Satz und dieses Zielwort. Der Wortverweis bleibt bestehen.

Das Satzniveau wird beim Lesen der Kursdaten geschätzt. Auf französischer Seite zählen das höchste Niveau der markierten Vokabeln, erkennbare Grund- und Flexionsformen im übrigen Text sowie Länge und Struktur. Die Wortansicht zeigt zuerst Belege bis zur Stufe des französischen Zielworts. Über „Alle Belege anzeigen“ bleiben anspruchsvollere Verwendungen zugänglich. Fehlt für ein bisher übbares Wort ein passender Übungssatz, kann der Trainer eine Wortkarte aus dem Übersetzungspaar bilden. Bei Wendungen und geklammerten Zusätzen dient das längste feste Wort als Lücke.

## Pflege und Prüfung

Die Lern-App filtert leere Wörter und unvollständige Satzpaare aus. Der Editor lädt auch Entwürfe. [quellen.csv](../../../public/data/quellen.csv) dokumentiert die Herkunft der importierten Inhalte und wird getrennt gepflegt. Bei Änderungen an übernommenen Sätzen müssen die Quellen bei der richtigen Satz-ID bleiben.

Führe vor einer Veröffentlichung im Projektverzeichnis `python3 tools/check_course.py` aus. Die Prüfung kontrolliert IDs, Sprachzuordnungen, Verweise und die Abdeckung mit zweisprachigen Beispielen. Prüfe Bedeutung und Grammatik im Editor. Die eigentliche Lückenlogik steht in [course.ts](../course.ts), die Feldtypen in [contract.ts](contract.ts).
