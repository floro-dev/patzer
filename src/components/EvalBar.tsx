import { formatScore, winChance } from '../chess/evaluation'
import type { Color, Score } from '../chess/types'

/** Schmaler Bewertungsbalken neben dem Brett; der helle Anteil ist die Gewinnchance von Weiß. */
export function EvalBar({ score, orientation }: { score: Score | null; orientation: Color }) {
  const white = score ? winChance(score, 'w') : 50
  return (
    <div className="relative overflow-hidden bg-[var(--eval-black)]" role="img" aria-label={score ? `Bewertung ${formatScore(score)}` : 'Noch keine Bewertung'}>
      <div className="absolute inset-0 bg-[var(--eval-white)] transition-transform duration-300 ease-out"
        style={{ transform: `translateY(${orientation === 'w' ? 100 - white : white - 100}%)` }} />
    </div>
  )
}
