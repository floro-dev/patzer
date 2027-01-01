import { Chess, type Move } from 'chess.js'
import { VALUE } from '../chess/board'
import type { PieceType } from '../chess/types'
import type { Engine } from '../engine/engine'
import type { Animal } from '../trainer/Figure'

/**
 * Stockfish lässt sich nur bis 1320 Elo drosseln. Der Trainer macht deshalb selbst Fehler wie Menschen seiner Stärke:
 * Meistens wählt er einen ordentlichen Zug, manchmal passt er nicht auf und greift richtig daneben.
 */
export interface Knobs {
  /** Streuung, wenn er nicht aufpasst (in Prozentpunkten Gewinnchance) */
  wild: number
  /** Wie oft er nicht aufpasst (0 bis 1) */
  lapse: number
}

/** Schon damit sieht Stockfish so genau wie ein starker Vereinsspieler, die Schwäche kommt allein aus der Streuung. */
const DEPTH = 4
/** Streuung, wenn er aufpasst */
const CALM = 2

/**
 * Geeicht an 14.000 Lichess-Partien vom November 2026: Bei jeder Stufe verliert der Trainer pro Zug so viel Gewinnchance
 * wie Menschen dieser Wertung. Lichess-Wertungen sind dafür auf Chess.com umgerechnet, das ist nur ungefähr möglich.
 */
export const KNOBS: (Knobs & { elo: number })[] = [
  { elo: 100, wild: 38.5, lapse: 0.45 },
  { elo: 300, wild: 38.3, lapse: 0.422 },
  { elo: 500, wild: 36, lapse: 0.393 },
  { elo: 800, wild: 25.3, lapse: 0.351 },
  { elo: 1100, wild: 18.8, lapse: 0.308 },
  { elo: 1400, wild: 13.9, lapse: 0.265 },
  { elo: 1700, wild: 12.2, lapse: 0.223 },
  { elo: 2000, wild: 10, lapse: 0.18 },
]
export const MIN_ELO = KNOBS[0].elo
export const MAX_ELO = KNOBS.at(-1)!.elo

/** Werte zwischen zwei geeichten Stufen */
export function knobsFor(elo: number): Knobs {
  const e = Math.max(MIN_ELO, Math.min(MAX_ELO, elo))
  const i = Math.max(1, KNOBS.findIndex((k) => k.elo >= e))
  const [a, b] = [KNOBS[i - 1], KNOBS[i]]
  const t = (e - a.elo) / (b.elo - a.elo)
  const mix = (x: number, y: number) => x + (y - x) * t
  return { wild: mix(a.wild, b.wild), lapse: mix(a.lapse, b.lapse) }
}

/** `cp` aus Sicht des Ziehenden */
export interface Candidate {
  uci: string
  cp: number
}
/** Gewinnchance plus ein Anteil für den reinen Vorsprung: Sonst irrt er in gewonnener Stellung ziellos umher, weil dort alle Züge gleich gut aussehen. */
const value = (cp: number) => 100 / (1 + Math.exp(-0.0028 * cp)) + 0.012 * cp

export function choose(candidates: Candidate[], { wild, lapse }: Knobs, random = Math.random): string {
  const spread = random() < lapse ? wild : CALM
  const top = Math.max(...candidates.map((c) => value(c.cp)))
  const weights = candidates.map((c) => Math.exp((value(c.cp) - top) / spread))
  let left = random() * weights.reduce((a, b) => a + b, 0)
  for (const [i, w] of weights.entries()) if ((left -= w) <= 0) return candidates[i].uci
  return candidates[0].uci
}

const uciOf = (m: Move) => m.from + m.to + (m.promotion ?? '')

/** Vorlieben in Hundertstel Bauern. In Testpartien gibt Lola am häufigsten Schach, Nico rochiert am häufigsten, Shoki tauscht am meisten. */
export function taste(animal: Animal, m: Move, ply: number): number {
  const worth = (t: PieceType) => VALUE[t]
  const early = ply < 24
  const home = m.color === 'w' ? '1' : '8'
  switch (animal) {
    case 'lola': return (m.san.includes('+') ? 130 : 0) + (m.captured ? 60 : 0) + (early && m.piece === 'q' ? 25 : 0)
    case 'nico': return (m.isKingsideCastle() || m.isQueensideCastle() ? 100 : 0) + (early && 'nb'.includes(m.piece) && m.from[1] === home ? 35 : 0) - (early && (m.piece === 'q' || (m.piece === 'k' && !m.san.startsWith('O'))) ? 35 : 0)
    case 'shoki': return (m.captured && worth(m.captured) >= worth(m.piece) ? 110 : 0) + (!early && m.piece === 'k' ? 10 : 0)
  }
}

export async function botMove(engine: Engine, chess: Chess, elo: number, animal: Animal, options: { signal?: AbortSignal; random?: () => number } = {}): Promise<string> {
  const fen = chess.fen()
  const legal = chess.moves({ verbose: true })
  if (legal.length === 1) return uciOf(legal[0])
  const knobs = knobsFor(elo)
  const found = await engine.evaluate(fen, { depth: DEPTH, movetime: 1500, width: legal.length }, options.signal)
  const sign = chess.turn() === 'w' ? 1 : -1
  const ply = chess.history().length
  const candidates = found.lines.flatMap((l) => {
    const m = legal.find((x) => uciOf(x) === l.pv[0])
    const cp = l.mate !== undefined ? Math.sign(l.mate * sign) * (3000 - 10 * Math.abs(l.mate)) : (l.cp ?? 0) * sign
    return m ? [{ uci: l.pv[0], cp: cp + taste(animal, m, ply) }] : []
  })
  return candidates.length ? choose(candidates, knobs, options.random) : uciOf(legal[Math.floor(Math.random() * legal.length)])
}
