import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import { Chess } from 'chess.js'
import { parseBoard, squareName } from '../chess/board'
import type { Color, MoveClass, PieceType } from '../chess/types'
import { settings } from '../data/settings'
import { mateKings } from '../chess/motifs'
import { ClassBadge } from './ClassBadge'
import { MateBadge, variant } from './MateBadge'

/** Gleiche Fläche, eine Farbe: Die Markierung wird ins Feld gemischt statt als eigene Ebene darübergelegt. */
const tint = (color: string, share: number, dark: boolean) => `color-mix(in srgb, ${color} ${share}%, var(--board-${dark ? 'dark' : 'light'}))`

export interface Arrow {
  uci: string
  color: string
}

interface Props {
  fen: string
  orientation?: Color
  /** Darf gezogen werden? Immer nur die Seite am Zug. */
  interactive?: boolean
  onMove?: (uci: string) => void
  /** Zuletzt gezogener Zug (UCI), farbig hinterlegt */
  lastMove?: string
  lastMoveColor?: string
  badge?: MoveClass
  arrows?: Arrow[]
  hint?: string
  label?: string
}

interface Tracked {
  id: number
  color: Color
  type: PieceType
  square: number
}

let nextId = 1
const NAMES: Record<PieceType, string> = { p: 'Bauer', n: 'Springer', b: 'Läufer', r: 'Turm', q: 'Dame', k: 'König' }
const pieceUrl = (c: Color, t: PieceType) => `./pieces/${c}${t.toUpperCase()}.svg`

/** Ordnet Figuren zwischen zwei Stellungen einander zu, damit sie gleiten statt springen. */
function track(previous: Tracked[], fen: string): Tracked[] {
  const board = parseBoard(fen)
  const pool = [...previous]
  const result: Tracked[] = []
  const open: Omit<Tracked, 'id'>[] = []
  board.forEach((p, square) => {
    if (!p) return
    const i = pool.findIndex((t) => t.square === square && t.type === p.type && t.color === p.color)
    if (i >= 0) result.push(pool.splice(i, 1)[0])
    else open.push({ ...p, square })
  })
  for (const p of open) {
    const distance = (t: Tracked) => Math.abs((t.square % 8) - (p.square % 8)) + Math.abs(Math.floor(t.square / 8) - Math.floor(p.square / 8))
    const candidates = pool.filter((t) => t.type === p.type && t.color === p.color).sort((a, b) => distance(a) - distance(b))
    if (candidates[0]) pool.splice(pool.indexOf(candidates[0]), 1)
    result.push({ ...p, id: candidates[0]?.id ?? nextId++ })
  }
  return result.sort((a, b) => a.id - b.id)
}

