// Baut src/data/training.json: zu jeder Eröffnung die häufigsten Gegnerzüge und die beste Antwort.
// Häufigkeiten aus scripts/openings/replies.json (Lichess), Bewertungen vom mitgelieferten Stockfish.
import { spawn } from 'node:child_process'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { availableParallelism } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Chess } from 'chess.js'
import { positionKey } from '../src/chess/positionKey.ts'
import { OPENINGS } from '../src/training/openings.ts'

const NODES = 60 // eigene Entscheidungen je Eröffnung
const MIN_SHARE = 4 // Prozent
const MAX_REPLIES = 5
const MIN_GAMES = 60
const DEPTH = Number(process.env.DEPTH ?? 17)
const TOLERANCE = 3 // so viele Prozentpunkte Gewinnchance darf ein thematischer Zug kosten

const here = dirname(fileURLToPath(import.meta.url))
const root = join(here, '..')
const stats = JSON.parse(readFileSync(join(here, 'openings', 'replies.json'), 'utf8'))

// Zugumstellungen zusammenführen: Häufigkeiten je Stellung statt je Zugfolge
const positions = new Map()
;(function walk(chess, node) {
  const key = positionKey(chess.fen())
  const entry = positions.get(key) ?? positions.set(key, new Map()).get(key)
  for (const [san, [low, high, next]] of Object.entries(node)) {
    let move
    try { move = chess.move(san) } catch { continue }
    const old = entry.get(move.san) ?? [0, 0]
    entry.set(move.san, [old[0] + low, old[1] + high])
    walk(chess, next)
    chess.undo()
  }
})(new Chess(), stats.tree)
console.log(`${positions.size} Stellungen aus ${stats.games.low} + ${stats.games.high} Partien`)

// ---------- Stockfish ----------
const cacheFile = join(here, 'openings', 'evals.json')
const cache = existsSync(cacheFile) ? JSON.parse(readFileSync(cacheFile, 'utf8')) : {}
const enginePath = createRequire(import.meta.url)('stockfish').findEngine('lite-single')
class Engine {
  constructor() {
    this.child = spawn(process.execPath, [enginePath], { stdio: ['pipe', 'pipe', 'ignore'] })
    this.rest = ''
    this.child.stdout.setEncoding('utf8').on('data', (d) => {
      const parts = (this.rest + d).split('\n')
      this.rest = parts.pop()
      parts.forEach((l) => this.onLine?.(l))
    })
    this.child.stdin.write('uci\nsetoption name Hash value 64\nsetoption name MultiPV value 8\n')
  }
  /** [[uci, Gewinnchance der Seite am Zug, pv], …] */
  analyse(fen) {
    return new Promise((resolve) => {
      const lines = []
      this.onLine = (l) => {
        const m = /multipv (\d+) score (cp|mate) (-?\d+) (?!.*bound).*? pv (.+)$/.exec(l)
        if (m) {
          const win = m[2] === 'mate' ? (Number(m[3]) > 0 ? 100 : 0) : 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * Number(m[3]))) - 1)
          const pv = m[4].trim().split(/\s+/).slice(0, 7)
          lines[Number(m[1]) - 1] = [pv[0], Math.round(win * 10) / 10, pv.join(' ')]
        }
        if (l.startsWith('bestmove')) resolve(lines.filter(Boolean))
      }
      this.child.stdin.write(`ucinewgame\nposition fen ${fen}\ngo depth ${DEPTH} movetime 4000\n`)
    })
  }
}
const engines = Array.from({ length: Math.max(1, availableParallelism()) }, () => new Engine())
const idle = [...engines]
const waiting = []
async function evaluate(fen) {
  const key = positionKey(fen)
  if (cache[key]) return cache[key]
  const engine = idle.pop() ?? (await new Promise((r) => waiting.push(r)))
  cache[key] = await engine.analyse(fen)
  const next = waiting.shift()
  if (next) next(engine)
  else idle.push(engine)
  return cache[key]
}

