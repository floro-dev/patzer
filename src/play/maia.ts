import type { Chess, Move } from 'chess.js'
import { parseBoard } from '../chess/board'
import type { PieceType } from '../chess/types'

/**
 * Maia (https://github.com/CSSLab/maia-chess) ist ein kleines neuronales Netz, das gelernt hat, welche Züge Menschen spielen.
 * Hier wird nur seine Zugvorhersage berechnet, in reinem JavaScript. Die Gewichte erzeugt scripts/build-maia.py.
 */
const WIDTH = 64
const BLOCKS = 6
const SQUEEZE = 8
const POLICY = 80

interface Conv {
  inputs: number
  outputs: number
  /** Ausgabe × Eingabe × 9 */
  weights: Float32Array
  bias: Float32Array
}
interface Squeeze {
  w1: Float32Array
  b1: Float32Array
  w2: Float32Array
  b2: Float32Array
}
export interface Maia {
  input: Conv
  blocks: { a: Conv; b: Conv; se: Squeeze }[]
  policy1: Conv
  policy2: Conv
}

export function readMaia(buffer: ArrayBuffer): Maia {
  let at = 0
  // Die Gewichte sind nicht an Vierer-Grenzen ausgerichtet, deshalb kopieren.
  const floats = (n: number) => new Float32Array(buffer.slice(at, (at += n * 4)))
  const conv = (inputs: number, outputs: number): Conv => {
    const scale = floats(outputs)
    const bias = floats(outputs)
    const raw = new Int8Array(buffer, at, outputs * inputs * 9)
    at += raw.length
    const weights = new Float32Array(raw.length)
    for (let i = 0; i < raw.length; i++) weights[i] = raw[i] * scale[Math.floor(i / (inputs * 9))]
    return { inputs, outputs, weights, bias }
  }
  const input = conv(112, WIDTH)
  const blocks = Array.from({ length: BLOCKS }, () => ({
    a: conv(WIDTH, WIDTH), b: conv(WIDTH, WIDTH),
    se: { w1: floats(WIDTH * SQUEEZE), b1: floats(SQUEEZE), w2: floats(SQUEEZE * WIDTH * 2), b2: floats(WIDTH * 2) },
  }))
  const net = { input, blocks, policy1: conv(WIDTH, WIDTH), policy2: conv(WIDTH, POLICY) }
  if (at !== buffer.byteLength) throw new Error('Die Maia-Datei ist beschädigt.')
  return net
}

/** 3×3-Faltung auf 8×8 Feldern. Ebenen ohne Inhalt werden übersprungen, davon gibt es am Eingang viele. */
function convolve(x: Float32Array, { inputs, outputs, weights, bias }: Conv): Float32Array {
  // Ein leerer Rand ringsum spart die Abfrage an den Brettkanten.
  const padded = new Float32Array(inputs * 100)
  const used: number[] = []
  for (let c = 0; c < inputs; c++) {
    let any = false
    for (let s = 0; s < 64; s++) {
      const v = x[c * 64 + s]
      if (v !== 0) any = true
      padded[c * 100 + 11 + (s >> 3) * 10 + (s & 7)] = v
    }
    if (any) used.push(c)
  }
  const out = new Float32Array(outputs * 64)
  for (let o = 0; o < outputs; o++) {
    const row = out.subarray(o * 64, o * 64 + 64).fill(bias[o])
    for (const c of used) {
      const w = (o * inputs + c) * 9
      const [w0, w1, w2, w3, w4, w5, w6, w7, w8] = [weights[w], weights[w + 1], weights[w + 2], weights[w + 3], weights[w + 4], weights[w + 5], weights[w + 6], weights[w + 7], weights[w + 8]]
      for (let s = 0, p = c * 100; s < 64; s++) {
        const q = p + (s >> 3) * 10 + (s & 7)
        row[s] += w0 * padded[q] + w1 * padded[q + 1] + w2 * padded[q + 2] + w3 * padded[q + 10] + w4 * padded[q + 11] + w5 * padded[q + 12] + w6 * padded[q + 20] + w7 * padded[q + 21] + w8 * padded[q + 22]
      }
    }
  }
  return out
}
const relu = (x: Float32Array) => { for (let i = 0; i < x.length; i++) if (x[i] < 0) x[i] = 0; return x }

/** Gewichtet die Kanäle nach ihrem Mittelwert über das ganze Brett. */
function squeeze(x: Float32Array, { w1, b1, w2, b2 }: Squeeze) {
  const hidden = b1.slice()
  for (let c = 0; c < WIDTH; c++) {
    let mean = 0
    for (let s = 0; s < 64; s++) mean += x[c * 64 + s]
    for (let h = 0; h < SQUEEZE; h++) hidden[h] += (w1[h * WIDTH + c] * mean) / 64
  }
  relu(hidden)
  const out = b2.slice()
  for (let o = 0; o < out.length; o++) for (let h = 0; h < SQUEEZE; h++) out[o] += w2[o * SQUEEZE + h] * hidden[h]
  for (let c = 0; c < WIDTH; c++) {
    const gain = 1 / (1 + Math.exp(-out[c]))
    for (let s = 0; s < 64; s++) x[c * 64 + s] = x[c * 64 + s] * gain + out[WIDTH + c]
  }
}