export function Board({ fen, orientation = 'w', interactive = false, onMove, lastMove, lastMoveColor = '#d3b25c', badge, arrows = [], hint, label }: Props) {
  const { coordinates } = settings.use()
  const root = useRef<HTMLDivElement>(null)
  const tracked = useRef<Tracked[]>([])
  const pieces = useMemo(() => (tracked.current = track(tracked.current, fen)), [fen])
  const legal = useMemo(() => (interactive ? new Chess(fen).moves({ verbose: true }) : []), [fen, interactive])

  const mate = useMemo(() => mateKings(fen), [fen])

  const [selected, setSelected] = useState<string | null>(null)
  const [drag, setDrag] = useState<{ from: string; x: number; y: number; over: string | null; touch: boolean } | null>(null)
  const [promotion, setPromotion] = useState<{ from: string; to: string } | null>(null)
  const press = useRef<{ x: number; y: number; square: string; wasSelected: boolean } | null>(null)

  useEffect(() => {
    setSelected(null)
    setDrag(null)
    setPromotion(null)
    press.current = null
  }, [fen, interactive])

  // Absicherung für Safari: Wischen auf dem Brett darf die Seite nie scrollen.
  useEffect(() => {
    const el = root.current!
    const block = (e: TouchEvent) => e.cancelable && e.preventDefault()
    el.addEventListener('touchmove', block, { passive: false })
    return () => el.removeEventListener('touchmove', block)
  }, [])

  /** Feldindex → Spalte/Zeile auf dem Bildschirm */
  const place = (i: number) => (orientation === 'w' ? [i % 8, 7 - Math.floor(i / 8)] : [7 - (i % 8), Math.floor(i / 8)])
  const index = (name: string) => name.charCodeAt(0) - 97 + (Number(name[1]) - 1) * 8
  const locate = (e: PointerEvent) => {
    const box = root.current!.getBoundingClientRect()
    const x = ((e.clientX - box.left) / box.width) * 8
    const y = ((e.clientY - box.top) / box.height) * 8
    const inside = x >= 0 && x < 8 && y >= 0 && y < 8
    const file = orientation === 'w' ? Math.floor(x) : 7 - Math.floor(x)
    const rank = orientation === 'w' ? 7 - Math.floor(y) : Math.floor(y)
    return { x, y, square: inside ? squareName(rank * 8 + file) : null }
  }
  const targets = new Set(legal.filter((m) => m.from === (drag?.from ?? selected)).map((m) => m.to as string))

  const attempt = (from: string, to: string): boolean => {
    const options = legal.filter((m) => m.from === from && m.to === to)
    if (!options.length) return false
    if (options.length > 1) setPromotion({ from, to })
    else onMove?.(from + to)
    setSelected(null)
    return true
  }

  const onDown = (e: PointerEvent) => {
    if (!interactive || promotion || !e.isPrimary || e.button !== 0) return
    const { x, y, square } = locate(e)
    if (!square) return
    if (selected && targets.has(square)) return void attempt(selected, square)
    if (legal.some((m) => m.from === square)) {
      root.current!.setPointerCapture(e.pointerId)
      press.current = { x, y, square, wasSelected: selected === square }
      setSelected(square)
    } else setSelected(null)
  }
  const onPointerMove = (e: PointerEvent) => {
    const start = press.current
    if (!start) return
    const { x, y, square } = locate(e)
    if (!drag && Math.hypot(x - start.x, y - start.y) < 0.15) return
    setDrag({ from: start.square, x, y, over: square, touch: e.pointerType !== 'mouse' })
  }
  const onUp = (e: PointerEvent) => {
    const start = press.current
    press.current = null
    if (!start) return
    if (drag) {
      const { square } = locate(e)
      setDrag(null)
      if (!square || square === start.square || !attempt(start.square, square)) setSelected(null)
    } else if (start.wasSelected) setSelected(null)
  }
  const onCancel = () => {
    press.current = null
    setDrag(null)
  }

  const occupied = new Set(pieces.map((p) => squareName(p.square)))
  const turn = fen.split(' ')[1] as Color

  const from = drag?.from ?? selected

  return (
    <div
      ref={root} className="board" role="group" aria-label={label ?? 'Schachbrett'}
      onPointerDown={onDown} onPointerMove={onPointerMove} onPointerUp={onUp} onPointerCancel={onCancel} onContextMenu={(e) => e.preventDefault()}
    >
      <div className="board-squares" aria-hidden>
        {Array.from({ length: 64 }, (_, i) => {
          const [col, row] = [i % 8, Math.floor(i / 8)]
          const name = squareName(orientation === 'w' ? (7 - row) * 8 + col : row * 8 + 7 - col)
          const dark = (col + row) % 2 === 1
          const background = name === from ? tint('#f0cf3c', 60, dark)
            : lastMove?.slice(2, 4) === name ? tint(lastMoveColor, 66, dark)
              : lastMove?.slice(0, 2) === name ? tint(lastMoveColor, 40, dark) : undefined
          return (
            <div key={name} className="square" style={{ background }} data-dark={dark || undefined} data-hint={hint === name || undefined}
              data-over={(drag?.over === name && targets.has(name)) || undefined}
              data-target={targets.has(name) ? (occupied.has(name) ? 'capture' : 'move') : undefined}>
              {coordinates && col === 0 && <span className="rank">{name[1]}</span>}
              {coordinates && row === 7 && <span className="file">{name[0]}</span>}
            </div>
          )
        })}
      </div>

      {pieces.map((p) => {
        const name = squareName(p.square)
        const dragging = drag?.from === name
        const [x, y] = dragging ? [drag.x - 0.5, drag.y - 0.5] : place(p.square)
        return (
          <div key={p.id} className="board-piece" data-fallen={(variant() === 'c' && mate?.loser === p.square) || undefined} data-dragging={dragging} data-touch={dragging && drag.touch} style={{ transform: `translate(${x * 100}%, ${y * 100}%)` }}>
            <img src={pieceUrl(p.color, p.type)} alt={`${NAMES[p.type]} ${p.color === 'w' ? 'Weiß' : 'Schwarz'} ${name}`} draggable={false} />
          </div>
        )
      })}

      {arrows.length > 0 && (
        <svg viewBox="0 0 8 8" className="pointer-events-none absolute inset-0 z-10 size-full" aria-hidden>
          {arrows.map((a) => {
            const [x1, y1] = place(index(a.uci.slice(0, 2))).map((v) => v + 0.5)
            const [x2, y2] = place(index(a.uci.slice(2, 4))).map((v) => v + 0.5)
            const length = Math.hypot(x2 - x1, y2 - y1)
            const angle = (Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI
            const tip = length - 0.12
            return (
              <path key={a.uci + a.color} transform={`translate(${x1} ${y1}) rotate(${angle})`} fill={a.color} opacity="0.88" stroke="#1b2023" strokeOpacity="0.5" strokeWidth="0.025"
                d={`M0.28 -0.085 H${tip - 0.36} V-0.23 L${tip} 0 L${tip - 0.36} 0.23 V0.085 H0.28 Z`} />
            )
          })}
        </svg>
      )}

      {/* Bei Schachmatt zählt nur noch, wer gewonnen hat. */}
      {mate && ([['winner', true], ['loser', false]] as const).map(([side, won]) => {
        if (!won && variant() === 'c') return null
        const [x, y] = place(mate[side])
        return (
          <div key={side + fen} className="pointer-events-none absolute z-20 leading-none" style={{ left: `${Math.min(93, x * 12.5 + 8.5)}%`, top: `${Math.max(0, y * 12.5 - 2.5)}%` }}>
            <MateBadge won={won} size="7cqw" label />
          </div>
        )
      })}

      {badge && !mate && lastMove && (() => {
        const [x, y] = place(index(lastMove.slice(2, 4)))
        return (
          <div key={badge + lastMove} className="pointer-events-none absolute z-20 leading-none" style={{ left: `${Math.min(94, x * 12.5 + 9)}%`, top: `${Math.max(0, y * 12.5 - 2.5)}%` }}>
            <ClassBadge cls={badge} size="6cqw" label />
          </div>
        )
      })()}

      {promotion && (
        <div className="absolute inset-0 z-40 bg-[rgb(27_32_35/0.6)]" onPointerDown={(e) => { e.stopPropagation(); setPromotion(null) }}>
          <div className="absolute flex w-[12.5%] flex-col border border-text bg-[var(--board-light)]"
            style={{ left: `${place(index(promotion.to))[0] * 12.5}%`, ...(place(index(promotion.to))[1] === 0 ? { top: 0 } : { bottom: 0 }) }}>
            {(['q', 'n', 'r', 'b'] as const).map((t) => (
              <button key={t} aria-label={`Umwandeln in ${NAMES[t]}`} className="aspect-square w-full hover:bg-[var(--board-dark)]"
                onPointerDown={(e) => { e.stopPropagation(); const { from, to } = promotion; setPromotion(null); onMove?.(from + to + t) }}>
                <img src={pieceUrl(turn, t)} alt="" className="size-full" />
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
