import { readFileSync } from 'node:fs'
import { Chess } from 'chess.js'
import { describe, expect, it } from 'vitest'
import { parseGame } from '../src/chess/pgn'
import { choose, knobsFor, MAX_ELO, MIN_ELO, type Candidate } from '../src/play/bot'
import { fensOf, predict, readMaia } from '../src/play/maia'
import { stateOf, takeBack, toLibrary, type PlayedGame } from '../src/play/game'

const game = (moves: string, patch: Partial<PlayedGame> = {}): PlayedGame => ({ animal: 'nico', elo: 400, me: 'w', moves: moves.split(' ').filter(Boolean), startedAt: Date.UTC(2026, 11, 31, 18), ...patch })
const MATE = 'e2e4 e7e5 f1c4 b8c6 d1h5 g8f6 h5f7'

describe('Partie gegen einen Trainer', () => {
  it('erkennt Matt, Aufgabe und Stellungswiederholung', () => {
    expect(stateOf(game('e2e4')).end).toBeNull()
    expect(stateOf(game(MATE)).end).toEqual({ reason: 'Matt', winner: 'w' })
    expect(stateOf(game('e2e4', { resigned: 'w' })).end).toEqual({ reason: 'Aufgabe', winner: 'b' })
    expect(stateOf(game('g1f3 g8f6 f3g1 f6g8 g1f3 g8f6 f3g1 f6g8')).end).toEqual({ reason: 'Stellungswiederholung', winner: null })
  })
  it('nimmt immer bis zum eigenen Zug zurück', () => {
    expect(takeBack(game('e2e4 e7e5')).moves).toEqual([])
    expect(takeBack(game('e2e4 e7e5 g1f3')).moves).toEqual(['e2e4', 'e7e5'])
    expect(takeBack(game('')).moves).toEqual([])
    expect(takeBack(game('e2e4', { me: 'b' })).moves).toEqual(['e2e4']) // eigener Zug kam noch nicht
  })
  it('landet als normale Partie in der Liste', async () => {
    const { meta, pgn } = await toLibrary(game(MATE), 'Nico', 'Du')
    expect(meta).toMatchObject({ source: 'trainer', myColor: 'w', result: '1-0', ending: 'Matt', plies: 7, black: { name: 'Nico', rating: 400 }, white: { name: 'Du' } })
    expect(parseGame(pgn).moves.at(-1)!.san).toBe('Qxf7#')
    expect((await toLibrary(game('e2e4 e7e5', { resigned: 'w' }), 'Lola', 'Du')).meta).toMatchObject({ result: '0-1', ending: 'Aufgabe' })
    expect(meta.id).not.toBe((await toLibrary(game(MATE, { startedAt: Date.UTC(2027, 0, 1) }), 'Nico', 'Du')).meta.id)
  })
})

/** Fester Zufall, damit der Test immer dasselbe ergibt */
const dice = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

describe('Maia sagt menschliche Züge voraus', () => {
  const net = readMaia(new Uint8Array(readFileSync('public/maia/maia-1100.bin')).buffer)
  const top = (moves: string, n = 1) => {
    const chess = new Chess()
    for (const m of moves.split(' ').filter(Boolean)) chess.move(m)
    const legal = chess.moves({ verbose: true })
    const p = predict(net, fensOf(chess), legal)
    return legal.map((m, i) => [m.san, p[i]] as const).sort((x, y) => y[1] - x[1]).slice(0, n)
  }
  it('kennt die üblichen Eröffnungszüge, auch aus Sicht von Schwarz', () => {
    expect(top('', 2).map(([san]) => san)).toEqual(['e4', 'd4'])
    expect(top('e4')[0][0]).toBe('e5')
    expect(top('e4 e5 Nf3')[0][0]).toBe('Nc6')
    expect(top('e4 e5 Qh5 Nc6 Bc4')[0][0]).toBe('g6') // wehrt das Schäfermatt ab
  })
  it('rochiert', () => {
    expect(top('e4 e5 Nf3 Nc6 Bc4 Bc5', 3).map(([san]) => san)).toContain('O-O')
    expect(top('e4 e5 Nf3 Nc6 Bc4 Bc5 d3 Nf6 Nc3', 2).map(([san]) => san)).toContain('O-O')
  })
  it('lehnt eine beschädigte Datei ab', () => {
    expect(() => readMaia(new ArrayBuffer(637764))).toThrow()
  })
})

describe('Spielstärke', () => {
  const list: Candidate[] = [{ uci: 'gut', human: 0.3, cp: 100 }, { uci: 'beliebt', human: 0.5, cp: -60 }, { uci: 'patzer', human: 0.15, cp: -700 }, { uci: 'unsinn', human: 0.0001, cp: -800 }]
  const share = (elo: number, uci: string) => {
    const random = dice(7)
    return Array.from({ length: 4000 }, () => choose(list, knobsFor(elo), random)).filter((m) => m === uci).length / 4000
  }
  it('wird mit steigender Elo besser', () => {
    const best = [100, 500, 1000, 1500, 2000].map((e) => share(e, 'gut'))
    for (let i = 1; i < best.length; i++) expect(best[i]).toBeGreaterThan(best[i - 1])
    expect(share(100, 'patzer')).toBeGreaterThan(share(1000, 'patzer'))
  })
  it('macht auch ganz unten menschliche Fehler statt sinnloser Züge', () => {
    expect(share(100, 'patzer')).toBeGreaterThan(0.08)
    expect(share(100, 'unsinn')).toBeLessThan(0.01)
  })
  it('hat für jede Elo dazwischen einen Wert', () => {
    for (let e = MIN_ELO; e <= MAX_ELO; e += 50) for (const v of Object.values(knobsFor(e))) expect(v).toBeGreaterThan(0)
  })
})
