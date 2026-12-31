import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Chess } from 'chess.js'
import { Board } from '../components/Board'
import { ClassBadge } from '../components/ClassBadge'
import { MoveText } from '../components/MoveText'
import { ActionBar, Button, Empty, LinkButton, Notice, Page, Tabs } from '../components/ui'
import { winLoss } from '../chess/evaluation'
import { mateKings, tryMove } from '../chess/motifs'
import type { Color, PositionEval, Puzzle } from '../chess/types'
import { describeLine } from '../coach/coach'
import { mv } from '../coach/grammar'
import { library, savePuzzle } from '../data/library'
import { judge, reviewPuzzle } from '../data/puzzles'
import { evaluateNow } from '../engine/live'
import { formatDate, plural } from '../format'
import { settings, updateSettings } from '../data/settings'
import { href } from '../router'
import { Quip, Speech } from '../trainer/Trainer'
import { PRACTICE_TABS } from './TacticsView'
import type { Mood } from '../trainer/Figure'

export function PracticeView({ gameId }: { gameId?: string }) {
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

  useEffect(() => { if (!gameId && settings.get().practice !== 'own') updateSettings({ practice: 'own' }) }, [gameId])
  if (!ready) return null
  const again = pool.filter((p) => done.has(p.id) && p.due <= Date.now()).length
  const upcoming = pool.filter((p) => p.due > Date.now()).sort((a, b) => a.due - b.due)[0]

  return (
    <Page title="Aufgaben" bar={!gameId && <Tabs label="Art der Aufgaben" items={PRACTICE_TABS('own')} />} back={gameId ? { href: href.overview(gameId), label: 'Zur Partie' } : undefined} action={due.length > 0 && <span className="text-muted">noch <span className="font-mono">{due.length}</span></span>}>
      {puzzle ? <Solve key={puzzle.id} puzzle={puzzle} myColor={games.find((g) => g.id === puzzle.gameId)?.myColor} others={due.filter((p) => p.id !== puzzle.id).length} aboveTabs={!gameId} onNext={next} />
        : again > 0 ? (
          <Empty title="Runde geschafft" action={<Button variant="primary" onClick={() => setDone(new Set())}>Noch einmal versuchen</Button>}>
            {plural(again, 'Aufgabe hat', 'Aufgaben haben')} noch nicht auf Anhieb gesessen. Gleich wiederholen hilft am meisten.
          </Empty>
        ) : pool.length ? (
          <Empty title="Für jetzt alles gelöst" action={gameId && <Button onClick={() => setDone(new Set())}>Noch einmal üben</Button>}>
            {upcoming ? `Die nächste Aufgabe kommt am ${formatDate(upcoming.due)} wieder dran. ` : ''}Neue entstehen, sobald du weitere Partien analysierst.
          </Empty>
        ) : (
          <Empty title="Noch keine Aufgaben" action={<LinkButton variant="primary" href={games.length ? href.games : href.import}>{games.length ? 'Zu den Partien' : 'Partien holen'}</LinkButton>}>
            Die Aufgaben entstehen aus deinen eigenen Fehlern. Analysiere eine Partie, dann stehen hier die Stellungen, in denen mehr drin war.
          </Empty>
        )}
    </Page>
  )
}

/** Reaktion des Trainers je Schritt */
const MOOD: Record<Phase['step'], Mood> = { solve: 'good', checking: 'book', solved: 'best', wrong: 'mistake', close: 'inaccuracy', revealed: 'book' }

type Phase =
  | { step: 'solve' }
  | { step: 'checking'; fen: string; uci: string }
  | { step: 'close' | 'wrong'; fen: string; uci: string; san: string; reply: string | null }
  | { step: 'solved'; fen: string; uci: string; text: string }
  | { step: 'revealed' }

