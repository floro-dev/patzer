import { memo } from 'react'
import { parseBoard } from '../chess/board'
import type { Color } from '../chess/types'

const DARK = Array.from({ length: 64 }, (_, i) => i).filter((i) => (Math.floor(i / 8) + (i % 8)) % 2 === 1).map((i) => `M${i % 8} ${Math.floor(i / 8)}h1v1h-1z`).join('')

/** Kleines Standbild einer Stellung zum Wiedererkennen. `lastMove` hebt den letzten Zug hervor. */
export const MiniBoard = memo(function MiniBoard({ fen, orientation, lastMove }: { fen: string; orientation: Color; lastMove?: string }) {
  /** Feld (a1 = 0) → Spalte und Zeile auf dem Bild */
  const at = (i: number) => (orientation === 'w' ? [i % 8, 7 - Math.floor(i / 8)] : [7 - (i % 8), Math.floor(i / 8)])
  const marks = lastMove ? [lastMove.slice(0, 2), lastMove.slice(2, 4)].map((s) => at(s.charCodeAt(0) - 97 + (Number(s[1]) - 1) * 8)) : []
  return (
    <svg viewBox="0 0 8 8" className="mini-board" shapeRendering="crispEdges" aria-hidden>
      <path d="M0 0h8v8H0z" fill="var(--board-light)" />
      <path d={DARK} fill="var(--board-dark)" />
      {marks.map(([x, y]) => <rect key={`${x}${y}`} x={x} y={y} width="1" height="1" fill={`color-mix(in srgb, #d3b25c 60%, var(--board-${(x + y) % 2 ? 'dark' : 'light'}))`} />)}
      {parseBoard(fen).map((p, i) => {
        if (!p) return null
        const [x, y] = at(i)
        return <image key={i} href={`./pieces/${p.color}${p.type.toUpperCase()}.svg`} x={x} y={y} width="1" height="1" />
      })}
    </svg>
  )
})
