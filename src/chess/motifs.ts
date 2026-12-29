import { Chess, type Move } from 'chess.js'
import {
  attackersOf, attacksFrom, captureGain, findForkTargets, findPins, findSkewers, hangingPieces, inCheck,
  isTrapped, kingSquare, material, parseBoard, rankOf, see, sq, VALUE,
  type Board, type Hanging, type Pin, type Target,
} from './board'
import type { Color, PieceType } from './types'
import { other } from './types'

export type MatePattern = 'backRank' | 'smothered' | 'plain'

export interface MaterialSwing {
  /** Saldo in Bauerneinheiten aus Sicht der ziehenden Seite */
  net: number
  won: PieceType[]
  lost: PieceType[]
}

/** Alles, was sich an einem Zug (plus Engine-Fortsetzung) regelbasiert erkennen lässt. */
export interface MoveFacts {
  san: string
  uci: string
  from: number
  to: number
  color: Color
  piece: PieceType
  captured?: PieceType
  promotion?: PieceType
  castles?: 'short' | 'long'
  check: boolean
  doubleCheck: boolean
  mate?: MatePattern
  /** Matt am Ende der Variante, Zahl der eigenen Züge inklusive diesem */
  mateIn?: number
  finalPattern?: MatePattern
  mateThreat?: { san: string; pattern: MatePattern }
  fork?: { attacker: Target; targets: Target[] }
  pin?: Pin & { pinnedType: PieceType; behindType: PieceType }
  skewer?: { front: Target; back: Target }
  discovered?: { slider: number; sliderType: PieceType; target: number; targetType: PieceType }
  trapped?: Target
  material: MaterialSwing
  /** Eigene Figuren, die nach dem Zug mit Gewinn geschlagen werden können */
  hanging: Hanging[]
  hangingBefore: Hanging[]
  /** Figur des Gegners, die der Zug selbst neu angreift */
  attacks?: Hanging
  /** Weitere Figur des Gegners, die gleichzeitig hängt, aber nicht durch diesen Zug angegriffen wird */
  alsoHanging?: Hanging
  rescued?: Hanging
  capturedForFree: boolean
  /** Die erwartete Antwort schlägt auf demselben Feld zurück */
  traded: boolean
  boardBefore: Board
  boardAfter: Board
  fenAfter: string
}

const uciOf = (m: Move) => m.from + m.to + (m.promotion ?? '')

export function tryMove(chess: Chess, uci: string): Move | null {
  try {
    return chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] })
  } catch {
    return null
  }
}

/** Felder beider Könige bei Schachmatt, sonst null. */
export function mateKings(fen: string): { winner: number; loser: number } | null {
  const board = parseBoard(fen)
  const loser = fen.split(' ')[1] as Color
  if (!inCheck(board, loser) || !new Chess(fen).isCheckmate()) return null
  return { winner: kingSquare(board, other(loser)), loser: kingSquare(board, loser) }
}

/** Erkennt das Muster einer Mattstellung (Seite am Zug ist matt). */
export function matePattern(fen: string): MatePattern {
  const board = parseBoard(fen)
  const loser = fen.split(' ')[1] as Color
  const king = kingSquare(board, loser)
  const checkers = attackersOf(board, king, other(loser))
  if (checkers.length !== 1) return 'plain'
  const checker = checkers[0]
  const type = board[checker]!.type
  const around = attacksFrom(board, king)
  if (type === 'n' && around.every((s) => board[s]?.color === loser)) return 'smothered'
  const home = loser === 'w' ? 0 : 7
  if ((type === 'r' || type === 'q') && rankOf(king) === home && rankOf(checker) === home) {
    const front = around.filter((s) => rankOf(s) !== home)
    if (front.filter((s) => board[s]?.color === loser).length >= Math.min(2, front.length)) return 'backRank'
  }
  return 'plain'
}

function findMateThreat(fen: string, mover: Color): MoveFacts['mateThreat'] {
  const board = parseBoard(fen)
  if (inCheck(board, other(mover))) return undefined
  const parts = fen.split(' ')
  parts[1] = mover
  parts[3] = '-'
  try {
    const chess = new Chess(parts.join(' '))
    const san = chess.moves().find((m) => m.endsWith('#'))
    if (!san) return undefined
    chess.move(san)
    return { san, pattern: matePattern(chess.fen()) }
  } catch {
    return undefined
  }
}

/**
 * Materialsaldo entlang einer Variante, etwa `horizon` Halbzüge weit. Gezählt wird nur an „ruhigen“ Stellen,
 * also wenn als Nächstes nicht geschlagen wird. Läuft am Horizont noch ein Abtausch, wird er zu Ende gerechnet.
 */
