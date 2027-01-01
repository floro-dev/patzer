import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import type { TrendPoint } from '../data/insights'
import { percent } from '../format'

const HEIGHT = 168
const PAD = { top: 12, right: 12, bottom: 12, left: 44 }

/** Genauigkeit je Partie (Punkte) und ihr gleitender Schnitt (Linie). Antippen oder Wischen wählt eine Partie. */
export function TrendChart({ points, selected, onSelect }: { points: TrendPoint[]; selected: number; onSelect: (i: number) => void }) {
  const box = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(360)
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width))
    observer.observe(box.current!)
    return () => observer.disconnect()
  }, [])

  const last = points.length - 1
  const low = Math.min(50, Math.floor(Math.min(...points.map((p) => p.accuracy)) / 10) * 10)
  const x = (i: number) => PAD.left + (i / last) * (width - PAD.left - PAD.right)
  const y = (v: number) => PAD.top + ((100 - v) / (100 - low)) * (HEIGHT - PAD.top - PAD.bottom)
  const line = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(p.average).toFixed(1)}`).join('')
  const marks = [100, (100 + low) / 2, low]

  const pick = (e: PointerEvent) => {
    const rect = box.current!.getBoundingClientRect()
    const share = (e.clientX - rect.left - PAD.left) / (rect.width - PAD.left - PAD.right)
    onSelect(Math.max(0, Math.min(last, Math.round(share * last))))
  }
  const onKey = (e: KeyboardEvent) => {
    const step = { ArrowLeft: -1, ArrowRight: 1, Home: -last, End: last }[e.key]
    if (step === undefined) return
    e.preventDefault()
    onSelect(Math.max(0, Math.min(last, selected + step)))
  }
  return (
    <div ref={box} role="slider" tabIndex={0} aria-label="Genauigkeit je Partie" aria-valuemin={1} aria-valuemax={points.length} aria-valuenow={selected + 1}
      aria-valuetext={`${percent(points[selected].accuracy)}, Schnitt ${percent(points[selected].average)}`}
      className="w-full cursor-pointer touch-pan-y select-none" onPointerDown={pick} onPointerMove={(e) => (e.pointerType === 'mouse' ? e.buttons > 0 : true) && pick(e)} onKeyDown={onKey}>
      <svg width={width} height={HEIGHT} className="block" aria-hidden>
        {marks.map((m) => (
          <g key={m}>
            <line x1={PAD.left} x2={width - PAD.right} y1={y(m)} y2={y(m)} stroke="var(--line)" />
            <text x={PAD.left - 8} y={y(m) + 4} textAnchor="end" fontSize="13" fill="var(--muted)" fontFamily="var(--font-mono)">{Math.round(m)}</text>
          </g>
        ))}
        <line x1={x(selected)} x2={x(selected)} y1={PAD.top} y2={HEIGHT - PAD.bottom} stroke="var(--edge)" />
        <path d={line} fill="none" stroke="var(--c-great)" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
        {points.map((p, i) => <circle key={p.game.id} cx={x(i)} cy={y(p.accuracy)} r={i === selected ? 6 : 4} fill={i === selected ? 'var(--text)' : 'var(--muted)'} stroke="var(--bg)" strokeWidth="2" />)}
      </svg>
    </div>
  )
}
