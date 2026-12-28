import { useState } from 'react'
import { InstallHint } from '../components/InstallHint'
import { Button, Empty, Notice, Page, Select } from '../components/ui'
import type { Color, GameMeta, TimeClass } from '../chess/types'
import { enqueue, library, queue } from '../data/library'
import { filterGames, outcome, type Outcome } from '../data/stats'
import { accuracy, formatControl, formatDate, plural, resultText, TIME_LABEL } from '../format'
import { go, href } from '../router'

const PAGE = 40
const OUTCOME = {
  win: { letter: 'S', name: 'Sieg', color: 'bg-win' }, draw: { letter: 'R', name: 'Remis', color: 'bg-draw' }, loss: { letter: 'N', name: 'Niederlage', color: 'bg-loss' },
}

function GameRow({ game }: { game: GameMeta }) {
  const result = outcome(game)
  const mine = game.myColor
  const title = mine ? (mine === 'w' ? game.black : game.white) : null
  return (
    <a href={href.review(game.id)} className="flex items-center gap-3 border-b border-line py-3 active:bg-raised">
      {result ? (
        <span className={`grid size-8 shrink-0 place-items-center rounded-md font-extrabold text-white ${OUTCOME[result].color}`} aria-label={OUTCOME[result].name}>{OUTCOME[result].letter}</span>
      ) : (
        <span className="tabular grid size-8 shrink-0 place-items-center rounded-md bg-control text-sm font-bold">{resultText(game)}</span>
      )}
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2">
          {mine && <span className={`size-3 shrink-0 rounded-full border border-muted ${mine === 'w' ? 'bg-[#f3ead9]' : 'bg-[#1a1622]'}`} aria-label={mine === 'w' ? 'mit Weiß' : 'mit Schwarz'} />}
          <span className="truncate text-lg leading-tight font-bold">
            {title ? <>{title.name}{title.rating ? <span className="tabular font-medium text-muted"> {title.rating}</span> : null}</> : `${game.white.name} – ${game.black.name}`}
          </span>
        </span>
        <span className="block truncate text-[15px] text-muted">{game.family || 'Unbekannte Eröffnung'}</span>
        <span className="block text-sm text-muted">{formatDate(game.date)}, {TIME_LABEL[game.timeClass]} {formatControl(game.timeControl)}</span>
      </span>
      {game.summary && (
        <span className="shrink-0 text-right">
          <span className="tabular block text-lg leading-tight font-bold">{accuracy(mine ? game.summary.accuracy[mine] : (game.summary.accuracy.w + game.summary.accuracy.b) / 2)}</span>
          <span className="text-sm text-muted">genau</span>
        </span>
      )}
    </a>
  )
}

export function GamesView() {
  const { ready, failed, games } = library.use()
  const { current, pending, error } = queue.use()
  const [color, setColor] = useState<Color | 'all'>('all')
  const [time, setTime] = useState<TimeClass | 'all'>('all')
  const [result, setResult] = useState<Outcome | 'all'>('all')
  const [limit, setLimit] = useState(PAGE)

  if (!ready) return <Page title="Partien">{null}</Page>
  const shown = filterGames(games, { color, time }).filter((g) => result === 'all' || outcome(g) === result)
  const busy = new Set([current?.id, ...pending])
  const open = shown.filter((g) => !g.summary && !busy.has(g.id))
  const times = [...new Set(games.map((g) => g.timeClass))]

  return (
    <Page title="Partien" action={games.length > 0 && <Button onClick={() => go(href.import)}>Importieren</Button>}>
      <InstallHint />
      {failed && <Notice tone="error">{failed}</Notice>}
      {error && <div className="mb-4"><Notice tone="error">{error}</Notice></div>}
      {games.length === 0 ? (
        <Empty title="Noch keine Partien" action={<Button onClick={() => go(href.import)}>Partien importieren</Button>}>
          Hol deine Partien über deinen Chess.com-Namen oder füge eine PGN ein. Danach liegen sie auf diesem Gerät, auch ohne Internet.
        </Empty>
      ) : (
        <>
          <div className="mb-3 flex gap-2">
            <Select label="Zeitkontrolle" value={time} onChange={(v) => { setTime(v); setLimit(PAGE) }}
              options={[{ value: 'all', label: 'Alle Zeiten' }, ...times.map((t) => ({ value: t, label: TIME_LABEL[t] }))]} />
            <Select label="Farbe" value={color} onChange={(v) => { setColor(v); setLimit(PAGE) }}
              options={[{ value: 'all', label: 'Farben' }, { value: 'w', label: 'Weiß' }, { value: 'b', label: 'Schwarz' }]} />
            <Select label="Ergebnis" value={result} onChange={(v) => { setResult(v); setLimit(PAGE) }}
              options={[{ value: 'all', label: 'Ergebnis' }, { value: 'win', label: 'Siege' }, { value: 'draw', label: 'Remis' }, { value: 'loss', label: 'Niederlagen' }]} />
          </div>
          <div className="flex min-h-11 items-center justify-between gap-3 border-b border-line pb-2">
            <span className="text-muted">{plural(shown.length, 'Partie', 'Partien')}</span>
            {open.length > 0 && <Button variant="secondary" onClick={() => enqueue(open.map((g) => g.id))}>{open.length === 1 ? 'Analysieren' : `Alle ${open.length} analysieren`}</Button>}
          </div>
          {shown.slice(0, limit).map((g) => <GameRow key={g.id} game={g} />)}
          {shown.length > limit && <Button variant="secondary" className="mt-4 w-full" onClick={() => setLimit(limit + PAGE * 2)}>Mehr anzeigen</Button>}
          {shown.length === 0 && <p className="py-8 text-muted">Keine Partie passt zu diesen Filtern.</p>}
        </>
      )}
    </Page>
  )
}
