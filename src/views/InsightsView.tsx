import { useEffect, useMemo, useState } from 'react'
import { San } from '../components/MoveText'
import { TrendChart } from '../components/TrendChart'
import { Button, Empty, Icon, LinkButton, Page } from '../components/ui'
import { INSIGHT_VERSION, overview, PATTERN, trend, type PatternStat, type TrendPoint } from '../data/insights'
import { completeInsights, enqueue, library, queue } from '../data/library'
import { updateSettings } from '../data/settings'
import { formatDate, percent, plural } from '../format'
import { go, href } from '../router'
import { Speech } from '../trainer/Trainer'
import { themeLabel } from '../training/tactics'
import { STATS_TABS } from './StatsView'

/** Ab so vielen Partien sind Muster mehr als Zufall. */
const ENOUGH = 3

/** Springt zur passenden Übung: Taktik mit dem Thema oder die Eröffnungen. */
function practise({ pattern }: PatternStat) {
  const { theme } = PATTERN[pattern]
  if (theme === null) return go(href.training)
  updateSettings({ tacticsTheme: theme })
  go(href.tactics)
}
const exercise = ({ pattern }: PatternStat) => {
  const { theme } = PATTERN[pattern]
  return theme === null ? 'Eröffnungen üben' : theme === 'all' ? 'Taktik üben' : `${themeLabel(theme)} üben`
}
/** „jeder 6. Zug“ */
const every = (rate: number) => `jeder ${Math.max(2, Math.round(1 / rate))}. Zug`

export function InsightsView() {
  const { ready, games } = library.use()
  const { current } = queue.use()
  useEffect(() => { if (ready) void completeInsights() }, [ready, games])
  const data = useMemo(() => overview(games), [games])
  const course = useMemo(() => trend(games), [games])
  if (!ready) return null
  const open = games.filter((g) => g.myColor && !g.summary)
  const waiting = games.some((g) => g.myColor && g.summary && g.summary.insight?.v !== INSIGHT_VERSION)

  if (data.games < ENOUGH)
    return (
      <Page title="Statistik" bar={STATS_TABS('insights')}>
        {waiting ? <p className="py-8 text-muted">Deine Partien werden ausgewertet.</p> : (
          <Empty title="Noch zu wenig zum Vergleichen" action={current ? <LinkButton href={href.games}>Analyse läuft</LinkButton>
            : open.length > 0 ? <Button variant="primary" onClick={() => enqueue(open.slice(0, 20).map((g) => g.id))}>{open.length === 1 ? 'Partie analysieren' : `${Math.min(20, open.length)} Partien analysieren`}</Button>
              : <LinkButton variant="primary" href={href.import}>Partien holen</LinkButton>}>
            Ab drei analysierten Partien siehst du hier, welche Fehler dir immer wieder passieren und was du dagegen üben kannst.
          </Empty>
        )}
      </Page>
    )
  const [top] = data.patterns
  return (
    <Page title="Statistik" bar={STATS_TABS('insights')}>
      <section className="mt-5 mb-10">
        {top ? (
          <Speech mood="book" play="auswertung" below={<Button variant="primary" className="w-full" onClick={() => practise(top)}>{exercise(top)}</Button>}>
            <h2 className="font-bold">Übe das zuerst</h2>
            <p>{PATTERN[top.pattern].title}: Das kam in {top.games} von {data.games} Partien vor.</p>
          </Speech>
        ) : <Speech mood="best" play="auswertung" below={<Button className="w-full" onClick={() => go(href.tactics)}>Taktik üben</Button>}><h2 className="font-bold">Keine groben Fehler</h2><p>Nicht einer in {data.games} Partien.</p></Speech>}
      </section>

      {data.patterns.length > 0 && (
        <section className="mb-10">
          <h2 className="mb-2 text-title">Das passiert dir am häufigsten</h2>
          <ul>{data.patterns.slice(0, 4).map((p) => <PatternRow key={p.pattern} stat={p} games={data.games} />)}</ul>
          <p className="mt-3 text-small text-muted">Aus deinen letzten {plural(data.games, 'analysierten Partie', 'analysierten Partien')}.</p>
        </section>
      )}

      <Pace {...data} />
      {course ? <Course {...course} /> : (
        <section className="mb-10">
          <h2 className="mb-2 text-title">Wirst du besser?</h2>
          <p className="text-muted">Ab fünf analysierten Partien gegen echte Gegner siehst du hier deinen Verlauf.</p>
        </section>
      )}
      {open.length > 0 && !current && <Button className="w-full" onClick={() => enqueue(open.slice(0, 20).map((g) => g.id))}>{open.length === 1 ? 'Noch eine Partie analysieren' : `${Math.min(20, open.length)} weitere Partien analysieren`}</Button>}
    </Page>
  )
}

