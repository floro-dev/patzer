import { useEffect, useState } from 'react'
import { InstallHint } from '../components/InstallHint'
import { Button, IconLink, LinkButton, Notice, Page, Progress } from '../components/ui'
import type { GameMeta } from '../chess/types'
import { enqueue, library, queue, stopQueue } from '../data/library'
import { outcome } from '../data/stats'
import { formatDay, percent, plural, resultText } from '../format'
import { href } from '../router'
import { Welcome } from './ImportView'

const PAGE = 40
const RESULT = {
  win: { letter: 'S', name: 'Sieg', color: 'bg-win' }, draw: { letter: 'R', name: 'Remis', color: 'bg-draw' }, loss: { letter: 'N', name: 'Niederlage', color: 'bg-loss' },
}

function GameRow({ game }: { game: GameMeta }) {
  const result = outcome(game)
  const mine = game.myColor
  const opponent = mine && (mine === 'w' ? game.black : game.white)
  return (
    <a href={href.overview(game.id)} className="grid min-h-18 grid-cols-[40px_minmax(0,1fr)_auto] items-center gap-3 rounded-m no-underline transition-colors duration-100 hover:bg-surface active:bg-raised">
      {result
        ? <span className={`grid size-10 place-items-center rounded-m font-bold text-[#fff] ${RESULT[result].color}`} role="img" aria-label={RESULT[result].name}>{RESULT[result].letter}</span>
        : <span className="grid size-10 place-items-center rounded-m bg-raised font-mono text-caption">{resultText(game)}</span>}
      <span className="min-w-0">
        <span className="block truncate font-semibold">{opponent ? opponent.name : `${game.white.name} – ${game.black.name}`}</span>
        <span className="block truncate text-small text-muted">{game.family || 'Unbekannte Eröffnung'}</span>
      </span>
      {game.summary && mine ? <span className="font-mono font-semibold" aria-label={`Genauigkeit ${percent(game.summary.accuracy[mine])}`}>{percent(game.summary.accuracy[mine])}</span>
        : !game.summary && <span className="text-small text-muted">Neu</span>}
    </a>
  )
}

/** Zeigt entweder den Fortschritt oder das Angebot, offene Partien zu analysieren. */
function AnalysisStatus({ games }: { games: GameMeta[] }) {
  const { current, pending, finished, error } = queue.use()
  if (error) return <Notice tone="error">{error}</Notice>
  if (current) {
    const total = finished + pending.length + 1
    return (
      <section className="rounded-m border border-edge bg-surface p-4" aria-label="Analyse läuft">
        <div className="mb-3 flex items-center justify-between gap-4">
          <p className="font-semibold">Analyse {finished + 1} von {total}</p>
          <button type="button" onClick={stopQueue} className="-my-3 min-h-12 rounded-m px-2 text-muted underline decoration-edge underline-offset-4 transition-colors duration-100 hover:text-text">Anhalten</button>
        </div>
        <Progress value={current.done / current.total} label="Aktuelle Partie" />
      </section>
    )
  }
  const open = games.filter((g) => !g.summary)
  if (open.length < 2) return null
  return <Button className="w-full" onClick={() => enqueue(open.map((g) => g.id))}>{open.length} neue Partien analysieren</Button>
}

export function GamesView() {
  const { ready, failed, games, notice } = library.use()
  const [limit, setLimit] = useState(PAGE)
  // Die Rückmeldung zum Import verschwindet beim Verlassen der Seite.
  useEffect(() => () => { if (library.get().notice) library.set({ notice: null }) }, [])

  if (!ready) return <main className="grid min-h-dvh place-items-center text-muted" aria-busy><span className="spinner" role="status" aria-label="Lädt" /></main>
  if (!games.length && !failed) return <Welcome />

  const days = new Map<string, GameMeta[]>()
  for (const g of games.slice(0, limit)) {
    const day = formatDay(g.date)
    days.set(day, [...(days.get(day) ?? []), g])
  }
  return (
    <Page title="Partien" action={<IconLink href={href.settings} icon="settings" label="Einstellungen" />}>
      <InstallHint />
      <div className="mb-8 grid gap-3">
        {failed && <Notice tone="error">{failed}</Notice>}
        {notice && <Notice>{notice.text}</Notice>}
        {notice?.offerPgn && <LinkButton href={href.pgn}>Partie sofort selbst einfügen</LinkButton>}
        <LinkButton variant="primary" href={href.import}>Neue Partien holen</LinkButton>
        <AnalysisStatus games={games} />
      </div>
      {[...days].map(([day, list]) => (
        <section key={day} className="mb-6">
          <h2 className="mb-1 text-small font-semibold text-muted">{day}</h2>
          <ul>{list.map((g) => <li key={g.id} className="border-t border-line"><GameRow game={g} /></li>)}</ul>
        </section>
      ))}
      {games.length > limit && <Button className="w-full" onClick={() => setLimit(limit + PAGE)}>{plural(games.length - limit, 'ältere Partie', 'ältere Partien')} anzeigen</Button>}
    </Page>
  )
}
