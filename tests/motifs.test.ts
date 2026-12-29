import { describe, expect, it } from 'vitest'
import { sq } from '../src/chess/board'
import { analyzeMove, mateKings } from '../src/chess/motifs'

describe('Motive eines Zugs', () => {
  it('Familienschach: Gabel auf König und Turm samt Materialgewinn', () => {
    const f = analyzeMove('r3k3/8/8/3N4/8/8/8/4K3 w q - 0 1', 'd5c7', ['e8d8', 'c7a8'])!
    expect(f.fork?.targets.map((t) => t.type)).toEqual(['k', 'r'])
    expect(f.material.net).toBe(5)
    expect(f.material.won).toEqual(['r'])
    expect(f.check).toBe(true)
  })
  it('findet beide Könige nur bei Schachmatt', () => {
    expect(mateKings('rn1qkb1r/pp2nQpp/2p1B3/3pp3/4P3/2N4P/PPP2PP1/R1B1K2R b KQkq - 1 10')).toEqual({ winner: sq('e1'), loser: sq('e8') })
    expect(mateKings('rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3')).toEqual({ winner: sq('e8'), loser: sq('e1') })
    expect(mateKings('rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1')).toBeNull()
    expect(mateKings('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1')).toBeNull() // patt
    expect(mateKings('4k3/8/8/8/8/8/4R3/4K3 b - - 0 1')).toBeNull() // nur Schach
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
  it('rechnet lange Abtauschfolgen bis zum ruhigen Ende', () => {
    // Elefantenfalle: Zwischendurch fällt eine Dame, am Ende hat Weiß eine Figur für einen Bauern gegeben.
    const f = analyzeMove('r1bqkb1r/pppn1ppp/5n2/3p2B1/3P4/2N5/PP2PPPP/R2QKBNR w KQkq - 0 6', 'c3d5', ['f6d5', 'g5d8', 'f8b4', 'd1d2', 'b4d2', 'e1d2', 'e8d8', 'e2e4'])!
    expect(f.material.net).toBe(-2)
    expect(f.material).toMatchObject({ won: ['p'], lost: ['n'] })
  })
  it('rettet eine angegriffene Figur', () => {
    const f = analyzeMove('4k3/8/8/4p3/3N4/8/8/4K3 w - - 0 1', 'd4f3', [])!
    expect(f.rescued).toMatchObject({ type: 'n' })
  })
  it('schreibt einen Angriff nur der Figur zu, die wirklich angreift', () => {
    // 3. Lb5+ c6: Der Bauer c6 greift den Läufer an. Der Springer c3 hing schon vorher (Bauer d4).
    const f = analyzeMove('rnbqkbnr/ppp1pppp/8/1B6/3pP3/2N5/PPPP1PPP/R1BQK1NR b KQkq - 1 3', 'c7c6', ['b5c4', 'd4c3'])!
    expect(f.attacks).toMatchObject({ square: sq('b5'), type: 'b' })
    expect(f.alsoHanging).toMatchObject({ square: sq('c3'), type: 'n' })
  })
  it('gibt bei illegalen Zügen null zurück', () => {
    expect(analyzeMove('4k3/8/8/8/8/8/8/4K3 w - - 0 1', 'e1e5', [])).toBeNull()
  })
})
