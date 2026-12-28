import { formatScore, winChance } from '../chess/evaluation'
import type { Color, Score } from '../chess/types'

/** Senkrechter Bewertungsbalken; der helle Anteil ist die Gewinnchance von Weiß. */
export function EvalBar({ score, orientation }: { score: Score | null; orientation: Color }) {
  const white = score ? winChance(score, 'w') : 50
  const whiteLeads = white >= 50
  const atBottom = whiteLeads === (orientation === 'w')
  const text = score ? formatScore(score).replace(/^[+−]/, '') : ''
  return (
    <div className="relative w-[18px] shrink-0 overflow-hidden bg-[#453c57]" role="img" aria-label={score ? `Bewertung ${formatScore(score)}` : 'Noch keine Bewertung'}>
      <div className="absolute inset-x-0 h-full bg-[#f3ead9] transition-transform duration-300 ease-out"
        style={{ transform: `translateY(${orientation === 'w' ? 100 - white : white - 100}%)` }} />
      <span className={`tabular absolute inset-x-0 text-center text-[10px] leading-none font-bold ${atBottom ? 'bottom-1' : 'top-1'} ${whiteLeads ? 'text-[#2a2136]' : 'text-[#f3ead9]'}`}>{text}</span>
    </div>
  )
}
