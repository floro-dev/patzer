import { useEffect, useState } from 'react'
import { ClassBadge, CLASS_ORDER } from '../components/ClassBadge'
import { EvalGraph } from '../components/EvalGraph'
import { San } from '../components/MoveText'
import { BackLink, Button, Choice, Disclosure, LinkButton, Notice, Progress } from '../components/ui'
import { winLoss } from '../chess/evaluation'
import type { Color, GameAnalysis, GameMeta, MoveClass } from '../chess/types'
import { CLASS_LABEL, explainMove } from '../coach/coach'
import { library, removeGame, setMyColor } from '../data/library'
import { outcome } from '../data/stats'
import { formatDate, percent, plural } from '../format'
import { go, href } from '../router'
import { Timelapse } from './Timelapse'
import { useGame, type LoadedGame } from './useGame'

export function OverviewView({ id }: { id: string }) {
  const { loaded, problem } = useGame(id)
  if (problem) return <GameProblem text={problem} />
  if (!loaded) return null
  return <Overview key={id} {...loaded} />
}

export function GameProblem({ text }: { text: string }) {
  return (
    <main className="mx-auto grid max-w-[600px] gap-4 px-4 pt-[calc(env(safe-area-inset-top)+32px)]">
      <Notice tone="error">{text}</Notice>
      <LinkButton variant="primary" href={href.games}>Zu den Partien</LinkButton>
    </main>
  )
}

function titleOf(meta: GameMeta): string {
  const result = outcome(meta)
  if (!meta.myColor) return `${meta.white.name} gegen ${meta.black.name}`
  const opponent = (meta.myColor === 'w' ? meta.black : meta.white).name
  return result === 'win' ? `Sieg gegen ${opponent}` : result === 'loss' ? `Niederlage gegen ${opponent}` : result === 'draw' ? `Remis gegen ${opponent}` : `Partie gegen ${opponent}`
}

/** Die lehrreichsten Züge: größte eigene Fehler, dazu ein Glanzzug. In Partiereihenfolge. */
function keyMoments({ game, meta }: LoadedGame, analysis: GameAnalysis): number[] {
  const mine = (i: number) => !meta.myColor || game.moves[i].color === meta.myColor
  const loss = (i: number) => winLoss(analysis.evals[i], analysis.evals[i + 1], game.moves[i].color)
  const all = game.moves.map((_, i) => i)
  const mistakes = all.filter((i) => mine(i) && ['blunder', 'miss', 'mistake'].includes(analysis.classes[i])).sort((a, b) => loss(b) - loss(a)).slice(0, 3)
  const highlight = all.find((i) => mine(i) && analysis.classes[i] === 'brilliant') ?? all.find((i) => mine(i) && analysis.classes[i] === 'great')
  return [...mistakes, ...(highlight === undefined ? [] : [highlight])].sort((a, b) => a - b)
}

function Overview(props: LoadedGame) {
  const { meta, game, opening, analysis, checking, progress, evals, analysisError, reanalyze } = props
  // Der Zeitraffer läuft zu Ende, auch wenn Stockfish schon früher fertig ist.
  const [playing, setPlaying] = useState(false)
  const missing = !checking && !analysis
  useEffect(() => { if (missing && !matchMedia('(prefers-reduced-motion: reduce)').matches) setPlaying(true) }, [missing])
  const { puzzles } = library.use()
  const tasks = puzzles.filter((p) => p.gameId === meta.id).length
  const names: Record<Color, string> = { w: meta.myColor === 'w' ? 'Du' : meta.white.name, b: meta.myColor === 'b' ? 'Du' : meta.black.name }
  const order: Color[] = meta.myColor === 'b' ? ['b', 'w'] : ['w', 'b']
  const moments = analysis ? keyMoments(props, analysis) : []

  return (
    <main className="mx-auto w-full max-w-[600px] px-4 pt-[calc(env(safe-area-inset-top)+16px)] pb-[calc(env(safe-area-inset-bottom)+116px)]">
      <BackLink href={href.games} label="Partien" />
      <header className="mt-2 mb-6">
        <h1 className="text-display [overflow-wrap:anywhere]">{titleOf(meta)}</h1>
        <p className="mt-1 text-muted">{[opening.family, meta.ending].filter(Boolean).join(', ')}</p>
      </header>

      {analysisError ? (
        <div className="mb-8 grid gap-3"><Notice tone="error">{analysisError}</Notice><Button variant="primary" onClick={reanalyze}>Noch einmal versuchen</Button></div>
      ) : checking ? null : playing ? (
        <Timelapse game={game} bookPlies={opening.bookPlies} evals={evals} progress={analysis ? 1 : progress} complete={!!analysis} orientation={meta.myColor ?? 'w'} onDone={() => setPlaying(false)} />
      ) : !analysis ? (
        <section className="mb-8 rounded-m border border-edge bg-surface p-4" aria-live="polite">
          <p className="mb-3 font-semibold">{progress ? `Stockfish analysiert, ${Math.round(progress * 100)} %` : 'Analyse startet'}</p>
          <Progress value={progress} label="Analyse" />
          <p className="mt-3 text-small text-muted">Du kannst die Züge schon durchgehen. Die Erklärungen kommen, sobald die Analyse fertig ist.</p>
        </section>
      ) : (
        <>
          <section aria-label="Genauigkeit" className="mb-6 grid grid-cols-2 gap-3">
            {order.map((c) => (
              <div key={c} className="rounded-m border border-edge bg-surface p-4">
                <p className="truncate text-small text-muted">{names[c]}</p>
                <p className="font-mono text-display font-semibold">{percent(analysis.accuracy[c])}</p>
                <p className="text-small text-muted">Genauigkeit</p>
              </div>
            ))}
          </section>
          <section aria-label="Verlauf" className="mb-8"><EvalGraph analysis={analysis} ply={0} onSelect={(p) => go(href.walk(meta.id, p))} /></section>

          <section className="mb-8">
            <h2 className="mb-2 text-title">Wichtige Momente</h2>
            {moments.length === 0 && <p className="text-muted">Keine groben Fehler. Stark gespielt.</p>}
            <ol>
              {moments.map((i) => {
                const { tags } = explainMove({ ply: i, game, analysis, opening, me: meta.myColor })
                return (
                  <li key={i} className="border-t border-line last:border-b">
                    <a href={href.walk(meta.id, i + 1)} className="grid min-h-16 grid-cols-[28px_minmax(0,1fr)_24px] items-center gap-3 no-underline transition-colors duration-100 hover:bg-surface active:bg-raised">
                      <ClassBadge cls={analysis.classes[i]} size="28px" />
                      <span className="min-w-0">
                        <span className="block font-semibold"><San san={game.moves[i].san} /> <span className="font-normal text-muted">in Zug {Math.floor(i / 2) + 1}</span></span>
                        <span className="block truncate text-small text-muted">{tags[0] ? `${CLASS_LABEL[analysis.classes[i]]}: ${tags[0]}` : CLASS_LABEL[analysis.classes[i]]}</span>
                      </span>
                      <span className="text-muted"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M9 5l7 7-7 7" /></svg></span>
                    </a>
                  </li>
                )
              })}
            </ol>
          </section>
          <Disclosure title="Alle Zugbewertungen"><Counts game={game} analysis={analysis} order={order} names={names} id={meta.id} /></Disclosure>
        </>
      )}
      <Disclosure title="Mehr zur Partie"><Details meta={meta} canReanalyze={!!analysis} onReanalyze={reanalyze} /></Disclosure>

      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-bg pb-[env(safe-area-inset-bottom)]">
        <div className="mx-auto flex max-w-[600px] gap-3 px-4 py-3">
          {tasks > 0 && <LinkButton href={href.practice(meta.id)} className="min-h-13">{tasks === 1 ? 'Fehler üben' : `${tasks} Fehler üben`}</LinkButton>}
          <LinkButton variant="primary" href={href.walk(meta.id, 1)} className="flex-1">Partie durchgehen</LinkButton>
        </div>
      </div>
    </main>
  )
}

