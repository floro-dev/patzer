import { useEffect, useMemo, useRef, useState } from 'react'
import { Board } from '../components/Board'
import { Button, Choice, Icon, LinkButton, Notice, Page } from '../components/ui'
import type { Color } from '../chess/types'
import { other } from '../chess/types'
import { library } from '../data/library'
import { settings, updateSettings } from '../data/settings'
import { Engine } from '../engine/engine'
import { botMove, loadMaia, MAX_ELO, MIN_ELO } from '../play/bot'
import { stateOf, takeBack, type PlayedGame, type PlayState } from '../play/game'
import { FACE, LINES, STYLE, type Moment } from '../play/lines'
import { match, myRating, saveMatch, startMatch, updateMatch } from '../play/store'
import { go, href } from '../router'
import { Figure } from '../trainer/Figure'
import { ANIMALS, PERSONAS } from '../trainer/personas'

const STEP = 50
const clampElo = (e: number) => Math.max(MIN_ELO, Math.min(MAX_ELO, Math.round(e / STEP) * STEP))

export function PlayView() {
  const s = settings.use()
  const { ready } = library.use()
  const { game } = match.use()
  if (!ready) return null
  const running = game && !stateOf(game).end ? game : null
  const animal = s.opponent ?? (s.trainer && s.trainer !== 'none' ? s.trainer : 'nico')
  const mine = myRating()
  const elo = s.opponentElo || clampElo(mine ?? 400)
  const setElo = (e: number) => updateSettings({ opponentElo: clampElo(e) })
  return (
    <Page title="Spielen">
      {running && (
        <section className="mb-8 rounded-m border border-edge bg-surface p-4">
          <p className="mb-3 font-semibold">Deine Partie gegen {PERSONAS[running.animal].name} läuft noch, Zug {Math.floor(running.moves.length / 2) + 1}.</p>
          <LinkButton variant="primary" href={href.match} className="w-full">Weiterspielen</LinkButton>
        </section>
      )}
      <fieldset className="mb-6">
        <legend className="mb-3 font-semibold">Dein Gegner</legend>
        <div className="grid grid-cols-3 gap-2">
          {ANIMALS.map((a) => (
            <label key={a} className="relative grid cursor-pointer justify-items-center rounded-m border border-edge px-1 pt-3 pb-3 text-center transition-colors duration-100 hover:bg-surface has-checked:border-text has-checked:bg-raised has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent">
              <input type="radio" name="opponent" checked={animal === a} onChange={() => updateSettings({ opponent: a })} className="absolute inset-0 size-full cursor-inherit appearance-none outline-none" />
              <span className="w-full max-w-24"><Figure key={animal === a ? 'an' : 'aus'} animal={a} mood={animal === a ? 'great' : 'good'} name={PERSONAS[a].name} loops={2} /></span>
              <span className="mt-1 text-title font-bold">{PERSONAS[a].name}</span>
            </label>
          ))}
        </div>
        <p className="mt-3 text-muted">{STYLE[animal]}</p>
      </fieldset>
      <div className="mb-6">
        <div className="flex items-baseline justify-between gap-4">
          <label htmlFor="elo" className="font-semibold">Stärke</label>
          <output htmlFor="elo" className="font-mono text-title font-semibold">{elo} Elo</output>
        </div>
        <div className="mt-1 grid grid-cols-[48px_minmax(0,1fr)_48px] items-center gap-3">
          <Button aria-label="Schwächer" className="px-0" disabled={elo <= MIN_ELO} onClick={() => setElo(elo - STEP)}><Icon name="minus" /></Button>
          <input id="elo" type="range" min={MIN_ELO} max={MAX_ELO} step={STEP} value={elo} onChange={(e) => setElo(Number(e.target.value))} aria-valuetext={`${elo} Elo`} className="slider" />
          <Button aria-label="Stärker" className="px-0" disabled={elo >= MAX_ELO} onClick={() => setElo(elo + STEP)}><Icon name="plus" /></Button>
        </div>
        <p className="mt-2 text-small text-muted">Ungefähr wie bei Chess.com.{mine ? <> Deine letzte Wertung dort: <span className="font-mono">{mine}</span></> : ''}</p>
      </div>
      <Choice label="Du spielst mit" value={s.opponentColor} onChange={(opponentColor) => updateSettings({ opponentColor })} options={[{ value: 'w', label: 'Weiß' }, { value: 'random', label: 'Zufall' }, { value: 'b', label: 'Schwarz' }]} />
      <Button variant={running ? 'secondary' : 'primary'} className="mt-6 min-h-13 w-full" onClick={() => { startMatch(animal, elo, s.opponentColor); go(href.match) }}>
        {running ? 'Stattdessen neu anfangen' : `Gegen ${PERSONAS[animal].name} spielen`}
      </Button>
    </Page>
  )
}

export function MatchView() {
  const { game } = match.use()
  if (!game)
    return (
      <Page title="Spielen" back={{ href: href.play, label: 'Spielen' }}>
        <p className="mb-6 text-muted">Gerade läuft keine Partie.</p>
        <LinkButton variant="primary" href={href.play}>Gegner wählen</LinkButton>
      </Page>
    )
  return <Match key={game.startedAt} game={game} />
}

/** Was ist zuletzt passiert? Der Zug des Trainers geht vor, Schach vor Schlagen. `null`: nichts Besonderes. */
function momentOf(game: PlayedGame, s: PlayState): Moment | null {
  if (s.end) return s.end.winner === null ? 'draw' : s.end.winner === game.me ? 'lost' : 'wins'
  if (!s.sans.length) return 'start'
  const [mine, theirs] = s.turn === game.me ? [s.sans.at(-2), s.sans.at(-1)] : [s.sans.at(-1), undefined]
  if (theirs?.includes('+')) return 'checks'
  if (theirs?.includes('x')) return 'takes'
  if (mine?.includes('+')) return 'checked'
  return mine?.includes('x') ? 'loses' : null
}