// ---------- Eigener Zug ----------
const notes = []
async function chooseMove(def, chess, path) {
  const fen = chess.fen()
  const lines = await evaluate(fen)
  const moves = new Map(chess.moves({ verbose: true }).map((m) => [m.from + m.to + (m.promotion ?? ''), m.san]))
  const options = lines.map(([uci, win, pv]) => ({ uci, win, pv, san: moves.get(uci) }))
  const best = options[0]
  const good = options.filter((o) => best.win - o.win <= TOLERANCE)
  const fixed = def.steer[path.join(' ')]
  if (fixed) {
    const hit = options.find((o) => o.san === fixed)
    if (hit && best.win - hit.win <= 6) return hit
    if (hit) notes.push(`${def.id}: ${path.join(' ')} → ${fixed} kostet ${(best.win - hit.win).toFixed(1)} gegenüber ${best.san}`)
    else {
      // Nicht unter den acht besten Zügen: einzeln nachrechnen
      const after = new Chess(fen)
      const move = after.move(fixed)
      const [reply] = await evaluate(after.fen())
      const win = Math.round((100 - reply[1]) * 10) / 10
      if (best.win - win <= 6) return { san: fixed, win, uci: move.from + move.to, pv: `${move.from + move.to} ${reply[2]}`.split(' ').slice(0, 7).join(' ') }
      notes.push(`${def.id}: ${path.join(' ')} → ${fixed} kostet ${(best.win - win).toFixed(1)} gegenüber ${best.san}`)
    }
  }
  // Der erste noch offene Zug des Aufbaus, wenn er (fast) so gut ist wie der beste
  const theme = def.setup.map((s) => s.san).map((san) => good.find((o) => o.san === san)).find(Boolean)
  if (theme) return theme
  const popular = positions.get(positionKey(fen))
  const byStrong = good.map((o) => [popular?.get(o.san)?.[1] ?? 0, o]).sort((a, b) => b[0] - a[0])[0]
  return byStrong[0] >= 20 ? byStrong[1] : best
}

// ---------- Baum: immer die wahrscheinlichste offene Stellung zuerst ----------
async function build(def) {
  const start = def.against ? [def.against] : []
  const make = (path, reach) => ({ path, reach })
  const rootNode = make(start, 1)
  const queue = [rootNode]
  let count = 0
  while (queue.length && count < NODES) {
    queue.sort((a, b) => b.reach - a.reach)
    const node = queue.shift()
    count++
    const chess = new Chess()
    node.path.forEach((san) => chess.move(san))
    const choice = await chooseMove(def, chess, node.path)
    node.san = choice.san
    node.pv = choice.pv
    node.win = Math.round(choice.win)
    chess.move(choice.san)
    const replies = positions.get(positionKey(chess.fen()))
    const total = replies ? [...replies.values()].reduce((s, [low]) => s + low, 0) : 0
    node.replies = total < MIN_GAMES || chess.isGameOver() ? [] : [...replies]
      .map(([san, [low]]) => ({ san, share: Math.round((low / total) * 100), child: null }))
      .filter((r) => r.share >= MIN_SHARE).sort((a, b) => b.share - a.share).slice(0, MAX_REPLIES)
      .map((r) => ({ ...r, child: make([...node.path, choice.san, r.san], (node.reach * r.share) / 100) }))
    queue.push(...node.replies.map((r) => r.child))
  }
  const pack = (n) => [n.san, n.pv, n.win, n.replies.filter((r) => r.child.san).map((r) => [r.san, r.share, pack(r.child)])]
  console.log(`${def.name}: ${count} Stellungen`)
  return [def.id, pack(rootNode)]
}

const result = Object.fromEntries(await Promise.all(OPENINGS.map(build)))
writeFileSync(join(root, 'src', 'data', 'training.json'), JSON.stringify(result))
writeFileSync(cacheFile, JSON.stringify(cache))
notes.forEach((n) => console.log('Hinweis:', n))
engines.forEach((e) => e.child.kill())
