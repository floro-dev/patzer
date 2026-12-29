// Erzeugt src/data/openings.json aus der freien Lichess-Eröffnungsdatenbank (CC0, scripts/openings/*.tsv).
// Format: { names: [eco, familie, variante][], keys: "hash:index hash:index …" }
// Index -1 = Buchstellung ohne eigenen Namen.
import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Chess } from 'chess.js'
import { positionKey } from '../src/chess/positionKey.ts'

const here = dirname(fileURLToPath(import.meta.url))

const FAMILIES = {
  'Sicilian Defense': 'Sizilianische Verteidigung', 'Ruy Lopez': 'Spanische Partie', 'French Defense': 'Französische Verteidigung',
  "Queen's Gambit Declined": 'Abgelehntes Damengambit', "Queen's Gambit Accepted": 'Angenommenes Damengambit', "Queen's Gambit": 'Damengambit',
  'Italian Game': 'Italienische Partie', 'English Opening': 'Englische Eröffnung', "King's Gambit Accepted": 'Angenommenes Königsgambit',
  "King's Gambit Declined": 'Abgelehntes Königsgambit', "King's Gambit": 'Königsgambit', "King's Indian Defense": 'Königsindische Verteidigung',
  'Caro-Kann Defense': 'Caro-Kann-Verteidigung', 'Nimzo-Indian Defense': 'Nimzowitsch-Indische Verteidigung', "Queen's Pawn Game": 'Damenbauernspiel',
  "Queen's Pawn": 'Damenbauernspiel', "King's Pawn Game": 'Königsbauernspiel', "King's Pawn Opening": 'Königsbauernspiel', 'Semi-Slav Defense': 'Halbslawische Verteidigung',
  'Semi-Slav Defense Accepted': 'Halbslawische Verteidigung', 'Dutch Defense': 'Holländische Verteidigung', 'Benoni Defense': 'Benoni-Verteidigung',
  'Grünfeld Defense': 'Grünfeld-Indische Verteidigung', 'Neo-Grünfeld Defense': 'Neo-Grünfeld-Verteidigung', "Queen's Indian Defense": 'Damenindische Verteidigung',
  "Queen's Indian Accelerated": 'Damenindische Verteidigung', "Pseudo Queen's Indian Defense": 'Damenindische Verteidigung', 'Alekhine Defense': 'Aljechin-Verteidigung', 'Scotch Game': 'Schottische Partie', 'Indian Defense': 'Indische Verteidigung',
  'Slav Defense': 'Slawische Verteidigung', 'Slav Indian': 'Slawisch-Indische Verteidigung', "Petrov's Defense": 'Russische Verteidigung', 'Four Knights Game': 'Vierspringerspiel',
  'Three Knights Opening': 'Dreispringerspiel', 'Zukertort Opening': 'Zukertort-Eröffnung', 'Scandinavian Defense': 'Skandinavische Verteidigung',
  'Philidor Defense': 'Philidor-Verteidigung', 'Réti Opening': 'Réti-Eröffnung', 'Nimzowitsch Defense': 'Nimzowitsch-Verteidigung', 'Vienna Game': 'Wiener Partie',
  'Vienna Gambit': 'Wiener Gambit', "Bishop's Opening": 'Läuferspiel', 'Modern Defense': 'Moderne Verteidigung', 'Van Geet Opening': 'Van-Geet-Eröffnung',
  'Pterodactyl Defense': 'Pterodactylus-Verteidigung', 'Catalan Opening': 'Katalanische Eröffnung', 'Pirc Defense': 'Pirc-Verteidigung', 'Bird Opening': 'Bird-Eröffnung',
  'Tarrasch Defense': 'Tarrasch-Verteidigung', 'Polish Opening': 'Orang-Utan-Eröffnung', 'English Orangutan': 'Englischer Orang-Utan',
  'Blackmar-Diemer Gambit Accepted': 'Angenommenes Blackmar-Diemer-Gambit', 'Blackmar-Diemer Gambit Declined': 'Abgelehntes Blackmar-Diemer-Gambit',
  'Blackmar-Diemer Gambit': 'Blackmar-Diemer-Gambit', 'Bogo-Indian Defense': 'Bogoljubow-Indische Verteidigung', "King's Indian Attack": 'Königsindischer Angriff',
  'Hungarian Opening': 'Ungarische Eröffnung', 'Grob Opening': 'Grobs Angriff', 'Nimzo-Larsen Attack': 'Nimzowitsch-Larsen-Angriff', 'Center Game': 'Mittelgambit',
  'Center Game Accepted': 'Mittelgambit', 'Latvian Gambit': 'Lettisches Gambit', 'Latvian Gambit Accepted': 'Angenommenes Lettisches Gambit', 'Ponziani Opening': 'Ponziani-Eröffnung',
  'Old Indian Defense': 'Altindische Verteidigung', 'East Indian Defense': 'Ostindische Verteidigung', 'Rat Defense': 'Ratten-Verteidigung', 'Trompowsky Attack': 'Trompowsky-Angriff',
  'Benko Gambit': 'Wolga-Benkö-Gambit', 'Benko Gambit Accepted': 'Angenommenes Wolga-Benkö-Gambit', 'Benko Gambit Declined': 'Abgelehntes Wolga-Benkö-Gambit',
  'Kádas Opening': 'Kádas-Eröffnung', 'Englund Gambit': 'Englund-Gambit', 'Englund Gambit Declined': 'Abgelehntes Englund-Gambit', 'Richter-Veresov Attack': 'Richter-Weressow-Angriff',
  'English Defense': 'Englische Verteidigung', 'Rubinstein Opening': 'Rubinstein-Eröffnung', 'Lion Defense': 'Löwen-Verteidigung',
  'Danish Gambit': 'Nordisches Gambit', 'Danish Gambit Accepted': 'Angenommenes Nordisches Gambit', 'Danish Gambit Declined': 'Abgelehntes Nordisches Gambit',
  'Elephant Gambit': 'Mittelgambit im Nachzug', 'Portuguese Opening': 'Portugiesische Eröffnung', "King's Knight Opening": 'Königsspringerspiel', 'London System': 'Londoner System',
  'Colle System': 'Colle-System', 'Rapport-Jobava System': 'Jobava-System', 'Polish Defense': 'Polnische Verteidigung', 'Mexican Defense': 'Mexikanische Verteidigung',
  'Marienbad System': 'Marienbader System', 'Kangaroo Defense': 'Känguru-Verteidigung', 'Hippopotamus Defense': 'Nilpferd-Verteidigung', 'Irish Gambit': 'Irisches Gambit',
  'Czech Defense': 'Tschechische Verteidigung', 'Australian Defense': 'Australische Verteidigung', 'Dresden Opening': 'Dresdner Eröffnung', "Anderssen's Opening": 'Anderssen-Eröffnung',
  "Van't Kruijs Opening": "Van-'t-Kruijs-Eröffnung", 'Basque Opening': 'Baskische Eröffnung', 'Formation': 'Aufbau', 'Blumenfeld Countergambit': 'Blumenfeld-Gambit',
  'Blumenfeld Countergambit Accepted': 'Angenommenes Blumenfeld-Gambit', 'Lasker Simul Special': 'Lasker-Simultan-Spezial',
}
const TERMS = {
  'Knight Sacrifice Line': 'Springeropfer-Variante', 'Bishop Sacrifice Line': 'Läuferopfer-Variante', 'Knight Defense': 'Springerverteidigung', 'Fried Liver Attack': 'Fegatello-Angriff',
  'Poisoned Pawn Variation': 'Vergifteter Bauer', 'English Attack': 'Englischer Angriff', 'Yugoslav Attack': 'Jugoslawischer Angriff', 'Austrian Attack': 'Österreichischer Angriff',
  'Four Knights Variation': 'Vierspringervariante', 'Three Pawns Attack': 'Dreibauernangriff', 'Four Pawns Attack': 'Vierbauernangriff', 'Knight Attack': 'Springerangriff',
  'Italian Variation': 'Italienische Variante', 'Russian Variation': 'Russische Variante', 'Czech Variation': 'Tschechische Variante', 'Vienna Variation': 'Wiener Variante',
  'Exchange Variation': 'Abtauschvariante', 'Classical Variation': 'Klassische Variante', 'Advance Variation': 'Vorstoßvariante', 'Main Line': 'Hauptvariante',
  'Open Variation': 'Offene Variante', 'Closed Variation': 'Geschlossene Variante', Closed: 'Geschlossen', Open: 'Offen', 'Open Defense': 'Offene Verteidigung', 'Dragon Variation': 'Drachenvariante',
  'Accelerated Dragon': 'Beschleunigter Drache', 'Hyperaccelerated Dragon': 'Hyperbeschleunigter Drache', 'Berlin Defense': 'Berliner Verteidigung', 'Two Knights Defense': 'Zweispringerspiel im Nachzug',
  'Two Knights Variation': 'Zweispringervariante', 'Three Knights Variation': 'Dreispringervariante', 'Modern Variation': 'Moderne Variante', 'Normal Variation': 'Normalvariante',
  'Orthodox Defense': 'Orthodoxe Verteidigung', 'Winawer Variation': 'Winawer-Variante', 'Tarrasch Variation': 'Tarrasch-Variante', 'Fianchetto Variation': 'Fianchetto-Variante',
  'Smith-Morra Gambit': 'Morra-Gambit', 'Alapin Variation': 'Alapin-Variante', 'Old Sicilian': 'Altsizilianisch', 'French Variation': 'Französische Variante', 'Scotch Gambit': 'Schottisches Gambit',
  "King's Pawn Variation": 'Königsbauernvariante', "King's English Variation": 'Königsenglische Variante', 'Symmetrical Variation': 'Symmetrievariante', 'Morphy Defense': 'Morphy-Verteidigung',
  'Hungarian Defense': 'Ungarische Verteidigung', "King's Knight's Gambit": 'Königsspringergambit', "Bishop's Gambit": 'Läufergambit', "Queen's Knight Variation": 'Damenspringervariante',
  'Accelerated London System': 'Beschleunigtes Londoner System', 'London System': 'Londoner System', 'Modern Defense': 'Moderne Verteidigung', 'Mainline': 'Hauptvariante',
}
const suffix = (s) =>
  s.replace(/^(.*\S) Variation$/, '$1-Variante').replace(/^(.*\S) Defense$/, '$1-Verteidigung').replace(/^(.*\S) Attack$/, '$1-Angriff')
    .replace(/^(.*\S) Opening$/, '$1-Eröffnung').replace(/^(.*\S) Countergambit$/, '$1-Gegengambit').replace(/^(.*\S) Counterattack$/, '$1-Gegenangriff')
    .replace(/^(.*\S) System$/, '$1-System').replace(/^(.*\S) Line$/, '$1-Variante').replace(/^(.*\S) Gambit Accepted$/, 'Angenommenes $1-Gambit')
    .replace(/^(.*\S) Gambit Declined$/, 'Abgelehntes $1-Gambit').replace(/^(.*\S) Gambit$/, '$1-Gambit').replace(/^with /, 'mit ')