/** Eigene Engine, damit Analyse und Gegner sich nicht in die Quere kommen */
const engine = new Engine()

function Match({ game }: { game: PlayedGame }) {
  const s = useMemo(() => stateOf(game), [game])
  const { animal, me } = game
  const { name } = PERSONAS[animal]
  const [error, setError] = useState<string | null>(null)
  const [giveUp, setGiveUp] = useState(false)
  const [retry, setRetry] = useState(0)
  const myTurn = !s.end && s.turn === me

  // Der Trainer zieht. Wird vorher zurückgenommen oder die Seite verlassen, verfällt sein Zug.
  useEffect(() => {
    if (s.end || s.turn === me) return
    const abort = new AbortController()
    setError(null)
    const pause = new Promise((r) => setTimeout(r, 700))
    const move = loadMaia().then((maia) => botMove(engine, maia, s.chess, game.elo, animal, { signal: abort.signal }))
    void Promise.all([move, pause]).then(([uci]) => {
      if (!abort.signal.aborted) updateMatch({ ...game, moves: [...game.moves, uci] })
    }, () => { if (!abort.signal.aborted) setError(`${name} findet gerade keinen Zug.`) })
    return () => abort.abort()
  }, [s, me, game, animal, name, retry])
  useEffect(() => { if (s.end) void saveMatch().catch(() => setError('Die Partie ließ sich nicht speichern.')) }, [s.end])
  // „Wirklich aufgeben?“ gilt nur kurz.
  useEffect(() => {
    if (!giveUp) return
    const timer = setTimeout(() => setGiveUp(false), 4000)
    return () => clearTimeout(timer)
  }, [giveUp])

  // Passiert nichts Besonderes, bleibt der letzte Kommentar stehen.
  const moment = momentOf(game, s)
  const spoken = useRef({ moment: 'start' as Moment, at: 0 })
  if (moment) spoken.current = { moment, at: game.moves.length }
  const line = LINES[animal][spoken.current.moment]
  const headline = s.end
    ? s.end.winner === null ? `Remis, ${s.end.reason}` : s.end.winner === me ? `Du hast gewonnen, ${s.end.reason}` : `${name} hat gewonnen, ${s.end.reason}`
    : myTurn ? 'Du bist dran' : `${name} überlegt`

  const player = (color: Color) => (
    <p className="flex h-8 items-center gap-2 px-4 text-small">
      <span className="truncate font-semibold">{color === me ? 'Du' : name}</span>
      {color !== me && <span className="font-mono text-muted">{game.elo}</span>}
    </p>
  )
  return (
    <main className="walk mx-auto grid h-dvh max-w-[600px] grid-rows-[auto_minmax(0,1fr)_auto] pt-[env(safe-area-inset-top)]">
      <section aria-label="Brett" className="mx-auto w-full max-w-[calc(100dvh-env(safe-area-inset-top)-env(safe-area-inset-bottom)-330px)] min-w-[min(100%,296px)]">
        <header className="flex min-h-14 items-center justify-between pr-4 pl-4">
          <a href={href.play} className="-ml-2 inline-flex min-h-12 items-center gap-1 rounded-m pr-3 font-medium text-muted no-underline transition-colors duration-100 hover:text-text"><Icon name="back" />Spielen</a>
          <span className="text-muted">Zug <span className="font-mono">{Math.floor(Math.max(0, game.moves.length - (s.end ? 1 : 0)) / 2) + 1}</span></span>
        </header>
        {player(other(me))}
        <div className="grid justify-items-center">
          <Board fen={s.fen} orientation={me} interactive={myTurn} onMove={(uci) => updateMatch({ ...game, moves: [...game.moves, uci] })} lastMove={s.last} label={`Partie gegen ${name}`} />
        </div>
        {player(me)}
      </section>
      <section aria-live="polite" className="min-h-0 overflow-y-auto overscroll-contain border-t border-line px-4 pt-3">
        <div className="grid grid-cols-[88px_minmax(0,1fr)] items-end gap-3 border-b border-line">
          <Figure key={`${spoken.current.at}-${spoken.current.moment}`} animal={animal} mood={FACE[spoken.current.moment]} name={name} loops={3} />
          <div className="speech mb-3 min-w-0 rounded-m border border-edge bg-surface px-3 py-2">
            <h2 className="font-bold">{headline}</h2>
            <p>{line}</p>
          </div>
        </div>
        {error && <div className="mt-3 grid gap-3"><Notice tone="error">{error}</Notice>{!s.end && <Button onClick={() => setRetry(retry + 1)}>Noch einmal versuchen</Button>}</div>}
      </section>
      <nav aria-label="Partie" className="border-t border-line bg-bg pb-[env(safe-area-inset-bottom)]">
        <div className="grid grid-cols-2 gap-3 px-4 py-3">
          {s.end ? (
            <>
              <LinkButton className="min-h-13" href={href.play}>Neue Partie</LinkButton>
              {game.savedAs ? <LinkButton variant="primary" href={href.overview(game.savedAs)}>Analysieren</LinkButton> : <Button variant="primary" disabled>Analysieren</Button>}
            </>
          ) : (
            <>
              <Button className="min-h-13 px-2" onClick={() => (giveUp ? updateMatch({ ...game, resigned: me }) : setGiveUp(true))}>{giveUp ? 'Wirklich?' : 'Aufgeben'}</Button>
              <Button className="min-h-13 px-2" disabled={takeBack(game) === game} onClick={() => updateMatch(takeBack(game))}>Zurücknehmen</Button>
            </>
          )}
        </div>
      </nav>
    </main>
  )
}
