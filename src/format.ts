import type { GameMeta, TimeClass } from './chess/types'

export const TIME_LABEL: Record<TimeClass, string> = {
  bullet: 'Bullet', blitz: 'Blitz', rapid: 'Rapid', classical: 'Klassisch', daily: 'Fernschach', unknown: 'Ohne Zeitangabe',
}
export const formatDate = (ms: number) => (ms ? new Date(ms).toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: 'numeric' }) : 'Ohne Datum')

/** „Heute“, „Gestern“, „14. November“ (mit Jahr, wenn es nicht das aktuelle ist) */
export function formatDay(ms: number, now = new Date()): string {
  if (!ms) return 'Ohne Datum'
  const date = new Date(ms)
  const midnight = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()
  const days = Math.round((midnight(now) - midnight(date)) / 86_400_000)
  if (days === 0) return 'Heute'
  if (days === 1) return 'Gestern'
  return date.toLocaleDateString('de-DE', { day: 'numeric', month: 'long', ...(date.getFullYear() !== now.getFullYear() && { year: 'numeric' }) })
}
/** „heute um 19:12 Uhr“, „am 14. November um 08:05 Uhr“ */
export function formatMoment(ms: number, now = new Date()): string {
  const day = formatDay(ms, now)
  const time = new Date(ms).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })
  return `${day === 'Heute' || day === 'Gestern' ? day.toLowerCase() : `am ${day}`} um ${time} Uhr`
}
export const percent = (n: number) => `${n.toFixed(0)}%`
export const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`
export const resultText = (g: GameMeta) => ({ '1-0': '1–0', '0-1': '0–1', '1/2-1/2': '½–½', '*': 'offen' })[g.result]
