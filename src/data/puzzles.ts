import { winChance, winLoss } from '../chess/evaluation'
import type { ParsedGame } from '../chess/pgn'
import type { GameAnalysis, GameMeta, Puzzle } from '../chess/types'

const DAY = 86_400_000
/** Wiederholungsabstände der Lernkästen 0–5 in Tagen */
export const INTERVALS = [0, 1, 3, 7, 21, 60]

/**
 * Baut Aufgaben aus eigenen Fehlern. Ist die eigene Farbe unbekannt, zählen beide Seiten.
 * Schon verlorene Stellungen bleiben draußen, dort gibt es nichts Lehrreiches zu finden.
 */
export function puzzlesFromAnalysis(meta: GameMeta, game: ParsedGame, analysis: GameAnalysis, existing: Map<string, Puzzle>): Puzzle[] {
  const out: Puzzle[] = []
  game.moves.forEach((move, ply) => {
    const cls = analysis.classes[ply]
    if (cls !== 'blunder' && cls !== 'mistake' && cls !== 'miss') return
    if (meta.myColor && move.color !== meta.myColor) return
    const before = analysis.evals[ply]
    const best = before.lines[0]
    if (!best || best.pv[0] === move.uci) return
    if (winChance(before, move.color) < 25 || winLoss(before, analysis.evals[ply + 1], move.color) < 10) return
    const id = `${meta.id}#${ply}`
    const old = existing.get(id)
    out.push({
      id, gameId: meta.id, ply, fen: game.fens[ply], lastMove: game.moves[ply - 1]?.uci, played: move.uci, best, cls, color: move.color,
      createdAt: old?.createdAt ?? Date.now(), box: old?.box ?? 0, due: old?.due ?? 0, attempts: old?.attempts ?? 0, solved: old?.solved ?? 0,
    })
  })
  return out
}

/** Gelöst: ein Kasten weiter. Nicht gelöst: zurück auf Anfang, sofort wieder fällig. */
export function reviewPuzzle(p: Puzzle, solved: boolean, now = Date.now()): Puzzle {
  const box = solved ? Math.min(INTERVALS.length - 1, p.box + 1) : 0
  return { ...p, box, due: solved ? now + INTERVALS[box] * DAY : now, attempts: p.attempts + 1, solved: p.solved + (solved ? 1 : 0) }
}

export type Verdict = 'solved' | 'close' | 'wrong'

/** Bewertet einen Lösungsversuch anhand der verlorenen Gewinnchance gegenüber dem besten Zug. */
export const judge = (loss: number): Verdict => (loss < 4 ? 'solved' : loss < 10 ? 'close' : 'wrong')
