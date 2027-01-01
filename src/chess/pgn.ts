import { Chess } from 'chess.js'
import { findOpening } from './openings'
import { positionKey } from './positionKey'
import type { Color, GameMeta, GameResult, TimeClass } from './types'

export interface ParsedMove {
  san: string
  uci: string
  color: Color
  /** Restzeit in Sekunden nach dem Zug */
  clock?: number
}

export interface ParsedGame {
  headers: Record<string, string>
  moves: ParsedMove[]
  /** fens[0] = Start, fens[i] = nach Halbzug i */
  fens: string[]
}

export const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1'
/** Kennzeichnet Partien gegen die Trainer im PGN-Kopf */
export const TRAINER_EVENT = 'ChessCompanion Trainer'
/** So viele Halbzüge landen als SAN in den Metadaten (für den Zugbaum). */
const TREE_PLIES = 30

/** Zerlegt eine PGN-Datei in einzelne Partien. */
export function splitPgn(text: string): string[] {
  const lines = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split('\n')
  const games: string[] = []
  let current: string[] = []
  let sawMoves = false
  for (const line of lines) {
    const isTag = /^\s*\[\w+\s+"/.test(line)
    if (isTag && sawMoves) {
      games.push(current.join('\n').trim())
      current = []
      sawMoves = false
    }
    if (!isTag && line.trim()) sawMoves = true
    current.push(line)
  }
  games.push(current.join('\n').trim())
  return games.filter(Boolean)
}

export function parseGame(pgn: string): ParsedGame {
  const chess = new Chess()
  chess.loadPgn(pgn)
  const history = chess.history({ verbose: true })
  const headers = Object.fromEntries(Object.entries(chess.getHeaders()).filter(([, v]) => v && v !== '?'))
  const clocks = new Map<string, number>()
  for (const { fen, comment } of chess.getComments()) {
    const m = /\[%clk\s+(\d+):(\d+):(\d+(?:\.\d+)?)\]/.exec(comment ?? '')
    if (m) clocks.set(fen, Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]))
  }
  return {
    headers,
    moves: history.map((m) => ({ san: m.san, uci: m.from + m.to + (m.promotion ?? ''), color: m.color, clock: clocks.get(m.after) })),
    fens: [history[0]?.before ?? headers.FEN ?? START_FEN, ...history.map((m) => m.after)],
  }
}

export function timeClassOf(control: string | undefined): TimeClass {
  if (!control || control === '-' || control === '?') return 'unknown'
  if (/^1\/\d{5,}/.test(control)) return 'daily'
  const m = /^(?:\d+\/)?(\d+)(?:\+(\d+))?/.exec(control)
  if (!m) return 'unknown'
  const seconds = Number(m[1]) + 40 * Number(m[2] ?? 0)
  return seconds < 180 ? 'bullet' : seconds < 600 ? 'blitz' : seconds < 3600 ? 'rapid' : 'classical'
}

function endingOf(termination: string | undefined): string | undefined {
  const t = termination?.toLowerCase() ?? ''
  const table: [string, string][] = [
    ['checkmate', 'Matt'], ['resignation', 'Aufgabe'], ['abandoned', 'Partie verlassen'], ['on time', 'Zeit'], ['time forfeit', 'Zeit'],
    ['timeout vs insufficient', 'Zeit, zu wenig Material'], ['repetition', 'Stellungswiederholung'], ['stalemate', 'Patt'],
    ['insufficient', 'zu wenig Material'], ['50-move', '50-Züge-Regel'], ['agreement', 'Remis vereinbart'],
  ]
  return table.find(([needle]) => t.includes(needle))?.[1]
}

function dateOf(h: Record<string, string>): number {
  const day = /^(\d{4})\.(\d\d)\.(\d\d)$/.exec(h.UTCDate ?? h.Date ?? '')
  if (!day) return 0
  const time = /^(\d\d):(\d\d):(\d\d)/.exec(h.UTCTime ?? '') ?? ['', '12', '0', '0']
  return Date.UTC(+day[1], +day[2] - 1, +day[3], +time[1], +time[2], +time[3])
}

export interface ImportOptions {
  /** Eigene Spielernamen, um die eigene Farbe zu erkennen */
  usernames: string[]
  /** Farbe, falls kein Name passt */
  assumeColor?: Color
  onProgress?: (done: number, total: number) => void
}

export interface ImportedGame {
  meta: GameMeta
  pgn: string
}

export async function buildGame(pgn: string, options: ImportOptions): Promise<ImportedGame> {
  const game = parseGame(pgn)
  if (!game.moves.length) throw new Error('Keine Züge gefunden')
  const h = game.headers
  const opening = await findOpening(game.fens)
  const mine = new Set(options.usernames.map((u) => u.trim().toLowerCase()).filter(Boolean))
  const white = h.White ?? 'Weiß'
  const black = h.Black ?? 'Schwarz'
  const myColor: Color | null = mine.has(white.toLowerCase()) ? 'w' : mine.has(black.toLowerCase()) ? 'b' : (options.assumeColor ?? null)
  const url = h.Link ?? (h.Site?.startsWith('http') ? h.Site : undefined)
  const moveText = game.moves.map((m) => m.san).join(' ')
  const result = (['1-0', '0-1', '1/2-1/2'].includes(h.Result) ? h.Result : '*') as GameResult
  const meta: GameMeta = {
    id: url ?? `pgn-${positionKey([white, black, h.UTCDate ?? h.Date ?? '', h.UTCTime ?? h.Round ?? '', moveText].join('|').replace(/ /g, '_'))}`,
    source: h.Event === TRAINER_EVENT ? 'trainer' : h.Link?.includes('chess.com') ? 'chesscom' : 'pgn',
    url,
    white: { name: white, rating: Number(h.WhiteElo) || undefined },
    black: { name: black, rating: Number(h.BlackElo) || undefined },
    result,
    ending: endingOf(h.Termination) ?? (game.moves.at(-1)!.san.endsWith('#') ? 'Matt' : undefined),
    timeClass: timeClassOf(h.TimeControl),
    timeControl: h.TimeControl ?? '',
    date: dateOf(h),
    myColor,
    eco: opening.eco || h.ECO || '',
    family: opening.family,
    variation: opening.variation,
    plies: game.moves.length,
    opening: game.fens[0] === START_FEN ? game.moves.slice(0, TREE_PLIES).map((m) => m.san).join(' ') : '',
  }
  return { meta, pgn }
}

/** Importiert beliebig viele Partien aus einem PGN-Text; fehlerhafte werden übersprungen und gemeldet. */
export async function importPgn(text: string, options: ImportOptions): Promise<{ games: ImportedGame[]; errors: string[] }> {
  const parts = splitPgn(text)
  const games: ImportedGame[] = []
  const errors: string[] = []
  let lastPause = Date.now()
  for (const [i, pgn] of parts.entries()) {
    try {
      games.push(await buildGame(pgn, options))
    } catch (e) {
      const names = /\[White "(.*?)"\][\s\S]*?\[Black "(.*?)"\]/.exec(pgn)
      errors.push(`Partie ${i + 1}${names ? ` (${names[1]} – ${names[2]})` : ''}: ${e instanceof Error ? e.message : 'nicht lesbar'}`)
    }
    // Dem Browser regelmäßig Luft geben, damit die Oberfläche reagiert.
    if (Date.now() - lastPause > 40) {
      options.onProgress?.(i + 1, parts.length)
      await new Promise((r) => setTimeout(r))
      lastPause = Date.now()
    }
  }
  options.onProgress?.(parts.length, parts.length)
  return { games, errors }
}
