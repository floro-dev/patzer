import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Chess } from 'chess.js'
import { Board } from '../components/Board'
import { MoveText } from '../components/MoveText'
import { ActionBar, Button, Page, Select, Tabs } from '../components/ui'
import { mateKings, tryMove } from '../chess/motifs'
import { other, type Color } from '../chess/types'
import { describeLine } from '../coach/coach'
import { mv } from '../coach/grammar'
import { settings, updateSettings } from '../data/settings'
import { recordTactic, tactics, useTactics } from '../data/tactics'
import { evaluateNow } from '../engine/live'
import { href } from '../router'
import { Quip, Speech } from '../trainer/Trainer'
import { isRight, nextTactic, themeLabel, THEMES, type Tactic, type Theme } from '../training/tactics'

type Area = 'own' | 'tactics' | 'openings'
/** Reiter unter „Üben“. Die Leiste unten führt beim nächsten Mal wieder hierher. */
export function PracticeTabs({ current }: { current: Area }) {
  useEffect(() => { if (settings.get().practice !== current) updateSettings({ practice: current }) }, [current])
  return (
    <Tabs label="Was möchtest du üben?" items={[
      { href: href.practice(), label: 'Fehler', current: current === 'own' },
      { href: href.tactics, label: 'Taktik', current: current === 'tactics' },
      { href: href.training, label: 'Eröffnungen', current: current === 'openings' },
    ]} />
  )
}

export function TacticsView() {
  const { tacticsTheme: theme } = settings.use()
  const list = useTactics()
  const [task, setTask] = useState<{ puzzle: Tactic; again: boolean; theme: Theme | 'all' } | null>(null)

  const next = (t: Theme | 'all') => {
    const found = list && nextTactic(list, tactics.get(), t)
    setTask(found && { ...found, theme: t })
  }
  useEffect(() => { if (list && task?.theme !== theme) next(theme) }, [list, theme])

  return (
    <Page title="Taktik" bar={<PracticeTabs current="tactics" />}>
      {task && <Solve key={task.puzzle.id} puzzle={task.puzzle} again={task.again} onNext={() => next(theme)} themes={
        <Select<Theme | 'all'> label="Thema" value={theme} onChange={(t) => updateSettings({ tacticsTheme: t })}
          options={[{ value: 'all', label: 'Alle Themen gemischt' }, ...THEMES.map((t) => ({ value: t.id, label: t.label }))]} />
      } />}
    </Page>
  )
}

/** `at`: wie viele Züge der Lösung schon auf dem Brett stehen */
type Phase = { step: 'wait' | 'solve' | 'done' | 'shown' } | { step: 'wrong'; fen: string; uci: string; san: string; reply: string | null }

