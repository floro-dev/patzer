# ChessCompanion

Private Schach-App fürs iPhone: Partien importieren, mit Stockfish analysieren, einen deutschen Coach lesen, aus eigenen Fehlern Aufgaben lösen und Eröffnungen trainieren. Alles läuft auf dem Gerät. Es gibt keinen Server, keine API-Schlüssel und keine laufenden Kosten.

Ins Internet geht die App nur beim Import über die öffentliche Chess.com-Schnittstelle.

## Kostenlos veröffentlichen

Du brauchst nur einen der drei Wege.

**Netlify, ohne Git (am schnellsten)**
1. Kostenloses Konto auf netlify.com anlegen.
2. `npm install` und `npm run build` ausführen (oder den fertigen Ordner `dist` nehmen).
3. Den Ordner `dist` auf https://app.netlify.com/drop ziehen. Fertig ist die Adresse.

**Vercel**
1. Projekt zu GitHub hochladen (das Repository darf privat sein).
2. Auf vercel.com „Add New Project“ wählen und das Repository importieren. Vercel erkennt Vite selbst, „Deploy“ genügt.

**GitHub Pages**
1. Projekt auf den Branch `main` eines Repositorys hochladen (im Gratis-Tarif muss es öffentlich sein).
2. Unter Settings → Pages bei „Source“ den Eintrag „GitHub Actions“ wählen.
3. Der mitgelieferte Workflow testet, baut und veröffentlicht bei jedem Push.

Die Adresse ist öffentlich erreichbar, deine Partien sind es nicht: Sie liegen nur im Speicher deines iPhones.

## Auf dem iPhone installieren

1. Adresse in Safari öffnen.
2. Teilen → „Zum Home-Bildschirm“.
3. Die App über das neue Symbol starten und **erst dort** importieren. Safari und die installierte App haben getrennte Speicher.
4. Du brauchst iOS 16.4 oder neuer.
5. Einmal mit Internet öffnen, danach funktioniert alles außer dem Chess.com-Import offline.

## Entwickeln

```bash
npm install
npm run dev        # Entwicklungsserver
npm test           # Tests, inklusive echter Stockfish-Analysen
npm run build      # Typprüfung und statischer Build nach dist/
npm run openings   # Eröffnungsbuch aus scripts/openings/*.tsv neu erzeugen
npm run training   # Eröffnungstraining aus scripts/openings/replies.json neu erzeugen
```

Den App-Namen änderst du in `src/appName.ts` und in `index.html`. Farben, Schriften und Abstände sind in [DESIGN.md](DESIGN.md) beschrieben und stehen als Tokens in `src/styles/tokens.css`.

## Aufbau

| Pfad | Inhalt |
| --- | --- |
| `src/chess/board.ts` | Angriffe, Abtauschbewertung (SEE), Gabel, Fesselung, Spieß, gefangene Figuren |
| `src/chess/motifs.ts` | `analyzeMove`: alle Motive eines Zugs inklusive Materialsaldo der Engine-Variante |
| `src/chess/evaluation.ts` | Gewinnchance, Zugkategorien, Opfer-Erkennung, Genauigkeit |
| `src/chess/pgn.ts`, `openings.ts` | PGN-Import und Eröffnungsbuch (3865 Namen) |
| `src/coach/coach.ts` | Regeln, die Motive in deutsche Sätze übersetzen |
| `src/coach/grammar.ts` | Fälle, Artikel und Ansprache („deinen Springer auf e5“) |
| `src/training/` | Eröffnungstraining (14 Eröffnungen mit Begründungen, Zugbaum, Auswahl der nächsten Linie) und Taktik (Themen, Wertung, Auswahl) |
| `src/play/` | Partien gegen die Trainer: Zugwahl mit einstellbarer Elo, Spielweisen, laufende Partie |
| `src/trainer/` | Lola, Nico und Shoki: gezeichnete Figuren (SVG), Animationen (CSS) und ihre Sprüche |
| `src/engine/` | Stockfish-Anbindung (UCI über Web Worker) und Partieanalyse, bis zu vier Stockfishs teilen sich eine Partie |
| `src/data/` | IndexedDB, Chess.com, Aufgaben, Statistik, Fehlermuster über alle Partien (`insights.ts`), Warteschlange, Sicherung |
| `src/styles/tokens.css` | Design-Tokens, Beschreibung in `DESIGN.md` |
| `src/components/`, `src/views/` | Oberfläche |

### Woher die Gegnerzüge im Eröffnungstraining kommen

