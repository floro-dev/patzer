import { useEffect, useState } from 'react'
import type { OpeningDef } from '../training/openings'
import { buildTree, review, type RawTraining, type TrainingNode, type TrainingTree } from '../training/tree'
import { getTraining, putTraining, type TrainingProgress } from './db'
import { createStore } from './store'

const EMPTY: TrainingProgress = { setup: {}, boxes: {} }
export const progress = createStore<TrainingProgress>(EMPTY)

export const loadTraining = async () => progress.set((await getTraining()) ?? EMPTY)
export const resetTraining = () => progress.set(EMPTY)

const save = (patch: Partial<TrainingProgress>) => {
  progress.set(patch)
  void putTraining(progress.get()).catch(() => {})
}
export const recordAnswer = (node: TrainingNode, right: boolean) => save({ boxes: review(progress.get().boxes, node, right) })
export const recordSetup = (id: string, level: 1 | 2) => save({ setup: { ...progress.get().setup, [id]: Math.max(level, progress.get().setup[id] ?? 0) } })

let raw: Promise<RawTraining> | undefined
const trees = new Map<string, TrainingTree>()

/** Lädt die Zugbäume erst, wenn sie gebraucht werden (eigener Chunk, offline im Cache). */
export async function loadTree(def: OpeningDef): Promise<TrainingTree> {
  raw ??= import('./training.json').then((m) => m.default as unknown as RawTraining)
  const data = await raw
  const tree = trees.get(def.id) ?? buildTree(def, data[def.id])
  trees.set(def.id, tree)
  return tree
}

export function useTree(def: OpeningDef): TrainingTree | null {
  const [tree, setTree] = useState<TrainingTree | null>(trees.get(def.id) ?? null)
  useEffect(() => {
    let live = true
    void loadTree(def).then((t) => live && setTree(t))
    return () => { live = false }
  }, [def])
  return tree
}

/** Bäume aller Eröffnungen, für die Fortschrittsanzeige in der Liste. */
export function useTrees(defs: OpeningDef[]): Map<string, TrainingTree> {
  const [ready, setReady] = useState<Map<string, TrainingTree>>(new Map())
  useEffect(() => {
    let live = true
    void Promise.all(defs.map(async (d) => [d.id, await loadTree(d)] as const)).then((all) => live && setReady(new Map(all)))
    return () => { live = false }
  }, [defs])
  return ready
}
