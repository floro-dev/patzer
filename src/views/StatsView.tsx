import { useEffect, useMemo, useState } from 'react'
import { Chess } from 'chess.js'
import { Board } from '../components/Board'
import { San } from '../components/MoveText'
import { Button, Choice, Disclosure, Empty, Icon, LinkButton, Page, Select, Tabs } from '../components/ui'
import { WdlBar } from '../components/WdlBar'
import { tryMove } from '../chess/motifs'
import { findOpening, openingName } from '../chess/openings'
import type { GameMeta } from '../chess/types'
import { library } from '../data/library'
import { filterGames, nextMoves, openingStats, outcome, score, type GameFilter } from '../data/stats'
import { createStore } from '../data/store'
import { formatDay, percent, plural, TIME_LABEL } from '../format'
import { href } from '../router'

/** Gilt für Bilanz und Zugbaum gemeinsam. */
const filter = createStore<GameFilter>({ color: 'w', time: 'all' })

function Filters({ games }: { games: GameMeta[] }) {
  const { color, time } = filter.use()
  const times = [...new Set(games.map((g) => g.timeClass))]
  return (
    <div className="mb-8 grid gap-3">
      <Choice hideLabel label="Farbe" value={color} onChange={(c) => filter.set({ color: c })} options={[{ value: 'w', label: 'Mit Weiß' }, { value: 'b', label: 'Mit Schwarz' }, { value: 'all', label: 'Beide' }]} />
      {times.length > 1 && <Select label="Zeitkontrolle" value={time} onChange={(t) => filter.set({ time: t })} options={[{ value: 'all', label: 'Alle Zeitkontrollen' }, ...times.map((t) => ({ value: t, label: TIME_LABEL[t] }))]} />}
    </div>
  )
}

export const STATS_TABS = (current: 'insights' | 'openings') => (
  <Tabs label="Art der Statistik" items={[{ href: href.stats, label: 'Überblick', current: current === 'insights' }, { href: href.openingStats, label: 'Eröffnungen', current: current === 'openings' }]} />
)

export function OpeningStatsView() {
  const { ready, games } = library.use()
  const active = filter.use()
  const stats = useMemo(() => openingStats(filterGames(games, active)), [games, active])
  if (!ready) return null
  if (!games.some((g) => outcome(g) && g.source !== 'trainer'))
    return (
      <Page title="Statistik" bar={STATS_TABS('openings')}>
        <Empty title="Noch nichts auszuwerten" action={<LinkButton variant="primary" href={href.import}>Partien holen</LinkButton>}>
          Sobald Partien da sind, siehst du hier, mit welchen Eröffnungen du Punkte holst.
        </Empty>
      </Page>
    )
  return (
    <Page title="Statistik" bar={STATS_TABS('openings')}>
      <Filters games={games} />
      {stats.length === 0 ? <p className="text-muted">Mit dieser Auswahl gibt es noch keine Partien.</p> : (
        <>
          <LinkButton href={href.explorer} className="mb-8 w-full">Meine Züge am Brett ansehen</LinkButton>
          <ul>
            {stats.map((s) => (
              <li key={s.key} className="border-t border-line last:border-b">
                <details className="group">
                  <summary className="py-4 transition-colors duration-100 hover:bg-surface">
                    <span className="mb-3 grid grid-cols-[minmax(0,1fr)_auto_20px] items-baseline gap-2">
                      <span className="font-semibold">{s.family}</span>
                      <span className="font-mono font-semibold" aria-label={`${percent(score(s))} der Punkte`}>{percent(score(s))}</span>
                      <span className="translate-y-1 text-muted transition-transform duration-150 group-open:rotate-180"><Icon name="down" size={20} /></span>
                    </span>
                    <WdlBar tally={s} />
                  </summary>
                  <ul className="grid gap-4 pb-5 pl-4">
                    {s.variations.map((v) => (
                      <li key={v.name}>
                        <p className="mb-2 flex items-baseline justify-between gap-3 text-small"><span>{v.name} <span className="font-mono text-muted">{v.eco}</span></span><span className="shrink-0 font-mono">{percent(score(v))}</span></p>
                        <WdlBar tally={v} />
                      </li>
                    ))}
                  </ul>
                </details>
              </li>
            ))}
          </ul>
        </>
      )}
    </Page>
  )
}