function Solve({ puzzle, myColor, others, aboveTabs, onNext }: { puzzle: Puzzle; myColor?: Color | null; others: number; aboveTabs: boolean; onNext: () => void }) {
  const [phase, setPhase] = useState<Phase>({ step: 'solve' })
  const [hint, setHint] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const clean = useRef(true)
  const saved = useRef(false)
  const reference = useRef<Promise<PositionEval> | null>(null)
  const me = myColor ?? puzzle.color

  useEffect(() => { scrollTo(0, 0) }, [])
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
      setPhase({ step: verdict, fen, uci, san: move.san, reply: after.lines[0] ? (describeLine(fen, after.lines[0], me)?.text ?? null) : null })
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
  const mated = phase.step === 'solved' && !!mateKings(phase.fen)

  const color = { solved: 'var(--c-brilliant)', wrong: 'var(--c-blunder)', close: 'var(--c-inaccuracy)' }[phase.step as 'solved' | 'wrong' | 'close']
  return (
    <>
      <div className="-mx-4 grid justify-items-center sm:mx-0">
        <div className="grid w-full max-w-[max(272px,calc(100dvh-396px))] justify-items-center">
          <Board fen={shown} orientation={puzzle.color} interactive={phase.step === 'solve'} onMove={(uci) => void onMove(uci)} label="Aufgabe"
            lastMove={'uci' in phase ? phase.uci : puzzle.lastMove} lastMoveColor={color}
            hint={hint && phase.step === 'solve' ? puzzle.best.pv[0].slice(0, 2) : undefined}
            arrows={phase.step === 'revealed' ? [{ uci: puzzle.best.pv[0], color: 'var(--c-best)' }] : []} />
        </div>
      </div>
      <section aria-live="polite" className="mt-5">
        <Speech mood={mated ? 'mate' : MOOD[phase.step]} play={puzzle.id}>
        {phase.step === 'solve' && (
          <>
            <h2 className="mb-2 text-title">Finde einen besseren Zug für {puzzle.color === 'w' ? 'Weiß' : 'Schwarz'}</h2>
            <p className="flex items-center gap-2 text-muted"><ClassBadge cls={puzzle.cls} label />In der Partie kam <MoveText text={mv(playedSan)} /></p>
          </>
        )}
        {phase.step === 'checking' && <p className="flex items-center gap-3 text-title font-bold"><span className="spinner" aria-hidden />Dein Zug wird geprüft</p>}
        {phase.step === 'solved' && <><h2 className="mb-2 text-title">{clean.current ? 'Richtig!' : 'Richtig, wenn auch mit Umweg'}</h2><Quip mood={mated ? 'mate' : clean.current ? 'best' : 'good'} /><p><MoveText text={phase.text} /></p></>}
        {(phase.step === 'wrong' || phase.step === 'close') && (
          <>
            <h2 className="mb-2 text-title"><MoveText text={mv(phase.san)} /> {phase.step === 'close' ? 'ist brauchbar, aber es geht besser' : 'ist nicht der richtige Zug'}</h2>
            <Quip mood={MOOD[phase.step]} />
            {phase.reply && <p>Die beste Antwort darauf: <MoveText text={phase.reply} /></p>}
          </>
        )}
        {phase.step === 'revealed' && <><h2 className="mb-2 text-title">Die Lösung</h2><p><MoveText text={best?.text ?? ''} /></p></>}
        {error && <Notice tone="error">{error}</Notice>}
        </Speech>
      </section>
      <ActionBar aboveTabs={aboveTabs}>
        {/* Hauptknopf rechts am Daumen, „Lösung zeigen“ bleibt immer links. */}
        {over ? (
          <>
            <LinkButton className="min-h-13" href={href.walk(puzzle.gameId, puzzle.ply + 1)}>In der Partie</LinkButton>
            <Button variant="primary" onClick={onNext}>{others > 0 ? 'Nächste' : 'Fertig'}</Button>
          </>
        ) : (
          <>
            <Button className="min-h-13" disabled={phase.step === 'checking'} onClick={reveal}>Lösung zeigen</Button>
            {phase.step === 'wrong' || phase.step === 'close'
              ? <Button variant="primary" onClick={() => setPhase({ step: 'solve' })}>Nochmal</Button>
              : <Button className="min-h-13" disabled={hint || phase.step === 'checking'} onClick={() => { setHint(true); clean.current = false }}>Tipp</Button>}
          </>
        )}
      </ActionBar>
    </>
  )
}
