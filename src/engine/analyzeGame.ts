import { Chess } from 'chess.js'
import { captureGain, parseBoard, sq } from '../chess/board'
import { classifyMove, gameAccuracy, isSacrifice, winChance } from '../chess/evaluation'
import { findOpening } from '../chess/openings'
import type { ParsedGame } from '../chess/pgn'
import type { Color, GameAnalysis, MoveClass, PositionEval } from '../chess/types'
import type { Engine } from './engine'

/** Erhöhen, wenn sich die Einstufung der Züge ändert. Alte Analysen stuft `upgradeAnalysis` dann neu ein. */
export const ANALYSIS_VERSION = 2

export type AnalysisLevel = 'fast' | 'standard' | 'deep'
export const LEVELS: Record<AnalysisLevel, { depth: number; movetime: number; label: string; hint: string }> = {
  fast: { depth: 12, movetime: 500, label: 'Schnell', hint: 'Tiefe 12, für viele Partien am Stück' },
  standard: { depth: 15, movetime: 1500, label: 'Standard', hint: 'Tiefe 15, guter Mittelweg' },
  deep: { depth: 19, movetime: 6000, label: 'Gründlich', hint: 'Tiefe 19, dauert deutlich länger' },
}

export function terminalEval(chess: Chess): PositionEval | null {
  if (chess.isCheckmate()) return { over: chess.turn() === 'w' ? 'b' : 'w', depth: 0, lines: [] }
  if (chess.isStalemate() || chess.isInsufficientMaterial()) return { over: 'draw', depth: 0, lines: [] }
  return null
}

export interface AnalyzeOptions {
  depth: number
  movetime?: number
  signal?: AbortSignal
  onProgress?: (done: number, total: number) => void
}

export async function analyzeGame(engine: Engine, gameId: string, game: ParsedGame, options: AnalyzeOptions): Promise<GameAnalysis> {
  const { bookPlies } = await findOpening(game.fens)
  const total = game.fens.length
  const evals: PositionEval[] = []
  engine.newGame()

  for (const [i, fen] of game.fens.entries()) {
    options.signal?.throwIfAborted()
    const over = i === total - 1 ? terminalEval(new Chess(fen)) : null
    // Mitten im Buch reicht eine flache Suche: Diese Werte dienen nur dem Graphen.
    const depth = i < bookPlies ? Math.min(10, options.depth) : options.depth
    evals.push(over ?? (await engine.evaluate(fen, { depth, movetime: options.movetime, multipv: 2 }, options.signal)))
    options.onProgress?.(i + 1, total)
  }
  return summarize(gameId, game, evals, bookPlies, options.depth)
}

/** Stuft eine ältere Analyse mit den aktuellen Regeln neu ein. Die Bewertungen von Stockfish bleiben, gerechnet wird nichts. */
export async function upgradeAnalysis(analysis: GameAnalysis, game: ParsedGame): Promise<GameAnalysis> {
  if (analysis.version === ANALYSIS_VERSION) return analysis
  const { bookPlies } = await findOpening(game.fens)
  return { ...summarize(analysis.gameId, game, analysis.evals, bookPlies, analysis.depth), createdAt: analysis.createdAt }
}

/** Leitet aus den Stellungsbewertungen Zugkategorien und Genauigkeit ab. */
export function summarize(gameId: string, game: ParsedGame, evals: PositionEval[], bookPlies: number, depth: number): GameAnalysis {
  const classes: MoveClass[] = []
  game.moves.forEach((move, i) => {
    const before = evals[i]
    const uci = move.uci
    const isBest = before.lines[0]?.pv[0] === uci
    const captureSquare = (n: number) => (n >= 0 && game.moves[n].san.includes('x') ? game.moves[n].uci.slice(2, 4) : '')
    classes.push(classifyMove({
      isBook: i < bookPlies,
      isBest: isBest || evals[i + 1].over === move.color,
      legalMoves: new Chess(game.fens[i]).moves().length,
      before,
      after: isBest && !evals[i + 1].over ? before : evals[i + 1],
      second: before.lines[1],
      mover: move.color,
      sacrifice: i >= bookPlies && isSacrifice(game.fens[i], uci),
      obviousCapture: captureSquare(i) !== '' &&
        (captureSquare(i) === captureSquare(i - 1) || captureGain(parseBoard(game.fens[i]), sq(uci.slice(0, 2)), sq(uci.slice(2, 4))) >= 3),
      previous: classes[i - 1],
    }))
  })
  const wins = evals.map((e) => winChance(e, 'w'))
  return {
    gameId, version: ANALYSIS_VERSION, depth, createdAt: Date.now(), evals, classes,
    accuracy: gameAccuracy(wins, game.moves[0]?.color as Color),
  }
}
