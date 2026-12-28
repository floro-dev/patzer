import { describe, expect, it } from 'vitest'
import { sq } from '../src/chess/board'
import { analyzeMove } from '../src/chess/motifs'

describe('Motive eines Zugs', () => {
  it('Familienschach: Gabel auf König und Turm samt Materialgewinn', () => {
    const f = analyzeMove('r3k3/8/8/3N4/8/8/8/4K3 w q - 0 1', 'd5c7', ['e8d8', 'c7a8'])!
    expect(f.fork?.targets.map((t) => t.type)).toEqual(['k', 'r'])
    expect(f.material.net).toBe(5)
    expect(f.material.won).toEqual(['r'])
    expect(f.check).toBe(true)
  })
  it('Grundreihenmatt', () => {
    const f = analyzeMove('6k1/5ppp/8/8/8/8/8/3RK3 w - - 0 1', 'd1d8', [])!
    expect(f.mate).toBe('backRank')
  })
  it('Drohung: Grundreihenmatt im nächsten Zug', () => {
    const f = analyzeMove('6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1', 'a1d1', [])!
    expect(f.mateThreat).toMatchObject({ san: 'Rd8#', pattern: 'backRank' })
  })
  it('ersticktes Matt', () => {
    const f = analyzeMove('6rk/6pp/8/6N1/8/8/8/6K1 w - - 0 1', 'g5f7', [])!
    expect(f.mate).toBe('smothered')
  })
  it('neue Fesselung', () => {
    const f = analyzeMove('rnbqkb1r/ppp1pppp/5n2/3p4/3P4/8/PPP1PPPP/RNBQKBNR w KQkq - 0 1', 'c1g5', [])!
    expect(f.pin).toBeUndefined() // e7 steht noch davor
    const g = analyzeMove('rnbqk2r/ppp2ppp/4pn2/3p4/3P4/8/PPP1PPPP/RNBQKBNR w KQkq - 0 1', 'c1g5', [])!
    expect(g.pin).toMatchObject({ pinned: sq('f6'), behind: sq('d8') })
  })
  it('Abzugsangriff auf die Dame', () => {
    // Läufer d3 zieht mit Schach auf h7 weg, der Turm d1 greift die Dame d8 an.
    const f = analyzeMove('3q2k1/6pp/8/8/8/3B4/8/3R2K1 w - - 0 1', 'd3h7', ['g8h7', 'd1d8'])!
    expect(f.discovered).toMatchObject({ target: sq('d8'), slider: sq('d1') })
    expect(f.material.won).toEqual(['q', 'p'])
    expect(f.material.lost).toEqual(['b'])
  })
  it('stellt die gezogene Figur ein', () => {
    const f = analyzeMove('4k3/8/4p3/8/8/2N5/8/4K3 w - - 0 1', 'c3d5', ['e6d5'])!
    expect(f.hanging[0]).toMatchObject({ square: sq('d5'), type: 'n' })
    expect(f.material.net).toBe(-3)
  })
  it('ein Abtausch ist kein Materialgewinn', () => {
    const f = analyzeMove('4k3/8/4p3/3n4/8/2N5/8/4K3 w - - 0 1', 'c3d5', ['e6d5'])!
    expect(f.material.net).toBe(0)
  })
  it('rettet eine angegriffene Figur', () => {
    const f = analyzeMove('4k3/8/8/4p3/3N4/8/8/4K3 w - - 0 1', 'd4f3', [])!
    expect(f.rescued).toMatchObject({ type: 'n' })
  })
  it('gibt bei illegalen Zügen null zurück', () => {
    expect(analyzeMove('4k3/8/8/8/8/8/8/4K3 w - - 0 1', 'e1e5', [])).toBeNull()
  })
})
