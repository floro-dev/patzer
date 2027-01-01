import type { GameInsight } from '../data/insights'

export type Color = 'w' | 'b'
export type PieceType = 'p' | 'n' | 'b' | 'r' | 'q' | 'k'

export type MoveClass =
  | 'brilliant' | 'great' | 'best' | 'excellent' | 'good' | 'book'
  | 'inaccuracy' | 'mistake' | 'miss' | 'blunder'

export type TimeClass = 'bullet' | 'blitz' | 'rapid' | 'classical' | 'daily' | 'unknown'
export type GameResult = '1-0' | '0-1' | '1/2-1/2' | '*'

/** Bewertung aus Sicht von Weiß. `over` steht für beendete Stellungen (Matt, Patt, Remis). */
export interface Score {
  cp?: number
  mate?: number
  over?: 'w' | 'b' | 'draw'
}

export interface EngineLine extends Score {
  /** Züge in UCI-Notation, z. B. e2e4 */
  pv: string[]
}

export interface PositionEval extends Score {
  depth: number
  lines: EngineLine[]
}

export interface GameAnalysis {
  gameId: string
  version: number
  depth: number
  createdAt: number
  /** Eine Bewertung je Stellung, also Anzahl Halbzüge + 1 */
  evals: PositionEval[]
  classes: MoveClass[]
  accuracy: { w: number; b: number }
}

export interface Player {
  name: string
  rating?: number
}

export interface GameMeta {
  id: string
  /** `trainer`: in der App gegen Lola, Nico oder Shoki gespielt */
  source: 'chesscom' | 'pgn' | 'trainer'
  url?: string
  white: Player
  black: Player
  result: GameResult
  /** Klartext, z. B. „Matt“, „Aufgabe“ */
  ending?: string
  timeClass: TimeClass
  timeControl: string
  date: number
  myColor: Color | null
  eco: string
  family: string
  variation: string
  plies: number
  /** Die ersten Halbzüge als SAN für den Zugbaum; leer bei eigener Startstellung */
  opening: string
  /** Kurzfassung der Analyse; `insight` sind die eigenen Fehlermuster für die Statistik */
  summary?: { accuracy: { w: number; b: number }; at: number; insight?: GameInsight }
}

export interface Puzzle {
  id: string
  gameId: string
  ply: number
  fen: string
  /** Zug des Gegners davor (UCI) */
  lastMove?: string
  played: string
  best: EngineLine
  cls: MoveClass
  color: Color
  createdAt: number
  /** Lernkasten 0–5 */
  box: number
  due: number
  attempts: number
  solved: number
}

export const other = (c: Color): Color => (c === 'w' ? 'b' : 'w')
