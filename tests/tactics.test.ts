import { Chess } from 'chess.js'
import { describe, expect, it } from 'vitest'
import raw from '../src/data/tactics.json'
import { isRight, NEW_TACTICS, nextTactic, readTactics, scoreTactic, THEMES, type RawTactic, type Tactic } from '../src/training/tactics'

const NOW = 1_700_000_000_000
const DAY = 86_400_000
const make = (id: string, rating: number, themes: Tactic['themes'] = ['fork']): Tactic => ({ id, fen: '', moves: ['a2a3', 'a7a6'], rating, themes })

describe('Taktikaufgaben auswählen', () => {
  const all = [...Array.from({ length: 30 }, (_, i) => make(`leicht${i}`, 500 + i * 3)), make('schwer', 1900), make('spieß', 1500, ['skewer'])]
  it('nimmt Aufgaben passend zur Wertung und keine doppelt', () => {
    const seen = new Set<string>()
    let progress = NEW_TACTICS
    for (let i = 0; i < 20; i++) {
      const { puzzle } = nextTactic(all, progress, 'all', NOW)!
      expect(puzzle.rating).toBeLessThan(700)
      expect(seen.has(puzzle.id)).toBe(false)
      seen.add(puzzle.id)
      progress = { ...scoreTactic(progress, puzzle, 1, NOW), rating: 600 }
    }
  })
  it('findet zu einem Thema auch dann etwas, wenn die Stärke nicht passt', () => {
    expect(nextTactic(all, NEW_TACTICS, 'skewer', NOW)!.puzzle.id).toBe('spieß')
    expect(nextTactic(all, NEW_TACTICS, 'pin', NOW)).toBeNull()
  })
  it('bringt Verpatztes am nächsten Tag zurück, Gelöstes nicht', () => {
    const p = all[3]
    const failed = scoreTactic(NEW_TACTICS, p, 0, NOW)
    expect(nextTactic(all, failed, 'all', NOW)!.puzzle.id).not.toBe(p.id)
    const later = nextTactic(all, failed, 'all', NOW + DAY)!
    expect(later).toEqual({ puzzle: p, again: true })
    const done = scoreTactic(failed, p, 1, NOW + DAY, true)
    expect(done.retry[p.id]).toBeUndefined()
    expect(done.rating).toBe(failed.rating) // Wiederholen zählt nicht für die Wertung
  })
  it('fängt von vorn an, wenn alles gelöst ist', () => {
    const few = all.slice(0, 2)
    const progress = few.reduce((s, p) => scoreTactic(s, p, 1, NOW), NEW_TACTICS)
    expect(nextTactic(few, progress, 'all', NOW)).not.toBeNull()
  })
})

describe('Taktikwertung', () => {
  it('steigt beim Lösen, sinkt beim Scheitern, und schwere Aufgaben zählen mehr', () => {
    const up = (r: number) => scoreTactic(NEW_TACTICS, make('x', r), 1, NOW).rating - NEW_TACTICS.rating
    expect(up(600)).toBeGreaterThan(0)
    expect(up(900)).toBeGreaterThan(up(600))
    expect(scoreTactic(NEW_TACTICS, make('x', 600), 0, NOW).rating).toBeLessThan(NEW_TACTICS.rating)
    expect(scoreTactic(NEW_TACTICS, make('x', 600), 0.5, NOW).rating).toBe(NEW_TACTICS.rating)
  })
  it('zählt je Thema mit', () => {
    const p = scoreTactic(scoreTactic(NEW_TACTICS, make('a', 600), 1, NOW), make('b', 600), 0, NOW)
    expect(p.themes.fork).toEqual([2, 1])
    expect([p.tried, p.solved]).toEqual([2, 1])
  })
})

describe('Zug prüfen', () => {
  it('erkennt den besten Zug und lässt jedes Matt gelten', () => {
    const fen = '6k1/5ppp/8/8/8/8/8/R3R1K1 w - - 0 1'
    expect(isRight(fen, 'a1a8', 'a1a8')).toBe(true)
    expect(isRight(fen, 'e1e8', 'a1a8')).toBe(true)
    expect(isRight(fen, 'a1a7', 'a1a8')).toBe(false)
  })
})

describe('Mitgelieferte Sammlung', () => {
  const list = readTactics(raw as unknown as RawTactic[])
  it('ist spielbar, eindeutig beschriftet und deckt jedes Thema ab', () => {
    expect(new Set(list.map((p) => p.id)).size).toBe(list.length)
    for (const t of THEMES) expect(list.filter((p) => p.themes.includes(t.id)).length).toBeGreaterThan(100)
    for (const p of list.filter((_, i) => i % 9 === 0)) {
      const chess = new Chess(p.fen)
      for (const uci of p.moves) chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] })
      expect(p.moves.length % 2).toBe(0)
      if (p.themes.includes('mateIn1') || p.themes.includes('mateIn2')) expect(chess.isCheckmate()).toBe(true)
    }
  })
  it('hat genug leichte Aufgaben für den Anfang', () => {
    expect(list.filter((p) => p.rating < 800).length).toBeGreaterThan(400)
  })
})
