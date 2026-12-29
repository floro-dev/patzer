import type { Tally } from '../data/stats'

/** Sieg/Remis/Niederlage als Anteilsbalken mit Zahlen darunter. */
export function WdlBar({ tally, numbers = true }: { tally: Tally; numbers?: boolean }) {
  const parts = [
    { key: 'gewonnen', name: 'Siege', value: tally.wins, color: 'bg-win' },
    { key: 'remis', name: 'Remis', value: tally.draws, color: 'bg-draw' },
    { key: 'verloren', name: 'Niederlagen', value: tally.losses, color: 'bg-loss' },
  ]
  return (
    <div role="img" aria-label={parts.map((p) => `${p.value} ${p.name}`).join(', ')}>
      <div className="flex h-2 gap-0.5">
        {parts.filter((p) => p.value > 0).map((p) => <div key={p.key} className={`${p.color} min-w-1 first:rounded-l-s last:rounded-r-s`} style={{ flexGrow: p.value }} />)}
      </div>
      {numbers && (
        <div className="mt-2 flex flex-wrap gap-x-4 text-small text-muted">
          {parts.filter((p) => p.value > 0).map((p) => <span key={p.key}><span className="font-mono">{p.value}</span> {p.key}</span>)}
        </div>
      )}
    </div>
  )
}
