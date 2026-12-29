// Zählt, welche Züge in Lichess-Partien wie oft gespielt werden. Liest PGN von der Standardeingabe:
//   curl -s https://database.lichess.org/standard/lichess_db_standard_rated_JJJJ-MM.pgn.zst | zstd -dc | node scripts/collect-replies.mjs
// Ergebnis: scripts/openings/replies.json als Zugbaum { zug: [Partien Einsteiger, Partien Fortgeschrittene, {…}] }.
// Die Partiedaten sind gemeinfrei (CC0).
import { writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const PLIES = 18
const LOW = 1300 // Durchschnittswertung bis hierher zählt als Einsteiger
const HIGH = 1900 // ab hier als Fortgeschrittene, deren Züge als Vorbild für die Antworten dienen
const MIN_GAMES = 40
const LIMIT = Number(process.env.GAMES ?? 3_000_000)

const lines = { low: [], high: [] }
let headers = {}
let seen = 0
let rest = ''

/** Erste Halbzüge als „e4 e5 Nf3 …“, ohne Kommentare, Zugnummern und Bewertungszeichen */
function firstMoves(text) {
  const out = []
  const token = /\{[^}]*\}|\d+\.+|1-0|0-1|1\/2-1\/2|\*|([KQRBNa-h][^\s{?!]*|O-O(?:-O)?[+#]?)[?!]*/g
  for (let m; out.length < PLIES && (m = token.exec(text)); ) if (m[1]) out.push(m[1].replace(/[+#]$/, ''))
  return out
}

function handle(line) {
  if (line.startsWith('[')) {
    const m = /^\[(\w+) "(.*)"\]/.exec(line)
    if (m) headers[m[1]] = m[2]
  } else if (line.startsWith('1.')) {
    seen++
    const rating = (Number(headers.WhiteElo) + Number(headers.BlackElo)) / 2
    const fast = /bullet/i.test(headers.Event ?? '')
    if (!fast && headers.Termination !== 'Abandoned') {
      const bucket = rating <= LOW ? lines.low : rating >= HIGH ? lines.high : null
      if (bucket) {
        const moves = firstMoves(line)
        if (moves.length >= 4) bucket.push(moves.join(' '))
      }
    }
    headers = {}
    if (seen % 500_000 === 0) console.error(`${seen} Partien, Einsteiger ${lines.low.length}, Fortgeschrittene ${lines.high.length}`)
  }
}

for await (const chunk of process.stdin.setEncoding('utf8')) {
  const parts = (rest + chunk).split('\n')
  rest = parts.pop()
  for (const line of parts) handle(line)
  if (seen >= LIMIT) break
}

/** Gruppiert sortierte Zugfolgen nach dem Zug an Stelle `depth`. */
function tree(low, high, depth) {
  const count = (list) => {
    const groups = new Map()
    for (const moves of list) {
      const san = moves[depth]
      if (san) groups.get(san)?.push(moves) ?? groups.set(san, [moves])
    }
    return groups
  }
  const [a, b] = [count(low), count(high)]
  const out = {}
  for (const san of [...new Set([...a.keys(), ...b.keys()])].sort((x, y) => (a.get(y)?.length ?? 0) - (a.get(x)?.length ?? 0))) {
    const [l, h] = [a.get(san) ?? [], b.get(san) ?? []]
    if (l.length + h.length < MIN_GAMES) continue
    out[san] = [l.length, h.length, depth + 1 < PLIES ? tree(l, h, depth + 1) : {}]
  }
  return out
}
const split = (list) => list.map((l) => l.split(' '))
const result = { games: { low: lines.low.length, high: lines.high.length }, tree: tree(split(lines.low), split(lines.high), 0) }
const file = join(dirname(fileURLToPath(import.meta.url)), 'openings', 'replies.json')
writeFileSync(file, JSON.stringify(result))
console.error(`${seen} Partien gelesen, ${lines.low.length} Einsteiger, ${lines.high.length} Fortgeschrittene → ${file}`)
process.exit(0)
