import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Chess } from 'chess.js'
import { Board, type Arrow } from '../components/Board'
import { MoveText } from '../components/MoveText'
import { Button, Icon } from '../components/ui'
import { winLoss } from '../chess/evaluation'
import { tryMove } from '../chess/motifs'
import { findOpening } from '../chess/openings'
import { describeLine } from '../coach/coach'
import { mv } from '../coach/grammar'
import { progress, recordAnswer, recordSetup, useTree } from '../data/training'
import { judge } from '../data/puzzles'
import { evaluateNow } from '../engine/live'
import { go, href } from '../router'
import type { Mood } from '../trainer/Figure'
import { Quip, Speech } from '../trainer/Trainer'
import type { OpeningDef } from '../training/openings'
import { lineThrough, nextLine, setupPositions, type TrainingNode, type TrainingTree } from '../training/tree'

const GOOD = 'var(--c-best)'
const RIGHT = 'var(--c-brilliant)'
const WRONG = 'var(--c-blunder)'

/** Gemeinsames Gerüst: Kopf mit Fortschritt, Brett, Erklärung, Knöpfe. */
function Lesson({ def, done, total, mood, listHref, onBack, board, children, actions }: {
  def: OpeningDef; done: number; total: number; mood: Mood
  /** Macht den Zähler zum Link auf alle geübten Stellungen */
  listHref?: string
  /** Zurück zur vorigen Stellung; `null` = gerade nicht möglich, weggelassen = kein Knopf */
  onBack?: (() => void) | null
  board: ReactNode; children: ReactNode; actions: ReactNode }) {
  return (
    <main className="mx-auto grid h-dvh max-w-[600px] grid-rows-[auto_auto_minmax(0,1fr)_auto] pt-[env(safe-area-inset-top)]">
      <header className="px-4 pb-3">
        <div className="flex min-h-14 items-center justify-between">
          <a href={href.opening(def.id)} className="-ml-2 inline-flex min-h-12 items-center gap-1 rounded-m pr-3 font-medium text-muted no-underline transition-colors duration-100 hover:text-text"><Icon name="back" />{def.name}</a>
          {listHref
            ? <a href={listHref} aria-label={`${done} von ${total}, geübte Stellungen ansehen`} className="-mr-2 inline-flex min-h-12 items-center gap-1 rounded-m px-2 font-mono text-muted no-underline transition-colors duration-100 hover:text-text">{done}/{total}<Icon name="down" size={20} /></a>
            : <span className="font-mono text-muted">{done}/{total}</span>}
        </div>
        <div className="h-1 overflow-hidden rounded-full bg-raised" role="progressbar" aria-label="Fortschritt" aria-valuemin={0} aria-valuemax={total} aria-valuenow={done}>
          <div className="h-full origin-left bg-text transition-transform duration-200" style={{ transform: `scaleX(${total ? done / total : 0})` }} />
        </div>
      </header>
      <div className="mx-auto grid w-full max-w-[calc(100dvh-env(safe-area-inset-top)-env(safe-area-inset-bottom)-316px)] min-w-[min(100%,296px)] justify-items-center">{board}</div>
      <section aria-live="polite" className="min-h-0 overflow-y-auto overscroll-contain px-4 pt-3"><Speech mood={mood} play={def.id}>{children}</Speech></section>
      <div className="flex gap-3 border-t border-line px-4 pt-3 pb-[calc(env(safe-area-inset-bottom)+12px)]">
        {onBack !== undefined && <Button aria-label="Vorige Stellung" className="min-h-13 w-14 shrink-0 px-0" disabled={!onBack} onClick={() => onBack?.()}><Icon name="back" /></Button>}
        <div className="grid flex-1 auto-cols-fr grid-flow-col gap-3">{actions}</div>
      </div>
    </main>
  )
}

// ---------- Schritt 1: Aufbau ----------

