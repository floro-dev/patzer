/**
 * Wählt Taktikaufgaben aus der Lichess-Sammlung (CC0, https://database.lichess.org/#puzzles) aus
 * und schreibt sie nach src/data/tactics.json.
 *
 *   curl -O https://database.lichess.org/lichess_db_puzzle.csv.zst
 *   zstd -dc lichess_db_puzzle.csv.zst | node scripts/build-tactics.mjs
 *
 * Lichess nimmt nur Aufgaben auf, bei denen jeder Zug der Lösung klar besser ist als alle anderen.
 * Ausnahme sind mehrere Matts zur Auswahl; solche Aufgaben fallen hier heraus.
 */
import { writeFileSync } from 'node:fs'
import { createInterface } from 'node:readline'
import { Chess } from 'chess.js'

/** Reihenfolge = Bitnummer in der Datei, passend zu src/training/tactics.ts */
const THEMES = [
  ['mateIn1'], ['mateIn2'], ['hangingPiece'], ['fork'], ['pin'], ['skewer'], ['discoveredAttack', 'discoveredCheck'], ['backRankMate'], ['trappedPiece'], ['deflection', 'attraction'], ['sacrifice'], ['promotion'],
]
const BANDS = [[400, 600], [600, 800], [800, 1000], [1000, 1200], [1200, 1400], [1400, 1600], [1600, 1800], [1800, 2000], [2000, 2300]]
const PER_CELL = 60

const cells = THEMES.map(() => BANDS.map(() => []))
for await (const line of createInterface({ input: process.stdin })) {
  const [id, fen, moves, rating, deviation, popularity, plays, themes] = line.split(',')
  if (!(+deviation <= 90 && +popularity >= 90 && +plays >= 500)) continue
  const band = BANDS.findIndex(([a, b]) => +rating >= a && +rating < b)
  const count = moves.split(' ').length
  if (band < 0 || count > 6) continue
  const names = themes.split(' ')
  const bits = THEMES.reduce((all, keys, i) => (keys.some((k) => names.includes(k)) ? all | (1 << i) : all), 0)
  if (!bits) continue
  const puzzle = { id, fen, moves, rating: +rating, bits, worth: +popularity * 1000 + Math.min(+plays, 99_999) / 100 }
  // Je Feld nur die besten behalten, sonst läuft der Speicher voll.
  THEMES.forEach((_, i) => {
    if (!(bits & (1 << i))) return
    const cell = cells[i][band]
    cell.push(puzzle)
    if (cell.length > 4000) cell.sort((a, b) => b.worth - a.worth).length = 1000
  })
}

/** Spielt die Lösung nach. Falsch sind unlesbare Aufgaben und Schlusszüge mit mehr als einem Matt. */
function valid({ fen, moves }) {
  try {
    const chess = new Chess(fen)
    const list = moves.split(' ')
    for (const [i, uci] of list.entries()) {
      if (i === list.length - 1 && chess.moves().filter((m) => m.endsWith('#')).length > 1) return false
      chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] })
    }
    return true
  } catch {
    return false
  }
}

const chosen = new Map()
for (const [t, bands] of cells.entries())
  for (const [b, cell] of bands.entries()) {
    let taken = [...chosen.values()].filter((p) => p.bits & (1 << t) && p.rating >= BANDS[b][0] && p.rating < BANDS[b][1]).length
    for (const p of cell.sort((x, y) => y.worth - x.worth)) {
      if (taken >= PER_CELL) break
      if (chosen.has(p.id) || !valid(p)) continue
      chosen.set(p.id, p)
      taken++
    }
  }

const rows = [...chosen.values()].sort((a, b) => a.rating - b.rating).map((p) => [p.id, p.fen.split(' ').slice(0, 4).join(' '), p.moves, p.rating, p.bits])
writeFileSync(new URL('../src/data/tactics.json', import.meta.url), `[\n${rows.map((r) => JSON.stringify(r)).join(',\n')}\n]\n`)
console.log(rows.length, 'Aufgaben')
console.table(Object.fromEntries(THEMES.map((k, t) => [k[0], Object.fromEntries(BANDS.map(([a, b]) => [a, rows.filter((r) => r[4] & (1 << t) && r[3] >= a && r[3] < b).length]))])))
