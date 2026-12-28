import 'fake-indexeddb/auto'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { importPgn, parseGame } from '../src/chess/pgn'
import type { GameAnalysis, GameMeta } from '../src/chess/types'
import { fetchMonth, fetchMonths } from '../src/data/chesscom'
import * as db from '../src/data/db'
import { judge, puzzlesFromAnalysis, reviewPuzzle } from '../src/data/puzzles'
import { nextMoves, openingStats, outcome, score } from '../src/data/stats'

const PGN = (result: string, moves: string, white = 'ich', black = 'du', n = 1) =>
  `[White "${white}"]\n[Black "${black}"]\n[Result "${result}"]\n[Round "${n}"]\n[TimeControl "300"]\n\n${moves} ${result}`

async function sample(): Promise<{ meta: GameMeta; pgn: string }[]> {
  const text = [
    PGN('1-0', '1. e4 c5 2. Nf3 d6', 'ich', 'du', 1),
    PGN('0-1', '1. e4 c5 2. Nc3 Nc6', 'ich', 'du', 2),
    PGN('1/2-1/2', '1. d4 d5 2. c4 e6', 'du', 'ich', 3),
  ].join('\n\n')
  return (await importPgn(text, { usernames: ['ich'] })).games
}

describe('Statistik', () => {
  it('zählt Siege, Remis und Niederlagen je Eröffnung aus eigener Sicht', async () => {
    const metas = (await sample()).map((g) => g.meta)
    expect(metas.map(outcome)).toEqual(['win', 'loss', 'draw'])
    const stats = openingStats(metas)
    expect(stats[0]).toMatchObject({ family: 'Sizilianische Verteidigung', games: 2, wins: 1, losses: 1 })
    expect(stats[0].variations).toHaveLength(2)
    expect(score(stats[0])).toBe(50)
  })
  it('Zugbaum folgt dem Pfad', async () => {
    const metas = (await sample()).map((g) => g.meta)
    expect(nextMoves(metas, []).moves.map((m) => [m.san, m.games])).toEqual([['e4', 2], ['d4', 1]])
    expect(nextMoves(metas, ['e4', 'c5']).moves.map((m) => m.san).sort()).toEqual(['Nc3', 'Nf3'])
    expect(nextMoves(metas, ['e4', 'c']).matching).toHaveLength(0)
  })
})

describe('Aufgaben', () => {
  const game = parseGame('1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 *')
  const meta = { id: 'g', myColor: 'b' } as GameMeta
  const analysis = {
    gameId: 'g', classes: ['book', 'book', 'book', 'book', 'inaccuracy', 'blunder'],
    evals: [0, 0, 0, 0, 0, 20, 900].map((cp) => ({ cp, depth: 10, lines: [{ cp, pv: ['g7g6'] }] })),
  } as unknown as GameAnalysis

  it('entstehen nur aus eigenen Fehlern', () => {
    const [p, ...rest] = puzzlesFromAnalysis(meta, game, analysis, new Map())
    expect(rest).toEqual([])
    expect(p).toMatchObject({ id: 'g#5', played: 'g8f6', lastMove: 'd1h5', color: 'b', box: 0 })
    expect(puzzlesFromAnalysis({ ...meta, myColor: 'w' }, game, analysis, new Map())).toEqual([])
  })
  it('behalten bei erneuter Analyse ihren Lernstand', () => {
    const [p] = puzzlesFromAnalysis(meta, game, analysis, new Map())
    const learned = reviewPuzzle(p, true)
    expect(puzzlesFromAnalysis(meta, game, analysis, new Map([[p.id, learned]]))[0]).toMatchObject({ box: 1, solved: 1 })
  })
  it('kommen nach Fehlversuch sofort wieder, nach Erfolg später', () => {
    const [p] = puzzlesFromAnalysis(meta, game, analysis, new Map())
    expect(reviewPuzzle(p, true, 0).due).toBe(86_400_000)
    expect(reviewPuzzle({ ...p, box: 4 }, false, 5)).toMatchObject({ box: 0, due: 5 })
  })
  it('gleichwertige Lösungen zählen', () => {
    expect([0, 3, 7, 30].map(judge)).toEqual(['solved', 'solved', 'close', 'wrong'])
  })
})

describe('IndexedDB', () => {
  it('speichert, sichert, löscht und stellt wieder her', async () => {
    const games = await sample()
    await db.putGames(games)
    await db.putAnalysis(games[0].meta, { gameId: games[0].meta.id, version: 1 } as GameAnalysis, [])
    const backup = JSON.parse(JSON.stringify(await db.exportBackup()))
    await db.deleteGame(games[0].meta.id)
    expect(await db.allGames()).toHaveLength(2)
    expect(await db.getAnalysis(games[0].meta.id)).toBeUndefined()
    await db.clearAll()
    expect(await db.restoreBackup(backup)).toBe(3)
    expect(await db.getPgn(games[0].meta.id)).toContain('1. e4 c5')
    await expect(db.restoreBackup({ foo: 1 })).rejects.toThrow(/keine Patzer-Sicherung/)
  })
})

describe('Chess.com', () => {
  afterEach(() => vi.unstubAllGlobals())
  const respond = (body: unknown, status = 200) => vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(body), { status })))

  it('listet Monate, neueste zuerst', async () => {
    respond({ archives: ['https://api.chess.com/pub/player/x/games/2023/12', 'https://api.chess.com/pub/player/x/games/2024/01'] })
    expect(await fetchMonths(' X ')).toEqual([{ year: 2024, month: 1 }, { year: 2023, month: 12 }])
    expect(fetch).toHaveBeenCalledWith('https://api.chess.com/pub/player/x/games/archives', expect.anything())
  })
  it('importiert nur Standardschach', async () => {
    respond({ games: [{ rules: 'chess', pgn: PGN('1-0', '1. e4 e5') }, { rules: 'chess960', pgn: '...' }] })
    const r = await fetchMonth('ich', { year: 2024, month: 1 })
    expect(r.games).toHaveLength(1)
    expect(r.games[0].meta.myColor).toBe('w')
    expect(r.variants).toBe(1)
  })
  it('erklärt Fehler verständlich', async () => {
    respond({}, 404)
    await expect(fetchMonths('gibtsnicht')).rejects.toThrow(/Schreibweise/)
    respond({}, 429)
    await expect(fetchMonths('x')).rejects.toThrow(/bremst/)
    respond('gesperrt', 403)
    await expect(fetchMonths('x')).rejects.toThrow(/als PGN/)
  })
})