export function SetupLesson({ def }: { def: OpeningDef }) {
  const positions = useMemo(() => setupPositions(def), [def])
  // Erste Runde mit Pfeilen, danach auswendig. Wer die erste schon geschafft hat, startet auswendig.
  const [guided, setGuided] = useState(!progress.get().setup[def.id])
  const [index, setIndex] = useState(0)
  const [phase, setPhase] = useState<'ask' | 'right' | 'wrong'>('ask')
  const [help, setHelp] = useState(false)
  const [slips, setSlips] = useState(0)
  const [note, setNote] = useState('')
  const finished = index === positions.length
  const current = positions[Math.min(index, positions.length - 1)]
  const showArrow = (guided || help) && phase !== 'right'

  // Nach einem richtigen Zug läuft es von allein weiter.
  useEffect(() => {
    if (phase !== 'right') return
    const timer = setTimeout(() => {
      setPhase('ask')
      setHelp(false)
      setNote('')
      setIndex((i) => i + 1)
    }, current.reply ? 900 : 650)
    return () => clearTimeout(timer)
  }, [phase, current])
  useEffect(() => { if (finished) recordSetup(def.id, guided || slips > 0 ? 1 : 2) }, [finished, def.id, guided, slips])

  const restart = (withArrows: boolean) => {
    setGuided(withArrows)
    setIndex(0)
    setSlips(0)
    setPhase('ask')
    setHelp(false)
    setNote('')
  }
  const onMove = (uci: string) => {
    if (uci === current.uci) return setPhase('right')
    const san = tryMove(new Chess(current.fen), uci)?.san.replace(/[+#]$/, '')
    const later = def.setup.slice(index + 1).some((s) => s.san === san)
    setNote(later ? `${mv(san!)} gehört dazu, kommt aber erst später.` : 'Das ist hier nicht der Plan.')
    if (!guided) setSlips((n) => n + 1)
    setHelp(true)
    setPhase('wrong')
  }

  if (finished) {
    const perfect = !guided && slips === 0
    return (
      <Lesson def={def} done={positions.length} total={positions.length} mood={perfect ? 'brilliant' : 'excellent'} board={<Board fen={positions.at(-1)!.after} orientation={def.color} />}
        actions={guided || !perfect
          ? <><Button className="min-h-13" onClick={() => go(href.opening(def.id))}>Später</Button><Button variant="primary" onClick={() => restart(false)}>{guided ? 'Jetzt auswendig' : 'Noch einmal'}</Button></>
          : <><Button className="min-h-13" onClick={() => go(href.opening(def.id))}>Fertig</Button><Button variant="primary" onClick={() => go(href.replies(def.id))}>Weiter üben</Button></>}>
        <h2 className="mb-2 text-title">{guided ? 'So sieht der Aufbau aus' : perfect ? 'Auswendig und ohne Fehler' : 'Fast geschafft'}</h2>
        {perfect && <Quip mood="brilliant" />}
        <p>{guided ? 'Alle Figuren stehen, wo sie hingehören. Schaffst du es auch ohne Pfeile?' : perfect ? 'Der Aufbau sitzt. Als Nächstes lernst du, wie du auf echte Gegnerzüge reagierst.' : `${slips === 1 ? 'Einmal' : `${slips}-mal`} hat ein Zug noch nicht gestimmt. Eine Runde mehr, dann sitzt es.`}</p>
      </Lesson>
    )
  }

  const arrows: Arrow[] = showArrow ? [{ uci: current.uci, color: GOOD }] : []
  return (
    <Lesson def={def} done={index} total={positions.length} mood={phase === 'wrong' ? 'inaccuracy' : phase === 'right' && !guided ? 'excellent' : 'good'}
      board={<Board fen={phase === 'right' ? current.after : current.fen} orientation={def.color} interactive={phase !== 'right'} onMove={onMove} arrows={arrows}
        lastMove={phase === 'right' ? (current.reply ?? current.uci) : positions[index - 1]?.uci} lastMoveColor={phase === 'right' && !current.reply ? RIGHT : undefined} />}
      actions={guided
        ? <Button className="min-h-13" onClick={() => restart(false)}>Ohne Pfeile üben</Button>
        : <Button className="min-h-13" disabled={help} onClick={() => { setHelp(true); setSlips((n) => n + 1) }}>Zeig mir den Zug</Button>}>
      {showArrow || phase === 'right' ? (
        <>
          <h2 className="mb-2 text-title">{phase === 'right' ? 'Richtig' : <>Spiel <MoveText text={mv(current.step.san)} /></>}</h2>
          {note && phase !== 'right' && <p className="mb-2"><MoveText text={note} /></p>}
          <p className={note ? 'text-muted' : ''}><MoveText text={current.step.why} /></p>
        </>
      ) : (
        <><h2 className="mb-2 text-title">Was kommt als Nächstes?</h2><p className="text-muted">Zug {index + 1} von {positions.length}. Dein Gegner steht noch still.</p></>
      )}
    </Lesson>
  )
}

// ---------- Schritt 2: Antworten auf echte Gegnerzüge ----------

export function RepliesLesson({ def, from }: { def: OpeningDef; from?: string }) {
  const tree = useTree(def)
  if (!tree) return <main className="grid min-h-dvh place-items-center text-muted" aria-busy><span className="spinner" role="status" aria-label="Lädt" /></main>
  return <Replies def={def} tree={tree} target={tree.nodes.find((n) => n.key === from)} />
}

type Phase =
  /** Der Gegnerzug ist noch nicht gezeigt */
  | { step: 'opponent' }
  | { step: 'ask'; mode: 'show' | 'quiz' | 'auto' }
  | { step: 'checking'; uci: string }
  | { step: 'other'; uci: string; san: string; good: boolean; reply: string | null }
  | { step: 'right'; explain: boolean }

function Replies({ def, tree, target }: { def: OpeningDef; tree: TrainingTree; target?: TrainingNode }) {
  const { boxes } = progress.use()
  const [line, setLine] = useState<TrainingNode[]>(() => (target ? lineThrough(target, progress.get().boxes) : nextLine(tree, progress.get().boxes)))
  /** Bis zu dieser Stelle spielt die App die Züge selbst vor, wenn eine Stellung gezielt gewählt wurde. */
  const [skipTo, setSkipTo] = useState(target ? line.indexOf(target) : -1)
  const [index, setIndex] = useState(0)
  const [phase, setPhase] = useState<Phase>({ step: 'opponent' })
  const [name, setName] = useState('')
  /** Ohne Fehlversuch und ohne Hilfe? */
  const clean = useRef(true)
  /** Kam in dieser Linie etwas Neues vor? Dann folgt sie gleich noch einmal ohne Pfeile. */
  const [fresh, setFresh] = useState(false)
  const finished = index === line.length
  const node = line[Math.min(index, line.length - 1)]
  const before = useMemo(() => {
    if (!node.opponent) return node.fen
    if (!node.parent) return new Chess().fen()
    const chess = new Chess(node.parent.fen)
    chess.move(node.parent.san)
    return chess.fen()
  }, [node])

  const ask = useCallback(() => {
    clean.current = true
    const box = progress.get().boxes[node.key]
    // Neues wird erst gezeigt. Was fest sitzt, läuft auf dem Weg zu Neuem von allein ab.
    const mode = index < skipTo ? 'auto' : box === undefined ? 'show' : index !== skipTo && box >= 2 && line.slice(index).some((n) => (progress.get().boxes[n.key] ?? 0) < 1) ? 'auto' : 'quiz'
    if (mode === 'show') setFresh(true)
    setPhase({ step: 'ask', mode })
  }, [node, line, index, skipTo])
  /** Zählt Versuche, damit eine späte Antwort von Stockfish nicht in der falschen Stellung landet. */
  const attempt = useRef(0)
  /** Vorige Stellung noch einmal spielen */
  const goBack = () => {
    attempt.current++
    clean.current = true
    setSkipTo(-1)
    setIndex(index - 1)
    setPhase({ step: 'ask', mode: 'quiz' })
  }
  const nav = { listHref: href.positions(def.id), onBack: index > 0 ? goBack : null }

  // Ablauf: Gegnerzug zeigen, fragen, bei bekannten Zügen selbst weiterspielen
  useEffect(() => {
    if (finished) return
    const next = () => { setPhase({ step: 'opponent' }); setIndex((i) => i + 1) }
    let timer: ReturnType<typeof setTimeout> | undefined
    if (phase.step === 'opponent') timer = setTimeout(ask, node.opponent ? 500 : 0)
    else if (phase.step === 'ask' && phase.mode === 'auto') timer = setTimeout(() => setPhase({ step: 'right', explain: false }), 450)
    else if (phase.step === 'right' && !phase.explain) timer = setTimeout(next, 600)
    return () => clearTimeout(timer)
  }, [phase, ask, finished, node])

  // Name der Eröffnung, falls die Stellung einen eigenen hat
  useEffect(() => {
    let live = true
    setName('')
    const chess = new Chess()
    const fens = [chess.fen()]
    const path: string[] = []
    for (let n: TrainingNode | null = node; n; n = n.parent) {
      if (n !== node) path.unshift(n.san)
      if (n.opponent) path.unshift(n.opponent.san)
    }
    for (const san of path) { chess.move(san); fens.push(chess.fen()) }
    void findOpening(fens).then((o) => live && setName(o.trail[fens.length - 1] ?? ''))
    return () => { live = false }
  }, [node])

  const after = useMemo(() => { const c = new Chess(node.fen); c.move(node.san); return c.fen() }, [node])
  const why = useMemo(() => {
    const curated = def.setup.find((s) => s.san === node.san)?.why
    const line = describeLine(node.fen, { cp: 0, pv: node.pv }, def.color)
    // Echte Taktik geht vor, sonst passt die Begründung aus dem Aufbau besser.
    return !curated || (line?.tag && line.tag !== 'Materialgewinn' && line.tag !== 'Angriff') ? (line?.text ?? '') : curated
  }, [node, def])

  const onMove = async (uci: string) => {
    const showing = phase.step === 'ask' && phase.mode === 'show'
    if (uci === node.uci) {
      recordAnswer(node, !showing && clean.current)
      return setPhase({ step: 'right', explain: !showing })
    }
    const chess = new Chess(node.fen)
    const move = tryMove(chess, uci)
    if (!move) return
    setPhase({ step: 'checking', uci })
    const id = ++attempt.current
    const [mine, theirs] = await Promise.all([evaluateNow(after, 14, 1500), evaluateNow(chess.fen(), 14, 1500)]).catch(() => [null, null])
    if (id !== attempt.current) return
    const good = !!mine && !!theirs && judge(winLoss(mine, theirs, def.color)) === 'solved'
    if (!good) clean.current = false
    setPhase({ step: 'other', uci, san: move.san, good, reply: good || !theirs?.lines[0] ? null : (describeLine(chess.fen(), theirs.lines[0], def.color)?.text ?? null) })
  }

  const known = tree.nodes.filter((n) => (boxes[n.key] ?? 0) >= 1).length
  if (finished)
    return (
      <Lesson def={def} done={known} total={tree.nodes.length} mood={fresh ? 'excellent' : 'brilliant'} {...nav} board={<Board fen={after} orientation={def.color} lastMove={node.uci} />}
        actions={<><Button className="min-h-13 px-2" onClick={() => go(target ? href.positions(def.id) : href.opening(def.id))}>{target ? 'Zur Auswahl' : 'Fertig'}</Button>
          <Button variant="primary" className="px-2" onClick={() => { setSkipTo(-1); setLine(nextLine(tree, progress.get().boxes)); setIndex(0); setFresh(false); setPhase({ step: 'opponent' }) }}>{fresh ? 'Jetzt auswendig' : 'Nächste Linie'}</Button></>}>
        <h2 className="mb-2 text-title">{fresh ? 'So läuft diese Linie' : 'Linie geschafft'}</h2>
        <p>{fresh ? 'Jetzt noch einmal ohne Pfeile, dann sitzt sie.' : known === tree.nodes.length ? 'Du kennst jetzt alle Stellungen dieser Eröffnung. Ab hier wird gemischt wiederholt.' : `${known} von ${tree.nodes.length} Stellungen sitzen. Als Nächstes kommt die häufigste Stellung, die noch fehlt.`}</p>
      </Lesson>
    )

  const showing = phase.step === 'ask' && phase.mode === 'show'
  const arrowOn = showing || (phase.step === 'ask' && phase.mode === 'quiz' && !clean.current)
  const board = (() => {
    const common = { orientation: def.color, onMove: (u: string) => void onMove(u) }
    if (phase.step === 'opponent') return <Board {...common} fen={node.opponent ? before : node.fen} lastMove={node.parent?.uci} />
    if (phase.step === 'right') return <Board {...common} fen={after} lastMove={node.uci} lastMoveColor={RIGHT} />
    if (phase.step === 'checking' || phase.step === 'other') {
      const chess = new Chess(node.fen)
      tryMove(chess, phase.uci)
      return <Board {...common} fen={chess.fen()} lastMove={phase.uci} lastMoveColor={phase.step === 'checking' ? undefined : phase.good ? RIGHT : WRONG} />
    }
    return <Board {...common} fen={node.fen} interactive={phase.mode !== 'auto'} lastMove={node.opponent?.uci} arrows={arrowOn ? [{ uci: node.uci, color: GOOD }] : []} />
  })()

  const intro = node.opponent && (
    <p className="mb-2 text-muted">
      {node.parent ? <>Dein Gegner spielt <MoveText text={mv(node.opponent.san)} />. Das machen {node.opponent.share}% an dieser Stelle.</> : <>Weiß beginnt mit <MoveText text={mv(node.opponent.san)} />.</>}
      {node.opponent.mistake && ' Das ist ein Fehler, den du ausnutzen kannst.'}
      {name && ` ${name}.`}
    </p>
  )
  return (
    <Lesson def={def} done={known} total={tree.nodes.length} {...nav} board={board}
      mood={phase.step === 'checking' ? 'book' : phase.step === 'other' ? (phase.good ? 'good' : 'inaccuracy') : phase.step === 'right' && phase.explain ? (node.opponent?.mistake ? 'great' : 'best') : 'good'}
      actions={phase.step === 'right' && phase.explain
        ? <Button variant="primary" onClick={() => { setPhase({ step: 'opponent' }); setIndex(index + 1) }}>Weiter</Button>
        : phase.step === 'other'
          ? <Button variant="primary" onClick={() => setPhase({ step: 'ask', mode: 'quiz' })}>{phase.good ? 'Weiter im Plan' : 'Nochmal'}</Button>
          : <Button className="min-h-13" disabled={phase.step !== 'ask' || phase.mode !== 'quiz' || arrowOn} onClick={() => { clean.current = false; setPhase({ step: 'ask', mode: 'quiz' }) }}>Zeig mir den Zug</Button>}>
      {phase.step === 'checking' ? <p className="flex items-center gap-3 text-title font-bold"><span className="spinner" aria-hidden />Dein Zug wird geprüft</p>
        : phase.step === 'other' ? (
          <>
            <h2 className="mb-2 text-title"><MoveText text={mv(phase.san)} /> {phase.good ? 'ist spielbar' : 'ist hier nicht ideal'}</h2>
            <p>{phase.good ? <>Zum Plan dieser Eröffnung passt ein anderer Zug besser. Findest du ihn?</> : phase.reply ? <>Die beste Antwort darauf: <MoveText text={phase.reply} /></> : 'Es gibt einen besseren Zug.'}</p>
          </>
        ) : phase.step === 'right' ? <><h2 className="mb-2 text-title">{phase.explain ? 'Richtig' : <MoveText text={mv(node.san)} />}</h2><p><MoveText text={why} /></p></>
          : phase.step === 'ask' && phase.mode !== 'auto' ? (
            <>
              <h2 className="mb-2 text-title">{arrowOn ? <>Spiel <MoveText text={mv(node.san)} /></> : 'Was spielst du?'}</h2>
              {intro}
              {arrowOn && <p><MoveText text={why} /></p>}
            </>
          ) : <>{intro}</>}
    </Lesson>
  )
}
