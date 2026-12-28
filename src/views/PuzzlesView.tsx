import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Chess } from 'chess.js'
import { Board } from '../components/Board'
import { ClassBadge } from '../components/ClassBadge'
import { MoveText } from '../components/MoveText'
import { Button, Empty, Notice, Page } from '../components/ui'
import { formatScore, winLoss } from '../chess/evaluation'
import { tryMove } from '../chess/motifs'
import type { PositionEval, Puzzle } from '../chess/types'
import { describeLine } from '../coach/coach'
import { mv } from '../coach/grammar'
import { library, savePuzzle } from '../data/library'
import { judge, reviewPuzzle } from '../data/puzzles'
import { evaluateNow } from '../engine/live'
import { formatDate, plural } from '../format'
import { go, href } from '../router'

export function PuzzlesView({ gameId }: { gameId?: string }) {
  const { ready, puzzles, games } = library.use()
  const [current, setCurrent] = useState<string | null>(null)
  const [done, setDone] = useState<Set<string>>(new Set())

  const pool = useMemo(() => (gameId ? puzzles.filter((p) => p.gameId === gameId) : puzzles), [puzzles, gameId])
  // Bei Aufgaben einer einzelnen Partie zählt die Fälligkeit nicht.
  const due = pool.filter((p) => !done.has(p.id) && (gameId || p.due <= Date.now())).sort((a, b) => a.box - b.box || a.due - b.due || b.createdAt - a.createdAt || a.ply - b.ply)
  const puzzle = pool.find((p) => p.id === current) ?? due[0]
  useEffect(() => { if (puzzle && puzzle.id !== current) setCurrent(puzzle.id) }, [puzzle, current])
  const next = useCallback(() => {
    if (current) setDone((d) => new Set(d).add(current))
    setCurrent(due.find((p) => p.id !== current)?.id ?? null)
  }, [due, current])

  if (!ready) return <Page title="Aufgaben">{null}</Page>
  const solvedTotal = pool.filter((p) => p.box > 0).length
  const again = pool.filter((p) => done.has(p.id) && p.due <= Date.now()).length
  const upcoming = pool.filter((p) => p.due > Date.now()).sort((a, b) => a.due - b.due)[0]

  return (
    <Page title="Aufgaben" action={gameId ? <Button variant="quiet" onClick={() => go(href.puzzles())}>Alle Aufgaben</Button> : pool.length > 0 ? <span className="tabular text-muted">{solvedTotal} von {pool.length} gelöst</span> : null}>
      {puzzle ? <Solve key={puzzle.id} puzzle={puzzle} game={games.find((g) => g.id === puzzle.gameId)} others={due.filter((p) => p.id !== puzzle.id).length} onNext={next} />
        : again > 0 ? (
          <Empty title="Runde geschafft" action={<Button onClick={() => setDone(new Set())}>Noch einmal versuchen</Button>}>
            {plural(again, 'Aufgabe hat', 'Aufgaben haben')} noch nicht auf Anhieb gesessen. Gleich wiederholen hilft am meisten.
          </Empty>
        ) : pool.length ? (
          <Empty title="Für jetzt alles gelöst" action={gameId && <Button variant="secondary" onClick={() => setDone(new Set())}>Noch einmal üben</Button>}>
            {upcoming ? `Die nächste Aufgabe kommt am ${formatDate(upcoming.due)} wieder dran. ` : ''}Neue entstehen, sobald du weitere Partien analysierst.
          </Empty>
        ) : (
          <Empty title="Noch keine Aufgaben" action={<Button onClick={() => go(games.length ? href.games : href.import)}>{games.length ? 'Partien analysieren' : 'Partien importieren'}</Button>}>
            Aufgaben entstehen aus deinen eigenen Fehlern. Analysiere eine Partie, dann findest du hier die Stellungen, in denen mehr drin war.
          </Empty>
        )}
    </Page>
  )
}

type Phase =
  | { step: 'solve' }
  | { step: 'checking'; fen: string; uci: string }
  | { step: 'close' | 'wrong'; fen: string; uci: string; san: string; reply: string | null; score: PositionEval }
  | { step: 'solved'; fen: string; uci: string; text: string }
  | { step: 'revealed' }

