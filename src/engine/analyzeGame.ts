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
  standard: { depth: 16, movetime: 1000, label: 'Standard', hint: 'Tiefe 16, guter Mittelweg' },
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
  /** Eine Stellung ist fertig. Bei mehreren Stockfishs kommen die Stellungen nicht streng der Reihe nach. */
  onEval?: (index: number, value: PositionEval) => void
}

/**
 * Verteilt Aufgaben auf alle Stockfishs. Wer nicht startet, wird nicht abgewartet,
 * und stürzt einer ab, übernimmt ein anderer seine Stellung.
 */
function share(engines: Engine[], jobs: number[], signal: AbortSignal | undefined, work: (engine: Engine, job: number) => Promise<void>): Promise<void> {
  return new Promise((resolve, reject) => {
    const open = [...jobs]
    const idle: Engine[] = []
    let left = jobs.length
    let alive = engines.length
    if (!left) return resolve()
    const lose = (e: unknown) => { if (--alive === 0 || signal?.aborted) reject(e) }
    const give = (engine: Engine) => {
      const job = open.shift()
      if (job === undefined) return void idle.push(engine)
      work(engine, job).then(() => (--left === 0 ? resolve() : give(engine)), (e) => {
        open.unshift(job)
        lose(e)
        const next = signal?.aborted ? undefined : idle.pop()
        if (next) give(next)
      })
    }
    signal?.addEventListener('abort', () => reject(signal.reason), { once: true })
    for (const engine of engines) engine.start().then(() => give(engine), lose)
  })
}

export async function analyzeGame(engines: Engine[], gameId: string, game: ParsedGame, options: AnalyzeOptions): Promise<GameAnalysis> {
  const { signal, movetime } = options
  signal?.throwIfAborted()
  const { bookPlies } = await findOpening(game.fens)
  const last = game.fens.length - 1
  const evals: PositionEval[] = new Array(last + 1)
  for (const e of engines) e.newGame()

  /** Bewertung ohne den besten Zug: Wie viel schlechter ist der zweitbeste? */
  const withSecond = async (engine: Engine, i: number, found: PositionEval): Promise<PositionEval> => {
    const rest = legalMoves(game.fens[i]).filter((m) => m !== found.lines[0].pv[0])
    if (!rest.length) return found
    const second = await engine.evaluate(game.fens[i], { depth: Math.max(6, options.depth - 2), movetime, moves: rest }, signal)
    return { ...found, lines: [found.lines[0], second.lines[0]] }
  }
  await share(engines, game.fens.map((_, i) => i), signal, async (engine, i) => {
    const over = i === last ? terminalEval(new Chess(game.fens[i])) : null
    // Mitten im Buch reicht eine flache Suche: Diese Werte dienen nur dem Graphen.
    const depth = i < bookPlies ? Math.min(10, options.depth) : options.depth
    const found = over ?? (await engine.evaluate(game.fens[i], { depth, movetime }, signal))
    evals[i] = i >= bookPlies && i < last && secondMatters(game, i, found) ? await withSecond(engine, i, found) : found
    options.onEval?.(i, evals[i])
  })

  // Nach schwachen Zügen lohnt der Blick auf die zweite Antwort, falls ein Tausch die Bauern verdoppelt.
  const classes = classifyAll(game, evals, bookPlies)
  const answers = classes.flatMap((c, i) => (WEAK.has(c) && !evals[i + 1].over && evals[i + 1].lines.length === 1 && canDoublePawns(game.fens[i + 1]) ? [i + 1] : []))
  await share(engines, answers, signal, async (engine, i) => { evals[i] = await withSecond(engine, i, evals[i]) })
  return summarize(gameId, game, evals, bookPlies, options.depth)
}

const WEAK = new Set<MoveClass>(['inaccuracy', 'mistake', 'miss', 'blunder'])
const uciOf = (m: { from: string; to: string; promotion?: string }) => m.from + m.to + (m.promotion ?? '')
const legalMoves = (fen: string) => new Chess(fen).moves({ verbose: true }).map(uciOf)

/** Der zweitbeste Zug entscheidet nur über „großartig“ und „brillant“, alle anderen Züge brauchen ihn nicht. */
function secondMatters(game: ParsedGame, i: number, before: PositionEval): boolean {
  const { uci, color } = game.moves[i]
  if (isSacrifice(game.fens[i], uci)) return true
  return before.lines[0]?.pv[0] === uci && winChance(before, color) >= 40 && !isObviousCapture(game, i)
}

/** Kann eine Leichtfigur eine Leichtfigur schlagen, die von einem Bauern gedeckt ist? */
function canDoublePawns(fen: string): boolean {
  const chess = new Chess(fen)
  const owner = chess.turn() === 'w' ? 'b' : 'w'
  return chess.moves({ verbose: true }).some((m) => m.captured && 'nb'.includes(m.captured) && 'nb'.includes(m.piece) && chess.attackers(m.to, owner).some((s) => chess.get(s)?.type === 'p'))
}

/** Rückschlag oder eine Figur, die einfach hängt */
function isObviousCapture(game: ParsedGame, i: number): boolean {
  const square = (n: number) => (n >= 0 && game.moves[n].san.includes('x') ? game.moves[n].uci.slice(2, 4) : '')
  const { uci } = game.moves[i]
  return square(i) !== '' && (square(i) === square(i - 1) || captureGain(parseBoard(game.fens[i]), sq(uci.slice(0, 2)), sq(uci.slice(2, 4))) >= 3)
}

/** Stuft eine ältere Analyse mit den aktuellen Regeln neu ein. Die Bewertungen von Stockfish bleiben, gerechnet wird nichts. */
export async function upgradeAnalysis(analysis: GameAnalysis, game: ParsedGame): Promise<GameAnalysis> {
  if (analysis.version === ANALYSIS_VERSION) return analysis
  const { bookPlies } = await findOpening(game.fens)
  return { ...summarize(analysis.gameId, game, analysis.evals, bookPlies, analysis.depth), createdAt: analysis.createdAt }
}

/** Kategorie des Zugs `i`. Braucht nur die Bewertungen davor und danach. */
export function classifyAt(game: ParsedGame, evals: PositionEval[], i: number, bookPlies: number, previous?: MoveClass): MoveClass {
  const { uci, color } = game.moves[i]
  const before = evals[i]
  const isBest = before.lines[0]?.pv[0] === uci
  return classifyMove({
    isBook: i < bookPlies,
    isBest: isBest || evals[i + 1].over === color,
    legalMoves: new Chess(game.fens[i]).moves().length,
    before,
    after: isBest && !evals[i + 1].over ? before : evals[i + 1],
    second: before.lines[1],
    mover: color,
    sacrifice: i >= bookPlies && isSacrifice(game.fens[i], uci),
    obviousCapture: isObviousCapture(game, i),
    previous,
  })
}

function classifyAll(game: ParsedGame, evals: PositionEval[], bookPlies: number): MoveClass[] {
  const classes: MoveClass[] = []
  game.moves.forEach((_, i) => classes.push(classifyAt(game, evals, i, bookPlies, classes[i - 1])))
  return classes
}

/** Leitet aus den Stellungsbewertungen Zugkategorien und Genauigkeit ab. */
export function summarize(gameId: string, game: ParsedGame, evals: PositionEval[], bookPlies: number, depth: number): GameAnalysis {
  return {
    gameId, version: ANALYSIS_VERSION, depth, createdAt: Date.now(), evals, classes: classifyAll(game, evals, bookPlies),
    accuracy: gameAccuracy(evals.map((e) => winChance(e, 'w')), game.moves[0]?.color as Color),
  }
}
