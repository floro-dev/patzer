import { describe, expect, it } from 'vitest'
import { findForkTargets, findPins, findSkewers, hangingPieces, parseBoard, see, sq } from '../src/chess/board'

describe('Statische Abtauschbewertung (SEE)', () => {
  it('erkennt einen ungedeckten Springer', () => {
    const b = parseBoard('4k3/8/8/3n4/8/8/8/3RK3 w - - 0 1')
    expect(see(b, sq('d5'), 'w')).toBe(3)
  })
  it('schlägt keinen gedeckten Springer mit dem Turm', () => {
    const b = parseBoard('4k3/8/4p3/3n4/8/8/8/3RK3 w - - 0 1')
    expect(see(b, sq('d5'), 'w')).toBe(0)
  })
  it('zählt Röntgenangriffe hinter der ersten Figur mit', () => {
    const b = parseBoard('3rk3/8/8/3n4/8/8/3R4/3RK3 w - - 0 1')
    expect(see(b, sq('d5'), 'w')).toBe(3)
  })
  it('lässt gefesselte Figuren nicht mitschlagen', () => {
    // Der Läufer e2 ist durch den Turm e8 an den König gefesselt.
    const b = parseBoard('4r1k1/8/8/8/2n5/8/4B3/4K3 w - - 0 1')
    expect(see(b, sq('c4'), 'w')).toBe(0)
  })
  it('lässt den König keine gedeckte Figur schlagen', () => {
    const b = parseBoard('6k1/8/8/8/8/6b1/5n2/4K3 w - - 0 1')
    expect(see(b, sq('f2'), 'w')).toBe(0)
  })
})

describe('Hängende Figuren', () => {
  it('meldet nur Figuren, die wirklich Material kosten', () => {
    const b = parseBoard('4k3/8/4p3/3n4/8/2N5/8/4K3 b - - 0 1')
    expect(hangingPieces(b, 'b')).toEqual([])
    const c = parseBoard('4k3/8/8/3n4/8/2N5/8/4K3 b - - 0 1')
    expect(hangingPieces(c, 'b').map((h) => h.square)).toEqual([sq('d5')])
  })
})

describe('Gabel, Fesselung, Spieß', () => {
  it('Springergabel auf König und Turm', () => {
    const b = parseBoard('r3k3/2N5/8/8/8/8/8/4K3 b - - 0 1')
    expect(findForkTargets(b, sq('c7')).map((t) => t.type).sort()).toEqual(['k', 'r'])
  })
  it('keine Gabel, wenn der Angreifer einfach geschlagen wird', () => {
    const b = parseBoard('r2qk3/2N5/8/8/8/8/8/4K3 b - - 0 1')
    expect(findForkTargets(b, sq('c7'))).toEqual([])
  })
  it('absolute Fesselung an den König', () => {
    const b = parseBoard('4k3/3n4/8/1B6/8/8/8/4K3 b - - 0 1')
    expect(findPins(b, 'w')).toEqual([{ pinner: sq('b5'), pinned: sq('d7'), behind: sq('e8'), absolute: true }])
  })
  it('relative Fesselung an die Dame', () => {
    const b = parseBoard('3qk3/4p3/5n2/6B1/8/8/8/4K3 b - - 0 1')
    expect(findPins(b, 'w')).toEqual([]) // Bauer e7 steht dazwischen
    const c = parseBoard('3qk3/8/5n2/6B1/8/8/8/4K3 b - - 0 1')
    expect(findPins(c, 'w')[0]).toMatchObject({ pinned: sq('f6'), behind: sq('d8'), absolute: false })
  })
  it('Spieß: König vorn, Dame dahinter', () => {
    const b = parseBoard('4q3/8/8/4k3/8/8/8/K3R3 b - - 0 1')
    expect(findSkewers(b, sq('e1'))).toEqual([{ front: sq('e5'), back: sq('e8') }])
  })
})
