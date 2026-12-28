import type { MoveClass } from '../chess/types'
import { CLASS_LABEL } from '../coach/coach'

export const CLASS_COLOR: Record<MoveClass, string> = {
  brilliant: '#19a99b', great: '#4f8bd0', best: '#76a848', excellent: '#8fb865', good: '#7d9b7f', book: '#a9825c',
  inaccuracy: '#e6b53c', mistake: '#e5852f', miss: '#ee7568', blunder: '#d6394e',
}
export const CLASS_ORDER: MoveClass[] = ['brilliant', 'great', 'best', 'excellent', 'good', 'book', 'inaccuracy', 'mistake', 'miss', 'blunder']

const GLYPH: Partial<Record<MoveClass, string>> = { brilliant: '!!', great: '!', inaccuracy: '?!', mistake: '?', blunder: '??' }
const DARK_GLYPH = new Set<MoveClass>(['inaccuracy'])

/** Rundes Symbol einer Zugkategorie. Form und Farbe tragen dieselbe Information. */
export function ClassBadge({ cls, size = 22, label = false }: { cls: MoveClass; size?: number | string; label?: boolean }) {
  const ink = DARK_GLYPH.has(cls) ? '#2a2136' : '#fff'
  const stroke = { fill: 'none', stroke: ink, strokeWidth: 2.4, strokeLinecap: 'round', strokeLinejoin: 'round' } as const
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} className="shrink-0" role={label ? 'img' : undefined} aria-label={label ? CLASS_LABEL[cls] : undefined} aria-hidden={!label}>
      <circle cx="12" cy="12" r="12" fill={CLASS_COLOR[cls]} />
      {GLYPH[cls] && (
        <text x="12" y="17.2" textAnchor="middle" fontFamily="'Alegreya Sans', system-ui" fontWeight="800" fontSize={GLYPH[cls]!.length > 1 ? 15 : 17} fill={ink} letterSpacing="-0.5">
          {GLYPH[cls]}
        </text>
      )}
      {cls === 'best' && <path d="M12 4.8l2.2 4.6 5 .7-3.6 3.5.9 5-4.5-2.4-4.5 2.4.9-5L4.8 10l5-.7z" fill={ink} />}
      {cls === 'excellent' && <path d="M6.5 12.5l3.6 3.6 7.4-8" {...stroke} />}
      {cls === 'good' && <circle cx="12" cy="12" r="3.6" fill={ink} />}
      {cls === 'miss' && <path d="M8 8l8 8M16 8l-8 8" {...stroke} />}
      {cls === 'book' && <path d="M12 8.2C10.4 7 8.3 6.7 6 7v9.4c2.3-.3 4.4 0 6 1.2 1.6-1.2 3.7-1.5 6-1.2V7c-2.3-.3-4.4 0-6 1.2zm0 0v9" {...stroke} strokeWidth={1.8} />}
    </svg>
  )
}
