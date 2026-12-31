import { afterAll, describe, expect, it } from 'vitest'
import { Chess } from 'chess.js'
import { parseGame } from '../src/chess/pgn'
import { analyzeGame } from '../src/engine/analyzeGame'
import { Engine, parseInfo, type EnginePort } from '../src/engine/engine'
import { nodeEngine } from './nodeEngine'

describe('UCI-Ausgabe', () => {
  it('rechnet auf Sicht von Weiß um und ignoriert Schranken', () => {
    const line = 'info depth 12 seldepth 18 multipv 2 score cp 35 nodes 100 nps 1 time 1 pv e7e5 g1f3'
    expect(parseInfo(line, 'b')).toEqual({ depth: 12, index: 1, line: { cp: -35, pv: ['e7e5', 'g1f3'] } })
    expect(parseInfo('info depth 3 multipv 1 score mate -2 pv a1a2', 'w')?.line).toEqual({ mate: -2, pv: ['a1a2'] })
    expect(parseInfo('info depth 3 score cp 10 lowerbound pv a1a2', 'w')).toBeNull()
    expect(parseInfo('info string NNUE', 'w')).toBeNull()
  })
})

/** Nachgebauter Stockfish: spielt immer den ersten legalen Zug und kann hängen oder abstürzen. */
function fakeEngine(kind: 'ok' | 'hang' | 'crash' = 'ok', log: string[] = [], load = { now: 0, max: 0 }): Engine {
  return new Engine((): EnginePort => {
    let onLine: (l: string) => void = () => {}
    let onError: (e: Error) => void = () => {}
    let fen = ''
    return {
      listen: (l, e) => { onLine = l; onError = e },
      close: () => {},
      post: (c) => {
        if (kind === 'hang') return
        if (c === 'uci') setTimeout(() => onLine('uciok'))
        if (c === 'isready') setTimeout(() => onLine('readyok'))
        if (c.startsWith('position fen ')) fen = c.slice(13)
        if (!c.startsWith('go ')) return
        log.push(`${fen} | ${c}`)
        if (kind === 'crash') return void setTimeout(() => onError(new Error('kaputt')), 2)
        load.max = Math.max(load.max, ++load.now)
        const moves = c.includes('searchmoves ') ? c.split('searchmoves ')[1].split(' ') : new Chess(fen).moves({ verbose: true }).map((m) => m.from + m.to)
        setTimeout(() => { load.now--; onLine(`info depth 10 score cp 20 pv ${moves[0]}`); onLine(`bestmove ${moves[0]}`) }, 3)
      },
    }
  })
}

describe('Mehrere Stockfishs teilen sich die Partie', () => {
  const game = parseGame('1. a3 h6 2. a4 h5 3. Ra3 Rh6 4. Rb3 Rg6 5. Nc3 Nc6 *')
  it('rechnet gleichzeitig und meldet jede Stellung genau einmal', async () => {
    const load = { now: 0, max: 0 }
    const seen: number[] = []
    const a = await analyzeGame([1, 2, 3].map(() => fakeEngine('ok', [], load)), 'g', game, { depth: 10, onEval: (i) => seen.push(i) })
    expect(load.max).toBe(3)
    expect(seen.sort((x, y) => x - y)).toEqual(game.fens.map((_, i) => i))
    expect(a.evals.every((e) => e.lines.length)).toBe(true)
  })
  it('wartet nicht auf einen, der nicht startet, und ersetzt einen, der abstürzt', async () => {
    const a = await analyzeGame([fakeEngine('hang'), fakeEngine('crash'), fakeEngine()], 'g', game, { depth: 10 })
    expect(a.evals.filter(Boolean)).toHaveLength(game.fens.length)
  })
  it('meldet einen Fehler, wenn alle ausfallen', async () => {
    await expect(analyzeGame([fakeEngine('crash'), fakeEngine('crash')], 'g', game, { depth: 10 })).rejects.toThrow('kaputt')
  })
  it('sucht den zweitbesten Zug nur, wo er zählt', async () => {
    const probe = parseGame('1. a3 h6 2. a4 h5 3. Ra3 Rh6 4. h4 Rg6 *')
    const best = new Chess(probe.fens[6]).moves({ verbose: true }).map((m) => m.from + m.to)[0]
    const played = parseGame(`[SetUp "1"]\n[FEN "${probe.fens[6]}"]\n\n1. ${new Chess(probe.fens[6]).moves()[0]} a6 *`)
    const log: string[] = []
    await analyzeGame([fakeEngine('ok', log)], 'g', played, { depth: 10 })
    const extra = log.filter((l) => l.includes('searchmoves'))
    expect(extra.length).toBeGreaterThan(0)
    expect(extra[0].startsWith(played.fens[0])).toBe(true)
    expect(extra[0].split('searchmoves ')[1].split(' ')).not.toContain(best)
    expect(log.some((l) => l.includes(played.fens[2]) && l.includes('searchmoves'))).toBe(false)
  })
})

describe('Partieanalyse mit echtem Stockfish', () => {
  const engine = nodeEngine()
  afterAll(() => engine.dispose())

  it('erkennt Buchzüge, den Patzer und das Matt im Schäfermatt', async () => {
    const game = parseGame('1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7# 1-0')
    const a = await analyzeGame([engine], 'x', game, { depth: 10 })
    expect(a.evals).toHaveLength(8)
    expect(a.classes[0]).toBe('book')
    expect(a.classes[5]).toBe('blunder') // 3… Sf6 erlaubt Matt
    expect(a.classes[6]).toBe('best')
    expect(a.evals[6].mate).toBe(1)
    expect(a.evals[7].over).toBe('w')
    expect(a.accuracy.w).toBeGreaterThan(a.accuracy.b)
  })
  it('lässt sich abbrechen und danach weiterbenutzen', async () => {
    const abort = new AbortController()
    const game = parseGame('1. d4 d5 2. c4 e6 3. Nc3 Nf6 *')
    const running = analyzeGame([engine], 'y', game, { depth: 30, signal: abort.signal })
    setTimeout(() => abort.abort(), 150)
    await expect(running).rejects.toThrow()
    const again = await engine.evaluate(game.fens[1], { depth: 6 })
    expect(again.lines[0].pv.length).toBeGreaterThan(0)
  })
})
