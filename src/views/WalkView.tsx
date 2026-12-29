import { MateBadge } from '../components/MateBadge'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Chess } from 'chess.js'
import { Board, type Arrow } from '../components/Board'
import { classColor, ClassBadge } from '../components/ClassBadge'
import { EvalBar } from '../components/EvalBar'
import { MoveText, San } from '../components/MoveText'
import { Button, Icon, Sheet } from '../components/ui'
import { formatScore } from '../chess/evaluation'
import { tryMove } from '../chess/motifs'
import type { Color, GameAnalysis, MoveClass } from '../chess/types'
import { other } from '../chess/types'
import { describeLine, explainMove } from '../coach/coach'
import { useLiveEval } from '../engine/live'
import { go, href } from '../router'
import { Quip, Speech } from '../trainer/Trainer'
import { GameProblem } from './OverviewView'
import { useGame, type LoadedGame } from './useGame'

interface Variation {
  sans: string[]
  ucis: string[]
  fens: string[]
  cursor: number
}
const BEST = 'var(--c-best)'
const isMistake = (c: MoveClass) => c === 'mistake' || c === 'blunder' || c === 'miss'

export function WalkView({ id, ply }: { id: string; ply: number }) {
  const { loaded, problem } = useGame(id)
  if (problem) return <GameProblem text={problem} />
  if (!loaded) return null
  return <Walk key={id} {...loaded} ply={Math.max(0, Math.min(loaded.game.moves.length, ply))} />
}

