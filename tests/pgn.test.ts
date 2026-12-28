import { describe, expect, it } from 'vitest'
import { findOpening } from '../src/chess/openings'
import { importPgn, parseGame, splitPgn, timeClassOf } from '../src/chess/pgn'

const CHESSCOM = `[Event "Live Chess"]
[Site "Chess.com"]
[Date "2024.03.05"]
[Round "-"]
[White "Alice"]
[Black "bob_42"]
[Result "1-0"]
[ECO "C50"]
[UTCDate "2024.03.05"]
[UTCTime "18:30:11"]
[WhiteElo "1510"]
[BlackElo "1498"]
[TimeControl "180+2"]
[Termination "Alice won by checkmate"]
[Link "https://www.chess.com/game/live/123456"]

1. e4 {[%clk 0:03:00]} 1... e5 {[%clk 0:03:00]} 2. Bc4 {[%clk 0:02:58.9]} 2... Nc6 {[%clk 0:02:55]} 3. Qh5 {[%clk 0:02:57]} 3... Nf6 {[%clk 0:02:51]} 4. Qxf7# {[%clk 0:02:50]} 1-0
`

describe('PGN', () => {
  it('trennt mehrere Partien, auch mit Windows-Zeilenenden', () => {
    expect(splitPgn(`${CHESSCOM}\n\n${CHESSCOM}`.replace(/\n/g, '\r\n'))).toHaveLength(2)
    expect(splitPgn('1. e4 e5 2. Nf3 *')).toHaveLength(1)
    expect(splitPgn('   ')).toHaveLength(0)
  })
  it('liest Züge, Uhren und Stellungen', () => {
    const g = parseGame(CHESSCOM)
    expect(g.moves.map((m) => m.san)).toEqual(['e4', 'e5', 'Bc4', 'Nc6', 'Qh5', 'Nf6', 'Qxf7#'])
    expect(g.moves[2].clock).toBeCloseTo(178.9)
    expect(g.moves[6].uci).toBe('h5f7')
    expect(g.fens).toHaveLength(8)
  })
  it('ordnet Zeitkontrollen zu', () => {
    expect(['60', '180+2', '600', '900+10', '5400+30', '1/86400', '-', '40/7200:3600'].map(timeClassOf))
      .toEqual(['bullet', 'blitz', 'rapid', 'rapid', 'classical', 'daily', 'unknown', 'classical'])
  })
  it('importiert mit Metadaten, eigener Farbe und Eröffnung', async () => {
    const { games, errors } = await importPgn(CHESSCOM, { usernames: ['BOB_42'] })
    expect(errors).toEqual([])
    expect(games[0].meta).toMatchObject({
      id: 'https://www.chess.com/game/live/123456', white: { name: 'Alice', rating: 1510 }, result: '1-0', ending: 'Matt',
      myColor: 'b', timeClass: 'blitz', plies: 7, opening: 'e4 e5 Bc4 Nc6 Qh5 Nf6 Qxf7#',
    })
    expect(games[0].meta.date).toBe(Date.UTC(2024, 2, 5, 18, 30, 11))
    expect(games[0].meta.family).not.toBe('')
  })
  it('meldet fehlerhafte Partien, ohne den Rest zu verlieren', async () => {
    const { games, errors } = await importPgn(`${CHESSCOM}\n\n[Event "kaputt"]\n[Result "*"]\n\n1. e4 e5 2. Ke5 *`, { usernames: [] })
    expect(games).toHaveLength(1)
    expect(errors).toHaveLength(1)
  })
  it('gleiche Partie ergibt gleiche ID, auch ohne Link', async () => {
    const plain = '[White "A"]\n[Black "B"]\n[Result "1-0"]\n\n1. e4 e5 2. Nf3 Nc6 1-0'
    const a = await importPgn(plain, { usernames: [] })
    const b = await importPgn(plain + '\n', { usernames: [], assumeColor: 'w' })
    expect(a.games[0].meta.id).toBe(b.games[0].meta.id)
    expect(b.games[0].meta.myColor).toBe('w')
  })
})

describe('Eröffnungsbuch', () => {
  it('benennt die Najdorf-Variante auf Deutsch und zählt Buchzüge', async () => {
    const g = parseGame('1. e4 c5 2. Nf3 d6 3. d4 cxd4 4. Nxd4 Nf6 5. Nc3 a6 6. h4 h5 7. Rh3 Rh6 *')
    const o = await findOpening(g.fens)
    expect(o).toMatchObject({ eco: 'B90', family: 'Sizilianische Verteidigung' })
    expect(o.variation).toContain('Najdorf')
    expect(o.bookPlies).toBeGreaterThanOrEqual(10)
    expect(o.bookPlies).toBeLessThan(14)
  })
})