function Solve({ puzzle, game, others, onNext }: { puzzle: Puzzle; game?: { white: { name: string }; black: { name: string }; date: number; myColor: 'w' | 'b' | null }; others: number; onNext: () => void }) {
  const [phase, setPhase] = useState<Phase>({ step: 'solve' })
  const [hint, setHint] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const clean = useRef(true)
  const saved = useRef(false)
  const reference = useRef<Promise<PositionEval> | null>(null)
  const me = game?.myColor ?? puzzle.color

  // Vergleichswert schon berechnen, während noch überlegt wird.
  useEffect(() => {
    const abort = new AbortController()
    reference.current = evaluateNow(puzzle.fen, 15, 2500, abort.signal)
    reference.current.catch(() => {})
    return () => abort.abort()
  }, [puzzle.fen])

  const best = useMemo(() => describeLine(puzzle.fen, puzzle.best, me), [puzzle, me])
  const playedSan = useMemo(() => tryMove(new Chess(puzzle.fen), puzzle.played)?.san ?? '', [puzzle])

  const finish = (solved: boolean) => {
    if (saved.current) return
    saved.current = true
    void savePuzzle(reviewPuzzle(puzzle, solved))
  }

  const onMove = async (uci: string) => {
    const chess = new Chess(puzzle.fen)
    const move = tryMove(chess, uci)
    if (!move) return
    const fen = chess.fen()
    setError(null)
    if (uci === puzzle.best.pv[0]) {
      finish(clean.current)
      return setPhase({ step: 'solved', fen, uci, text: best?.text ?? '' })
    }
    setPhase({ step: 'checking', fen, uci })
    try {
      const [before, after] = await Promise.all([
        reference.current!.catch(() => evaluateNow(puzzle.fen, 15, 2500)),
        evaluateNow(fen, 14, 2500),
      ])
      const verdict = judge(winLoss(before, after, puzzle.color))
      if (verdict === 'solved') {
        finish(clean.current)
        const line = describeLine(puzzle.fen, { ...after, pv: [uci, ...(after.lines[0]?.pv ?? [])] }, me)
        return setPhase({ step: 'solved', fen, uci, text: line?.tag ? `${line.text} Ebenfalls stark war ${mv(best?.san ?? '')}.` : `${mv(move.san)} ist praktisch genauso gut wie ${mv(best?.san ?? '')}, die erste Wahl von Stockfish.` })
      }
      if (verdict === 'wrong') clean.current = false
      setPhase({ step: verdict, fen, uci, san: move.san, score: after, reply: after.lines[0] ? (describeLine(fen, after.lines[0], me)?.text ?? null) : null })
    } catch {
      setError('Stockfish konnte den Zug nicht prüfen. Versuch es noch einmal.')
      setPhase({ step: 'solve' })
    }
  }

  const reveal = () => {
    clean.current = false
    finish(false)
    setPhase({ step: 'revealed' })
  }
  const over = phase.step === 'solved' || phase.step === 'revealed'
  const shown = 'fen' in phase ? phase.fen : puzzle.fen

  return (
    <div>
      <div className="-mx-4 sm:mx-0">
        <Board fen={shown} orientation={puzzle.color} interactive={phase.step === 'solve'} onMove={(uci) => void onMove(uci)} label="Aufgabe"
          lastMove={'uci' in phase ? phase.uci : puzzle.lastMove}
          lastMoveColor={phase.step === 'solved' ? '#19a99b' : phase.step === 'wrong' ? '#d6394e' : phase.step === 'close' ? '#e6b53c' : undefined}
          hint={hint && phase.step === 'solve' ? puzzle.best.pv[0].slice(0, 2) : undefined}
          arrows={phase.step === 'revealed' ? [{ uci: puzzle.best.pv[0], color: '#4fae8f' }] : []} />
      </div>
      <div className="min-h-[9.5rem] pt-4" aria-live="polite">
        {phase.step === 'solve' && (
          <>
            <h2 className="text-xl font-bold">{puzzle.color === 'w' ? 'Weiß' : 'Schwarz'} am Zug: Finde den besseren Zug</h2>
            <p className="mt-1 flex items-center gap-2 font-serif text-[18px]"><ClassBadge cls={puzzle.cls} label /><span>In der Partie kam <MoveText text={mv(playedSan)} />.</span></p>
          </>
        )}
        {phase.step === 'checking' && <p className="text-xl font-bold">Stockfish prüft deinen Zug</p>}
        {phase.step === 'solved' && <><h2 className="text-xl font-bold">{clean.current ? 'Richtig!' : 'Richtig, wenn auch mit Umweg'}</h2><p className="mt-1 font-serif text-[18px] leading-snug"><MoveText text={phase.text} /></p></>}
        {(phase.step === 'wrong' || phase.step === 'close') && (
          <>
            <h2 className="text-xl font-bold"><MoveText text={mv(phase.san)} /> {phase.step === 'close' ? 'ist brauchbar, aber es geht besser' : 'ist nicht der richtige Zug'}</h2>
            <p className="mt-1 font-serif text-[18px] leading-snug"><span className="tabular font-sans font-bold">{formatScore(phase.score)}.</span> {phase.reply && <>Die beste Antwort: <MoveText text={phase.reply} /></>}</p>
          </>
        )}
        {phase.step === 'revealed' && <><h2 className="text-xl font-bold">Die Lösung</h2><p className="mt-1 font-serif text-[18px] leading-snug"><MoveText text={best?.text ?? ''} /></p></>}
        {error && <div className="mt-3"><Notice tone="error">{error}</Notice></div>}
      </div>
      <div className="mt-4 flex gap-2">
        {over ? <Button className="flex-1" onClick={onNext}>{others > 0 ? 'Nächste Aufgabe' : 'Fertig'}</Button>
          : phase.step === 'wrong' || phase.step === 'close' ? <Button className="flex-1" onClick={() => setPhase({ step: 'solve' })}>Nochmal versuchen</Button>
            : <Button variant="secondary" className="flex-1" disabled={hint || phase.step === 'checking'} onClick={() => { setHint(true); clean.current = false }}>Tipp</Button>}
        {!over && <Button variant="secondary" className="flex-1" disabled={phase.step === 'checking'} onClick={reveal}>Lösung zeigen</Button>}
        {over && <Button variant="secondary" onClick={() => go(href.review(puzzle.gameId, puzzle.ply + 1))}>Zur Partie</Button>}
      </div>
      {game && <p className="mt-4 text-[16px] text-muted">{game.white.name} – {game.black.name}, {formatDate(game.date)}. {others > 0 && `Danach noch ${plural(others, 'Aufgabe', 'Aufgaben')}.`}</p>}
    </div>
  )
}
