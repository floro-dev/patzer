import type { Chess, Move } from 'chess.js'
import { VALUE } from '../chess/board'
import type { Engine } from '../engine/engine'
import type { Animal } from '../trainer/Figure'
import { fensOf, predict, readMaia, type Maia } from './maia'

/**
 * So spielen die Trainer: Maia sagt, welche Züge Menschen in dieser Stellung spielen würden, samt ihren typischen Fehlern.
 * Stockfish gewichtet die guten davon stärker, bei hoher Elo mehr. Daraus wird gewürfelt.
 */
export interface Knobs {
  /** Wie eng er sich an die üblichen menschlichen Züge hält. Kleiner heißt: öfter mal etwas Ungewöhnliches. */
  human: number
  /** Gewicht von Stockfish je Prozentpunkt Gewinnchance */
  skill: number
}

/**
 * `human` richtet sich danach, womit sich die Züge echter Spieler dieser Stärke am besten vorhersagen lassen (5.000 Züge aus
 * Lichess-Partien vom November 2026, Wertungen ungefähr auf Chess.com umgerechnet). `skill` ist in Testpartien nachgestellt: 300 bis 500 Elo mehr bringen
 * 75 bis 90 % der Punkte, und gewonnene Partien enden meist mit Matt.
 */
const KNOBS: (Knobs & { elo: number })[] = [
  { elo: 100, human: 0.68, skill: 0.008 },
  { elo: 300, human: 0.8, skill: 0.016 },
  { elo: 500, human: 0.9, skill: 0.022 },
  { elo: 800, human: 0.95, skill: 0.032 },
  { elo: 1000, human: 0.95, skill: 0.046 },
  { elo: 1250, human: 0.92, skill: 0.07 },
  { elo: 1500, human: 0.9, skill: 0.11 },
  { elo: 1750, human: 0.88, skill: 0.18 },
  { elo: 2000, human: 0.82, skill: 0.3 },
]
export const MIN_ELO = KNOBS[0].elo
export const MAX_ELO = KNOBS.at(-1)!.elo

/** Werte zwischen zwei abgestimmten Stufen */
export function knobsFor(elo: number): Knobs {
  const e = Math.max(MIN_ELO, Math.min(MAX_ELO, elo))
  const i = Math.max(1, KNOBS.findIndex((k) => k.elo >= e))
  const [a, b] = [KNOBS[i - 1], KNOBS[i]]
  const mix = (x: number, y: number) => x + ((y - x) * (e - a.elo)) / (b.elo - a.elo)
  return { human: mix(a.human, b.human), skill: mix(a.skill, b.skill) }
}

export interface Candidate {
  uci: string
  /** Wie wahrscheinlich Menschen diesen Zug spielen */
  human: number
  /** Bewertung aus Sicht des Ziehenden */
  cp: number
  /** Vorliebe des Trainers */
  taste?: number
}
/** Gewinnchance plus ein Anteil für den reinen Vorsprung, damit er in gewonnener Stellung nicht ziellos umherzieht, wo alle Züge gleich gut aussehen. */
const value = (cp: number) => 100 / (1 + Math.exp(-0.0028 * cp)) + 0.012 * cp

export function choose(candidates: Candidate[], { human, skill }: Knobs, random = Math.random): string {
  const scores = candidates.map((c) => human * Math.log(c.human + 1e-9) + skill * value(c.cp) + (c.taste ?? 0))
  const top = Math.max(...scores)
  const weights = scores.map((s) => Math.exp(s - top))
  let left = random() * weights.reduce((a, b) => a + b, 0)
  for (const [i, w] of weights.entries()) if ((left -= w) <= 0) return candidates[i].uci
  return candidates[scores.indexOf(top)].uci
}

/** Vorlieben: 0,7 verdoppelt die Wahrscheinlichkeit. In Testpartien gibt Lola am häufigsten Schach, Nico rochiert am häufigsten, Shoki tauscht am meisten. */
function taste(animal: Animal, m: Move, ply: number): number {
  const early = ply < 24
  const castles = m.isKingsideCastle() || m.isQueensideCastle()
  switch (animal) {
    case 'lola': return (m.san.includes('+') ? 1.8 : 0) + (m.captured ? 0.3 : 0)
    case 'nico': return (castles ? 1.2 : 0) + (early && 'nb'.includes(m.piece) && m.from[1] === (m.color === 'w' ? '1' : '8') ? 0.4 : 0) - (early && m.piece === 'k' && !castles ? 1 : 0)
    case 'shoki': return m.captured && VALUE[m.captured] >= VALUE[m.piece] ? 0.9 : 0
  }
}

let net: Promise<Maia> | undefined
/** Lädt das Netz beim ersten Spiel (640 KB, danach offline im Cache). */
export function loadMaia(): Promise<Maia> {
  net ??= fetch(new URL('maia/maia-1100.bin', document.baseURI)).then(async (r) => {
    if (!r.ok) throw new Error('Das Spielmodell konnte nicht geladen werden.')
    return readMaia(await r.arrayBuffer())
  })
  net.catch(() => { net = undefined })
  return net
}

const DEPTH = 4
const uciOf = (m: Move) => m.from + m.to + (m.promotion ?? '')

export async function botMove(engine: Engine, maia: Maia, chess: Chess, elo: number, animal: Animal, options: { signal?: AbortSignal; random?: () => number } = {}): Promise<string> {
  const legal = chess.moves({ verbose: true })
  if (legal.length === 1) return uciOf(legal[0])
  const found = await engine.evaluate(chess.fen(), { depth: DEPTH, movetime: 1500, width: legal.length }, options.signal)
  const sign = chess.turn() === 'w' ? 1 : -1
  const scores = new Map(found.lines.map((l) => [l.pv[0], l.mate !== undefined ? Math.sign(l.mate * sign) * (3000 - 10 * Math.abs(l.mate)) : (l.cp ?? 0) * sign]))
  const human = predict(maia, fensOf(chess), legal)
  const ply = chess.history().length
  return choose(legal.map((m, i) => ({ uci: uciOf(m), human: human[i], cp: scores.get(uciOf(m)) ?? -3000, taste: taste(animal, m, ply) })), knobsFor(elo), options.random)
}