function forward(net: Maia, planes: Float32Array): Float32Array {
  let x = relu(convolve(planes, net.input))
  for (const { a, b, se } of net.blocks) {
    const y = convolve(relu(convolve(x, a)), b)
    squeeze(y, se)
    for (let i = 0; i < y.length; i++) y[i] += x[i]
    x = relu(y)
  }
  return convolve(relu(convolve(x, net.policy1)), net.policy2)
}

const PIECES: PieceType[] = ['p', 'n', 'b', 'r', 'q', 'k']

/** Die letzten acht Stellungen aus Sicht der Seite am Zug, bei Schwarz gespiegelt. `fens` endet mit der aktuellen Stellung. */
export function encode(fens: string[]): Float32Array {
  const x = new Float32Array(112 * 64)
  const [, turn, castling, , fifty] = fens.at(-1)!.split(' ')
  const flip = turn === 'b' ? 56 : 0
  const key = (fen: string) => fen.split(' ').slice(0, 4).join(' ')
  for (let h = 0; h < 8 && h < fens.length; h++) {
    const i = fens.length - 1 - h
    parseBoard(fens[i]).forEach((p, s) => { if (p) x[(h * 13 + PIECES.indexOf(p.type) + (p.color === turn ? 0 : 6)) * 64 + (s ^ flip)] = 1 })
    if (fens.slice(0, i).some((f) => key(f) === key(fens[i]))) x.fill(1, (h * 13 + 12) * 64, (h * 13 + 13) * 64)
  }
  const fill = (plane: number, value: number) => x.fill(value, plane * 64, plane * 64 + 64)
  const [K, Q, k, q] = flip ? ['k', 'q', 'K', 'Q'] : ['K', 'Q', 'k', 'q']
  if (castling.includes(Q)) fill(104, 1)
  if (castling.includes(K)) fill(105, 1)
  if (castling.includes(q)) fill(106, 1)
  if (castling.includes(k)) fill(107, 1)
  if (flip) fill(108, 1)
  fill(109, Number(fifty))
  fill(111, 1)
  return x
}

/** N, NO, O, SO, S, SW, W, NW in der Zählweise des Netzes */
const QUEEN = ['0,1', '1,1', '1,0', '1,-1', '0,-1', '-1,-1', '-1,0', '-1,1']
const KNIGHT = ['1,2', '2,1', '2,-1', '1,-2', '-1,-2', '-2,-1', '-2,1', '-1,2']

/** Stelle eines Zugs in der Ausgabe des Netzes. Rochade zählt dort als „König schlägt eigenen Turm“. */
function policyIndex(m: Move): number {
  const black = m.color === 'b'
  const at = (square: string) => [square.charCodeAt(0) - 97, black ? 8 - Number(square[1]) : Number(square[1]) - 1]
  const [fx, fy] = at(m.from)
  const [x, ty] = at(m.to)
  const tx = m.isKingsideCastle() ? 7 : m.isQueensideCastle() ? 0 : x
  const [dx, dy] = [tx - fx, ty - fy]
  const from = fy * 8 + fx
  // Umwandlung in einen Springer läuft bei den normalen Zügen mit.
  if (m.promotion && m.promotion !== 'n') return (64 + (dx + 1) * 3 + 'rbq'.indexOf(m.promotion)) * 64 + from
  const knight = KNIGHT.indexOf(`${dx},${dy}`)
  if (knight >= 0) return (56 + knight) * 64 + from
  return (QUEEN.indexOf(`${Math.sign(dx)},${Math.sign(dy)}`) * 7 + Math.max(Math.abs(dx), Math.abs(dy)) - 1) * 64 + from
}

/** Wie wahrscheinlich ein Mensch jeden der legalen Züge spielt, in derselben Reihenfolge. Summe 1. */
export function predict(net: Maia, fens: string[], legal: Move[]): number[] {
  const out = forward(net, encode(fens))
  const raw = legal.map((m) => out[policyIndex(m)])
  const top = Math.max(...raw)
  const weights = raw.map((v) => Math.exp(v - top))
  const sum = weights.reduce((a, b) => a + b, 0)
  return weights.map((w) => w / sum)
}

/** Alle Stellungen einer Partie, älteste zuerst, wie `predict` sie braucht */
export const fensOf = (chess: Chess): string[] => {
  const history = chess.history({ verbose: true })
  return history.length ? [history[0].before, ...history.map((m) => m.after)] : [chess.fen()]
}
