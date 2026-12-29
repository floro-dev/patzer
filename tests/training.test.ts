import { Chess } from 'chess.js'
import { describe, expect, it } from 'vitest'
import { inCheck, parseBoard, see, sq } from '../src/chess/board'
import { other } from '../src/chess/types'
import { OPENINGS, openingById } from '../src/training/openings'
import { parseRoute, href } from '../src/router'
import { buildTree, knownCount, lineThrough, nextLine, practiced, review, setupPositions, type Boxes, type RawNode } from '../src/training/tree'

describe.each(OPENINGS.map((o) => [o.name, o] as const))('Aufbau %s', (_, def) => {
  it('besteht aus legalen Zügen, ohne Material einzustellen', () => {
    const steps = setupPositions(def)
    expect(steps.length).toBeGreaterThanOrEqual(7)
    for (const s of steps) {
      expect(new Chess(s.fen).turn()).toBe(def.color)
      const board = parseBoard(s.after)
      expect(inCheck(board, def.color), s.step.san).toBe(false)
      expect(inCheck(board, other(def.color)), s.step.san).toBe(false)
      // Nach einem Gegenzug bist du selbst dran und kannst eine angegriffene Figur noch wegziehen.
      if (!s.reply) expect(see(board, sq(s.uci.slice(2, 4)), other(def.color)), `${s.step.san} hängt`).toBe(0)
    }
  })
  it('festgelegte Züge sind legal und passen zur Farbe', () => {
    for (const [path, san] of Object.entries(def.steer)) {
      const chess = new Chess()
      for (const m of path.split(' ').filter(Boolean)) chess.move(m)
      expect(chess.turn(), path).toBe(def.color)
      expect(() => chess.move(san), `${path} → ${san}`).not.toThrow()
    }
    if (def.color === 'b') expect(def.steer[def.against!]).toBeDefined()
    else expect(def.steer['']).toBeDefined()
  })
})

describe('Übungslinien', () => {
  // 1. d4 d5 (60 %) 2. c4 … / 1… Nf6 (30 %) 2. c4 … / 1… e5 (10 %, Fehler) 2. dxe5
  const raw: RawNode = ['d4', 'd2d4 d7d5', 52, [
    ['d5', 60, ['c4', 'c2c4', 53, [['e6', 50, ['Nc3', 'b1c3', 54, []]], ['dxc4', 20, ['e4', 'e2e4', 55, []]]]]],
    ['Nf6', 30, ['c4', 'c2c4', 53, []]],
    ['e5', 10, ['dxe5', 'd4e5', 66, []]],
  ]]
  const tree = buildTree(openingById('damengambit')!, raw)
  const names = (line: { san: string }[]) => line.map((n) => n.san)

  it('ordnet Stellungen nach Häufigkeit und erkennt Gegnerfehler', () => {
    expect(tree.nodes.map((n) => [n.san, Math.round(n.reach * 100)])).toEqual([['d4', 100], ['c4', 60], ['c4', 30], ['Nc3', 30], ['e4', 12], ['dxe5', 10]])
    expect(tree.nodes.find((n) => n.san === 'dxe5')!.opponent!.mistake).toBe(true)
    expect(tree.nodes.find((n) => n.san === 'Nc3')!.opponent!.mistake).toBe(false)
  })
  it('beginnt mit der häufigsten Linie und arbeitet sich zu seltenen vor', () => {
    let boxes: Boxes = {}
    const first = nextLine(tree, boxes)
    expect(names(first)).toEqual(['d4', 'c4', 'Nc3'])
    for (const n of first) boxes = review(review(boxes, n, false), n, true) // gezeigt, dann gewusst
    expect(knownCount(tree, boxes)).toBe(3)
    expect(nextLine(tree, boxes).at(-1)!.opponent!.san).toBe('Nf6')
  })
  it('holt Falsches zuerst zurück', () => {
    const wrong = tree.nodes.find((n) => n.san === 'e4')!
    expect(nextLine(tree, { [wrong.key]: 0 }).at(-1)).toBe(wrong)
  })
  it('wiederholt gemischt, wenn alles sitzt', () => {
    const boxes = Object.fromEntries(tree.nodes.map((n) => [n.key, 2]))
    expect(names(nextLine(tree, boxes, () => 0.99))).toEqual(['d4', 'dxe5'])
    expect(names(nextLine(tree, boxes, () => 0))).toEqual(['d4', 'c4', 'Nc3'])
  })
  it('führt gezielt zu einer schon geübten Stellung und von dort weiter', () => {
    const [d4, c4] = tree.nodes
    const nc3 = tree.nodes.find((n) => n.san === 'Nc3')!
    const boxes: Boxes = { [d4.key]: 2, [c4.key]: 1, [nc3.key]: 1 }
    expect(names(lineThrough(c4, boxes))).toEqual(['d4', 'c4', 'e4']) // e4 ist dahinter noch offen
    expect(names(lineThrough(nc3, boxes))).toEqual(['d4', 'c4', 'Nc3'])
  })
  it('listet Geübtes, Wackeliges zuerst, und lässt Neues weg', () => {
    const [d4, c4] = tree.nodes
    expect(practiced(tree, {})).toEqual([])
    expect(names(practiced(tree, { [d4.key]: 2, [c4.key]: 0 }))).toEqual(['c4', 'd4'])
  })
  it('Adresse einer Stellung übersteht Sonderzeichen im Zug', () => {
    const key = 'abc123:Qxf7+'
    expect(parseRoute(href.replies('london', key))).toEqual({ view: 'replies', id: 'london', from: key })
    expect(parseRoute(href.positions('london'))).toEqual({ view: 'positions', id: 'london' })
    expect(parseRoute(href.replies('london'))).toEqual({ view: 'replies', id: 'london', from: undefined })
  })
  it('Lernstand steigt bis 2 und fällt nach einem Fehler auf 0', () => {
    const n = tree.root
    let b: Boxes = {}
    b = review(b, n, false); expect(b[n.key]).toBe(0)
    b = review(review(review(b, n, true), n, true), n, true); expect(b[n.key]).toBe(2)
    expect(review(b, n, false)[n.key]).toBe(0)
  })
})

describe('Fertige Trainingsdaten', async () => {
  const data = (await import('../src/data/training.json')).default as unknown as Record<string, RawNode>
  it.each(OPENINGS.map((o) => [o.name, o] as const))('%s: vollständig, legal und ohne schlechte Empfehlung', (_, def) => {
    const tree = buildTree(def, data[def.id]) // wirft bei illegalen Zügen
    expect(tree.nodes.length).toBeGreaterThanOrEqual(40)
    expect(new Set(tree.nodes.map((n) => n.fen.split(' ')[1]))).toEqual(new Set([def.color]))
    expect(tree.root.san).toBe(def.steer[def.against ?? ''])
    for (const n of tree.nodes) {
      expect(n.pv[0], n.key).toBe(n.uci)
      expect(n.children.reduce((s, c) => s + c.opponent!.share, 0)).toBeLessThanOrEqual(102)
    }
    const check = ([san, , win, replies]: RawNode, before: number) => {
      // Kein eigener Zug darf die Stellung kippen: Sie bleibt mindestens spielbar.
      expect(win, `${def.id} ${san}`).toBeGreaterThanOrEqual(def.color === 'w' ? 44 : 36)
      expect(before - win, `${def.id} ${san}`).toBeLessThanOrEqual(12)
      replies.forEach(([, , child]) => check(child, win))
    }
    check(data[def.id], data[def.id][2])
  })
})
