import type { Color, EngineLine, PositionEval, Score } from '../chess/types'

/** Verbindung zu einem UCI-Prozess: im Browser ein Web Worker, in Tests ein Node-Modul. */
export interface EnginePort {
  post(command: string): void
  listen(onLine: (line: string) => void, onError: (error: Error) => void): void
  close(): void
}

export interface SearchLimits {
  depth: number
  /** Obergrenze in Millisekunden, damit eine einzelne Stellung nicht ewig dauert */
  movetime?: number
  /** Nur diese Züge untersuchen (UCI) */
  moves?: string[]
  /** So viele Züge nebeneinander bewerten, bester zuerst; ohne Angabe nur den besten */
  width?: number
}

export function browserPort(): EnginePort {
  const worker = new Worker(new URL('engine/stockfish.js', document.baseURI))
  return {
    post: (c) => worker.postMessage(c),
    listen: (onLine, onError) => {
      worker.onmessage = (e) => String(e.data).split('\n').forEach(onLine)
      worker.onerror = (e) => onError(new Error(e.message || 'Stockfish konnte nicht geladen werden'))
    },
    close: () => worker.terminate(),
  }
}

/** Liest eine `info`-Zeile; Schranken (lowerbound/upperbound) werden ignoriert. */
export function parseInfo(line: string, turn: Color): { depth: number; index: number; line: EngineLine } | null {
  if (!line.startsWith('info ') || line.includes('bound')) return null
  const m = /\bdepth (\d+).*?(?:\bmultipv (\d+).*?)?\bscore (cp|mate) (-?\d+).*?\bpv (.+)$/.exec(line)
  if (!m) return null
  const value = Number(m[4]) * (turn === 'w' ? 1 : -1)
  const score: Score = m[3] === 'cp' ? { cp: value } : { mate: value }
  return { depth: Number(m[1]), index: Number(m[2] ?? 1) - 1, line: { ...score, pv: m[5].trim().split(/\s+/).slice(0, 12) } }
}

export class Engine {
  private port: EnginePort | null = null
  private booting: Promise<void> | null = null
  private onLine: (line: string) => void = () => {}
  private fail: (error: Error) => void = () => {}
  private tail: Promise<unknown> = Promise.resolve()
  private width = 1

  constructor(private readonly connect: () => EnginePort = browserPort) {}

  private boot(): Promise<void> {
    this.booting ??= new Promise<void>((resolve, reject) => {
      const port = this.connect()
      this.port = port
      const timer = setTimeout(() => this.fail(new Error('Stockfish antwortet nicht')), 30_000)
      this.fail = (e) => {
        clearTimeout(timer)
        this.dispose()
        reject(e)
      }
      this.onLine = (line) => {
        if (line === 'uciok') {
          port.post('setoption name Hash value 16')
          port.post('isready')
        } else if (line === 'readyok') {
          clearTimeout(timer)
          resolve()
        }
      }
      port.listen((l) => this.onLine(l), (e) => this.fail(e))
      port.post('uci')
    })
    return this.booting
  }

  /** Startet Stockfish, falls er noch nicht läuft. */
  start = (): Promise<void> => this.boot()

  newGame() {
    if (this.port) this.port.post('ucinewgame')
  }

  /**
   * Bewertet eine Stellung. Aufrufe laufen nacheinander; ein abgebrochener Aufruf
   * (AbortSignal) stoppt die Suche und wirft `AbortError`.
   */
  evaluate(fen: string, limits: SearchLimits, signal?: AbortSignal, onUpdate?: (e: PositionEval) => void): Promise<PositionEval> {
    const run = async () => {
      signal?.throwIfAborted()
      await this.boot()
      signal?.throwIfAborted()
      return this.search(fen, limits, signal, onUpdate)
    }
    const result = this.tail.then(run, run)
    this.tail = result.catch(() => {})
    return result
  }

  private search(fen: string, limits: SearchLimits, signal?: AbortSignal, onUpdate?: (e: PositionEval) => void): Promise<PositionEval> {
    const port = this.port!
    const turn = fen.split(' ')[1] as Color
    return new Promise((resolve, reject) => {
      const lines: EngineLine[] = []
      let depth = 0
      const snapshot = (): PositionEval => {
        const { pv: _pv, ...score } = lines[0]
        return { ...score, depth, lines: lines.filter(Boolean).slice() }
      }
      const stop = () => port.post('stop')
      this.fail = (e) => {
        signal?.removeEventListener('abort', stop)
        this.dispose()
        reject(e)
      }
      this.onLine = (raw) => {
        const info = parseInfo(raw, turn)
        if (info) {
          lines[info.index] = info.line
          if (info.index === 0) depth = info.depth
          if (onUpdate && lines[0] && !signal?.aborted) onUpdate(snapshot())
        } else if (raw.startsWith('bestmove')) {
          signal?.removeEventListener('abort', stop)
          if (signal?.aborted) reject(signal.reason)
          else if (!lines[0]) reject(new Error('Stockfish hat keine Bewertung geliefert'))
          else resolve(snapshot())
        }
      }
      signal?.addEventListener('abort', stop, { once: true })
      const width = limits.width ?? 1
      if (width !== this.width) port.post(`setoption name MultiPV value ${(this.width = width)}`)
      port.post(`position fen ${fen}`)
      port.post(`go depth ${limits.depth}${limits.movetime ? ` movetime ${limits.movetime}` : ''}${limits.moves ? ` searchmoves ${limits.moves.join(' ')}` : ''}`)
    })
  }

  /** Beendet den Worker; der nächste Aufruf startet ihn neu. */
  dispose() {
    this.port?.close()
    this.port = null
    this.booting = null
    this.width = 1
  }
}
