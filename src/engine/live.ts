import { useEffect, useState } from 'react'
import { Chess } from 'chess.js'
import type { PositionEval } from '../chess/types'
import { terminalEval } from './analyzeGame'
import { Engine } from './engine'

/** Eigene Engine für Eingaben des Nutzers, damit sie nicht auf die Warteschlange wartet. */
export const liveEngine = new Engine()

export function evaluateNow(fen: string, depth: number, movetime: number, signal?: AbortSignal): Promise<PositionEval> {
  const over = terminalEval(new Chess(fen))
  return over ? Promise.resolve(over) : liveEngine.evaluate(fen, { depth, movetime }, signal)
}

/** Laufende Bewertung einer Stellung; `null` schaltet ab. */
export function useLiveEval(fen: string | null): PositionEval | null {
  const [state, setState] = useState<{ fen: string; value: PositionEval } | null>(null)
  useEffect(() => {
    if (!fen) return
    const over = terminalEval(new Chess(fen))
    if (over) return setState({ fen, value: over })
    const abort = new AbortController()
    const update = (value: PositionEval) => setState({ fen, value })
    liveEngine.evaluate(fen, { depth: 18, movetime: 4000 }, abort.signal, update).then(update, () => {})
    return () => abort.abort()
  }, [fen])
  return state && state.fen === fen ? state.value : null
}
