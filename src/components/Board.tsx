import { useEffect, useMemo, useRef, useState, type PointerEvent } from 'react'
import { Chess } from 'chess.js'
import { parseBoard, squareName } from '../chess/board'
import type { Color, MoveClass, PieceType } from '../chess/types'
import { settings } from '../data/settings'
import { ClassBadge } from './ClassBadge'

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

export function Board({ fen, orientation = 'w', interactive = false, onMove, lastMove, lastMoveColor = '#d9b45b', badge, arrows = [], hint, label }: Props) {
  const { coordinates } = settings.use()
  const root = useRef<HTMLDivElement>(null)
  const tracked = useRef<Tracked[]>([])
  const pieces = useMemo(() => (tracked.current = track(tracked.current, fen)), [fen])
  const legal = useMemo(() => (interactive ? new Chess(fen).moves({ verbose: true }) : []), [fen, interactive])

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
  const cell = (name: string) => {
    const [x, y] = place(index(name))
    return { left: `${x * 12.5}%`, top: `${y * 12.5}%`, width: '12.5%', height: '12.5%' }
  }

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

  return (
    <div
      ref={root} className="board" role="group" aria-label={label ?? 'Schachbrett'}
      onPointerDown={onDown} onPointerMove={onPointerMove} onPointerUp={onUp} onPointerCancel={onCancel} onContextMenu={(e) => e.preventDefault()}
    >
      {lastMove && [lastMove.slice(0, 2), lastMove.slice(2, 4)].map((s, i) => (
        <div key={`l${s}`} className="absolute" style={{ ...cell(s), background: lastMoveColor, opacity: i ? 0.72 : 0.45 }} />
      ))}
      {(drag?.from ?? selected) && <div className="absolute bg-[#f2d98b] opacity-70" style={cell((drag?.from ?? selected)!)} />}
      {hint && <div className="absolute border-[3px] border-[#19a99b]" style={cell(hint)} />}
      {drag?.over && targets.has(drag.over) && <div className="absolute rounded-full bg-[#2a2136]/25" style={{ ...cell(drag.over), scale: '1.9' }} />}

      {coordinates && Array.from({ length: 8 }, (_, i) => {
        const rank = orientation === 'w' ? 8 - i : i + 1
        const file = 'abcdefgh'[orientation === 'w' ? i : 7 - i]
        const ink = (dark: boolean) => (dark ? 'text-[#efe6ec]' : 'text-[#6f5d7e]')
        return (
          <div key={i} aria-hidden className="pointer-events-none text-[10px] leading-none font-bold">
            <span className={`absolute left-[2px] ${ink(i % 2 === 1)}`} style={{ top: `calc(${i * 12.5}% + 2px)` }}>{rank}</span>
            <span className={`absolute bottom-[2px] w-[12.5%] pr-[3px] text-right ${ink(i % 2 === 0)}`} style={{ left: `${i * 12.5}%` }}>{file}</span>
          </div>
        )
      })}

      {pieces.map((p) => {
        const name = squareName(p.square)
        const dragging = drag?.from === name
        const [x, y] = dragging ? [drag.x - 0.5, drag.y - 0.5] : place(p.square)
        return (
          <div key={p.id} className="board-piece" data-dragging={dragging} data-touch={dragging && drag.touch} style={{ transform: `translate(${x * 100}%, ${y * 100}%)` }}>
            <img src={pieceUrl(p.color, p.type)} alt={`${NAMES[p.type]} ${p.color === 'w' ? 'Weiß' : 'Schwarz'} ${name}`} draggable={false} />
          </div>
        )
      })}

      {[...targets].map((t) => (
        <div key={`t${t}`} className="pointer-events-none absolute grid place-items-center" style={cell(t)}>
          {occupied.has(t) ? <div className="size-full rounded-full border-[5px] border-[#2a2136]/35" /> : <div className="size-[30%] rounded-full bg-[#2a2136]/35" />}
        </div>
      ))}

      {arrows.length > 0 && (
        <svg viewBox="0 0 8 8" className="pointer-events-none absolute inset-0 z-10 size-full" aria-hidden>
          {arrows.map((a) => {
            const [x1, y1] = place(index(a.uci.slice(0, 2))).map((v) => v + 0.5)
            const [x2, y2] = place(index(a.uci.slice(2, 4))).map((v) => v + 0.5)
            const length = Math.hypot(x2 - x1, y2 - y1)
            const angle = (Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI
            const tip = length - 0.12
            return (
              <path key={a.uci + a.color} transform={`translate(${x1} ${y1}) rotate(${angle})`} fill={a.color} opacity="0.88" stroke="#1f1b29" strokeOpacity="0.35" strokeWidth="0.025"
                d={`M0.28 -0.085 H${tip - 0.36} V-0.23 L${tip} 0 L${tip - 0.36} 0.23 V0.085 H0.28 Z`} />
            )
          })}
        </svg>
      )}

      {badge && lastMove && (() => {
        const [x, y] = place(index(lastMove.slice(2, 4)))
        return (
          <div className="pointer-events-none absolute z-20 w-[5.6%]" style={{ left: `${Math.min(94.4, x * 12.5 + 9.2)}%`, top: `${Math.max(0, y * 12.5 - 2.4)}%` }}>
            <ClassBadge cls={badge} size="100%" label />
          </div>
        )
      })()}

      {promotion && (
        <div className="absolute inset-0 z-40 bg-[#1f1b29]/55" onPointerDown={(e) => { e.stopPropagation(); setPromotion(null) }}>
          <div className="absolute flex w-[12.5%] flex-col bg-[#f6f0f4] shadow-xl"
            style={{ left: cell(promotion.to).left, ...(place(index(promotion.to))[1] === 0 ? { top: 0 } : { bottom: 0 }) }}>
            {(['q', 'n', 'r', 'b'] as const).map((t) => (
              <button key={t} aria-label={`Umwandeln in ${NAMES[t]}`} className="aspect-square w-full"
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
