import type { Color, PieceType } from './types'
import { other } from './types'

/** Schlankes Brettmodell für Motive: 64 Felder, a1 = 0, h8 = 63. */
export interface Piece {
  color: Color
  type: PieceType
}
export type Board = (Piece | null)[]

export const VALUE: Record<PieceType, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 }

const DIAGONAL = [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const
const STRAIGHT = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const
const ALL = [...DIAGONAL, ...STRAIGHT] as const
const KNIGHT = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]] as const

export const sq = (name: string) => name.charCodeAt(0) - 97 + (Number(name[1]) - 1) * 8
export const squareName = (i: number) => String.fromCharCode(97 + (i % 8)) + (Math.floor(i / 8) + 1)
export const fileOf = (i: number) => i % 8
export const rankOf = (i: number) => Math.floor(i / 8)

export function parseBoard(fen: string): Board {
  const board: Board = new Array(64).fill(null)
  fen.split(' ')[0].split('/').forEach((row, r) => {
    let file = 0
    for (const ch of row) {
      if (ch >= '1' && ch <= '8') file += Number(ch)
      else {
        const lower = ch.toLowerCase()
        board[(7 - r) * 8 + file++] = { color: ch === lower ? 'b' : 'w', type: lower as PieceType }
      }
    }
  })
  return board
}

const step = (from: number, df: number, dr: number) => {
  const f = (from % 8) + df
  const r = Math.floor(from / 8) + dr
  return f < 0 || f > 7 || r < 0 || r > 7 ? -1 : r * 8 + f
}

const raysOf = (type: PieceType) => (type === 'b' ? DIAGONAL : type === 'r' ? STRAIGHT : type === 'q' ? ALL : [])

/** Alle Felder, die die Figur auf `from` angreift oder deckt. */
export function attacksFrom(board: Board, from: number): number[] {
  const piece = board[from]
  if (!piece) return []
  const out: number[] = []
  const push = (i: number) => i >= 0 && out.push(i)
  if (piece.type === 'p') {
    const dr = piece.color === 'w' ? 1 : -1
    push(step(from, -1, dr))
    push(step(from, 1, dr))
  } else if (piece.type === 'n') KNIGHT.forEach(([f, r]) => push(step(from, f, r)))
  else if (piece.type === 'k') ALL.forEach(([f, r]) => push(step(from, f, r)))
  else
    for (const [f, r] of raysOf(piece.type)) {
      for (let s = step(from, f, r); s >= 0; s = step(s, f, r)) {
        out.push(s)
        if (board[s]) break
      }
    }
  return out
}

export function attackersOf(board: Board, target: number, by: Color): number[] {
  const out: number[] = []
  for (let i = 0; i < 64; i++) if (board[i]?.color === by && attacksFrom(board, i).includes(target)) out.push(i)
  return out
}

export const kingSquare = (board: Board, color: Color) => board.findIndex((p) => p?.type === 'k' && p.color === color)

export function inCheck(board: Board, color: Color): boolean {
  const k = kingSquare(board, color)
  return k >= 0 && attackersOf(board, k, other(color)).length > 0
}

export function applyMove(board: Board, from: number, to: number): Board {
  const next = board.slice()
  const piece = next[from]
  next[from] = null
  const promotes = piece?.type === 'p' && (rankOf(to) === 0 || rankOf(to) === 7)
  next[to] = promotes ? { color: piece.color, type: 'q' } : piece
  return next
}

/** Gewinn (in Bauern) für `by`, wenn auf `target` optimal abgetauscht wird. 0 = lohnt nicht. */
export function see(board: Board, target: number, by: Color): number {
  const victim = board[target]
  if (!victim || victim.color === by) return 0
  const attackers = attackersOf(board, target, by).sort((a, b) => VALUE[board[a]!.type] - VALUE[board[b]!.type])
  for (const from of attackers) {
    const next = applyMove(board, from, target)
    if (inCheck(next, by)) continue // gefesselt oder König zöge ins Schach
    const promotion = next[target]!.type !== board[from]!.type ? VALUE.q - VALUE.p : 0
    return Math.max(0, VALUE[victim.type] + promotion - see(next, target, other(by)))
  }
  return 0
}

/** Ertrag eines konkreten Schlagzugs, wenn danach auf demselben Feld weitergetauscht wird. */
export function captureGain(board: Board, from: number, to: number): number {
  const victim = board[to]
  const piece = board[from]
  if (!victim || !piece) return 0
  const next = applyMove(board, from, to)
  if (inCheck(next, piece.color)) return 0
  return VALUE[victim.type] - see(next, to, other(piece.color))
}

export interface Hanging {
  square: number
  type: PieceType
  gain: number
  defended: boolean
}