const term = (s) => TERMS[s] ?? suffix(s)

const names = []
const positions = new Map() // key -> index | -1
for (const file of 'abcde') {
  const rows = readFileSync(join(here, 'openings', `${file}.tsv`), 'utf8').trim().split('\n').slice(1)
  for (const row of rows) {
    const [eco, name, pgn] = row.split('\t')
    const colon = name.indexOf(':')
    const [head, ...extra] = (colon < 0 ? name : name.slice(0, colon)).split(', ')
    const rest = [...extra, ...(colon < 0 ? [] : name.slice(colon + 1).trim().split(', '))]
    const index = names.push([eco, FAMILIES[head] ?? suffix(head), rest.map(term).join(', ')]) - 1
    const chess = new Chess()
    for (const san of pgn.replace(/\d+\.+\s*/g, '').trim().split(/\s+/)) {
      chess.move(san)
      const key = positionKey(chess.fen())
      if (!positions.has(key)) positions.set(key, -1)
    }
    positions.set(positionKey(chess.fen()), index)
  }
}
const keys = [...positions].map(([k, i]) => (i < 0 ? k : `${k}:${i.toString(36)}`)).join(' ')
writeFileSync(join(here, '..', 'src', 'data', 'openings.json'), JSON.stringify({ names, keys }))
console.log(`${names.length} Eröffnungen, ${positions.size} Stellungen`)
