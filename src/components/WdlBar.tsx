import type { Tally } from '../data/stats'

/** Sieg/Remis/Niederlage als Anteilsbalken mit Zahlen darunter. */
export function WdlBar({ tally, numbers = true }: { tally: Tally; numbers?: boolean }) {
  const parts = [
    { key: 'S', name: 'Siege', value: tally.wins, color: 'bg-win' },
    { key: 'R', name: 'Remis', value: tally.draws, color: 'bg-draw' },
    { key: 'N', name: 'Niederlagen', value: tally.losses, color: 'bg-loss' },
  ]
  return (
    <div role="img" aria-label={parts.map((p) => `${p.value} ${p.name}`).join(', ')}>
      <div className="flex h-2 gap-[2px]">
        {parts.filter((p) => p.value > 0).map((p) => <div key={p.key} className={`${p.color} min-w-1 first:rounded-l-sm last:rounded-r-sm`} style={{ flexGrow: p.value }} />)}
      </div>
      {numbers && (
        <div className="tabular mt-1 flex gap-3 text-sm text-muted">
          {parts.map((p) => <span key={p.key}>{p.value} {p.key}</span>)}
        </div>
      )}
    </div>
  )
}
