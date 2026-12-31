import { useEffect, useState } from 'react'
import { NEW_TACTICS, readTactics, scoreTactic, type RawTactic, type Tactic, type TacticsProgress } from '../training/tactics'
import { getTactics, putTactics } from './db'
import { createStore } from './store'

export const tactics = createStore<TacticsProgress>(NEW_TACTICS)
export const loadTactics = async () => tactics.set((await getTactics()) ?? NEW_TACTICS)
export const resetTactics = () => tactics.set(NEW_TACTICS)

/** Speichert ein Ergebnis und liefert, um wie viel sich die Wertung geändert hat. */
export function recordTactic(puzzle: Tactic, result: 0 | 0.5 | 1, again: boolean): number {
  const before = tactics.get()
  const next = scoreTactic(before, puzzle, result, Date.now(), again)
  tactics.set(next)
  void putTactics(next).catch(() => {})
  return next.rating - before.rating
}

let all: Promise<Tactic[]> | undefined
/** Die Sammlung wird erst geladen, wenn sie gebraucht wird (eigener Chunk, offline im Cache). */
export function useTactics(): Tactic[] | null {
  const [list, setList] = useState<Tactic[] | null>(null)
  useEffect(() => {
    let live = true
    all ??= import('./tactics.json').then((m) => readTactics(m.default as unknown as RawTactic[]))
    void all.then((l) => live && setList(l))
    return () => { live = false }
  }, [])
  return list
}
