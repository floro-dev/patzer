# Design: ChessCompanion

Schiefer und Kalkstein, dazu Messing wie an einer alten Schachuhr. Ruhige Flächen, klare Rahmen, ein Akzent. Kein Lila, keine Verläufe, keine Schlagschatten.

Alle Werte stehen als CSS Custom Properties in `src/styles/tokens.css`. Komponenten benutzen nur diese Tokens.

## Farbpalette

| Token | Dunkel | Hell | Verwendung |
| --- | --- | --- | --- |
| `--bg` | `#1b2023` | `#f3f4f1` | Grund |
| `--surface` | `#242b2f` | `#ffffff` | Felder, Listen, Dialoge |
| `--raised` | `#2f383d` | `#e6e9e5` | Bedienelemente |
| `--line` | `#3d494f` | `#d0d6d1` | Trennlinien (rein dekorativ) |
| `--edge` | `#6d7e85` | `#7d8a8a` | Rahmen von Bedienelementen, mindestens 3:1 |
| `--text` | `#eef1ef` | `#1b2023` | Text |
| `--muted` | `#a9b5b8` | `#525f63` | Nebentext |
| `--accent` | `#e2b765` | `#7a5410` | **Nur** Hauptaktion und Fokusring |
| `--danger` | `#ff9a9f` | `#b3202f` | Löschen, Fehlermeldungen |
| `--board-light` / `--board-dark` | `#e5e2d9` / `#7c8f8a` | gleich | Brett |

Die zehn Zugkategorien haben eigene Farben (`--c-…`). Sie tragen Bedeutung und erscheinen immer zusammen mit einem Zeichen, nie allein.

Bei Schachmatt weichen sie zwei Symbolen an den Königen: Krone auf `--win` für den Sieger, gekippter König auf `--loss` für den Verlierer.

## Typografie

- **Oberfläche:** Atkinson Hyperlegible Next. Entworfen für gute Lesbarkeit, `1`, `l` und `I` sind klar verschieden.
- **Züge und Zahlen:** Atkinson Hyperlegible Mono, gleiche Familie, feste Breite.

| Token | Größe / Zeile | Verwendung |
| --- | --- | --- |
| `caption` | 13 / 16 | Beschriftung der Hauptnavigation |
| `small` | 15 / 20 | Nebenangaben |
| `body` | 17 / 24 | Text, Knöpfe |
| `title` | 20 / 28 | Abschnitte, Coach-Überschrift |
| `display` | 26 bis 32 / 36 | Seitentitel, Genauigkeit |

## Radien, Raster, Dichte

- Radien: 4 px (Felder, Markierungen), 8 px (Knöpfe, Flächen), rund nur für Symbole und Schalter.
- Raster: 4 px. Seitenrand 16 px, zwischen Blöcken 24 px.
- Tippflächen: mindestens 48 px, die Hauptaktion 52 px.
- Eine Hauptaktion pro Bildschirm. Was selten gebraucht wird, liegt hinter einem aufklappbaren Bereich.

## Zustände

Jedes Bedienelement hat Hover, `:focus-visible` (2 px Messing), gedrückt, gesperrt und, wo nötig, ladend. Jede Liste hat einen Leerzustand mit nächstem Schritt, jeder Abruf eine Fehlermeldung mit Ausweg.

## Barrierefreiheit

WCAG AA für alle Textpaare, 3:1 für Rahmen und Symbole. `tests/design.test.ts` prüft das direkt an den Tokens.