/** Figuren von `color`, die der Gegner mit Gewinn schlagen könnte. */
export function hangingPieces(board: Board, color: Color): Hanging[] {
  const out: Hanging[] = []
  board.forEach((p, square) => {
    if (!p || p.color !== color || p.type === 'k') return
    const gain = see(board, square, other(color))
    if (gain > 0) out.push({ square, type: p.type, gain, defended: attackersOf(board, square, color).length > 0 })
  })
  return out.sort((a, b) => b.gain - a.gain)
}

export interface Target {
  square: number
  type: PieceType
}

/** Ziele einer Gabel der Figur auf `from`; leer, wenn es keine wirksame Gabel ist. */
export function findForkTargets(board: Board, from: number): Target[] {
  const piece = board[from]
  if (!piece || see(board, from, other(piece.color)) > 0) return []
  const targets = attacksFrom(board, from)
    .filter((s) => {
      const t = board[s]
      if (!t || t.color === piece.color || t.type === 'p') return false
      return t.type === 'k' || captureGain(board, from, s) > 0
    })
    .map((s) => ({ square: s, type: board[s]!.type }))
  return targets.length >= 2 ? targets.sort((a, b) => VALUE[b.type] - VALUE[a.type]) : []
}

export interface Pin {
  pinner: number
  pinned: number
  behind: number
  absolute: boolean
}

function firstTwoOnRay(board: Board, from: number, df: number, dr: number): [number, number] {
  let first = -1
  for (let s = step(from, df, dr); s >= 0; s = step(s, df, dr)) {
    if (!board[s]) continue
    if (first < 0) first = s
    else return [first, s]
  }
  return [first, -1]
}

/** Fesselungen durch Läufer, Türme und Damen von `by`. Bauern zählen nicht als gefesselte Figur. */
export function findPins(board: Board, by: Color): Pin[] {
  const pins: Pin[] = []
  board.forEach((p, from) => {
    if (!p || p.color !== by) return
    for (const [f, r] of raysOf(p.type)) {
      const [a, b] = firstTwoOnRay(board, from, f, r)
      if (b < 0) continue
      const front = board[a]!
      const back = board[b]!
      if (front.color === by || back.color === by || front.type === 'k' || front.type === 'p') continue
      const absolute = back.type === 'k'
      const relative = VALUE[back.type] > VALUE[front.type] && VALUE[back.type] > VALUE[p.type]
      if (absolute || relative) pins.push({ pinner: from, pinned: a, behind: b, absolute })
    }
  })
  return pins
}

/** Spieße der Figur auf `from`: vorn steht die wertvollere Figur, dahinter fällt die zweite. */
export function findSkewers(board: Board, from: number): { front: number; back: number }[] {
  const p = board[from]
  if (!p || see(board, from, other(p.color)) > 0) return []
  const out: { front: number; back: number }[] = []
  for (const [f, r] of raysOf(p.type)) {
    const [a, b] = firstTwoOnRay(board, from, f, r)
    if (b < 0) continue
    const front = board[a]!
    const back = board[b]!
    if (front.color === p.color || back.color === p.color || back.type === 'p') continue
    if (VALUE[front.type] <= VALUE[back.type]) continue
    if (front.type !== 'k' && VALUE[front.type] <= VALUE[p.type]) continue
    // Nach dem Ausweichen der vorderen Figur muss die hintere wirklich fallen.
    const without = board.slice()
    without[a] = null
    if (captureGain(without, from, b) > 0) out.push({ front: a, back: b })
  }
  return out
}

/** Angegriffene Figur ohne sicheres Fluchtfeld (nur Leichtfigur, Turm, Dame). */
export function isTrapped(board: Board, square: number): boolean {
  const piece = board[square]
  if (!piece || piece.type === 'p' || piece.type === 'k') return false
  const enemy = other(piece.color)
  if (see(board, square, enemy) <= 0) return false
  return attacksFrom(board, square).every((to) => {
    const target = board[to]
    if (target?.color === piece.color) return true
    const next = applyMove(board, square, to)
    if (inCheck(next, piece.color)) return true
    return see(next, to, enemy) > (target ? VALUE[target.type] : 0)
  })
}

export function material(board: Board, color: Color): number {
  return board.reduce((sum, p) => sum + (p && p.color === color && p.type !== 'k' ? VALUE[p.type] : 0), 0)
}

/** Wenig Material auf dem Brett: Der König darf mitspielen. */
export function isEndgame(board: Board): boolean {
  const heavy = (c: Color) => board.reduce((s, p) => s + (p && p.color === c && p.type !== 'k' && p.type !== 'p' ? VALUE[p.type] : 0), 0)
  return heavy('w') <= 13 && heavy('b') <= 13
}
