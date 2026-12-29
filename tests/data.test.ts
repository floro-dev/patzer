import 'fake-indexeddb/auto'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { importPgn, parseGame } from '../src/chess/pgn'
import type { GameAnalysis, GameMeta } from '../src/chess/types'
import { fetchRecent } from '../src/data/chesscom'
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
    await db.putTraining({ setup: { london: 2 }, boxes: { x: 1 } })
    const backup = JSON.parse(JSON.stringify(await db.exportBackup()))
    await db.deleteGame(games[0].meta.id)
    expect(await db.allGames()).toHaveLength(2)
    expect(await db.getAnalysis(games[0].meta.id)).toBeUndefined()
    await db.clearAll()
    expect(await db.getTraining()).toBeUndefined()
    expect(await db.restoreBackup(backup)).toBe(3)
    expect(await db.getPgn(games[0].meta.id)).toContain('1. e4 c5')
    expect(await db.getTraining()).toEqual({ setup: { london: 2 }, boxes: { x: 1 } })
    expect(backup.app).toBe('chesscompanion')
    expect(await db.restoreBackup({ ...backup, app: 'patzer' })).toBe(3) // Sicherungen aus der Zeit vor der Umbenennung
    await expect(db.restoreBackup({ foo: 1 })).rejects.toThrow(/keine ChessCompanion-Sicherung/)
  })
})

describe('Umstieg auf die neue Datenbank', () => {
  it('ergänzt den Lernstand, ohne vorhandene Partien anzufassen', async () => {
    const { IDBFactory } = await import('fake-indexeddb')
    vi.stubGlobal('indexedDB', new IDBFactory())
    vi.resetModules()
    const { openDB } = await import('idb')
    const old = await openDB('patzer', 1, {
      upgrade(d) {
        d.createObjectStore('games', { keyPath: 'id' })
        d.createObjectStore('pgns')
        d.createObjectStore('analyses', { keyPath: 'gameId' })
        d.createObjectStore('puzzles', { keyPath: 'id' }).createIndex('gameId', 'gameId')
      },
    })
    await old.put('games', { id: 'alt' })
    old.close()
    const fresh = await import('../src/data/db')
    expect(await fresh.allGames()).toEqual([{ id: 'alt' }])
    await fresh.putTraining({ setup: {}, boxes: { a: 1 } })
    expect((await fresh.getTraining())!.boxes.a).toBe(1)
    vi.unstubAllGlobals()
  })
})

describe('Chess.com', () => {
  afterEach(() => vi.unstubAllGlobals())
  const respond = (body: unknown, status = 200) => vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(body), { status })))
  /** Nachgebaute API: Monat → Partien mit Endzeit */
  const serve = (months: Record<string, object[]>) => vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    const base = 'https://api.chess.com/pub/player/ich/games/'
    const body = url.endsWith('/archives') ? { archives: Object.keys(months).map((m) => base + m) } : { games: months[url.replace(base, '')] }
    return new Response(JSON.stringify(body))
  }))
  const game = (n: number, rules = 'chess') => ({ rules, end_time: n, pgn: PGN('1-0', '1. e4 e5', 'ich', 'du', n) })
  const rounds = (r: Awaited<ReturnType<typeof fetchRecent>>) => r.games.map((g) => Number(/Round "(\d+)"/.exec(g.pgn)![1]))

  it('holt genau die neuesten Partien und nur so viele Monate wie nötig', async () => {
    serve({ '2025/10': [game(1), game(2)], '2025/11': [game(3), game(4), game(5)], '2025/12': [game(6), game(7)] })
    const r = await fetchRecent(' Ich ', 4)
    expect(rounds(r)).toEqual([7, 6, 5, 4])
    expect(r.games[0].meta.myColor).toBe('w')
    expect(vi.mocked(fetch).mock.calls.map(([u]) => String(u).slice(-7))).toEqual(['rchives', '2025/12', '2025/11'])
  })
  it('zählt Varianten wie Chess960 nicht mit', async () => {
    serve({ '2025/11': [game(1), game(2)], '2025/12': [game(3, 'chess960'), game(4)] })
    const r = await fetchRecent('ich', 2)
    expect(rounds(r)).toEqual([4, 2])
    expect(r.variants).toBe(1)
  })
  it('kommt mit weniger Partien als gewünscht und leeren Konten zurecht', async () => {
    serve({ '2025/12': [game(1)] })
    expect((await fetchRecent('ich', 100)).games).toHaveLength(1)
    serve({})
    await expect(fetchRecent('ich', 10)).rejects.toThrow(/noch keine Partien/)
  })
  it('fragt immer frisch nach, statt alte Antworten aus dem Zwischenspeicher zu nehmen', async () => {
    serve({ '2025/12': [game(1)] })
    await fetchRecent('ich', 10)
    for (const [, init] of vi.mocked(fetch).mock.calls) expect(init).toMatchObject({ cache: 'no-cache' })
  })
  it('nennt die neueste Partie, die Chess.com kennt', async () => {
    serve({ '2025/12': [game(1), game(9)] })
    expect((await fetchRecent('ich', 10)).newest).toEqual({ end: 9, opponent: 'du' })
  })
  it('holt beim Abgleich nur, was seit dem letzten Mal dazukam', async () => {
    serve({ '2025/11': [game(1), game(2)], '2025/12': [game(3), game(4), game(5)] })
    expect(rounds(await fetchRecent('ich', 50, { since: 3 }))).toEqual([5, 4])
    expect(vi.mocked(fetch).mock.calls).toHaveLength(2) // Liste und neuester Monat, der ältere ist unnötig
    const nothing = await fetchRecent('ich', 50, { since: 5 })
    expect(nothing.games).toEqual([])
    expect(nothing.newest).toEqual({ end: 5, opponent: 'du' })
  })
  it('erklärt Fehler verständlich', async () => {
    respond({}, 404)
    await expect(fetchRecent('gibtsnicht', 10)).rejects.toThrow(/Schreibweise/)
    respond({}, 429)
    await expect(fetchRecent('x', 10)).rejects.toThrow(/bremst/)
    respond('gesperrt', 403)
    await expect(fetchRecent('x', 10)).rejects.toThrow(/als PGN/)
  })
})

describe('Ältere Analysen', () => {
  it('werden aus den gespeicherten Bewertungen neu eingestuft, ohne Stockfish', async () => {
    const { upgradeAnalysis } = await import('../src/engine/analyzeGame')
    const game = parseGame('[FEN "r3kbnr/pp3ppp/2n5/1Q2p3/8/2PP1b2/PP3P1q/R1B2K2 w kq - 0 1"]\n[SetUp "1"]\n\n1. Qxb7 Qh1# *')
    const old = {
      gameId: 'g', version: 1, depth: 15, createdAt: 5, classes: ['excellent', 'best'], accuracy: { w: 100, b: 100 },
      evals: [{ cp: -1400, depth: 15, lines: [{ cp: -1400, pv: ['b5c6'] }, { mate: -1, pv: ['a2a3'] }] }, { mate: -1, depth: 15, lines: [{ mate: -1, pv: ['h2h1'] }] }, { over: 'b', depth: 0, lines: [] }],
    } as unknown as GameAnalysis
    const next = await upgradeAnalysis(old, game)
    expect(next.classes).toEqual(['blunder', 'best'])
    expect(next).toMatchObject({ gameId: 'g', createdAt: 5, depth: 15 })
    expect(next.version).toBeGreaterThan(1)
    expect(await upgradeAnalysis(next, game)).toBe(next)
  })
})
