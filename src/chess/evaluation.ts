import { applyMove, hangingPieces, parseBoard, see, sq, VALUE } from './board'
import type { Color, MoveClass, Score } from './types'
import { other } from './types'

/** Gewinnchance in Prozent (0–100) aus Sicht von `side`, Formel wie bei Lichess. */
export function winChance(score: Score, side: Color): number {
  let white: number
  if (score.over) white = score.over === 'draw' ? 50 : score.over === 'w' ? 100 : 0
  else if (score.mate !== undefined) white = score.mate > 0 ? 100 : 0
  else white = 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * (score.cp ?? 0))) - 1)
  return side === 'w' ? white : 100 - white
}

/** Züge bis zum Matt für `side`, sonst undefined. */
export const mateFor = (score: Score | undefined, side: Color): number | undefined => {
  if (score?.mate === undefined) return undefined
  const n = side === 'w' ? score.mate : -score.mate
  return n > 0 ? n : undefined
}

export function formatScore(score: Score): string {
  if (score.over) return score.over === 'draw' ? '½–½' : score.over === 'w' ? '1–0' : '0–1'
  const sign = (n: number) => (n > 0 ? '+' : n < 0 ? '−' : '')
  if (score.mate !== undefined) return `${sign(score.mate)}M${Math.abs(score.mate)}`
  const pawns = (Math.sign(score.cp ?? 0) * Math.round(Math.abs(score.cp ?? 0) / 10)) / 10
  return `${sign(pawns)}${Math.abs(pawns).toFixed(1).replace('.', ',')}`
}

export interface ClassifyInput {
  isBook: boolean
  isBest: boolean
  legalMoves: number
  before: Score
  after: Score
  second?: Score
  mover: Color
  sacrifice: boolean
  /** Naheliegendes Schlagen: Rückschlag oder eine Figur, die einfach hängt */
  obviousCapture: boolean
  previous?: MoveClass
}

/** Verlorene Gewinnchance in Prozentpunkten. */
export const winLoss = (before: Score, after: Score, mover: Color) =>
  Math.max(0, winChance(before, mover) - winChance(after, mover))

/**
 * Züge, nach denen der Gegner ein erzwungenes Matt hat. Die Gewinnchance taugt hier nicht als Maßstab:
 * In verlorener Stellung kostet auch das Einstellen eines Matts kaum noch Prozentpunkte.
 */
function classifyMated(before: Score, matedIn: number, mover: Color): MoveClass {
  const already = mateFor(before, other(mover))
  if (already !== undefined) return matedIn >= already ? 'best' : matedIn === 1 ? 'mistake' : 'inaccuracy'
  if (matedIn === 1 || winChance(before, mover) >= 10) return 'blunder'
  return matedIn <= 3 ? 'mistake' : 'inaccuracy'
}

export function classifyMove(i: ClassifyInput): MoveClass {
  if (i.isBook) return 'book'
  // Erzwungene Züge und das Matt selbst sind schlicht der beste Zug.
  if (i.legalMoves <= 1 || i.after.over === i.mover) return 'best'
  const matedIn = mateFor(i.after, other(i.mover))
  if (matedIn !== undefined) return i.isBest ? 'best' : classifyMated(i.before, matedIn, i.mover)

  const winAfter = winChance(i.after, i.mover)
  const loss = i.isBest ? 0 : winLoss(i.before, i.after, i.mover)
  const winSecond = i.second ? winChance(i.second, i.mover) : undefined

  if (i.sacrifice && loss < 2 && winAfter >= 50 && (winSecond === undefined || winSecond < 90)) return 'brilliant'
  if (i.isBest) {
    // Großartig: der einzige Zug, ohne den die Partie kippt.
    const only = winSecond !== undefined && winSecond < 60 && winChance(i.before, i.mover) - winSecond >= 15
    return only && !i.obviousCapture && winAfter >= 40 ? 'great' : 'best'
  }
  const droppedMate = (mateFor(i.before, i.mover) ?? 99) <= 5 && mateFor(i.after, i.mover) === undefined
  const opponentErred = i.previous === 'mistake' || i.previous === 'blunder' || i.previous === 'miss'
  if (winAfter >= 40 && ((droppedMate && loss >= 5) || (opponentErred && loss >= 10))) return 'miss'

  // Bei klarem Vor- oder Rückstand sättigt die Gewinnchance. Wer dort noch viel hergibt, wird nicht gelobt.
  const sign = i.mover === 'w' ? 1 : -1
  const dropped = i.before.cp !== undefined && i.after.cp !== undefined ? (i.before.cp - i.after.cp) * sign : 0
  if (dropped >= 200 && loss < 5) return winAfter >= 50 ? 'good' : 'inaccuracy'

  if (loss < 2) return 'excellent'
  if (loss < 5) return 'good'
  if (loss < 10) return 'inaccuracy'
  if (loss < 20) return 'mistake'
  return 'blunder'
}