function Counts({ game, analysis, order, names, id }: { game: LoadedGame['game']; analysis: GameAnalysis; order: Color[]; names: Record<Color, string>; id: string }) {
  const hits = (cls: MoveClass, c: Color) => analysis.classes.flatMap((k, i) => (k === cls && game.moves[i].color === c ? [i] : []))
  return (
    <table className="w-full table-fixed">
      <thead><tr className="text-small text-muted"><th scope="col" className="w-1/2 text-left font-normal"><span className="sr-only">Bewertung</span></th>{order.map((c) => <th key={c} scope="col" className="truncate px-1 text-center font-normal">{names[c]}</th>)}</tr></thead>
      <tbody>
        {CLASS_ORDER.map((cls) => (
          <tr key={cls} className="border-t border-line">
            <th scope="row" className="text-left font-normal"><span className="flex min-h-12 items-center gap-3"><ClassBadge cls={cls} />{CLASS_LABEL[cls]}</span></th>
            {order.map((c) => {
              const found = hits(cls, c)
              return (
                <td key={c} className="text-center font-mono">
                  {found.length ? <a href={href.walk(id, found[0] + 1)} aria-label={`${found.length} × ${CLASS_LABEL[cls]}, ersten ansehen`} className="mx-auto grid size-12 place-items-center rounded-m font-semibold underline decoration-edge underline-offset-4 transition-colors duration-100 hover:bg-raised">{found.length}</a> : <span className="text-muted">0</span>}
                </td>
              )
            })}
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function Details({ meta, canReanalyze, onReanalyze }: { meta: GameMeta; canReanalyze: boolean; onReanalyze: () => void }) {
  const [confirm, setConfirm] = useState(false)
  return (
    <div className="grid gap-6">
      <p className="text-muted">{formatDate(meta.date)}, {plural(Math.ceil(meta.plies / 2), 'Zug', 'Züge')}{meta.eco && `, ECO ${meta.eco}`}{meta.variation && `, ${meta.variation}`}</p>
      <Choice label="Ich habe gespielt mit" value={meta.myColor ?? 'none'} onChange={(v) => void setMyColor(meta, v === 'none' ? null : v)}
        options={[{ value: 'w', label: 'Weiß' }, { value: 'b', label: 'Schwarz' }, { value: 'none', label: 'Fremde Partie' }]} />
      <div className="grid gap-3">
        {canReanalyze && <Button onClick={onReanalyze}>Neu analysieren</Button>}
        {meta.url && <LinkButton href={meta.url} target="_blank" rel="noreferrer">Bei Chess.com ansehen</LinkButton>}
        <Button variant="danger" onClick={() => (confirm ? void removeGame(meta.id).then(() => go(href.games)) : setConfirm(true))}>{confirm ? 'Wirklich löschen?' : 'Partie löschen'}</Button>
      </div>
    </div>
  )
}