function PatternRow({ stat, games }: { stat: PatternStat; games: number }) {
  return (
    <li className="border-t border-line last:border-b">
      <details className="group">
        <summary className="grid min-h-16 grid-cols-[minmax(0,1fr)_auto_20px] items-center gap-3 py-2 transition-colors duration-100 hover:bg-surface">
          <span className="font-semibold">{PATTERN[stat.pattern].title}</span>
          <span className="text-right text-small text-muted"><span className="font-mono text-body font-semibold text-text">{stat.games}</span> von {games}</span>
          <span className="text-muted transition-transform duration-150 group-open:rotate-180"><Icon name="down" size={20} /></span>
        </summary>
        <ul className="mb-3">
          {stat.examples.map(({ game, ply, san }) => (
            <li key={`${game.id}${ply}`}>
              <a href={href.walk(game.id, ply + 1)} className="grid min-h-12 grid-cols-[minmax(0,1fr)_auto_20px] items-center gap-3 rounded-m pl-4 no-underline transition-colors duration-100 hover:bg-surface active:bg-raised">
                <span className="truncate"><San san={san} /> <span className="text-muted">gegen {(game.myColor === 'w' ? game.black : game.white).name}</span></span>
                <span className="text-small text-muted">Zug {Math.floor(ply / 2) + 1}</span>
                <span className="text-muted"><Icon name="forward" size={20} /></span>
              </a>
            </li>
          ))}
        </ul>
        <Button className="mb-4 w-full" onClick={() => practise(stat)}>{exercise(stat)}</Button>
      </details>
    </li>
  )
}

/** Nur, wenn der Unterschied deutlich ist. Sonst gäbe es nichts zu lernen. */
function Pace({ pace, low }: ReturnType<typeof overview>) {
  const hasty = pace && pace.fast > 0 && pace.fast >= 1.3 * pace.calm
  const pressed = pace && low !== null && low >= 1.5 * pace.calm
  if (!pace || (!hasty && !pressed)) return null
  return (
    <section className="mb-10">
      <h2 className="mb-2 text-title">Nimm dir mehr Zeit</h2>
      {hasty && (
        <p>Ziehst du in unter 5 Sekunden, ist {every(pace.fast)} ein Fehler. {pace.calm > 0 ? `Überlegst du länger, ist es nur ${every(pace.calm)}.` : 'Überlegst du länger, passiert dir keiner.'}</p>
      )}
      {pressed && <p className={hasty ? 'mt-2' : ''}>Ist deine Zeit fast abgelaufen, ist es {every(low)}.</p>}
    </section>
  )
}

function Course({ points, change }: { points: TrendPoint[]; change: number | null }) {
  // Ohne eigene Auswahl immer die neueste Partie, auch wenn gerade welche dazukommen.
  const [selected, setSelected] = useState<string | null>(null)
  const found = points.findIndex((p) => p.game.id === selected)
  const i = found < 0 ? points.length - 1 : found
  const { game, accuracy, average } = points[i]
  const shift = change === null ? null : Math.round(change)
  return (
    <section className="mb-10">
      <h2 className="mb-1 text-title">Wirst du besser?</h2>
      <p className="mb-3">{shift === null ? `Noch kein klarer Trend. Deine Genauigkeit liegt im Schnitt bei ${percent(points.reduce((sum, p) => sum + p.accuracy, 0) / points.length)}.`
        : shift > 0 ? `Ja: Deine Genauigkeit ist zuletzt um ${shift} Punkte gestiegen.` : `Gerade nicht: Deine Genauigkeit ist zuletzt um ${-shift} Punkte gesunken.`}</p>
      <TrendChart points={points} selected={i} onSelect={(n) => setSelected(points[n].game.id)} />
      <a href={href.overview(game.id)} className="mt-1 grid min-h-14 grid-cols-[minmax(0,1fr)_auto_20px] items-center gap-3 rounded-m no-underline transition-colors duration-100 hover:bg-surface active:bg-raised">
        <span className="min-w-0"><span className="block truncate font-semibold">{(game.myColor === 'w' ? game.black : game.white).name}</span><span className="block text-small text-muted">{formatDate(game.date)}, Schnitt <span className="font-mono">{percent(average)}</span></span></span>
        <span className="font-mono font-semibold">{percent(accuracy)}</span>
        <span className="text-muted"><Icon name="forward" size={20} /></span>
      </a>
      <p className="mt-1 text-small text-muted">Punkte sind einzelne Partien, die Linie ist der Schnitt der letzten fünf.</p>
    </section>
  )
}
