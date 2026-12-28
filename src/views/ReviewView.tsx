import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Chess } from 'chess.js'
import { Board, type Arrow } from '../components/Board'
import { CLASS_COLOR, CLASS_ORDER, ClassBadge } from '../components/ClassBadge'
import { EvalBar } from '../components/EvalBar'
import { EvalGraph } from '../components/EvalGraph'
import { MoveText, San } from '../components/MoveText'
import { Button, Icon, Notice, Progress, Segmented, type IconName } from '../components/ui'
import { material, parseBoard } from '../chess/board'
import { formatScore, winChance } from '../chess/evaluation'
import { tryMove } from '../chess/motifs'
import { findOpening, openingName, type OpeningInfo } from '../chess/openings'
import { parseGame, type ParsedGame } from '../chess/pgn'
import type { Color, GameAnalysis, GameMeta, MoveClass } from '../chess/types'
import { other } from '../chess/types'
import { CLASS_LABEL, describeLine, explainMove } from '../coach/coach'
import { getAnalysis, getPgn } from '../data/db'
import { analyzeNow, library, queue, removeGame, setMyColor } from '../data/library'
import { ANALYSIS_VERSION } from '../engine/analyzeGame'
import { useLiveEval } from '../engine/live'
import { accuracy, formatClock, formatDate, plural, resultText } from '../format'
import { go, href } from '../router'

type Tab = 'coach' | 'moves' | 'report'
interface Variation {
  base: number
  sans: string[]
  ucis: string[]
  fens: string[]
  cursor: number
}
const BEST = '#4fae8f'
const moveNumber = (i: number, start: string) => {
  const [, turn, , , , full] = start.split(' ')
  const offset = turn === 'b' ? 1 : 0
  return { number: Number(full) + Math.floor((i + offset) / 2), black: (i + offset) % 2 === 1 }
}

export function ReviewView({ id, startPly }: { id: string; startPly?: number }) {
  const { ready, games } = library.use()
  const meta = games.find((g) => g.id === id)
  const [loaded, setLoaded] = useState<{ game: ParsedGame; opening: OpeningInfo } | null>(null)
  const [problem, setProblem] = useState<string | null>(null)

  useEffect(() => {
    let live = true
    setLoaded(null)
    void (async () => {
      const pgn = await getPgn(id)
      if (!pgn) throw new Error('Diese Partie ist nicht auf diesem Gerät gespeichert.')
      const game = parseGame(pgn)
      const opening = await findOpening(game.fens)
      if (live) setLoaded({ game, opening })
    })().catch((e) => live && setProblem(e instanceof Error ? e.message : 'Die Partie lässt sich nicht öffnen.'))
    return () => { live = false }
  }, [id])

  if (problem || (ready && !meta))
    return <main className="mx-auto max-w-xl space-y-4 p-4 pt-[calc(env(safe-area-inset-top)+24px)]"><Notice tone="error">{problem ?? 'Diese Partie ist nicht auf diesem Gerät gespeichert.'}</Notice><Button onClick={() => go(href.games)}>Zu den Partien</Button></main>
  if (!meta || !loaded) return null
  return <Review key={id} meta={meta} {...loaded} startPly={startPly} />
}

