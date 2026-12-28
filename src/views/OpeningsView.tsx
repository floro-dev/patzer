import { useEffect, useMemo, useState } from 'react'
import { Chess } from 'chess.js'
import { Board } from '../components/Board'
import { San } from '../components/MoveText'
import { Button, Empty, Page, Segmented, Select } from '../components/ui'
import { WdlBar } from '../components/WdlBar'
import { tryMove } from '../chess/motifs'
import { findOpening, openingName } from '../chess/openings'
import type { Color, TimeClass } from '../chess/types'
import { library } from '../data/library'
import { filterGames, nextMoves, openingStats, outcome, score } from '../data/stats'
import { formatDate, percent, plural, TIME_LABEL } from '../format'
import { go, href } from '../router'

type Sort = 'games' | 'best' | 'worst'

export function OpeningsView() {
  const { ready, games } = library.use()
  const [tab, setTab] = useState<'stats' | 'tree'>('stats')
  const [color, setColor] = useState<Color | 'all'>('all')
  const [time, setTime] = useState<TimeClass | 'all'>('all')
  const filtered = useMemo(() => filterGames(games, { color, time }), [games, color, time])
  const times = [...new Set(games.map((g) => g.timeClass))]
  const usable = games.some((g) => outcome(g))
  if (!ready) return <Page title="Eröffnungen">{null}</Page>

  return (
    <Page title="Eröffnungen">
      {!usable ? (
        <Empty title="Noch nichts auszuwerten" action={<Button onClick={() => go(href.import)}>Partien importieren</Button>}>
          Sobald Partien mit deiner Farbe und einem Ergebnis da sind, siehst du hier, welche Eröffnungen dir Punkte bringen.
        </Empty>
      ) : (
        <>
          <div className="mb-3 flex gap-2">
            <Select label="Farbe" value={color} onChange={setColor} options={[{ value: 'all', label: 'Beide Farben' }, { value: 'w', label: 'Mit Weiß' }, { value: 'b', label: 'Mit Schwarz' }]} />
            <Select label="Zeitkontrolle" value={time} onChange={setTime} options={[{ value: 'all', label: 'Alle Zeiten' }, ...times.map((t) => ({ value: t, label: TIME_LABEL[t] }))]} />
          </div>
          <Segmented label="Ansicht" value={tab} onChange={setTab} options={[{ value: 'stats', label: 'Bilanz' }, { value: 'tree', label: 'Repertoire' }]} />
          {tab === 'stats' ? <Stats games={filtered} /> : <Tree games={filtered} color={color} />}
        </>
      )}
    </Page>
  )
}

function Stats({ games }: { games: Parameters<typeof openingStats>[0] }) {
  const [sort, setSort] = useState<Sort>('games')
  const stats = useMemo(() => openingStats(games), [games])
  const total = stats.reduce((t, s) => ({ games: t.games + s.games, wins: t.wins + s.wins, draws: t.draws + s.draws, losses: t.losses + s.losses }), { games: 0, wins: 0, draws: 0, losses: 0 })
  // Bei „stärkste/schwächste“ erst ab drei Partien, sonst gewinnt der Zufall.
  const rows = sort === 'games' ? stats : stats.filter((s) => s.games >= 3).sort((a, b) => (score(b) - score(a)) * (sort === 'best' ? 1 : -1))
  if (!total.games) return <p className="py-8 text-muted">Keine Partie passt zu diesen Filtern.</p>
  return (
    <>
      <section className="mt-5 mb-6">
        <p className="mb-2 text-lg"><b>{percent(score(total))}</b> der Punkte aus {plural(total.games, 'Partie', 'Partien')}</p>
        <WdlBar tally={total} />
      </section>
      <div className="mb-1 flex items-center justify-between gap-3">
        <h2 className="text-xl font-bold">Nach Eröffnung</h2>
        <div className="w-40"><Select label="Sortierung" value={sort} onChange={setSort} options={[{ value: 'games', label: 'Häufigste' }, { value: 'best', label: 'Stärkste' }, { value: 'worst', label: 'Schwächste' }]} /></div>
      </div>
      {rows.length === 0 && <p className="py-6 text-muted">Für diese Sortierung braucht eine Eröffnung mindestens drei Partien.</p>}
      {rows.map((s) => (
        <details key={s.key} className="group border-b border-line">
          <summary className="cursor-pointer list-none py-3 [&::-webkit-details-marker]:hidden">
            <div className="mb-1.5 flex items-baseline justify-between gap-3">
              <span className="min-w-0"><span className="font-bold">{s.family}</span> <span className="tabular text-sm text-muted">{s.ecos.length > 1 ? `${s.ecos[0]}–${s.ecos.at(-1)}` : s.ecos[0]}</span></span>
              <span className="tabular shrink-0 font-bold">{percent(score(s))}</span>
            </div>
            <WdlBar tally={s} />
          </summary>
          <ul className="mb-3 space-y-3 border-l-2 border-line pl-3">
            {s.variations.map((v) => (
              <li key={v.name}>
                <div className="mb-1 flex items-baseline justify-between gap-3 text-[16px]">
                  <span>{v.name} <span className="tabular text-sm text-muted">{v.eco}</span></span>
                  <span className="tabular shrink-0">{percent(score(v))}</span>
                </div>
                <WdlBar tally={v} />
              </li>
            ))}
          </ul>
        </details>
      ))}
    </>
  )
}