export function ExplorerView() {
  const { ready, games } = library.use()
  const active = filter.use()
  const filtered = useMemo(() => filterGames(games, active), [games, active])
  const [path, setPath] = useState<string[]>([])
  const [name, setName] = useState('')
  const { fens, last } = useMemo(() => {
    const chess = new Chess()
    const all = [chess.fen()]
    let move
    for (const san of path) {
      move = chess.move(san)
      all.push(chess.fen())
    }
    return { fens: all, last: move && move.from + move.to }
  }, [path])
  const { moves, matching } = useMemo(() => nextMoves(filtered, path), [filtered, path])
  useEffect(() => {
    let live = true
    void findOpening(fens).then((o) => live && setName(openingName(o)))
    return () => { live = false }
  }, [fens])
  if (!ready) return null

  return (
    <Page title="Meine Züge" back={{ href: href.openingStats, label: 'Statistik' }}>
      <Choice hideLabel label="Farbe" value={active.color} onChange={(c) => { filter.set({ color: c }); setPath([]) }} options={[{ value: 'w', label: 'Mit Weiß' }, { value: 'b', label: 'Mit Schwarz' }, { value: 'all', label: 'Beide' }]} />
      <div className="-mx-4 mt-4 grid justify-items-center sm:mx-0">
        <Board fen={fens.at(-1)!} orientation={active.color === 'b' ? 'b' : 'w'} interactive lastMove={last} label="Stellung im Zugbaum"
          onMove={(uci) => { const m = tryMove(new Chess(fens.at(-1)!), uci); if (m) setPath([...path, m.san]) }} />
      </div>
      <div className="flex min-h-18 items-center gap-3">
        <p className="min-w-0 flex-1 leading-5">{path.length ? name || 'Ohne Buchnamen' : 'Grundstellung'}</p>
        <Button disabled={!path.length} onClick={() => setPath(path.slice(0, -1))}>Zug zurück</Button>
      </div>
      <h2 className="mb-1 text-small font-semibold text-muted">{moves.length ? `Das wurde in ${plural(matching.length, 'Partie', 'Partien')} gespielt` : 'Hier enden deine Partien im Zugbaum'}</h2>
      <ul>
        {moves.map((m) => (
          <li key={m.san} className="border-t border-line last:border-b">
            <button type="button" onClick={() => setPath([...path, m.san])} className="grid min-h-14 w-full grid-cols-[64px_40px_minmax(0,1fr)_56px] items-center gap-2 text-left transition-colors duration-100 hover:bg-surface active:bg-raised">
              <San san={m.san} />
              <span className="font-mono text-small text-muted">{m.games}×</span>
              <WdlBar tally={m} numbers={false} />
              <span className="text-right font-mono font-semibold">{percent(score(m))}</span>
            </button>
          </li>
        ))}
      </ul>
      {path.length > 0 && matching.length > 0 && (
        <div className="mt-8">
          <Disclosure title={`${plural(matching.length, 'Partie', 'Partien')} mit dieser Stellung`}>
            <ul>{matching.slice(0, 30).map((g) => <li key={g.id}><a href={href.walk(g.id, path.length)} className="flex min-h-12 items-center justify-between gap-3 no-underline transition-colors duration-100 hover:text-muted"><span className="truncate">{g.white.name} – {g.black.name}</span><span className="shrink-0 text-small text-muted">{formatDay(g.date)}</span></a></li>)}</ul>
          </Disclosure>
        </div>
      )}
    </Page>
  )
}
