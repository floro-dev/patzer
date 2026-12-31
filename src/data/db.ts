import { openDB, type DBSchema, type IDBPDatabase } from 'idb'
import type { GameAnalysis, GameMeta, Puzzle } from '../chess/types'
import type { TacticsProgress } from '../training/tactics'
import type { Boxes } from '../training/tree'

/** Lernstand im Eröffnungstraining */
export interface TrainingProgress {
  /** Eröffnung → 1 mit Pfeilen gespielt, 2 auswendig geschafft */
  setup: Record<string, number>
  boxes: Boxes
}

interface Schema extends DBSchema {
  games: { key: string; value: GameMeta }
  pgns: { key: string; value: string }
  analyses: { key: string; value: GameAnalysis }
  puzzles: { key: string; value: Puzzle; indexes: { gameId: string } }
  /** Lernstände: „progress“ für Eröffnungen, „tactics“ für Taktik */
  training: { key: string; value: TrainingProgress | TacticsProgress }
}

let connection: Promise<IDBPDatabase<Schema>> | undefined

/** Antwortet die Datenbank nicht (kommt in WebKit nach einem abgebrochenen ersten Start vor), lieber melden als ewig warten. */
const withTimeout = <T>(work: Promise<T>) =>
  Promise.race([work, new Promise<never>((_, reject) => setTimeout(() => reject(new Error('Der lokale Speicher antwortet nicht.')), 8000))])

// Der Name „patzer“ stammt aus der Zeit vor der Umbenennung und bleibt, damit vorhandene Partien erhalten bleiben.
const db = () =>
  withTimeout(connection ??= openDB<Schema>('patzer', 2, {
    upgrade(d, from) {
      if (from < 2) d.createObjectStore('training')
      if (from >= 1) return
      d.createObjectStore('games', { keyPath: 'id' })
      d.createObjectStore('pgns')
      d.createObjectStore('analyses', { keyPath: 'gameId' })
      d.createObjectStore('puzzles', { keyPath: 'id' }).createIndex('gameId', 'gameId')
    },
    blocking() {
      // Eine neuere Version der App will die Datenbank erweitern: Verbindung freigeben.
      void connection?.then((c) => c.close())
      connection = undefined
    },
    terminated() {
      connection = undefined // iOS beendet Verbindungen im Hintergrund, der nächste Zugriff öffnet neu
    },
  }))

export const allGames = async () => (await db()).getAll('games')
export const allPuzzles = async () => (await db()).getAll('puzzles')
export const getPgn = async (id: string) => (await db()).get('pgns', id)
export const getAnalysis = async (id: string) => (await db()).get('analyses', id)
export const putGame = async (meta: GameMeta) => void (await (await db()).put('games', meta))
export const putPuzzle = async (p: Puzzle) => void (await (await db()).put('puzzles', p))

export const getTraining = async () => (await db()).get('training', 'progress') as Promise<TrainingProgress | undefined>
export const putTraining = async (p: TrainingProgress) => void (await (await db()).put('training', p, 'progress'))

export const getTactics = async () => (await db()).get('training', 'tactics') as Promise<TacticsProgress | undefined>
export const putTactics = async (p: TacticsProgress) => void (await (await db()).put('training', p, 'tactics'))

export async function putGames(entries: { meta: GameMeta; pgn: string }[]) {
  const tx = (await db()).transaction(['games', 'pgns'], 'readwrite')
  for (const { meta, pgn } of entries) {
    void tx.objectStore('games').put(meta)
    void tx.objectStore('pgns').put(pgn, meta.id)
  }
  await tx.done
}

/** Speichert die Analyse samt neu erzeugter Aufgaben in einem Rutsch. */
export async function putAnalysis(meta: GameMeta, analysis: GameAnalysis, puzzles: Puzzle[]) {
  const tx = (await db()).transaction(['games', 'analyses', 'puzzles'], 'readwrite')
  const store = tx.objectStore('puzzles')
  const keep = new Set(puzzles.map((p) => p.id))
  for (const key of await store.index('gameId').getAllKeys(meta.id)) if (!keep.has(key)) void store.delete(key)
  for (const p of puzzles) void store.put(p)
  void tx.objectStore('games').put(meta)
  void tx.objectStore('analyses').put(analysis)
  await tx.done
}

export async function deleteGame(id: string) {
  const tx = (await db()).transaction(['games', 'pgns', 'analyses', 'puzzles'], 'readwrite')
  void tx.objectStore('games').delete(id)
  void tx.objectStore('pgns').delete(id)
  void tx.objectStore('analyses').delete(id)
  const puzzles = tx.objectStore('puzzles')
  for (const key of await puzzles.index('gameId').getAllKeys(id)) void puzzles.delete(key)
  await tx.done
}

export async function clearAll() {
  const tx = (await db()).transaction(['games', 'pgns', 'analyses', 'puzzles', 'training'], 'readwrite')
  await Promise.all([...tx.objectStoreNames].map((n) => tx.objectStore(n).clear()))
  await tx.done
}

export interface Backup {
  app: 'chesscompanion' | 'patzer'
  version: 1
  createdAt: string
  games: { meta: GameMeta; pgn: string }[]
  analyses: GameAnalysis[]
  puzzles: Puzzle[]
  training?: TrainingProgress
  tactics?: TacticsProgress
}

export async function exportBackup(): Promise<Backup> {
  const d = await db()
  const [metas, ids, pgns, analyses, puzzles, training, tactics] = await Promise.all([
    d.getAll('games'), d.getAllKeys('pgns'), d.getAll('pgns'), d.getAll('analyses'), d.getAll('puzzles'), getTraining(), getTactics(),
  ])
  const pgnOf = new Map(ids.map((id, i) => [id, pgns[i]]))
  return {
    app: 'chesscompanion', version: 1, createdAt: new Date().toISOString(),
    games: metas.map((meta) => ({ meta, pgn: pgnOf.get(meta.id) ?? '' })), analyses, puzzles, training, tactics,
  }
}

export async function restoreBackup(raw: unknown): Promise<number> {
  const b = raw as Partial<Backup> | null
  if ((b?.app !== 'chesscompanion' && b?.app !== 'patzer') || b.version !== 1 || !Array.isArray(b.games) || !Array.isArray(b.analyses) || !Array.isArray(b.puzzles))
    throw new Error('Das ist keine ChessCompanion-Sicherung.')
  await putGames(b.games)
  const tx = (await db()).transaction(['analyses', 'puzzles', 'training'], 'readwrite')
  for (const a of b.analyses) void tx.objectStore('analyses').put(a)
  for (const p of b.puzzles) void tx.objectStore('puzzles').put(p)
  if (b.training) void tx.objectStore('training').put(b.training, 'progress')
  if (b.tactics) void tx.objectStore('training').put(b.tactics, 'tactics')
  await tx.done
  return b.games.length
}