function Tree({ games, color }: { games: Parameters<typeof nextMoves>[0]; color: Color | 'all' }) {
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
  const { moves, matching } = useMemo(() => nextMoves(games, path), [games, path])
  useEffect(() => {
    let live = true
    void findOpening(fens).then((o) => live && setName(openingName(o)))
    return () => { live = false }
  }, [fens])

  return (
    <div className="mt-4">
      <div className="-mx-4 sm:mx-0">
        <Board fen={fens.at(-1)!} orientation={color === 'b' ? 'b' : 'w'} interactive lastMove={last} label="Stellung im Zugbaum"
          onMove={(uci) => { const m = tryMove(new Chess(fens.at(-1)!), uci); if (m) setPath([...path, m.san]) }} />
      </div>
      <div className="flex min-h-14 items-center gap-2 py-2">
        <p className="min-w-0 flex-1 leading-snug">{path.length ? name || 'Kein Buchname' : 'Grundstellung'}</p>
        <Button variant="secondary" disabled={!path.length} onClick={() => setPath(path.slice(0, -1))}>Zurück</Button>
        <Button variant="secondary" disabled={!path.length} onClick={() => setPath([])}>Anfang</Button>
      </div>
      {path.length > 0 && (
        <p className="tabular mb-2 text-[16px] text-muted">
          {path.map((san, i) => <button key={i} className="mr-1.5 min-h-8" onClick={() => setPath(path.slice(0, i + 1))}>{i % 2 === 0 && `${i / 2 + 1}. `}<b className="text-text"><San san={san} /></b></button>)}
        </p>
      )}
      <h2 className="border-b border-line pb-1 font-bold">{moves.length ? `In deinen Partien folgte (${matching.length})` : 'Hier enden deine Partien im Zugbaum'}</h2>
      {moves.map((m) => (
        <button key={m.san} onClick={() => setPath([...path, m.san])} className="tabular grid w-full grid-cols-[4.5rem_3rem_1fr_3.2rem] items-center gap-2 border-b border-line py-3 text-left active:bg-raised">
          <b className="text-lg"><San san={m.san} /></b>
          <span className="text-muted">{m.games}×</span>
          <WdlBar tally={m} numbers={false} />
          <span className="text-right font-bold">{percent(score(m))}</span>
        </button>
      ))}
      {path.length > 0 && matching.length > 0 && (
        <details className="mt-4">
          <summary className="min-h-11 cursor-pointer py-2 font-bold">{plural(matching.length, 'Partie', 'Partien')} mit dieser Stellung</summary>
          {matching.slice(0, 30).map((g) => (
            <a key={g.id} href={href.review(g.id, path.length)} className="block border-b border-line py-2.5">
              {g.white.name} – {g.black.name}, {g.result.replace('1/2-1/2', '½–½')} <span className="text-muted">{formatDate(g.date)}</span>
            </a>
          ))}
        </details>
      )}
    </div>
  )
}
