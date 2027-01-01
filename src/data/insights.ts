import type { OpeningInfo } from '../chess/openings'
import type { ParsedGame } from '../chess/pgn'
import type { GameAnalysis, GameMeta } from '../chess/types'
import { explainMove } from '../coach/coach'
import type { Theme } from '../training/tactics'

/** Erhöhen, wenn sich die Muster ändern. Ältere Auswertungen rechnet die Statistik dann neu aus. */
export const INSIGHT_VERSION = 1

export type Pattern = 'mated' | 'missedMate' | 'hang' | 'fork' | 'pin' | 'skewer' | 'discovered' | 'trapped' | 'material' | 'missed' | 'opening'

/** Wichtigstes zuerst: Trifft mehreres zu, zählt der erste Treffer. Die Schlagworte vergibt der Coach. */
const SIGNS: [Pattern, string[]][] = [
  ['mated', ['Matt', 'Grundreihenmatt', 'ersticktes Matt']],
  ['missedMate', ['Verpasstes Matt']],
  ['hang', ['Figur eingestellt', 'Deckung aufgegeben', 'Drohung übersehen', 'Zwei Drohungen']],
  ['fork', ['Gabel']],
  ['pin', ['Fesselung']],
  ['skewer', ['Spieß']],
  ['discovered', ['Abzugsangriff', 'Abzugsschach', 'Doppelschach']],
  ['trapped', ['Gefangene Figur']],
  ['material', ['Materialverlust', 'Ungünstiger Abtausch', 'Zurückschlagen versäumt']],
  ['missed', ['Verpasste Taktik']],
  ['opening', ['Frühe Dame', 'Tempoverlust', 'Randbauer', 'Rochaderecht']],
]
export const patternOf = (tags: string[]): Pattern | null => SIGNS.find(([, names]) => names.some((n) => tags.includes(n)))?.[0] ?? null

/** Überschrift und passende Übung; ohne Thema geht es zu den Eröffnungen. */
export const PATTERN: Record<Pattern, { title: string; theme: Theme | 'all' | null }> = {
  mated: { title: 'Matt zugelassen', theme: 'mateIn1' },
  missedMate: { title: 'Eigenes Matt übersehen', theme: 'mateIn1' },
  hang: { title: 'Figur ungedeckt gelassen', theme: 'hanging' },
  fork: { title: 'Gabel übersehen', theme: 'fork' },
  pin: { title: 'Fesselung übersehen', theme: 'pin' },
  skewer: { title: 'Spieß übersehen', theme: 'skewer' },
  discovered: { title: 'Abzug übersehen', theme: 'discovered' },
  trapped: { title: 'Figur fangen lassen', theme: 'trapped' },
  material: { title: 'Material verloren', theme: 'hanging' },
  missed: { title: 'Gewinnzug verpasst', theme: 'all' },
  opening: { title: 'Gegen die Eröffnungsregeln gespielt', theme: null },
}

export interface Lapse {
  ply: number
  san: string
  pattern: Pattern
}
/** Züge und Fehler in dieser Gruppe */
type Share = [moves: number, lapses: number]
export interface GameInsight {
  v: number
  /** Eigene Züge außerhalb des Eröffnungsbuchs */
  moves: number
  lapses: Lapse[]
  /** Nur bei Partien mit Uhr: unter 5 Sekunden gezogen, länger überlegt, und mit weniger als 10 % Restzeit */
  pace?: { fast: Share; calm: Share; low: Share }
}

const BAD = new Set(['mistake', 'miss', 'blunder'])
const FAST = 5

export function inspect(meta: GameMeta, game: ParsedGame, analysis: GameAnalysis, opening: OpeningInfo): GameInsight {
  const me = meta.myColor
  const [base, increment = 0] = /^\d+(\+\d+)?$/.test(meta.timeControl) ? meta.timeControl.split('+').map(Number) : [0]
  const lapses: Lapse[] = []
  const pace = { fast: [0, 0] as Share, calm: [0, 0] as Share, low: [0, 0] as Share }
  let moves = 0
  let timed = false
  for (const [ply, move] of game.moves.entries()) {
    if (move.color !== me || ply < opening.bookPlies) continue
    moves++
    const bad = BAD.has(analysis.classes[ply]) ? 1 : 0
    const before = game.moves[ply - 2]?.clock ?? (base || undefined)
    if (base && move.clock !== undefined && before !== undefined) {
      timed = true
      const spent = before - move.clock + increment
      const group = spent < FAST ? pace.fast : pace.calm
      group[0]++
      group[1] += bad
      if (before < base / 10) {
        pace.low[0]++
        pace.low[1] += bad
      }
    }
    if (!bad) continue
    const pattern = patternOf(explainMove({ ply, game, analysis, opening, me }).tags)
    if (pattern) lapses.push({ ply, san: move.san, pattern })
  }
  return { v: INSIGHT_VERSION, moves, lapses, ...(timed && { pace }) }
}

