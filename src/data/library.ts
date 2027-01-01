import { findOpening } from '../chess/openings'
import { parseGame, type ImportedGame, type ParsedGame } from '../chess/pgn'
import type { Color, GameAnalysis, GameMeta, PositionEval, Puzzle } from '../chess/types'
import { analyzeGame, LEVELS, upgradeAnalysis } from '../engine/analyzeGame'
import { Engine } from '../engine/engine'
import * as db from './db'
import { INSIGHT_VERSION, inspect } from './insights'
import { puzzlesFromAnalysis } from './puzzles'
import { settings } from './settings'
import { loadTactics, resetTactics } from './tactics'
import { loadTraining, resetTraining } from './training'
import { createStore } from './store'

interface Library {
  ready: boolean
  failed: string | null
  games: GameMeta[]
  puzzles: Puzzle[]
  /** Kurze Rückmeldung nach einem Import, wird in der Partienliste gezeigt */
  notice: { text: string; offerPgn?: boolean } | null
}
export const library = createStore<Library>({ ready: false, failed: null, games: [], puzzles: [], notice: null })

const byDate = (games: GameMeta[]) => games.sort((a, b) => b.date - a.date)

export async function loadLibrary() {
  try {
    const [games, puzzles] = await Promise.all([db.allGames(), db.allPuzzles(), loadTraining(), loadTactics()])
    library.set({ ready: true, failed: null, games: byDate(games), puzzles })
  } catch {
    library.set({ ready: true, failed: 'Der lokale Speicher ist nicht verfügbar. Schließ die App ganz und öffne sie neu. Im privaten Modus von Safari kann sie nichts speichern.' })
  }
}

export async function addGames(entries: ImportedGame[]): Promise<{ added: GameMeta[]; known: number }> {
  const known = new Set(library.get().games.map((g) => g.id))
  const fresh = entries.filter((e) => !known.has(e.meta.id) && known.add(e.meta.id))
  if (fresh.length) {
    await db.putGames(fresh)
    library.set({ games: byDate([...library.get().games, ...fresh.map((e) => e.meta)]) })
    // Bittet den Browser, die Daten nicht automatisch aufzuräumen.
    void navigator.storage?.persist?.().catch(() => {})
  }
  return { added: fresh.map((e) => e.meta), known: entries.length - fresh.length }
}

function replaceGame(meta: GameMeta, puzzles?: Puzzle[]) {
  const { games, puzzles: old } = library.get()
  library.set({
    games: games.map((g) => (g.id === meta.id ? meta : g)),
    ...(puzzles && { puzzles: [...old.filter((p) => p.gameId !== meta.id), ...puzzles] }),
  })
}

/** Lädt eine gespeicherte Analyse und bringt sie bei Bedarf auf den aktuellen Stand der Regeln. */
export async function loadAnalysis(meta: GameMeta, game: ParsedGame): Promise<GameAnalysis | null> {
  const stored = await db.getAnalysis(meta.id)
  if (!stored) return null
  const analysis = await upgradeAnalysis(stored, game)
  if (analysis !== stored) {
    const puzzles = puzzlesFromAnalysis(meta, game, analysis, puzzleMap())
    await db.putAnalysis(meta, analysis, puzzles)
    replaceGame(meta, puzzles)
  }
  return analysis
}

/** Eigene Farbe festlegen; vorhandene Aufgaben werden passend neu gebaut. */
export async function setMyColor(meta: GameMeta, myColor: Color | null) {
  // Die Fehlermuster gehören zur alten Farbe, die Statistik rechnet sie bei Bedarf neu aus.
  const next: GameMeta = { ...meta, myColor, ...(meta.summary && { summary: { ...meta.summary, insight: undefined } }) }
  const [pgn, analysis] = await Promise.all([db.getPgn(meta.id), db.getAnalysis(meta.id)])
  if (!pgn || !analysis) {
    await db.putGame(next)
    return replaceGame(next)
  }
  const game = parseGame(pgn)
  const current = await upgradeAnalysis(analysis, game)
  const puzzles = puzzlesFromAnalysis(next, game, current, puzzleMap())
  await db.putAnalysis(next, current, puzzles)
  replaceGame(next, puzzles)
}

let inspecting: Promise<void> | undefined
/** Ergänzt die Fehlermuster bei Partien, die vor dieser Funktion analysiert wurden. Gerechnet wird nur aus gespeicherten Daten. */
export function completeInsights(): Promise<void> {
  const open = library.get().games.filter((g) => g.myColor && g.summary && g.summary.insight?.v !== INSIGHT_VERSION)
  if (!open.length) return Promise.resolve()
  return (inspecting ??= (async () => {
    const found = new Map<string, GameMeta>()
    for (const meta of open) {
      const [pgn, stored] = await Promise.all([db.getPgn(meta.id), db.getAnalysis(meta.id)])
      if (!pgn || !stored) continue
      const game = parseGame(pgn)
      const insight = inspect(meta, game, await upgradeAnalysis(stored, game), await findOpening(game.fens))
      const next = { ...meta, summary: { ...meta.summary!, insight } }
      await db.putGame(next)
      found.set(meta.id, next)
    }
    library.set({ games: library.get().games.map((g) => (found.has(g.id) && g.summary?.at === found.get(g.id)!.summary!.at ? found.get(g.id)! : g)) })
  })().finally(() => { inspecting = undefined }))
}