function Walk({ meta, game, opening, analysis, checking, progress, ply }: LoadedGame & { ply: number }) {
  const [orientation, setOrientation] = useState<Color>(meta.myColor ?? 'w')
  const [variation, setVariation] = useState<Variation | null>(null)
  const [listOpen, setListOpen] = useState(false)
  const last = game.moves.length
  const done = variation ? variation.cursor === variation.sans.length : ply === last

  const show = useCallback((next: number) => {
    setVariation(null)
    // Ersetzen statt anhängen: „Zurück“ führt zur Übersicht, nicht durch jeden einzelnen Zug.
    history.replaceState(null, '', href.walk(meta.id, next))
    window.dispatchEvent(new HashChangeEvent('hashchange'))
  }, [meta.id])
  const step = useCallback((by: 1 | -1) => {
    if (variation) {
      const cursor = variation.cursor + by
      if (cursor < 0) setVariation(null)
      else if (cursor < variation.fens.length) setVariation({ ...variation, cursor })
    } else if (ply + by >= 0 && ply + by <= last) show(ply + by)
  }, [variation, ply, last, show])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || listOpen) return
      if (e.key === 'ArrowRight') step(1)
      else if (e.key === 'ArrowLeft') step(-1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [step, listOpen])

  const fen = variation ? variation.fens[variation.cursor] : game.fens[ply]
  const live = useLiveEval(variation ? fen : null)
  const score = variation ? live : (analysis?.evals[ply] ?? null)
  const comment = useMemo(
    () => (analysis && ply > 0 ? explainMove({ ply: ply - 1, game, analysis, opening, me: meta.myColor }) : null),
    [analysis, ply, game, opening, meta.myColor],
  )
  const cls = analysis && ply > 0 ? analysis.classes[ply - 1] : undefined
  const played = game.moves[ply - 1]
  const rival = !!meta.myColor && !!played && played.color !== meta.myColor
  const mate = !!played?.san.endsWith('#')
  const best = analysis && ply > 0 ? analysis.evals[ply - 1].lines[0] : undefined
  const showBest = !!best && !!cls && best.pv[0] !== played.uci && (isMistake(cls) || cls === 'inaccuracy')
  const nextMistake = analysis ? analysis.classes.findIndex((c, i) => i >= ply && isMistake(c) && (!meta.myColor || game.moves[i].color === meta.myColor)) : -1

  const extend = (from: Variation, ucis: string[], cursor?: number) => {
    const chess = new Chess(from.fens.at(-1)!)
    const next = { ...from, sans: [...from.sans], ucis: [...from.ucis], fens: [...from.fens] }
    for (const uci of ucis) {
      const m = tryMove(chess, uci)
      if (!m) break
      next.sans.push(m.san)
      next.ucis.push(uci)
      next.fens.push(chess.fen())
    }
    setVariation({ ...next, cursor: cursor ?? next.sans.length })
  }
  const onBoardMove = (uci: string) => {
    if (!variation) return game.moves[ply]?.uci === uci ? show(ply + 1) : extend({ sans: [], ucis: [], fens: [fen], cursor: 0 }, [uci])
    const at = variation.cursor
    extend({ sans: variation.sans.slice(0, at), ucis: variation.ucis.slice(0, at), fens: variation.fens.slice(0, at + 1), cursor: at }, [uci])
  }

  const arrows: Arrow[] = []
  if (variation) { if (live?.lines[0]) arrows.push({ uci: live.lines[0].pv[0], color: BEST }) }
  else if (showBest) arrows.push({ uci: best.pv[0], color: BEST }, { uci: played.uci, color: classColor(cls!) })

  // Neuer Zug, neuer Text: Der Coach beginnt immer oben.
  const panel = useRef<HTMLDivElement>(null)
  useEffect(() => { panel.current?.scrollTo(0, 0) }, [ply, variation === null])

  const player = (color: Color) => {
    const p = color === 'w' ? meta.white : meta.black
    return (
      <p className="flex h-8 items-center gap-2 px-4 text-small">
        <span className="truncate font-semibold">{meta.myColor === color ? `${p.name} (du)` : p.name}</span>
        {p.rating && <span className="font-mono text-muted">{p.rating}</span>}
        {color === orientation && score && <span className="ml-auto font-mono text-body font-semibold tracking-tighter" aria-label={`Bewertung ${formatScore(score)}`}>{formatScore(score)}</span>}
      </p>
    )
  }

  return (
    <main className="walk mx-auto grid h-dvh max-w-[1100px] grid-rows-[auto_minmax(0,1fr)_auto] pt-[env(safe-area-inset-top)] lg:grid-cols-[minmax(0,1fr)_400px] lg:grid-rows-[minmax(0,1fr)_auto] lg:gap-x-8 lg:px-8">
      <section aria-label="Brett" className="mx-auto w-full max-w-[calc(100dvh-env(safe-area-inset-top)-env(safe-area-inset-bottom)-356px)] min-w-[min(100%,296px)] lg:row-span-2 lg:max-w-[calc(100dvh-160px)]">
        <header className="flex min-h-14 items-center justify-between pr-2 pl-4">
          <a href={href.overview(meta.id)} className="-ml-2 inline-flex min-h-12 items-center gap-1 rounded-m pr-3 font-medium text-muted no-underline transition-colors duration-100 hover:text-text"><Icon name="back" />Übersicht</a>
          <div className="flex items-center">
            <button type="button" onClick={() => setListOpen(true)} aria-label={`Alle Züge anzeigen, gerade Zug ${Math.ceil(ply / 2)} von ${Math.ceil(last / 2)}`}
              className="inline-flex min-h-12 items-center gap-1 rounded-m px-3 font-mono text-muted transition-colors duration-100 hover:text-text">{Math.ceil(ply / 2)}/{Math.ceil(last / 2)}<Icon name="down" size={20} /></button>
            <button type="button" onClick={() => setOrientation(other)} aria-label="Brett drehen" className="grid size-12 place-items-center rounded-m text-muted transition-colors duration-100 hover:text-text"><Icon name="flip" /></button>
          </div>
        </header>
        {player(other(orientation))}
        <div className="grid grid-cols-[minmax(8px,1fr)_round(down,calc(100%-8px),8px)]">
          <EvalBar score={score} orientation={orientation} />
          <Board fen={fen} orientation={orientation} interactive onMove={onBoardMove} arrows={arrows}
            lastMove={variation ? variation.ucis[variation.cursor - 1] : played?.uci}
            lastMoveColor={!variation && cls ? classColor(cls) : undefined} badge={variation ? undefined : cls} />
        </div>
        {player(orientation)}
      </section>

      <section ref={panel} aria-label="Coach" aria-live="polite" className="min-h-0 overflow-y-auto overscroll-contain border-t border-line px-4 pt-3 lg:border-t-0 lg:pt-22">
        {variation ? (
          <Speech mood="good" play="variante" below={<VariationText variation={variation} live={live} me={meta.myColor} onJump={(cursor) => setVariation({ ...variation, cursor })} />}>
            <h2 className="font-bold">So könnte es weitergehen</h2>
          </Speech>
        ) : checking ? null : !analysis ? (
          <Speech mood="book" play="warten"><p>{progress ? `Stockfish analysiert, ${Math.round(progress * 100)} %.` : 'Die Analyse startet.'} Gleich kann ich dir mehr sagen.</p></Speech>
        ) : comment && cls ? (
          <Speech mood={mate ? 'mate' : cls} rival={rival} play={ply} below={
            <>
              <p><MoveText text={comment.text} /></p>
              {comment.better && <p className="mt-2 text-muted"><MoveText text={comment.better} /></p>}
              {showBest && <Button variant="quiet" className="-ml-2" onClick={() => extend({ sans: [], ucis: [], fens: [game.fens[ply - 1]], cursor: 0 }, best.pv, 1)}>Zeig mir, wie es weitergeht</Button>}
            </>
          }>
            <h2 className="flex items-center gap-2 font-bold">{mate ? <MateBadge won={!rival} /> : <ClassBadge cls={cls} size="24px" />}<span className="min-w-0"><MoveText text={comment.headline} /></span></h2>
            <Quip mood={mate ? 'mate' : cls} rival={rival} />
          </Speech>
        ) : <Speech mood="good" play="anfang"><p>Tippe auf Weiter, um die Partie Zug für Zug durchzugehen.</p></Speech>}
      </section>

      <nav aria-label="Züge" className="border-t border-line bg-bg pb-[env(safe-area-inset-bottom)] lg:border-t-0">
        <div className="grid grid-cols-[56px_minmax(0,1fr)_minmax(0,1fr)] gap-3 px-4 py-3">
          <Button aria-label="Einen Zug zurück" className="min-h-13 px-0" disabled={ply === 0 && !variation} onClick={() => step(-1)}><Icon name="back" /></Button>
          {variation
            ? <Button className="min-h-13 px-2" onClick={() => setVariation(null)}>Zur Partie</Button>
            : <Button className="min-h-13 px-2" disabled={nextMistake < 0} onClick={() => show(nextMistake + 1)}>Nächster Fehler</Button>}
          {/* Der meistbenutzte Knopf liegt rechts, dort ist der Daumen. */}
          {done && !variation
            ? <Button variant="primary" onClick={() => go(href.overview(meta.id))}>Fertig</Button>
            : <Button variant="primary" disabled={done} onClick={() => step(1)}>Weiter</Button>}
        </div>
      </nav>

      <Sheet title="Alle Züge" open={listOpen} onClose={() => setListOpen(false)}>
        <MoveList game={game} analysis={analysis} ply={ply} onSelect={(p) => { setListOpen(false); show(p) }} />
      </Sheet>
    </main>
  )
}