function Review({ meta, game, opening, startPly }: { meta: GameMeta; game: ParsedGame; opening: OpeningInfo; startPly?: number }) {
  const { current, error } = queue.use()
  const { puzzles } = library.use()
  const [analysis, setAnalysis] = useState<GameAnalysis | null>(null)
  const [ply, setPly] = useState(Math.min(startPly ?? 0, game.moves.length))
  const [orientation, setOrientation] = useState<Color>(meta.myColor ?? 'w')
  const [tab, setTab] = useState<Tab>(startPly ? 'coach' : 'report')
  const [variation, setVariation] = useState<Variation | null>(null)
  const last = game.moves.length

  // Gespeicherte Analyse laden oder sofort eine starten.
  const analyzedAt = meta.summary?.at
  useEffect(() => {
    let live = true
    void getAnalysis(meta.id).then((a) => {
      if (!live) return
      if (a?.version === ANALYSIS_VERSION) setAnalysis(a)
      else analyzeNow(meta.id)
    })
    return () => { live = false }
  }, [meta.id, analyzedAt])

  const fen = variation ? variation.fens[variation.cursor] : game.fens[ply]
  const live = useLiveEval(variation || !analysis ? (variation ? fen : null) : null)
  const score = variation ? live : (analysis?.evals[ply] ?? null)

  const select = useCallback((next: number) => {
    setVariation(null)
    setPly(Math.max(0, Math.min(last, next)))
    setTab((t) => (t === 'report' && next > 0 ? 'coach' : t))
  }, [last])
  const step = useCallback((by: number) => {
    if (variation) {
      const cursor = variation.cursor + by
      if (cursor < 0) setVariation(null)
      else if (cursor < variation.fens.length) setVariation({ ...variation, cursor })
    } else select(ply + by)
  }, [variation, ply, select])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || /INPUT|TEXTAREA|SELECT/.test((e.target as HTMLElement).tagName)) return
      if (e.key === 'ArrowRight') step(1)
      else if (e.key === 'ArrowLeft') step(-1)
      else if (e.key === 'f') setOrientation(other)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [step])

  // Neuer Zug, neuer Text: Der Coach beginnt immer oben.
  const panel = useRef<HTMLDivElement>(null)
  useEffect(() => { if (tab !== 'moves') panel.current?.scrollTo(0, 0) }, [ply, tab, variation?.cursor, variation === null])

  const comment = useMemo(
    () => (analysis && ply > 0 ? explainMove({ ply: ply - 1, game, analysis, opening, me: meta.myColor }) : null),
    [analysis, ply, game, opening, meta.myColor],
  )
  const cls = analysis && ply > 0 ? analysis.classes[ply - 1] : undefined
  const played = game.moves[ply - 1]
  const bestLine = analysis && ply > 0 ? analysis.evals[ply - 1].lines[0] : undefined
  const isBest = bestLine?.pv[0] === played?.uci

  const startVariation = (base: number, ucis: string[]) => {
    const chess = new Chess(game.fens[base])
    const v: Variation = { base, sans: [], ucis: [], fens: [chess.fen()], cursor: 0 }
    for (const uci of ucis) {
      const m = tryMove(chess, uci)
      if (!m) break
      v.sans.push(m.san)
      v.ucis.push(uci)
      v.fens.push(chess.fen())
    }
    setVariation({ ...v, cursor: Math.min(1, v.sans.length) })
    setTab('coach')
  }
  const onBoardMove = (uci: string) => {
    if (!variation) return game.moves[ply]?.uci === uci ? select(ply + 1) : startVariation(ply, [uci])
    const chess = new Chess(fen)
    const m = tryMove(chess, uci)
    if (!m) return
    const at = variation.cursor
    if (variation.ucis[at] === uci) return step(1)
    setVariation({ ...variation, sans: [...variation.sans.slice(0, at), m.san], ucis: [...variation.ucis.slice(0, at), uci], fens: [...variation.fens.slice(0, at + 1), chess.fen()], cursor: at + 1 })
  }

  const arrows: Arrow[] = []
  if (variation) {
    if (live?.lines[0]) arrows.push({ uci: live.lines[0].pv[0], color: BEST })
  } else if (cls && cls !== 'book' && bestLine && !isBest) {
    arrows.push({ uci: bestLine.pv[0], color: BEST })
    // Bei fast gleichwertigen Zügen genügt die Feldfarbe, zwei grüne Pfeile wären nur verwirrend.
    if (cls !== 'excellent' && cls !== 'good') arrows.push({ uci: played.uci, color: CLASS_COLOR[cls] })
  }

  const isMistake = (c: MoveClass) => c === 'mistake' || c === 'blunder' || c === 'miss'
  const nextMistake = analysis ? analysis.classes.findIndex((c, i) => i >= ply && isMistake(c) && (!meta.myColor || game.moves[i].color === meta.myColor)) : -1
  const progress = current?.id === meta.id ? current.done / current.total : 0

  // Auf dem iPhone bekommt der Bericht den ganzen Platz, am Desktop bleibt das Brett daneben stehen.
  const showBoard = tab !== 'report' || !analysis

  const playerRow = (color: Color) => {
    const player = color === 'w' ? meta.white : meta.black
    const clock = game.moves.slice(0, ply).findLast((m) => m.color === color)?.clock
    const board = parseBoard(fen)
    const lead = material(board, color) - material(board, other(color))
    return (
      <div className="flex h-[27px] items-center gap-2 px-3 text-[16px] lg:h-8">
        <span className={`size-3 shrink-0 rounded-full border border-muted ${color === 'w' ? 'bg-[#f3ead9]' : 'bg-[#1a1622]'}`} />
        <span className="truncate font-bold">{player.name}</span>
        {player.rating && <span className="tabular text-muted">{player.rating}</span>}
        {lead > 0 && <span className="tabular text-muted">+{lead}</span>}
        {clock !== undefined && <span className="tabular ml-auto rounded bg-control px-2 leading-[22px] font-bold">{formatClock(clock)}</span>}
      </div>
    )
  }

  return (
    <main className="review-layout mx-auto flex h-dvh max-w-[1180px] flex-col pt-[env(safe-area-inset-top)] lg:grid lg:grid-cols-[minmax(0,1fr)_400px] lg:gap-x-6 lg:px-6">
      <div className={`mx-auto w-full min-w-[min(100%,280px)] shrink-0 lg:max-w-[calc(100dvh-190px)] ${showBoard ? 'max-w-[calc(100dvh-env(safe-area-inset-top)-env(safe-area-inset-bottom)-334px)]' : ''}`}>
        <div className="flex h-10 items-center gap-1 pr-3">
          <a href={href.games} aria-label="Zurück zu den Partien" className="grid h-10 w-11 shrink-0 place-items-center"><Icon name="back" /></a>
          <h1 className="min-w-0 flex-1 truncate text-[16px] font-medium text-muted">{openingName(opening) || 'Partieanalyse'}</h1>
          <span className="tabular shrink-0 font-bold">{score ? formatScore(score) : ''}</span>
        </div>
        <div className={showBoard ? '' : 'max-lg:hidden'}>
        {playerRow(other(orientation))}
        <div className="flex">
          <EvalBar score={score} orientation={orientation} />
          <div className="min-w-0 flex-1">
            <Board fen={fen} orientation={orientation} interactive onMove={onBoardMove} arrows={arrows}
              lastMove={variation ? variation.ucis[variation.cursor - 1] : played?.uci}
              lastMoveColor={!variation && cls ? CLASS_COLOR[cls] : undefined} badge={variation ? undefined : cls} />
          </div>
        </div>
        {playerRow(orientation)}
        </div>
        {analysis ? <EvalGraph analysis={analysis} ply={variation ? variation.base : ply} onSelect={select} height={showBoard ? 46 : 88} />
          : <div className="flex h-[46px] flex-col justify-center gap-1 bg-raised px-3"><p className="text-[15px] leading-tight text-muted">{progress ? `Stockfish analysiert, ${Math.round(progress * 100)} %` : 'Stockfish startet'}</p><Progress value={progress} /></div>}
      </div>

      <section className="flex min-h-0 flex-1 flex-col lg:pt-11" aria-label="Analyse">
        <div className="px-3 pt-1.5">
          <Segmented compact label="Bereich" value={tab} onChange={setTab} options={[{ value: 'coach', label: 'Coach' }, { value: 'moves', label: 'Züge' }, { value: 'report', label: 'Bericht' }]} />
        </div>
        <div ref={panel} className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pt-2 pb-1">
          {error && !analysis && <Notice tone="error">{error} <Button variant="quiet" onClick={() => analyzeNow(meta.id)}>Analysieren</Button></Notice>}
          {tab === 'coach' && (variation
            ? <VariationPanel variation={variation} start={game.fens[0]} me={meta.myColor} live={live} onJump={(cursor) => setVariation({ ...variation, cursor })} onClose={() => setVariation(null)} />
            : comment && cls ? (
              <div className="font-serif text-[18px] leading-snug">
                <div className="mb-1.5 flex items-center gap-2 font-sans">
                  <ClassBadge cls={cls} size={26} />
                  <h2 className="text-[19px] font-bold"><MoveText text={comment.headline} /></h2>
                </div>
                <p><MoveText text={comment.text} /></p>
                {comment.better && <p className="mt-1.5"><MoveText text={comment.better} /></p>}
                <div className="mt-2 flex flex-wrap items-center gap-x-3 font-sans text-[16px]">
                  {comment.tags.length > 0 && <span className="text-muted">{comment.tags.join(', ')}</span>}
                  {!isBest && cls !== 'book' && bestLine && <Button variant="quiet" onClick={() => startVariation(ply - 1, bestLine.pv)}>Beste Variante ansehen</Button>}
                </div>
              </div>
            ) : (
              <p className="font-serif text-[18px]">{analysis ? 'Tippe auf Weiter oder wisch über den Graphen, um durch die Partie zu gehen.' : 'Der Coach meldet sich, sobald die Analyse fertig ist. Du kannst die Züge schon durchgehen.'}</p>
            ))}
          {tab === 'moves' && <MoveList game={game} analysis={analysis} ply={ply} onSelect={select} />}
          {tab === 'report' && (
            <Report meta={meta} game={game} analysis={analysis} puzzleCount={puzzles.filter((p) => p.gameId === meta.id).length} onSelect={select} ply={ply}
              onReanalyze={() => { setAnalysis(null); analyzeNow(meta.id) }} />
          )}
        </div>
        <nav aria-label="Zugnavigation" className="grid shrink-0 grid-cols-[1fr_1fr_1.3fr_1.3fr_1fr] gap-1.5 border-t border-line bg-bg px-3 pt-1.5 pb-[max(env(safe-area-inset-bottom),8px)]">
          <NavButton icon="flip" label="Drehen" onClick={() => setOrientation(other)} />
          <NavButton icon="first" label="Anfang" disabled={ply === 0 && !variation} onClick={() => select(0)} />
          <NavButton icon="back" label="Zurück" disabled={ply === 0 && !variation} onClick={() => step(-1)} />
          <NavButton icon="forward" label="Weiter" primary disabled={variation ? variation.cursor === variation.sans.length : ply === last} onClick={() => step(1)} />
          <NavButton icon="alert" label="Fehler" title="Zum nächsten Fehler" disabled={nextMistake < 0} onClick={() => select(nextMistake + 1)} />
        </nav>
      </section>
    </main>
  )
}

