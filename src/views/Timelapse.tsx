import { useEffect, useMemo, useRef, useState } from 'react'
import { Board } from '../components/Board'
import { classColor } from '../components/ClassBadge'
import { EvalBar } from '../components/EvalBar'
import { winChance } from '../chess/evaluation'
import type { ParsedGame } from '../chess/pgn'
import type { Color, MoveClass, PositionEval } from '../chess/types'
import { classifyAt } from '../engine/analyzeGame'

/** So lange dauert eine Partie im Zeitraffer, wenn Stockfish schnell genug ist. */
const DURATION = 3600
/** Die Schlussstellung bleibt kurz stehen, ein Matt etwas länger. */
const HOLD = 700
const HOLD_MATE = 1600

/**
 * Spielt die Partie ab, während Stockfish rechnet. Das Brett läuft nie weiter, als die Bewertungen
 * lückenlos vorliegen, und ist die Analyse schneller, gibt der Zeitraffer das Tempo vor.
 */
export function Timelapse({ game, bookPlies, evals: incoming, progress, complete, orientation, onDone }: {
  game: ParsedGame; bookPlies: number; evals: PositionEval[]; progress: number
  /** Das Ergebnis liegt vor, nach dem letzten Zug darf es weitergehen */
  complete: boolean
  orientation: Color; onDone: () => void
}) {
  const last = game.moves.length
  const [ply, setPly] = useState(0)
  // Zwischen Rechnen und Speichern ist die Liste kurz leer, dann gilt weiter der letzte Stand.
  const seen = useRef(incoming)
  if (incoming.length) seen.current = incoming
  const evals = seen.current
  const known = useMemo(() => {
    let n = 0
    while (n <= last && evals[n]) n++
    return n - 1
  }, [evals, last])

  const finish = useRef(onDone)
  finish.current = onDone
  const over = ply >= last
  const hold = game.moves[last - 1]?.san.endsWith('#') ? HOLD_MATE : HOLD
  const ready = over ? complete : ply < known
  useEffect(() => {
    if (!ready) return
    const timer = over ? setTimeout(() => finish.current(), hold) : setTimeout(() => setPly(ply + 1), Math.max(30, Math.min(140, DURATION / last)))
    return () => clearTimeout(timer)
  }, [ply, over, ready, last, hold])

  const classes = useRef<MoveClass[]>([])
  while (classes.current.length < Math.min(ply, known)) classes.current.push(classifyAt(game, evals, classes.current.length, bookPlies, classes.current.at(-1)))
  const cls = classes.current[ply - 1]
  const y = (i: number) => (3 + (1 - winChance(evals[i], 'w') / 100) * 94).toFixed(1)
  const line = Array.from({ length: Math.min(ply, known) + 1 }, (_, i) => `L${i} ${y(i)}`).join('')

  return (
    <section aria-label="Analyse läuft" className="timelapse mb-8">
      <div className="-mx-4 grid justify-items-center sm:mx-0">
        <div className="grid w-full max-w-[max(272px,calc(100dvh-420px))] grid-cols-[minmax(8px,1fr)_round(down,calc(100%-8px),8px)]">
          <EvalBar score={evals[ply] ?? null} orientation={orientation} />
          <Board fen={game.fens[ply]} orientation={orientation} label="Partie im Zeitraffer" lastMove={game.moves[ply - 1]?.uci}
            lastMoveColor={cls ? classColor(cls) : undefined} badge={cls} />
        </div>
      </div>
      <p className="mt-4 mb-3 flex justify-between gap-4 font-semibold">
        Stockfish analysiert
        <span className="font-mono font-normal text-muted">{Math.ceil(ply / 2)}/{Math.ceil(last / 2)}</span>
      </p>
      <div className="h-16 overflow-hidden rounded-m border border-edge bg-[var(--eval-black)]" role="progressbar" aria-label="Analyse" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)}>
        <svg viewBox={`0 0 ${last} 100`} preserveAspectRatio="none" className="block size-full" aria-hidden>
          {known >= 0 && <path d={`M0 100${line}V100Z`} fill="var(--eval-white)" />}
          <path d={`M0 50H${last}`} stroke="var(--edge)" vectorEffect="non-scaling-stroke" />
        </svg>
      </div>
    </section>
  )
}
