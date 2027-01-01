import type { Color, GameMeta, TimeClass } from '../chess/types'

export interface Tally {
  games: number
  wins: number
  draws: number
  losses: number
}
export interface OpeningStat extends Tally {
  key: string
  family: string
  ecos: string[]
  variations: (Tally & { name: string; eco: string })[]
}
export interface GameFilter {
  color: Color | 'all'
  time: TimeClass | 'all'
}

export type Outcome = 'win' | 'draw' | 'loss'

/** Ergebnis aus eigener Sicht; null bei offenem Ergebnis oder unbekannter Farbe. */
export function outcome(g: GameMeta): Outcome | null {
  if (!g.myColor || g.result === '*') return null
  if (g.result === '1/2-1/2') return 'draw'
  return (g.result === '1-0') === (g.myColor === 'w') ? 'win' : 'loss'
}

/** Partien gegen die Trainer zählen nicht in die Bilanz gegen echte Gegner. */
export const filterGames = (games: GameMeta[], f: GameFilter) =>
  games.filter((g) => g.source !== 'trainer' && (f.color === 'all' || g.myColor === f.color) && (f.time === 'all' || g.timeClass === f.time))

const empty = (): Tally => ({ games: 0, wins: 0, draws: 0, losses: 0 })
function count(t: Tally, o: Outcome) {
  t.games++
  if (o === 'win') t.wins++
  else if (o === 'draw') t.draws++
  else t.losses++
}

/** Punktausbeute in Prozent */
export const score = (t: Tally) => (t.games ? ((t.wins + t.draws / 2) / t.games) * 100 : 0)

export function openingStats(games: GameMeta[]): OpeningStat[] {
  const families = new Map<string, OpeningStat & { map: Map<string, Tally & { name: string; eco: string }> }>()
  for (const g of games) {
    const o = outcome(g)
    if (!o) continue
    const family = g.family || 'Ohne Buchnamen'
    let f = families.get(family)
    if (!f) families.set(family, (f = { ...empty(), key: family, family, ecos: [], variations: [], map: new Map() }))
    count(f, o)
    if (g.eco && !f.ecos.includes(g.eco)) f.ecos.push(g.eco)
    const name = g.variation || 'Grundstellung der Eröffnung'
    let v = f.map.get(name)
    if (!v) f.map.set(name, (v = { ...empty(), name, eco: g.eco }))
    count(v, o)
  }
  return [...families.values()]
    .map(({ map, ...f }) => ({ ...f, ecos: f.ecos.sort(), variations: [...map.values()].sort((a, b) => b.games - a.games) }))
    .sort((a, b) => b.games - a.games)
}

export interface TreeMove extends Tally {
  san: string
}

/** Welche Züge folgten in den eigenen Partien nach `path`? */
export function nextMoves(games: GameMeta[], path: string[]): { moves: TreeMove[]; matching: GameMeta[] } {
  const prefix = path.join(' ')
  const moves = new Map<string, TreeMove>()
  const matching: GameMeta[] = []
  for (const g of games) {
    const o = outcome(g)
    if (!o || !g.opening || !(prefix === '' || g.opening === prefix || g.opening.startsWith(prefix + ' '))) continue
    matching.push(g)
    const san = g.opening.split(' ')[path.length]
    if (!san) continue
    let m = moves.get(san)
    if (!m) moves.set(san, (m = { ...empty(), san }))
    count(m, o)
  }
  return { moves: [...moves.values()].sort((a, b) => b.games - a.games), matching }
}
