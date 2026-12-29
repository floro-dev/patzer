import { Chess } from 'chess.js'
import { positionKey } from '../chess/positionKey'
import type { OpeningDef, SetupStep } from './openings'

/** Kompakte Form in training.json: [Zug, Engine-Fortsetzung (UCI), Gewinnchance, Antworten[Gegnerzug, Anteil in %, Knoten]] */
export type RawNode = [san: string, pv: string, win: number, replies: [san: string, share: number, node: RawNode][]]
export type RawTraining = Record<string, RawNode>

/** Eine Stellung, in der du am Zug bist, mit deinem Zug darin. */
export interface TrainingNode {
  /** Gleiche Stellung mit gleichem Zug hat in jeder Eröffnung dieselbe Kennung, gelernt ist also gelernt. */
  key: string
  fen: string
  san: string
  uci: string
  pv: string[]
  /** Anteil der Partien, die hierher führen (0 bis 1) */
  reach: number
  parent: TrainingNode | null
  /** Gegnerzug, der hierher führte */
  opponent: { san: string; uci: string; share: number; mistake: boolean } | null
  children: TrainingNode[]
}

export interface TrainingTree {
  root: TrainingNode
  /** Häufigste Stellungen zuerst */
  nodes: TrainingNode[]
}

/** Baut den Baum aus den Rohdaten. `against` ist der weiße Eröffnungszug, wenn du Schwarz spielst. */
export function buildTree(def: OpeningDef, raw: RawNode): TrainingTree {
  const nodes: TrainingNode[] = []
  const visit = (chess: Chess, [san, pv, , replies]: RawNode, reach: number, parent: TrainingNode | null, opponent: TrainingNode['opponent'], win: number): TrainingNode => {
    const fen = chess.fen()
    const move = chess.move(san)
    const node: TrainingNode = { key: `${positionKey(fen)}:${san}`, fen, san, uci: move.from + move.to + (move.promotion ?? ''), pv: pv ? pv.split(' ') : [], reach, parent, opponent, children: [] }
    nodes.push(node)
    for (const [reply, share, child] of replies) {
      const m = chess.move(reply)
      // Steigt deine Gewinnchance durch den Gegnerzug deutlich, war er ein Fehler.
      const info = { san: reply, uci: m.from + m.to + (m.promotion ?? ''), share, mistake: child[2] - win >= 9 }
      node.children.push(visit(chess, child, (reach * share) / 100, node, info, child[2]))
      chess.undo()
    }
    chess.undo()
    return node
  }
  const chess = new Chess()
  let opponent: TrainingNode['opponent'] = null
  if (def.against) {
    const m = chess.move(def.against)
    opponent = { san: m.san, uci: m.from + m.to, share: 100, mistake: false }
  }
  const root = visit(chess, raw, 1, null, opponent, raw[2])
  const moveNumber = (n: TrainingNode) => Number(n.fen.split(' ')[5])
  return { root, nodes: nodes.sort((a, b) => b.reach - a.reach || moveNumber(a) - moveNumber(b)) }
}

/** Lernstand: noch nie gesehen (undefined), 0 gesehen oder zuletzt falsch, 1 einmal gewusst, 2 sitzt fest */
export type Boxes = Record<string, number>
export const knows = (boxes: Boxes, node: TrainingNode) => (boxes[node.key] ?? 0) >= 1
export const knownCount = (tree: TrainingTree, boxes: Boxes) => tree.nodes.filter((n) => knows(boxes, n)).length

/** Linie vom Anfang über `node`, danach über die häufigsten offenen Antworten bis zum Ende. */
export function lineThrough(node: TrainingNode, boxes: Boxes): TrainingNode[] {
  const line: TrainingNode[] = []
  for (let n: TrainingNode | null = node; n; n = n.parent) line.unshift(n)
  const hasOpen = (n: TrainingNode): boolean => !knows(boxes, n) || n.children.some(hasOpen)
  for (let n = node; n.children.length;) {
    n = n.children.find(hasOpen) ?? n.children[0]
    line.push(n)
  }
  return line
}

/** Alles, was schon einmal dran war: Wackeliges zuerst, sonst das Häufigste. */
export function practiced(tree: TrainingTree, boxes: Boxes): TrainingNode[] {
  const seen = tree.nodes.filter((n) => boxes[n.key] !== undefined)
  return [...seen.filter((n) => !knows(boxes, n)), ...seen.filter((n) => knows(boxes, n))]
}

/**
 * Nächste Übungslinie: Zuerst kommt, was schon gezeigt wurde, aber noch nicht sitzt, dann Neues, jeweils das Häufigste
 * zuerst. Von dort geht es über die häufigsten offenen Antworten weiter bis ans Ende der Linie.
 */
export function nextLine(tree: TrainingTree, boxes: Boxes, random: () => number = Math.random): TrainingNode[] {
  const open = tree.nodes.filter((n) => !knows(boxes, n))
  const target = open.find((n) => boxes[n.key] === 0) ?? open[0]
  if (target) return lineThrough(target, boxes)
  const line: TrainingNode[] = []
  // Alles gelernt: zufällige Wiederholung, so verteilt wie im echten Leben.
  for (let n: TrainingNode | undefined = tree.root; n;) {
    line.push(n)
    const total: number = n.children.reduce((s, c) => s + c.opponent!.share, 0)
    let pick = random() * total
    n = n.children.find((c) => (pick -= c.opponent!.share) < 0)
  }
  return line
}

/** `false` heißt: falsch oder nur mit Hilfe. */
export const review = (boxes: Boxes, node: TrainingNode, right: boolean): Boxes => ({ ...boxes, [node.key]: right ? Math.min(2, (boxes[node.key] ?? 0) + 1) : 0 })

export interface SetupPosition {
  step: SetupStep
  fen: string
  uci: string
  /** Stellung nach dem eigenen Zug und einer eventuellen Antwort */
  after: string
  reply?: string
}

/** Lässt den Gegner aussetzen, damit du mehrere Züge hintereinander machen kannst. */
export function passTurn(fen: string): string {
  const parts = fen.split(' ')
  parts[1] = parts[1] === 'w' ? 'b' : 'w'
  parts[3] = '-'
  return parts.join(' ')
}

/** Spielt den idealen Aufbau durch und liefert zu jedem Schritt die Stellung. */
export function setupPositions(def: OpeningDef): SetupPosition[] {
  const start = new Chess()
  for (const san of def.setupStart ?? []) start.move(san)
  let fen = start.turn() === def.color ? start.fen() : passTurn(start.fen())
  return def.setup.map((step) => {
    const chess = new Chess(fen)
    const move = chess.move(step.san)
    const before = fen
    let reply: string | undefined
    if (step.reply) {
      const r = chess.move(step.reply)
      reply = r.from + r.to
      fen = chess.fen()
    } else fen = passTurn(chess.fen())
    return { step, fen: before, uci: move.from + move.to, after: fen, reply }
  })
}
