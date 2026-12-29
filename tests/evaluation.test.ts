import { describe, expect, it } from 'vitest'
import { classifyMove, formatScore, gameAccuracy, isSacrifice, winChance } from '../src/chess/evaluation'

const base = {
  isBook: false, isBest: false, legalMoves: 30, before: { cp: 0 }, after: { cp: 0 }, second: { cp: -10 },
  mover: 'w' as const, sacrifice: false, obviousCapture: false, previous: undefined,
}

describe('Gewinnchance', () => {
  it('ist symmetrisch und begrenzt', () => {
    expect(winChance({ cp: 0 }, 'w')).toBe(50)
    expect(winChance({ cp: 200 }, 'w') + winChance({ cp: 200 }, 'b')).toBeCloseTo(100)
    expect(winChance({ mate: 3 }, 'w')).toBe(100)
    expect(winChance({ mate: -3 }, 'w')).toBe(0)
    expect(winChance({ over: 'b' }, 'b')).toBe(100)
    expect(winChance({ over: 'draw' }, 'b')).toBe(50)
  })
})

describe('Zugkategorien', () => {
  it('Buch schlägt alles', () => expect(classifyMove({ ...base, isBook: true, after: { cp: -400 } })).toBe('book'))
  it('bester Zug', () => expect(classifyMove({ ...base, isBest: true })).toBe('best'))
  it('Abstufung nach verlorener Gewinnchance', () => {
    expect(classifyMove({ ...base, after: { cp: -10 } })).toBe('excellent')
    expect(classifyMove({ ...base, after: { cp: -40 } })).toBe('good')
    expect(classifyMove({ ...base, after: { cp: -80 } })).toBe('inaccuracy')
    expect(classifyMove({ ...base, after: { cp: -160 } })).toBe('mistake')
    expect(classifyMove({ ...base, after: { cp: -400 } })).toBe('blunder')
  })
  it('gilt für Schwarz spiegelbildlich', () => {
    expect(classifyMove({ ...base, mover: 'b', second: { cp: 10 }, after: { cp: 400 } })).toBe('blunder')
  })
  it('einziger guter Zug ist großartig, ein Rückschlag nicht', () => {
    expect(classifyMove({ ...base, isBest: true, second: { cp: -300 } })).toBe('great')
    expect(classifyMove({ ...base, isBest: true, second: { cp: -300 }, obviousCapture: true })).toBe('best')
  })
  it('gutes Opfer ist brillant, aber nicht in längst gewonnener Stellung', () => {
    expect(classifyMove({ ...base, isBest: true, sacrifice: true, before: { cp: 150 }, after: { cp: 150 }, second: { cp: 20 } })).toBe('brilliant')
    expect(classifyMove({ ...base, isBest: true, sacrifice: true, before: { cp: 1200 }, after: { cp: 1200 }, second: { cp: 1100 } })).toBe('best')
  })
  it('nicht bestrafter Gegnerfehler ist eine verpasste Chance', () => {
    expect(classifyMove({ ...base, before: { cp: 350 }, after: { cp: 20 }, second: { cp: 0 }, previous: 'blunder' })).toBe('miss')
    expect(classifyMove({ ...base, before: { mate: 2 }, after: { cp: 100 }, second: { cp: 90 }, previous: 'best' })).toBe('miss')
  })
  it('lobt keinen Zug, der ein vermeidbares Matt zulässt, auch nicht in verlorener Stellung', () => {
    const lost = { ...base, before: { cp: -1300 }, second: { cp: -1400 } }
    expect(classifyMove({ ...lost, after: { mate: -1 } })).toBe('blunder')
    expect(classifyMove({ ...lost, after: { mate: -3 } })).toBe('mistake')
    expect(classifyMove({ ...lost, after: { mate: -9 } })).toBe('inaccuracy')
  })
  it('unterscheidet bei unabwendbarem Matt zwischen Durchhalten und Verkürzen', () => {
    const doomed = { ...base, before: { mate: -3 }, second: { mate: -2 } }
    expect(classifyMove({ ...doomed, after: { mate: -1 } })).toBe('mistake')
    expect(classifyMove({ ...doomed, after: { mate: -2 } })).toBe('inaccuracy')
    expect(classifyMove({ ...doomed, after: { mate: -3 } })).toBe('best')
    expect(classifyMove({ ...doomed, isBest: true, sacrifice: true, after: { mate: -3 } })).toBe('best')
  })
  it('lobt keinen Zug, der in verlorener Stellung noch Material einstellt', () => {
    expect(classifyMove({ ...base, before: { cp: -900 }, after: { cp: -1400 } })).toBe('inaccuracy')
    expect(classifyMove({ ...base, before: { cp: 1400 }, after: { cp: 900 } })).toBe('good')
  })
  it('ein einziger legaler Zug ist nie ein Geniestreich', () => {
    expect(classifyMove({ ...base, isBest: true, legalMoves: 1, second: undefined })).toBe('best')
  })
})

describe('Opfer', () => {
  it('Läuferopfer auf h7 zählt, ein normaler Abtausch nicht', () => {
    expect(isSacrifice('rnbq1rk1/pppnbppp/4p3/3pP3/3P4/2NB1N2/PPP2PPP/R1BQK2R w KQ - 0 7', 'd3h7')).toBe(true)
    expect(isSacrifice('r1bqkbnr/pppp1ppp/2n5/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 0 1', 'b5c6')).toBe(false)
  })
})

describe('Genauigkeit', () => {
  it('fehlerfreies Spiel liegt nahe 100, Patzer ziehen nur die eigene Seite herunter', () => {
    const flat = gameAccuracy([50, 50, 50, 50, 50, 50, 50, 50, 50])
    expect(flat.w).toBeGreaterThan(99)
    expect(flat.b).toBeGreaterThan(99)
    const blunder = gameAccuracy([50, 50, 50, 10, 10, 10, 10, 10, 10])
    expect(blunder.w).toBeLessThan(80)
    expect(blunder.b).toBeGreaterThan(99)
  })
})

describe('Anzeige', () => {
  it('formatiert deutsch', () => {
    expect(formatScore({ cp: 134 })).toBe('+1,3')
    expect(formatScore({ cp: -5 })).toBe('−0,1')
    expect(formatScore({ cp: 0 })).toBe('0,0')
    expect(formatScore({ mate: -4 })).toBe('−M4')
    expect(formatScore({ over: 'w' })).toBe('1–0')
  })
})
