import { afterAll, describe, expect, it } from 'vitest'
import { findOpening } from '../src/chess/openings'
import { buildGame, parseGame } from '../src/chess/pgn'
import type { Color, GameMeta } from '../src/chess/types'
import { inspect, overview, patternOf, trend, type GameInsight, type Pattern } from '../src/data/insights'
import { analyzeGame } from '../src/engine/analyzeGame'
import { nodeEngine } from './nodeEngine'

describe('Muster eines Fehlers', () => {
  it('nimmt den wichtigsten Grund', () => {
    expect(patternOf(['Verpasste Taktik', 'Figur eingestellt'])).toBe('hang')
    expect(patternOf(['Matt'])).toBe('mated')
    expect(patternOf(['Verpasstes Matt', 'Vorteil verspielt'])).toBe('missedMate')
    expect(patternOf(['Gabel'])).toBe('fork')
    expect(patternOf(['Verpasste Taktik'])).toBe('missed')
    expect(patternOf(['Frühe Dame'])).toBe('opening')
    expect(patternOf([])).toBeNull()
  })
})

describe('Eine Partie auswerten', () => {
  const engine = nodeEngine()
  afterAll(() => engine.dispose())
  async function look(pgn: string, me: Color) {
    const { meta } = await buildGame(pgn, { usernames: [], assumeColor: me })
    const game = parseGame(pgn)
    return inspect(meta, game, await analyzeGame([engine], 'g', game, { depth: 11 }), await findOpening(game.fens))
  }
  const SCHOLAR = '[TimeControl "600"]\n\n1. e4 {[%clk 0:09:58]} e5 {[%clk 0:09:57]} 2. Bc4 {[%clk 0:09:50]} Nc6 {[%clk 0:09:50]} 3. Qh5 {[%clk 0:09:40]} Nf6 {[%clk 0:09:48]} 4. Qxf7# {[%clk 0:09:30]} 1-0'
  it('findet das zugelassene Matt, und nur beim Verlierer', async () => {
    const black = await look(SCHOLAR, 'b')
    expect(black.lapses).toEqual([{ ply: 5, san: 'Nf6', pattern: 'mated' }])
    expect((await look(SCHOLAR, 'w')).lapses).toEqual([])
  })
  it('merkt sich, wie schnell der Fehler kam', async () => {
    const { pace } = await look(SCHOLAR, 'b')
    expect(pace).toEqual({ fast: [1, 1], calm: [0, 0], low: [0, 0] }) // Buchzüge zählen nicht
  })
})

describe('Über mehrere Partien', () => {
  const meta = (i: number, patterns: Pattern[], accuracy = 70, extra: Partial<GameMeta> = {}): GameMeta => ({
    id: `g${i}`, source: 'chesscom', white: { name: 'Ich' }, black: { name: `Gegner ${i}` }, result: '1-0', timeClass: 'rapid', timeControl: '600', date: i, myColor: 'w',
    eco: '', family: '', variation: '', plies: 40, opening: '', ...extra,
    summary: { accuracy: { w: accuracy, b: 50 }, at: 1, insight: { v: 1, moves: 20, lapses: patterns.map((pattern, n) => ({ ply: n * 2, san: 'e4', pattern })) } as GameInsight },
  })
  it('zählt Partien statt Fehler und nennt Beispiele, neueste zuerst', () => {
    const o = overview([meta(1, ['hang', 'hang', 'hang']), meta(2, ['fork']), meta(3, ['fork', 'hang']), meta(4, ['fork']), meta(5, [])])
    expect(o.games).toBe(5)
    expect(o.patterns.map((p) => [p.pattern, p.games, p.count])).toEqual([['fork', 3, 3], ['hang', 2, 4]])
    expect(o.patterns[0].examples.map((e) => e.game.id)).toEqual(['g4', 'g3', 'g2'])
  })
  it('sieht nur die letzten 20 Partien an', () => {
    expect(overview(Array.from({ length: 30 }, (_, i) => meta(i, i < 10 ? ['hang'] : ['fork']))).patterns.map((p) => p.pattern)).toEqual(['fork'])
  })
  it('vergleicht schnelle mit überlegten Zügen erst bei genug Daten', () => {
    const paced = (n: number) => Array.from({ length: n }, (_, i) => {
      const m = meta(i, [])
      m.summary!.insight!.pace = { fast: [10, 3], calm: [10, 1], low: [0, 0] }
      return m
    })
    expect(overview(paced(1)).pace).toBeNull()
    expect(overview(paced(6)).pace).toEqual({ fast: 0.3, calm: 0.1 })
  })
  it('zeigt den Verlauf der Genauigkeit, ohne Partien gegen die Trainer', () => {
    const games = [...Array.from({ length: 10 }, (_, i) => meta(i, [], i < 5 ? 60 : 80)), meta(99, [], 10, { source: 'trainer' })]
    const t = trend(games)!
    expect(t.points.map((p) => p.accuracy)).toEqual([60, 60, 60, 60, 60, 80, 80, 80, 80, 80])
    expect(t.points.at(-1)!.average).toBe(80)
    expect(t.change).toBe(20)
    expect(trend(games.slice(0, 3))).toBeNull()
    // Starke Schwankungen: Vier Punkte mehr im Schnitt sind dann noch kein Fortschritt.
    expect(trend([50, 90, 60, 88, 52, 60, 92, 55, 90, 63].map((a, i) => meta(i, [], a)))!.change).toBeNull()
  })
})