function Solve({ puzzle, again, themes, onNext }: { puzzle: Tactic; again: boolean; themes: ReactNode; onNext: () => void }) {
  const { rating } = tactics.use()
  const [at, setAt] = useState(0)
  const [phase, setPhase] = useState<Phase>({ step: 'wait' })
  const [hint, setHint] = useState(false)
  const [gain, setGain] = useState<number | null>(null)
  /** Bestes noch mögliches Ergebnis; ein Tipp oder ein Fehlversuch senkt es. */
  const best = useRef<0 | 0.5 | 1>(1)
  const saved = useRef(false)
  const save = (result: 0 | 0.5 | 1) => {
    if (saved.current) return
    saved.current = true
    setGain(recordTactic(puzzle, result, again))
  }

  const fens = [puzzle.fen]
  const sans: string[] = []
  const chess = new Chess(puzzle.fen)
  for (const uci of puzzle.moves) {
    sans.push(tryMove(chess, uci)!.san)
    fens.push(chess.fen())
  }
  const me: Color = other(puzzle.fen.split(' ')[1] as Color)
  const last = puzzle.moves.length

  // Auf kleinen Geräten ist die Seite nach „Nächste“ noch gescrollt, das neue Brett soll ganz zu sehen sein.
  useEffect(() => { scrollTo(0, 0) }, [])
  // Der Gegner zieht von selbst, am Anfang und nach jedem richtigen Zug.
  useEffect(() => {
    if (phase.step !== 'wait') return
    const timer = setTimeout(() => { setAt(at + 1); setPhase({ step: 'solve' }) }, 600)
    return () => clearTimeout(timer)
  }, [phase.step, at])

  const onMove = (uci: string) => {
    const expected = puzzle.moves[at]
    if (isRight(fens[at], uci, expected)) {
      setHint(false)
      if (at + 1 < last && uci === expected) {
        setAt(at + 1)
        return setPhase({ step: 'wait' })
      }
      setAt(last)
      save(best.current)
      return setPhase({ step: 'done' })
    }
    best.current = 0
    save(0)
    const tried = new Chess(fens[at])
    const move = tryMove(tried, uci)
    if (!move) return
    const fen = tried.fen()
    setPhase({ step: 'wrong', fen, uci, san: move.san, reply: null })
    void evaluateNow(fen, 13, 1500).then((e) => {
      const reply = describeLine(fen, e.lines[0], me)?.text ?? null
      setPhase((p) => (p.step === 'wrong' && p.fen === fen ? { ...p, reply: reply ?? 'Der Gegner steht danach besser.' } : p))
    }, () => {})
  }
  const show = () => {
    best.current = 0
    save(0)
    setPhase({ step: 'shown' })
  }

  const over = phase.step === 'done' || phase.step === 'shown'
  const shown = phase.step === 'wrong' ? phase.fen : fens[at]
  const mated = phase.step === 'done' && !!mateKings(shown)
  const mate = mateKings(fens[last])
  const why = describeLine(fens[1], { pv: puzzle.moves.slice(1), ...(mate && { mate: (last / 2) * (me === 'w' ? 1 : -1) }) }, me)
  const names = puzzle.themes.map(themeLabel).join(', ')
  const firstMove = at === 1
  return (
    <>
      <div className="-mx-4 grid justify-items-center sm:mx-0">
        <div className="grid w-full max-w-[max(272px,calc(100dvh-396px))] justify-items-center">
          <Board fen={shown} orientation={me} interactive={phase.step === 'solve'} onMove={onMove} label="Taktikaufgabe"
            lastMove={phase.step === 'wrong' ? phase.uci : puzzle.moves[at - 1]} lastMoveColor={phase.step === 'wrong' ? 'var(--c-blunder)' : phase.step === 'done' || (phase.step === 'wait' && at > 0) ? 'var(--c-brilliant)' : undefined}
            hint={hint && phase.step === 'solve' ? puzzle.moves[at].slice(0, 2) : undefined}
            arrows={phase.step === 'shown' ? puzzle.moves.slice(at).filter((_, i) => i === 0).map((uci) => ({ uci, color: 'var(--c-best)' })) : []} />
        </div>
      </div>
      <section aria-live="polite" className="mt-3">
        {phase.step === 'solve' || phase.step === 'wait' ? (
          <Speech mood="good" play={puzzle.id} below={<>
            <p className="mb-3 text-muted">{at > 1 ? 'Wie geht es jetzt weiter?' : again ? 'Die hattest du schon einmal. Klappt es diesmal?' : <>Nur ein Zug ist der beste. Deine Wertung: <span className="font-mono">{rating}</span></>}</p>
            {at <= 1 && themes}
          </>}>
            <h2 className="font-bold">{at > 1 ? 'Richtig, weiter so' : `Finde den besten Zug für ${me === 'w' ? 'Weiß' : 'Schwarz'}`}</h2>
          </Speech>
        ) : phase.step === 'wrong' ? (
          <Speech mood="mistake" play={puzzle.id} below={<p>{phase.reply ? <>Die beste Antwort darauf: <MoveText text={phase.reply} /></> : <span className="text-muted">Stockfish sucht die beste Antwort darauf.</span>}</p>}>
            <h2 className="font-bold"><MoveText text={mv(phase.san)} /> ist nicht der beste Zug</h2>
            <Quip mood="mistake" />
          </Speech>
        ) : (
          <Speech mood={mated ? 'mate' : phase.step === 'shown' ? 'book' : 'best'} play={puzzle.id} below={
            <>
              <p><MoveText text={phase.step === 'shown' && !firstMove ? `Weiter geht es mit ${mv(sans[at])}.` : (why?.text ?? '')} /></p>
              <p className="mt-1 text-small text-muted">{names}{gain !== null && gain !== 0 && <>. Wertung <span className="font-mono">{rating} ({gain > 0 ? '+' : '−'}{Math.abs(gain)})</span></>}</p>
            </>
          }>
            <h2 className="font-bold">{phase.step === 'shown' ? 'Die Lösung' : best.current === 1 ? 'Gelöst!' : 'Gelöst, wenn auch mit Umweg'}</h2>
            {phase.step === 'done' && <Quip mood={mated ? 'mate' : best.current === 1 ? 'best' : 'good'} />}
          </Speech>
        )}
      </section>
      <ActionBar aboveTabs>
        {over ? <Button variant="primary" onClick={onNext}>Nächste</Button> : (
          <>
            <Button className="min-h-13" disabled={phase.step === 'wait'} onClick={show}>Lösung zeigen</Button>
            {phase.step === 'wrong'
              ? <Button variant="primary" onClick={() => setPhase({ step: 'solve' })}>Nochmal</Button>
              : <Button className="min-h-13" disabled={hint || phase.step === 'wait'} onClick={() => { setHint(true); best.current = best.current === 1 ? 0.5 : 0 }}>Tipp</Button>}
          </>
        )}
      </ActionBar>
    </>
  )
}