Die Häufigkeiten stammen aus 2 Millionen Partien der gemeinfreien [Lichess-Datenbank](https://database.lichess.org) (November 2026, ohne Bullet). Als Einsteiger zählen Partien mit einer Durchschnittswertung bis 1300. Zu jeder Stellung wählt `scripts/build-training.mjs` deinen Zug so:

1. An den Weggabelungen, die die Eröffnung ausmachen, ist er festgelegt (`steer` in `src/training/openings.ts`).
2. Sonst kommt der nächste Zug des Aufbaus, wenn Stockfish ihn für praktisch gleich gut hält.
3. Sonst der beliebteste gute Zug starker Spieler, sonst der beste Zug von Stockfish.

Neu erzeugen:

```bash
curl -s https://database.lichess.org/standard/lichess_db_standard_rated_2026-11.pgn.zst | zstd -dc | node scripts/collect-replies.mjs
npm run training
```

### Woher die Taktikaufgaben kommen

`scripts/build-tactics.mjs` wählt rund 5000 Aufgaben aus der gemeinfreien [Lichess-Sammlung](https://database.lichess.org/#puzzles) aus: gut bewertet, höchstens drei eigene Züge, je Thema und Schwierigkeit gleich viele. In jeder Stellung ist genau ein Zug der beste, Aufgaben mit mehreren Matts zur Auswahl fallen heraus.

```bash
curl -O https://database.lichess.org/lichess_db_puzzle.csv.zst
zstd -dc lichess_db_puzzle.csv.zst | node scripts/build-tactics.mjs
```

### Wie die Trainer spielen

Die Trainer sollen verlieren wie Menschen, nicht wie ein gedrosselter Computer. Deshalb fragt `src/play/bot.ts` zuerst [Maia](https://github.com/CSSLab/maia-chess), ein kleines neuronales Netz, das aus Millionen Lichess-Partien gelernt hat, welche Züge Menschen spielen. Stockfish gewichtet die guten davon stärker, mit steigender Elo immer mehr, und jeder Trainer hat eine Vorliebe. Aus dem Ergebnis wird gewürfelt.

Die Regler sind an 5.000 Zügen aus Partien vom November 2026 abgestimmt und danach in Testpartien der Stufen gegeneinander nachgestellt. Für die Umrechnung von Lichess auf Chess.com gibt es nur Faustregeln, deshalb sind die Zahlen ungefähr.

Das Netz wird in reinem JavaScript berechnet (`src/play/maia.ts`, rund 30 ms je Zug) und ist auf 640 KB verkleinert:

```bash
curl -LO https://raw.githubusercontent.com/CSSLab/maia-chess/master/maia_weights/maia-1100.pb.gz
python3 scripts/build-maia.py maia-1100.pb.gz public/maia/maia-1100.bin
```

### Wie Züge bewertet werden

Maßstab ist die verlorene Gewinnchance in Prozentpunkten, nicht der Bauernwert. Ein Verlust von 1,0 zählt also bei ausgeglichener Stellung viel und bei +8 fast nichts.

| Kategorie | Regel |
| --- | --- |
| Buchzug | Stellung steht im Eröffnungsbuch |
| Brillant | Echtes Figurenopfer, das (fast) der beste Zug ist, in noch nicht entschiedener Stellung |
| Großartig | Einziger Zug, ohne den die Partie kippt, kein naheliegendes Schlagen |
| Bester Zug | Erste Wahl der Engine |
| Ausgezeichnet / Gut | unter 2 / unter 5 Punkte |
| Ungenauigkeit / Fehler / Patzer | unter 10 / unter 20 / ab 20 Punkte |
| Matt zugelassen | Nie besser als Ungenauigkeit: Patzer, wenn sofort Matt droht, sonst abgestuft. War das Matt nicht mehr zu verhindern, zählt, wie lange der Zug durchhält |
| Verpasste Chance | Gegnerfehler oder kurzes Matt nicht genutzt, ohne selbst schlecht zu stehen |

Die Schwellen stehen in `classifyMove`. Chess.com nutzt eigene, nicht veröffentlichte Regeln, deshalb weichen Kategorien und Genauigkeit im Einzelfall ab.

## Lizenzen

Der Code steht unter GPL-3.0-or-later, weil Stockfish unter der GPLv3 steht. Verwendet werden [Stockfish.js](https://github.com/nmrugg/stockfish.js) (GPLv3), das Netz [Maia 1100](https://github.com/CSSLab/maia-chess) (GPLv3), das [Lichess-Eröffnungsbuch](https://github.com/lichess-org/chess-openings) sowie Partien und Aufgaben der [Lichess-Datenbank](https://database.lichess.org) (alles CC0), chess.js (BSD-2) und die Schriften Atkinson Hyperlegible Next und Mono (OFL).

**Ausnahme:** Die Figuren in `public/pieces` („Maestro“ von sadsnake1, über Lichess) stehen unter [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/deed.de). Sie dürfen nur nichtkommerziell verwendet werden.

Kein Bezug zu Chess.com.
