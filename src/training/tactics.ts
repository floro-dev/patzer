import { Chess } from 'chess.js'
import { tryMove } from '../chess/motifs'

/** Reihenfolge = Bitnummer in tactics.json, siehe scripts/build-tactics.mjs */
export const THEMES = [
  { id: 'mateIn1', label: 'Matt in 1' },
  { id: 'mateIn2', label: 'Matt in 2' },
  { id: 'hanging', label: 'Hängende Figur' },
  { id: 'fork', label: 'Gabel' },
  { id: 'pin', label: 'Fesselung' },
  { id: 'skewer', label: 'Spieß' },
  { id: 'discovered', label: 'Abzugsangriff' },
  { id: 'backRank', label: 'Grundreihenmatt' },
  { id: 'trapped', label: 'Gefangene Figur' },
  { id: 'lure', label: 'Ablenkung und Hinlenkung' },
  { id: 'sacrifice', label: 'Opfer' },
  { id: 'promotion', label: 'Umwandlung' },
] as const
export type Theme = (typeof THEMES)[number]['id']
export const themeLabel = (id: Theme) => THEMES.find((t) => t.id === id)!.label

/** Kennung, Stellung, Züge, Wertung, Themen als Bits */
export type RawTactic = [id: string, fen: string, moves: string, rating: number, bits: number]

export interface Tactic {
  id: string
  /** Stellung vor dem Zug des Gegners */
  fen: string
  /** UCI, beginnt mit dem Zug des Gegners, danach abwechselnd der eigene beste Zug und die Antwort */
  moves: string[]
  rating: number
  themes: Theme[]
}

export const readTactics = (raw: RawTactic[]): Tactic[] =>
  raw.map(([id, fen, moves, rating, bits]) => ({ id, fen: `${fen} 0 1`, moves: moves.split(' '), rating, themes: THEMES.filter((_, i) => bits & (1 << i)).map((t) => t.id) }))

export interface TacticsProgress {
  rating: number
  tried: number
  solved: number
  seen: string[]
  /** Verpatzte Aufgaben → wann sie wiederkommen */
  retry: Record<string, number>
  /** Thema → versucht, gelöst */
  themes: Partial<Record<Theme, [tried: number, solved: number]>>
}
export const NEW_TACTICS: TacticsProgress = { rating: 600, tried: 0, solved: 0, seen: [], retry: {}, themes: {} }

const DAY = 86_400_000
/** Etwas unter der eigenen Wertung: So klappen rund zwei von drei Aufgaben. */
const EASIER = 60

export function nextTactic(all: Tactic[], progress: TacticsProgress, theme: Theme | 'all', now = Date.now(), random = Math.random): { puzzle: Tactic; again: boolean } | null {
  const pool = theme === 'all' ? all : all.filter((p) => p.themes.includes(theme))
  const due = pool.filter((p) => progress.retry[p.id] <= now).sort((a, b) => progress.retry[a.id] - progress.retry[b.id])[0]
  if (due) return { puzzle: due, again: true }
  const seen = new Set(progress.seen)
  const fresh = pool.filter((p) => !seen.has(p.id))
  const open = fresh.length ? fresh : pool
  for (const range of [90, 200, 400, Infinity]) {
    const near = open.filter((p) => Math.abs(p.rating - (progress.rating - EASIER)) <= range)
    if (near.length >= 5 || (near.length && range === Infinity)) return { puzzle: near[Math.floor(random() * near.length)], again: false }
  }
  return null
}

/** `result`: 1 gelöst, 0,5 mit Tipp gelöst, 0 daneben. Wiederholungen ändern die Wertung nicht. */
export function scoreTactic(p: TacticsProgress, puzzle: Tactic, result: 0 | 0.5 | 1, now = Date.now(), again = false): TacticsProgress {
  const retry = { ...p.retry }
  if (result === 1) delete retry[puzzle.id]
  else retry[puzzle.id] = now + DAY
  if (again) return { ...p, retry }
  // Anfangs große Schritte, damit die Wertung schnell zur Stärke passt.
  const step = p.tried < 10 ? 64 : p.tried < 30 ? 32 : 16
  const expected = 1 / (1 + 10 ** ((puzzle.rating - p.rating) / 400))
  const themes = { ...p.themes }
  for (const t of puzzle.themes) themes[t] = [(themes[t]?.[0] ?? 0) + 1, (themes[t]?.[1] ?? 0) + (result === 1 ? 1 : 0)]
  return {
    rating: Math.max(300, Math.min(2400, Math.round(p.rating + step * (result - expected)))),
    tried: p.tried + 1, solved: p.solved + (result === 1 ? 1 : 0),
    seen: p.seen.includes(puzzle.id) ? p.seen : [...p.seen, puzzle.id], retry, themes,
  }
}

/** Richtig ist nur der eine beste Zug. Ein anderes Matt gilt auch, besser geht es nicht. */
export function isRight(fen: string, uci: string, expected: string): boolean {
  if (uci === expected) return true
  const chess = new Chess(fen)
  return !!tryMove(chess, uci) && chess.isCheckmate()
}
