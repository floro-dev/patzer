import { Chess } from 'chess.js'
import { tryMove } from '../chess/motifs'
import { buildGame, TRAINER_EVENT, type ImportedGame } from '../chess/pgn'
import type { Color, GameResult } from '../chess/types'
import type { Animal } from '../trainer/Figure'

/** Eine Partie gegen einen der Trainer. Alles Weitere ergibt sich aus den Zügen. */
export interface PlayedGame {
  animal: Animal
  elo: number
  /** Farbe des Nutzers */
  me: Color
  moves: string[]
  startedAt: number
  /** Wer aufgegeben hat */
  resigned?: Color
  /** Kennung in der Partienliste, sobald gespeichert */
  savedAs?: string
}

export type Ending = 'Matt' | 'Aufgabe' | 'Patt' | 'Stellungswiederholung' | 'zu wenig Material' | '50-Züge-Regel'
/** Schlüsselwörter, an denen der PGN-Import das Ende erkennt */
const TERMINATION: Record<Ending, string> = {
  Matt: 'checkmate', Aufgabe: 'resignation', Patt: 'stalemate', Stellungswiederholung: 'repetition', 'zu wenig Material': 'insufficient material', '50-Züge-Regel': '50-move rule',
}

export interface PlayState {
  /** Mit Vorgeschichte, damit Stellungswiederholungen auffallen */
  chess: Chess
  fen: string
  last?: string
  sans: string[]
  turn: Color
  end: { reason: Ending; winner: Color | null } | null
}

export function stateOf(game: PlayedGame): PlayState {
  const chess = new Chess()
  const sans: string[] = []
  for (const uci of game.moves) sans.push(tryMove(chess, uci)!.san)
  const turn = chess.turn()
  const other = turn === 'w' ? 'b' : 'w'
  const end = game.resigned ? { reason: 'Aufgabe' as const, winner: game.resigned === 'w' ? ('b' as const) : ('w' as const) }
    : chess.isCheckmate() ? { reason: 'Matt' as const, winner: other as Color }
      : chess.isStalemate() ? { reason: 'Patt' as const, winner: null }
        : chess.isInsufficientMaterial() ? { reason: 'zu wenig Material' as const, winner: null }
          : chess.isThreefoldRepetition() ? { reason: 'Stellungswiederholung' as const, winner: null }
            : chess.isDrawByFiftyMoves() ? { reason: '50-Züge-Regel' as const, winner: null } : null
  return { chess, fen: chess.fen(), last: game.moves.at(-1), sans, turn, end }
}

/** Nimmt den letzten eigenen Zug zurück, samt der Antwort darauf, falls es schon eine gab. */
export function takeBack(game: PlayedGame): PlayedGame {
  const turn: Color = game.moves.length % 2 === 0 ? 'w' : 'b'
  const count = turn === game.me ? 2 : 1
  return game.moves.length < count ? game : { ...game, moves: game.moves.slice(0, -count) }
}

/** Macht aus der gespielten Partie eine normale Partie für Liste, Analyse und Aufgaben. */
export async function toLibrary(game: PlayedGame, trainerName: string, myName: string): Promise<ImportedGame> {
  const { chess, end } = stateOf(game)
  const names = { [game.me]: myName, [game.me === 'w' ? 'b' : 'w']: trainerName } as Record<Color, string>
  const date = new Date(game.startedAt).toISOString()
  const result: GameResult = !end ? '*' : end.winner === 'w' ? '1-0' : end.winner === 'b' ? '0-1' : '1/2-1/2'
  const headers: Record<string, string> = {
    Event: TRAINER_EVENT, White: names.w, Black: names.b, UTCDate: date.slice(0, 10).replace(/-/g, '.'), UTCTime: date.slice(11, 19),
    [game.me === 'w' ? 'BlackElo' : 'WhiteElo']: String(game.elo), TimeControl: '-', Result: result, ...(end && { Termination: TERMINATION[end.reason] }),
  }
  for (const [k, v] of Object.entries(headers)) chess.setHeader(k, v)
  return buildGame(chess.pgn(), { usernames: [myName], assumeColor: game.me })
}