function NavButton({ icon, label, title, primary, ...rest }: { icon: IconName; label: string; title?: string; primary?: boolean; disabled?: boolean; onClick: () => void }) {
  return (
    <button type="button" aria-label={title ?? label} {...rest} className={`flex min-h-[46px] flex-col items-center justify-center rounded-lg text-[12.5px] leading-none font-medium active:brightness-90 disabled:opacity-40 ${primary ? 'bg-primary text-on-primary' : 'bg-control'}`}>
      <Icon name={icon} size={20} />{label}
    </button>
  )
}

function VariationPanel({ variation: v, start, me, live, onJump, onClose }: {
  variation: Variation; start: string; me: Color | null; live: ReturnType<typeof useLiveEval>; onJump: (cursor: number) => void; onClose: () => void
}) {
  const fen = v.fens[v.cursor]
  const next = live?.lines[0] ? describeLine(fen, live.lines[0], me) : null
  return (
    <div>
      <div className="mb-1 flex items-center justify-between gap-3">
        <h2 className="text-[19px] font-bold">Variante</h2>
        <button type="button" className="min-h-9 rounded-md bg-control px-3 font-bold" onClick={onClose}>Zurück zur Partie</button>
      </div>
      <p className="tabular mb-2 text-[17px]">
        {v.sans.map((san, i) => {
          const { number, black } = moveNumber(v.base + i, start)
          return (
            <button key={i} onClick={() => onJump(i + 1)} className={`mr-1 min-h-8 rounded px-1 ${v.cursor === i + 1 ? 'bg-primary text-on-primary' : ''}`}>
              {(!black || i === 0) && <span className="opacity-70">{number}{black ? '…' : '.'} </span>}<b><San san={san} /></b>
            </button>
          )
        })}
      </p>
      <p className="font-serif text-[18px] leading-snug">
        {live?.over ? (live.over === 'draw' ? 'Diese Stellung ist remis.' : 'Matt, die Variante ist zu Ende.') : next ? <><span className="tabular font-sans font-bold">{formatScore(live!)}</span> <span className="font-sans text-muted">Tiefe {live!.depth}.</span> Am besten jetzt: <MoveText text={next.text} /></> : 'Stockfish rechnet.'}
      </p>
    </div>
  )
}