/** Bietet der Zug echtes Material an (mindestens zwei Bauern Verlust, wenn der Gegner zugreift)? */
export function isSacrifice(fen: string, uci: string): boolean {
  const before = parseBoard(fen)
  const from = sq(uci.slice(0, 2))
  const to = sq(uci.slice(2, 4))
  const piece = before[from]
  if (!piece || piece.type === 'k') return false
  const won = before[to] ? VALUE[before[to].type] : 0
  const after = applyMove(before, from, to)
  if (piece.type !== 'p' && see(after, to, other(piece.color)) - won >= 2) return true
  // Eine andere Figur bleibt bewusst stehen, obwohl sie geschlagen werden kann.
  const left = hangingPieces(after, piece.color).find((h) => h.square !== to && h.type !== 'p')
  return left !== undefined && left.gain - won >= 2 && see(before, left.square, other(piece.color)) < left.gain
}

const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length
const stdDev = (xs: number[]) => {
  const m = mean(xs)
  return Math.sqrt(mean(xs.map((x) => (x - m) ** 2)))
}

/** Genauigkeit eines einzelnen Zugs (0–100). */
export const moveAccuracy = (loss: number) =>
  Math.min(100, Math.max(0, 103.1668 * Math.exp(-0.04354 * loss) - 3.1669 + 1))

/**
 * Partie-Genauigkeit nach dem Lichess-Verfahren: Mittel aus gewichtetem Durchschnitt
 * (turbulente Phasen zählen mehr) und harmonischem Mittel. Eingabe: Gewinnchance Weiß je Stellung.
 */
export function gameAccuracy(whiteWins: number[], firstMover: Color = 'w'): { w: number; b: number } {
  const plies = whiteWins.length - 1
  if (plies < 1) return { w: 100, b: 100 }
  const size = Math.min(8, Math.max(2, Math.floor(plies / 10)))
  const windows: number[][] = []
  for (let i = 0; i < Math.min(size, whiteWins.length) - 2; i++) windows.push(whiteWins.slice(0, size))
  for (let i = 0; i + size <= whiteWins.length; i++) windows.push(whiteWins.slice(i, i + size))
  const weights = windows.map((w) => Math.min(12, Math.max(0.5, stdDev(w))))

  const bySide = { w: [] as [number, number][], b: [] as [number, number][] }
  for (let i = 0; i < plies; i++) {
    const side = i % 2 === 0 ? firstMover : other(firstMover)
    const delta = side === 'w' ? whiteWins[i] - whiteWins[i + 1] : whiteWins[i + 1] - whiteWins[i]
    bySide[side].push([moveAccuracy(Math.max(0, delta)), weights[Math.min(i, weights.length - 1)]])
  }
  const total = (moves: [number, number][]) => {
    if (!moves.length) return 100
    const weighted = moves.reduce((s, [a, w]) => s + a * w, 0) / moves.reduce((s, [, w]) => s + w, 0)
    const harmonic = moves.length / moves.reduce((s, [a]) => s + 1 / Math.max(a, 1), 0)
    return Math.round(((weighted + harmonic) / 2) * 10) / 10
  }
  return { w: total(bySide.w), b: total(bySide.b) }
}
