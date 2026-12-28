import { afterAll, describe, expect, it } from 'vitest'
import { parseGame } from '../src/chess/pgn'
import { analyzeGame } from '../src/engine/analyzeGame'
import { parseInfo } from '../src/engine/engine'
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

describe('Partieanalyse mit echtem Stockfish', () => {
  const engine = nodeEngine()
  afterAll(() => engine.dispose())

  it('erkennt Buchzüge, den Patzer und das Matt im Schäfermatt', async () => {
    const game = parseGame('1. e4 e5 2. Bc4 Nc6 3. Qh5 Nf6 4. Qxf7# 1-0')
    const a = await analyzeGame(engine, 'x', game, { depth: 10 })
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
    const running = analyzeGame(engine, 'y', game, { depth: 30, signal: abort.signal })
    setTimeout(() => abort.abort(), 150)
    await expect(running).rejects.toThrow()
    const again = await engine.evaluate(game.fens[1], { depth: 6 })
    expect(again.lines[0].pv.length).toBeGreaterThan(0)
  })
})