function MoveList({ game, analysis, ply, onSelect }: { game: ParsedGame; analysis: GameAnalysis | null; ply: number; onSelect: (ply: number) => void }) {
  const active = useRef<HTMLButtonElement>(null)
  useEffect(() => active.current?.scrollIntoView({ block: 'nearest' }), [ply])
  const startsBlack = game.fens[0].split(' ')[1] === 'b'
  const cells: (number | null)[] = [...(startsBlack ? [null] : []), ...game.moves.map((_, i) => i)]
  const rows = Array.from({ length: Math.ceil(cells.length / 2) }, (_, r) => cells.slice(r * 2, r * 2 + 2))
  return (
    <ol className="tabular">
      {rows.map((row, r) => (
        <li key={r} className="grid grid-cols-[2.4rem_1fr_1fr] items-center odd:bg-raised">
          <span className="pl-2 text-muted">{moveNumber(row.find((i) => i !== null)!, game.fens[0]).number}.</span>
          {row.map((i, c) => i === null ? <span key={c} className="px-2">…</span> : (
            <button key={c} ref={ply === i + 1 ? active : undefined} aria-current={ply === i + 1 ? 'step' : undefined} onClick={() => onSelect(i + 1)}
              className={`flex min-h-11 items-center gap-2 rounded-md px-2 text-left ${ply === i + 1 ? 'bg-primary text-on-primary' : ''}`}>
              {analysis && <ClassBadge cls={analysis.classes[i]} size={18} label />}
              <b><San san={game.moves[i].san} /></b>
              {analysis && <span className="ml-auto text-sm opacity-75">{formatScore(analysis.evals[i + 1])}</span>}
            </button>
          ))}
        </li>
      ))}
    </ol>
  )
}