function materialAlong(fen: string, moves: string[], horizon = 7): MaterialSwing {
  const chess = new Chess(fen)
  const mover = chess.turn()
  const start = material(parseBoard(fen), mover) - material(parseBoard(fen), other(mover))
  const won: PieceType[] = []
  const lost: PieceType[] = []
  const played: Move[] = []
  for (const uci of moves) {
    const m = tryMove(chess, uci)
    if (!m) break
    played.push(m)
  }
  let end = 0
  for (let i = 1; i <= played.length; i++) {
    const next = played[i]
    const last = played[i - 1]
    if (next ? !next.captured : !last.captured || see(parseBoard(last.after), sq(last.to), other(last.color)) === 0) end = i
    if (end >= horizon) break
  }
  if (!end) return { net: 0, won, lost }
  for (const m of played.slice(0, end)) if (m.captured) (m.color === mover ? won : lost).push(m.captured)
  const final = parseBoard(played[end - 1].after)
  const net = material(final, mover) - material(final, other(mover)) - start
  // Gleiches gegen Gleiches kürzen, erst dieselbe Figurenart, dann Springer gegen Läufer.
  const minor = (t: PieceType) => t === 'n' || t === 'b'
  for (const same of [(a: PieceType, b: PieceType) => a === b, (a: PieceType, b: PieceType) => minor(a) && minor(b)])
    for (let i = won.length - 1; i >= 0; i--) {
      const j = lost.findIndex((l) => same(l, won[i]))
      if (j >= 0) {
        lost.splice(j, 1)
        won.splice(i, 1)
      }
    }
  const byValue = (a: PieceType, b: PieceType) => VALUE[b] - VALUE[a]
  return { net, won: won.sort(byValue), lost: lost.sort(byValue) }
}

function findDiscovered(before: Board, after: Board, from: number, to: number, mover: Color): MoveFacts['discovered'] {
  for (let s = 0; s < 64; s++) {
    const p = after[s]
    if (!p || p.color !== mover || s === to || !['b', 'r', 'q'].includes(p.type)) continue
    const old = new Set(attacksFrom(before, s))
    if (!old.has(from)) continue
    for (const t of attacksFrom(after, s)) {
      const target = after[t]
      if (old.has(t) || !target || target.color === mover || target.type === 'p') continue
      if (target.type === 'k' || captureGain(after, s, t) > 0)
        return { slider: s, sliderType: p.type, target: t, targetType: target.type }
    }
  }
  return undefined
}

/** Untersucht `uci` in der Stellung `fen`; `continuation` ist die erwartete Fortsetzung der Engine. */
export function analyzeMove(fen: string, uci: string, continuation: string[]): MoveFacts | null {
  const chess = new Chess(fen)
  const move = tryMove(chess, uci)
  if (!move) return null
  const mover = move.color
  const enemy = other(mover)
  const before = parseBoard(fen)
  const after = parseBoard(move.after)
  const from = sq(move.from)
  const to = sq(move.to)
  const line = [uciOf(move), ...continuation]

  const checkers = attackersOf(after, kingSquare(after, enemy), mover)
  const mate = chess.isCheckmate() ? matePattern(move.after) : undefined

  let mateIn: number | undefined = mate ? 1 : undefined
  let finalPattern = mate
  if (!mate) {
    const sim = new Chess(move.after)
    for (let i = 0; i < continuation.length; i++) {
      if (!tryMove(sim, continuation[i])) break
      if (sim.isCheckmate()) {
        if (i % 2 === 1) {
          mateIn = (i + 1) / 2 + 1
          finalPattern = matePattern(sim.fen())
        }
        break
      }
    }
  }

  const target = (s: number): Target => ({ square: s, type: after[s]!.type })
  const forkTargets = findForkTargets(after, to)
  const pinKey = (p: Pin) => `${p.pinned}-${p.behind}`
  const oldPins = new Set(findPins(before, mover).map(pinKey))
  const pin = findPins(after, mover).find((p) => !oldPins.has(pinKey(p)) && see(after, p.pinner, enemy) === 0)
  const skewer = findSkewers(after, to)[0]
  const hanging = hangingPieces(after, mover)
  const hangingBefore = hangingPieces(before, mover)
  const theirsBefore = new Map(hangingPieces(before, enemy).map((h) => [h.square, h.gain]))
  const theirsAfter = hangingPieces(after, enemy)
  const theirs = theirsAfter.filter((h) => h.gain > (theirsBefore.get(h.square) ?? 0) && attackersOf(after, h.square, mover).includes(to))
  const attacks = theirs.find((h) => h.type !== 'p') ?? theirs[0]
  const trapped = theirs.find((h) => isTrapped(after, h.square))
  const rescued = hangingBefore.find((h) =>
    h.type !== 'p' && !hanging.some((n) => n.square === (h.square === from ? to : h.square)))

  return {
    san: move.san, uci: uciOf(move), from, to, color: mover, piece: move.piece,
    captured: move.captured, promotion: move.promotion,
    castles: move.isKingsideCastle() ? 'short' : move.isQueensideCastle() ? 'long' : undefined,
    check: checkers.length > 0, doubleCheck: checkers.length > 1,
    mate, mateIn, finalPattern,
    mateThreat: mate ? undefined : findMateThreat(move.after, mover),
    fork: forkTargets.length ? { attacker: target(to), targets: forkTargets } : undefined,
    pin: pin && { ...pin, pinnedType: after[pin.pinned]!.type, behindType: after[pin.behind]!.type },
    skewer: skewer && { front: target(skewer.front), back: target(skewer.back) },
    discovered: findDiscovered(before, after, from, to, mover),
    trapped: trapped && { square: trapped.square, type: trapped.type },
    material: materialAlong(fen, line),
    hanging, hangingBefore,
    attacks,
    alsoHanging: attacks && theirsAfter.find((h) => h.type !== 'p' && !attackersOf(after, h.square, mover).includes(to)),
    rescued,
    capturedForFree: !!move.captured && captureGain(before, from, to) >= Math.max(1, VALUE[move.captured] - 0.5),
    traded: !!move.captured && continuation[0]?.slice(2, 4) === move.to,
    boardBefore: before, boardAfter: after, fenAfter: move.after,
  }
}
