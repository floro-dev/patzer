import { useEffect, useState } from 'react'
import { findOpening, type OpeningInfo } from '../chess/openings'
import { parseGame, type ParsedGame } from '../chess/pgn'
import type { GameAnalysis, GameMeta, PositionEval } from '../chess/types'
import { getPgn } from '../data/db'
import { analyzeNow, library, loadAnalysis, queue } from '../data/library'

export interface LoadedGame {
  meta: GameMeta
  game: ParsedGame
  opening: OpeningInfo
  analysis: GameAnalysis | null
  /** Es wird noch nachgesehen, ob schon eine Analyse gespeichert ist */
  checking: boolean
  /** Fortschritt der laufenden Analyse von 0 bis 1 */
  progress: number
  /** Bisher bewertete Stellungen, während der Analyse mit Lücken */
  evals: PositionEval[]
  analysisError: string | null
  reanalyze: () => void
}

const MISSING = 'Diese Partie ist nicht auf diesem Gerät gespeichert.'

/** Lädt eine Partie samt Analyse und startet Stockfish, falls sie noch nicht analysiert ist. */
export function useGame(id: string): { loaded: LoadedGame | null; problem: string | null } {
  const { ready, games } = library.use()
  const { current, error } = queue.use()
  const meta = games.find((g) => g.id === id)
  const [parsed, setParsed] = useState<{ id: string; game: ParsedGame; opening: OpeningInfo } | null>(null)
  const [analysis, setAnalysis] = useState<GameAnalysis | null>(null)
  const [checked, setChecked] = useState<string | null>(null)
  const [problem, setProblem] = useState<string | null>(null)

  useEffect(() => {
    let live = true
    setProblem(null)
    void (async () => {
      const pgn = await getPgn(id)
      if (!pgn) throw new Error(MISSING)
      const game = parseGame(pgn)
      const opening = await findOpening(game.fens)
      if (live) setParsed({ id, game, opening })
    })().catch((e) => live && setProblem(e instanceof Error ? e.message : 'Die Partie lässt sich nicht öffnen.'))
    return () => { live = false }
  }, [id])

  const analyzedAt = meta?.summary?.at
  const known = meta !== undefined
  useEffect(() => {
    if (parsed?.id !== id || !known) return
    let live = true
    const latest = library.get().games.find((g) => g.id === id)!
    void loadAnalysis(latest, parsed.game).then((a) => {
      if (!live) return
      setChecked(id)
      if (a) setAnalysis(a)
      else analyzeNow(id)
    }, () => live && setProblem('Die gespeicherte Analyse lässt sich nicht lesen.'))
    return () => { live = false }
  }, [id, parsed, analyzedAt, known])

  if (problem || (ready && !meta)) return { loaded: null, problem: problem ?? MISSING }
  if (!meta || parsed?.id !== id) return { loaded: null, problem: null }
  return {
    problem: null,
    loaded: {
      meta, game: parsed.game, opening: parsed.opening, analysis: analysis?.gameId === id ? analysis : null, checking: checked !== id,
      progress: current?.id === id ? current.done / current.total : 0,
      evals: analysis?.gameId === id ? analysis.evals : current?.id === id ? current.evals : [],
      analysisError: analysis ? null : error,
      reanalyze: () => { setAnalysis(null); analyzeNow(id) },
    },
  }
}