function Report({ meta, game, analysis, puzzleCount, ply, onSelect, onReanalyze }: {
  meta: GameMeta; game: ParsedGame; analysis: GameAnalysis | null; puzzleCount: number; ply: number; onSelect: (ply: number) => void; onReanalyze: () => void
}) {
  const [confirm, setConfirm] = useState(false)
  const jump = (cls: MoveClass, color: Color) => {
    const hits = analysis!.classes.flatMap((c, i) => (c === cls && game.moves[i].color === color ? [i + 1] : []))
    onSelect(hits.find((p) => p > ply) ?? hits[0])
  }
  const lead = analysis && [...analysis.evals].reduce((worst, e, i, all) => {
    if (!i || !meta.myColor) return worst
    const drop = winChance(all[i - 1], meta.myColor) - winChance(e, meta.myColor)
    return game.moves[i - 1].color === meta.myColor && drop > worst.drop ? { drop, ply: i } : worst
  }, { drop: 0, ply: 0 })

  return (
    <div className="space-y-5 pb-3">
      <p className="text-muted">{resultText(meta)}{meta.ending ? `, ${meta.ending}` : ''}. {formatDate(meta.date)}. {plural(Math.ceil(meta.plies / 2), 'Zug', 'Züge')}.</p>
      {analysis && (
        <>
          <table className="tabular w-full">
            <thead>
              <tr className="align-bottom">
                <th scope="col" className="pb-2 text-left font-bold">Genauigkeit</th>
                {(['w', 'b'] as const).map((c) => (
                  <th key={c} scope="col" className="w-[27%] pb-2 text-center font-normal">
                    <span className={`block rounded-lg py-1 text-[26px] leading-tight font-extrabold ${c === 'w' ? 'bg-[#f3ead9] text-[#2a2136]' : 'bg-[#17131f] text-[#f3ead9]'}`}>{accuracy(analysis.accuracy[c])}</span>
                    <span className="text-sm text-muted">{c === 'w' ? 'Weiß' : 'Schwarz'}</span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {CLASS_ORDER.map((cls) => (
                <tr key={cls} className="border-t border-line">
                  <th scope="row" className="py-1 text-left font-normal"><span className="flex items-center gap-2"><ClassBadge cls={cls} size={20} />{CLASS_LABEL[cls]}</span></th>
                  {(['w', 'b'] as const).map((c) => {
                    const n = analysis.classes.filter((k, i) => k === cls && game.moves[i].color === c).length
                    return <td key={c} className="text-center">{n ? <button className="min-h-10 w-full font-bold" aria-label={`${n} × ${CLASS_LABEL[cls]}, zum nächsten springen`} onClick={() => jump(cls, c)}>{n}</button> : <span className="text-muted">0</span>}</td>
                  })}
                </tr>
              ))}
            </tbody>
          </table>
          <div className="flex flex-wrap gap-2">
            {puzzleCount > 0 && <Button onClick={() => go(href.puzzles(meta.id))}>{plural(puzzleCount, 'Aufgabe', 'Aufgaben')} lösen</Button>}
            {lead && lead.ply > 0 && lead.drop >= 10 && <Button variant="secondary" onClick={() => onSelect(lead.ply)}>Zum Wendepunkt</Button>}
          </div>
        </>
      )}
      <div>
        <p className="mb-1 font-bold">Ich habe gespielt mit</p>
        <Segmented label="Eigene Farbe" value={meta.myColor ?? 'none'} onChange={(v) => void setMyColor(meta, v === 'none' ? null : v)}
          options={[{ value: 'w', label: 'Weiß' }, { value: 'b', label: 'Schwarz' }, { value: 'none', label: 'Nicht meine' }]} />
      </div>
      <div className="flex flex-wrap gap-2">
        {analysis && <Button variant="secondary" onClick={onReanalyze}>Neu analysieren</Button>}
        {meta.url && <a href={meta.url} target="_blank" rel="noreferrer" className="grid min-h-11 place-items-center rounded-lg bg-control px-4 font-bold">Original öffnen</a>}
        <Button variant="danger" onClick={() => (confirm ? void removeGame(meta.id).then(() => go(href.games)) : setConfirm(true))}>{confirm ? 'Wirklich löschen?' : 'Partie löschen'}</Button>
      </div>
    </div>
  )
}