export async function removeGame(id: string) {
  dequeue(id)
  await db.deleteGame(id)
  const { games, puzzles } = library.get()
  library.set({ games: games.filter((g) => g.id !== id), puzzles: puzzles.filter((p) => p.gameId !== id) })
}

export async function wipe() {
  stopQueue()
  await db.clearAll()
  resetTraining()
  resetTactics()
  library.set({ games: [], puzzles: [] })
}

export async function savePuzzle(p: Puzzle) {
  library.set({ puzzles: library.get().puzzles.map((q) => (q.id === p.id ? p : q)) })
  await db.putPuzzle(p)
}

const puzzleMap = () => new Map(library.get().puzzles.map((p) => [p.id, p]))

// ---------- Analyse-Warteschlange ----------

interface Queue {
  /** `evals`: schon bewertete Stellungen, mit Lücken, weil mehrere Stockfishs gleichzeitig rechnen */
  current: { id: string; done: number; total: number; evals: PositionEval[] } | null
  pending: string[]
  finished: number
  error: string | null
}
export const queue = createStore<Queue>({ current: null, pending: [], finished: 0, error: null })

/**
 * Mehrere Stockfishs teilen sich eine Partie. Safari meldet auf dem iPhone 4 Kerne, wo 6 vorhanden sind,
 * für die Oberfläche bleibt also genug übrig. Mehr als vier kosten nur Speicher und Akku.
 */
const poolSize = (cores = 4) => Math.max(1, Math.min(4, cores < 4 ? cores - 1 : cores))
const engines = Array.from({ length: poolSize(globalThis.navigator?.hardwareConcurrency) }, () => new Engine())
/** Nach einer Minute ohne Arbeit geben sie ihren Speicher frei. */
let rest: ReturnType<typeof setTimeout> | undefined
const REST = 60_000
let abort: AbortController | null = null
let running = false

export function enqueue(ids: string[]) {
  const { current, pending } = queue.get()
  const known = new Set([...pending, current?.id])
  queue.set({ pending: [...pending, ...ids.filter((id) => !known.has(id))], error: null })
  void run()
}

/** Diese Partie sofort analysieren; eine laufende Analyse wird danach neu begonnen. */
export function analyzeNow(id: string) {
  const { current, pending } = queue.get()
  if (current?.id === id) return
  const rest = pending.filter((p) => p !== id)
  queue.set({ pending: [id, ...(current ? [current.id] : []), ...rest], error: null })
  if (current) abort?.abort()
  void run()
}

function dequeue(id: string) {
  queue.set({ pending: queue.get().pending.filter((p) => p !== id) })
  if (queue.get().current?.id === id) abort?.abort()
}

export function stopQueue() {
  queue.set({ pending: [], finished: 0 })
  abort?.abort()
}

async function run() {
  if (running) return
  running = true
  clearTimeout(rest)
  const wakeLock = await keepAwake()
  try {
    while (queue.get().pending.length) {
      const [id, ...pending] = queue.get().pending
      queue.set({ pending, current: { id, done: 0, total: 1, evals: [] } })
      abort = new AbortController()
      try {
        await analyzeOne(id, abort.signal)
        queue.set({ finished: queue.get().finished + 1 })
      } catch (e) {
        if (!abort.signal.aborted) {
          engines.forEach((e) => e.dispose())
          queue.set({ pending: [], error: `Analyse abgebrochen: ${e instanceof Error ? e.message : 'unbekannter Fehler'}. Tippe auf „Analysieren“, um es erneut zu versuchen.` })
        }
      }
    }
  } finally {
    running = false
    queue.set({ current: null, finished: 0 })
    rest = setTimeout(() => engines.forEach((e) => e.dispose()), REST)
    wakeLock()
  }
}

async function analyzeOne(id: string, signal: AbortSignal) {
  const pgn = await db.getPgn(id)
  const meta = library.get().games.find((g) => g.id === id)
  if (!pgn || !meta) return
  const game = parseGame(pgn)
  const { depth, movetime } = LEVELS[settings.get().level]
  const evals: PositionEval[] = []
  let done = 0
  const analysis = await analyzeGame(engines, id, game, {
    depth, movetime, signal,
    onEval: (i, value) => {
      evals[i] = value
      queue.set({ current: { id, done: ++done, total: game.fens.length, evals: [...evals] } })
    },
  })
  signal.throwIfAborted()
  // Die Farbe kann während der Analyse geändert worden sein, deshalb frisch lesen.
  const latest = library.get().games.find((g) => g.id === id) ?? meta
  const insight = inspect(latest, game, analysis, await findOpening(game.fens))
  const next: GameMeta = { ...latest, summary: { accuracy: analysis.accuracy, at: analysis.createdAt, insight } }
  const puzzles = puzzlesFromAnalysis(next, game, analysis, puzzleMap())
  await db.putAnalysis(next, analysis, puzzles)
  replaceGame(next, puzzles)
}

/** Hält das Display an, solange analysiert wird. iOS pausiert die App sonst beim Sperren. */
async function keepAwake(): Promise<() => void> {
  let lock: WakeLockSentinel | null = null
  let done = false
  const acquire = async () => {
    if (done || document.visibilityState !== 'visible') return
    lock = (await navigator.wakeLock?.request('screen').catch(() => null)) ?? null
  }
  await acquire()
  document.addEventListener('visibilitychange', acquire)
  return () => {
    done = true
    document.removeEventListener('visibilitychange', acquire)
    void lock?.release().catch(() => {})
  }
}
