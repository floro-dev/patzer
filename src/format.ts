import type { GameMeta, TimeClass } from './chess/types'

export const TIME_LABEL: Record<TimeClass, string> = {
  bullet: 'Bullet', blitz: 'Blitz', rapid: 'Rapid', classical: 'Klassisch', daily: 'Fernschach', unknown: 'Ohne Zeitangabe',
}
export const formatDate = (ms: number) => (ms ? new Date(ms).toLocaleDateString('de-DE', { day: 'numeric', month: 'short', year: 'numeric' }) : 'Ohne Datum')
export const percent = (n: number) => `${n.toFixed(0)} %`
export const accuracy = (n: number) => n.toFixed(1).replace('.', ',')
export const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`
export const formatClock = (s: number) => {
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = Math.floor(s % 60)
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}` : `${m}:${String(sec).padStart(2, '0')}`
}
export const resultText = (g: GameMeta) => ({ '1-0': '1–0', '0-1': '0–1', '1/2-1/2': '½–½', '*': 'offen' })[g.result]
/** 180+2 → „3+2“, 600 → „10 min“, 1/86400 → „1 Tag/Zug“ */
export function formatControl(c: string): string {
  const daily = /^1\/(\d+)$/.exec(c)
  if (daily) return `${Math.round(Number(daily[1]) / 86400)} T/Zug`
  const m = /^(\d+)(?:\+(\d+))?$/.exec(c)
  if (!m) return ''
  const base = Number(m[1])
  const minutes = base % 60 === 0 ? String(base / 60) : base === 30 ? '½' : `${base} s`
  return m[2] && m[2] !== '0' ? `${minutes}+${m[2]}` : base % 60 === 0 || base === 30 ? `${minutes} min` : minutes
}
