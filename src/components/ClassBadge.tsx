import type { CSSProperties } from 'react'
import type { MoveClass } from '../chess/types'
import { CLASS_LABEL } from '../coach/coach'

export const classColor = (cls: MoveClass) => `var(--c-${cls})`
export const CLASS_ORDER: MoveClass[] = ['brilliant', 'great', 'best', 'excellent', 'good', 'book', 'inaccuracy', 'mistake', 'miss', 'blunder']

const TEXT: Partial<Record<MoveClass, string>> = { brilliant: '!!', great: '!', inaccuracy: '?!', mistake: '?', blunder: '??' }
const DARK_INK = new Set<MoveClass>(['inaccuracy', 'mistake', 'miss'])
const line = { fill: 'none', stroke: 'currentColor', strokeWidth: 3, strokeLinecap: 'round', strokeLinejoin: 'round' } as const

/**
 * Rundes Symbol einer Zugkategorie. `key` erzwingt je Kategorie ein neues Element: Safari auf dem iPhone
 * hat ein wiederverwendetes, nur umgefärbtes SVG unvollständig neu gezeichnet (zwei Farben in einem Kreis).
 */
export function ClassBadge({ cls, size = '24px', label = false }: { cls: MoveClass; size?: string; label?: boolean }) {
  return (
    <span key={cls} className="badge" role={label ? 'img' : undefined} aria-label={label ? CLASS_LABEL[cls] : undefined} aria-hidden={label ? undefined : true}
      style={{ '--size': size, background: classColor(cls), color: DARK_INK.has(cls) ? 'var(--c-ink-dark)' : 'var(--c-ink-light)' } as CSSProperties}>
      {TEXT[cls] ?? (
        <svg viewBox="0 0 24 24">
          {cls === 'best' && <path d="M12 2l3 6.300 6.900.900-5 4.800 1.200 6.800L12 17.500 5.900 20.800l1.200-6.800-5-4.800 6.900-.900z" fill="currentColor" />}
          {cls === 'excellent' && <path d="M4 13l5 5L20 6" {...line} />}
          {cls === 'good' && <circle cx="12" cy="12" r="5" fill="currentColor" />}
          {cls === 'miss' && <path d="M6 6l12 12M18 6L6 18" {...line} />}
          {cls === 'book' && <path d="M12 6C10 4.500 6.500 4 3 4.500v13.500c3.500-.500 7 0 9 1.500 2-1.500 5.500-2 9-1.500V4.500C17.500 4 14 4.500 12 6zm0 0v13.500" {...line} strokeWidth={2.4} />}
        </svg>
      )}
    </span>
  )
}
