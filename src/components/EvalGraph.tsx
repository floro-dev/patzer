import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { formatScore, winChance } from '../chess/evaluation'
import type { GameAnalysis, MoveClass } from '../chess/types'
import { CLASS_COLOR } from './ClassBadge'

const MARKED = new Set<MoveClass>(['brilliant', 'great', 'mistake', 'miss', 'blunder'])

/** Bewertungsverlauf zum Durchwischen: Finger auf den Graphen legen und durch die Partie fahren. */
export function EvalGraph({ analysis, ply, onSelect, height = 60 }: { analysis: GameAnalysis; ply: number; onSelect: (ply: number) => void; height?: number }) {
  const box = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(360)
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width))
    observer.observe(box.current!)
    return () => observer.disconnect()
  }, [])

  const last = analysis.evals.length - 1
  const pad = 6
  const x = (i: number) => pad + (i / Math.max(1, last)) * (width - 2 * pad)
  const y = (i: number) => 3 + (1 - winChance(analysis.evals[i], 'w') / 100) * (height - 6)
  const area = useMemo(() => {
    const points = analysis.evals.map((_, i) => `${x(i).toFixed(1)} ${y(i).toFixed(1)}`)
    return `M0 ${height} L0 ${y(0).toFixed(1)} L${points.join(' L')} L${width} ${y(last).toFixed(1)} L${width} ${height} Z`
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [analysis, width, height])

  const pick = (e: PointerEvent) => {
    const rect = box.current!.getBoundingClientRect()
    const ratio = (e.clientX - rect.left - pad) / (rect.width - 2 * pad)
    onSelect(Math.max(0, Math.min(last, Math.round(ratio * last))))
  }
  const onKey = (e: KeyboardEvent) => {
    const step = { ArrowLeft: -1, ArrowRight: 1, Home: -last, End: last }[e.key]
    if (step === undefined) return
    e.preventDefault()
    e.stopPropagation()
    onSelect(Math.max(0, Math.min(last, ply + step)))
  }
  const current = analysis.classes[ply - 1]

  return (
    <div
      ref={box} role="slider" tabIndex={0} aria-label="Bewertungsverlauf" aria-valuemin={0} aria-valuemax={last} aria-valuenow={ply}
      aria-valuetext={`Halbzug ${ply}, Bewertung ${formatScore(analysis.evals[ply])}`}
      className="relative w-full cursor-ew-resize touch-none overflow-hidden bg-(--graph-black) select-none" style={{ height }}
      onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); pick(e) }}
      onPointerMove={(e) => e.currentTarget.hasPointerCapture(e.pointerId) && pick(e)} onKeyDown={onKey}
    >
      <svg width={width} height={height} className="block">
        <path d={area} fill="var(--graph-white)" />
        <line x1="0" x2={width} y1={height / 2} y2={height / 2} stroke="#8f7fa3" strokeWidth="1" />
        <line x1={x(ply)} x2={x(ply)} y1="0" y2={height} stroke="#1f1b29" strokeWidth="4" opacity="0.35" />
        <line x1={x(ply)} x2={x(ply)} y1="0" y2={height} stroke="#d99a2b" strokeWidth="2" />
        {analysis.classes.map((c, i) => MARKED.has(c) && (
          <circle key={i} cx={x(i + 1)} cy={y(i + 1)} r="4" fill={CLASS_COLOR[c]} stroke="#1f1b29" strokeWidth="1.5" />
        ))}
        <circle cx={x(ply)} cy={y(ply)} r="6" fill={current ? CLASS_COLOR[current] : '#d99a2b'} stroke="#fff" strokeWidth="2" />
      </svg>
    </div>
  )
}