/** So viele Partien zählen in die Auswertung, damit alte Gewohnheiten nicht ewig nachhängen. */
export const WINDOW = 20
const MIN_TIMED = 40

export interface PatternStat {
  pattern: Pattern
  /** In so vielen Partien kam es vor */
  games: number
  count: number
  examples: { game: GameMeta; ply: number; san: string }[]
}
export interface Overview {
  games: number
  patterns: PatternStat[]
  /** Fehler je Zug, schnell gezogen und in Ruhe; null bei zu wenigen Daten */
  pace: { fast: number; calm: number } | null
  /** Fehler je Zug in Zeitnot */
  low: number | null
}

/** `games` mit dem Neuesten zuerst oder zuletzt, sortiert wird hier. */
export function overview(games: GameMeta[]): Overview {
  const recent = games.filter((g) => g.myColor && g.summary?.insight?.v === INSIGHT_VERSION).sort((a, b) => b.date - a.date).slice(0, WINDOW)
  const stats = new Map<Pattern, PatternStat>()
  const sum = { fast: [0, 0], calm: [0, 0], low: [0, 0] }
  for (const game of recent) {
    const { lapses, pace } = game.summary!.insight!
    const here = new Set<Pattern>()
    for (const { pattern, ply, san } of lapses) {
      const s = stats.get(pattern) ?? { pattern, games: 0, count: 0, examples: [] }
      stats.set(pattern, s)
      s.count++
      if (!here.has(pattern)) s.games++
      here.add(pattern)
      if (s.examples.length < 5) s.examples.push({ game, ply, san })
    }
    if (pace) for (const k of ['fast', 'calm', 'low'] as const) { sum[k][0] += pace[k][0]; sum[k][1] += pace[k][1] }
  }
  const rate = ([moves, bad]: number[]) => bad / moves
  return {
    games: recent.length,
    patterns: [...stats.values()].sort((a, b) => b.games - a.games || b.count - a.count),
    pace: sum.fast[0] >= MIN_TIMED && sum.calm[0] >= MIN_TIMED ? { fast: rate(sum.fast), calm: rate(sum.calm) } : null,
    low: sum.low[0] >= MIN_TIMED ? rate(sum.low) : null,
  }
}

export interface TrendPoint {
  game: GameMeta
  accuracy: number
  /** Schnitt der letzten fünf Partien bis hierhin */
  average: number
}

/** Genauigkeit der letzten Partien gegen echte Gegner, älteste zuerst. Unter fünf Partien sagt ein Verlauf nichts aus. */
export function trend(games: GameMeta[], limit = 30): { points: TrendPoint[]; /** Unterschied zwischen zuletzt und davor; null, solange er in den normalen Schwankungen untergeht */ change: number | null } | null {
  const list = games.filter((g) => g.source !== 'trainer' && g.myColor && g.summary).sort((a, b) => a.date - b.date).slice(-limit)
  if (list.length < 5) return null
  const values = list.map((g) => g.summary!.accuracy[g.myColor!])
  const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length
  const points = list.map((game, i) => ({ game, accuracy: values[i], average: mean(values.slice(Math.max(0, i - 4), i + 1)) }))
  const half = Math.min(10, Math.floor(values.length / 2))
  const [now, before] = [values.slice(-half), values.slice(-2 * half, -half)]
  const change = mean(now) - mean(before)
  const variance = (xs: number[]) => xs.reduce((a, x) => a + (x - mean(xs)) ** 2, 0) / (xs.length - 1)
  const noise = half >= 5 ? Math.sqrt((variance(now) + variance(before)) / half) : Infinity
  return { points, change: Math.abs(change) >= Math.max(2, 1.6 * noise) ? change : null }
}
