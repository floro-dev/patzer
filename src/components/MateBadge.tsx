import type { CSSProperties } from 'react'

// VORSCHAU: wird nach der Auswahl entfernt
export const variant = () => (typeof localStorage === 'undefined' ? 'a' : localStorage.getItem('mate') ?? 'a')

/** Schachmatt auf einen Blick: Krone für den Sieger, umgekippter König für den Verlierer. */
export function MateBadge({ won, size = '24px', label = false }: { won: boolean; size?: string; label?: boolean }) {
  const v = variant()
  const brass = v === 'b' && won
  return (
    <span className="badge mate-badge" role={label ? 'img' : undefined} aria-label={label ? (won ? 'Sieger' : 'Schachmatt') : undefined} aria-hidden={label ? undefined : true}
      style={{ '--size': size, background: brass ? '#e9bd55' : won ? 'var(--win)' : 'var(--loss)', color: brass ? 'var(--c-ink-dark)' : 'var(--c-ink-light)' } as CSSProperties}>
      {!won && v === 'b' ? '#' : (
        <svg viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" strokeLinejoin="round" strokeLinecap="round">
          {won
            ? <path d="M4 18.500L2.6 7.500L8 11.500L12 4.500L16 11.500L21.4 7.500L20 18.500Z" strokeWidth="1.8" />
            : (
              <g transform="rotate(-90 12 12)" strokeWidth="1">
                <path d="M12 8.5V1.2M9.3 3.7H14.7" fill="none" strokeWidth="2.3" />
                <path d="M8 16.2C4.4 13.2 3 7.4 7.2 7.2C9.6 7.1 11.4 8.8 12 10.6C12.6 8.8 14.4 7.1 16.8 7.2C21 7.4 19.6 13.2 16 16.2ZM7.6 17.6H16.4L18.2 22.6H5.8Z" />
                <path d="M8.4 13.4C6.6 11.4 6.2 9.6 7.6 9.6C9.3 9.6 10.6 11.2 11 13.4ZM15.6 13.4C17.4 11.4 17.8 9.6 16.4 9.6C14.7 9.6 13.4 11.2 13 13.4Z" fill="var(--loss)" stroke="none" />
              </g>
            )}
        </svg>
      )}
    </span>
  )
}