function VariationText({ variation: v, live, me, onJump }: { variation: Variation; live: ReturnType<typeof useLiveEval>; me: Color | null; onJump: (cursor: number) => void }) {
  const next = live?.lines[0] ? describeLine(v.fens[v.cursor], live.lines[0], me) : null
  return (
    <>
      <ol className="mb-2 flex flex-wrap gap-1">
        {v.sans.map((san, i) => (
          <li key={i}><button type="button" aria-current={v.cursor === i + 1 ? 'step' : undefined} onClick={() => onJump(i + 1)}
            className="min-h-9 rounded-s border border-transparent px-2 text-muted transition-colors duration-100 hover:text-text aria-[current=step]:border-edge aria-[current=step]:bg-raised aria-[current=step]:text-text"><San san={san} /></button></li>
        ))}
      </ol>
      <p>{live?.over ? (live.over === 'draw' ? 'Diese Stellung ist remis.' : 'Matt. Die Variante ist zu Ende.') : next ? <>Am besten jetzt: <MoveText text={next.text} /></> : <span className="text-muted">Stockfish rechnet.</span>}</p>
    </>
  )
}

function MoveList({ game, analysis, ply, onSelect }: { game: LoadedGame['game']; analysis: GameAnalysis | null; ply: number; onSelect: (ply: number) => void }) {
  const active = useRef<HTMLButtonElement>(null)
  useEffect(() => { active.current?.scrollIntoView({ block: 'center' }) }, [])
  const [, turn, , , , full] = game.fens[0].split(' ')
  const cells: (number | null)[] = [...(turn === 'b' ? [null] : []), ...game.moves.map((_, i) => i)]
  return (
    <ol className="px-4 py-2">
      {Array.from({ length: Math.ceil(cells.length / 2) }, (_, r) => (
        <li key={r} className="grid grid-cols-[40px_minmax(0,1fr)_minmax(0,1fr)] items-center gap-1 border-b border-line py-0.5">
          <span className="font-mono text-muted">{Number(full) + r}.</span>
          {cells.slice(r * 2, r * 2 + 2).map((i, c) => i === null ? <span key={c}>…</span> : (
            <button key={c} type="button" ref={ply === i + 1 ? active : undefined} aria-current={ply === i + 1 ? 'step' : undefined} onClick={() => onSelect(i + 1)}
              className="flex min-h-12 items-center gap-2 rounded-m border border-transparent px-2 text-left transition-colors duration-100 hover:bg-raised aria-[current=step]:border-edge aria-[current=step]:bg-raised">
              {analysis && <ClassBadge cls={analysis.classes[i]} size="20px" label />}
              <San san={game.moves[i].san} />
            </button>
          ))}
        </li>
      ))}
    </ol>
  )
}
