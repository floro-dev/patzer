import { useSyncExternalStore } from 'react'

/** Winziger beobachtbarer Zustand, reicht für diese App völlig aus. */
export function createStore<T extends object>(initial: T) {
  let state = initial
  const listeners = new Set<() => void>()
  const subscribe = (l: () => void) => {
    listeners.add(l)
    return () => void listeners.delete(l)
  }
  const get = () => state
  return {
    get,
    set(patch: Partial<T>) {
      state = { ...state, ...patch }
      listeners.forEach((l) => l())
    },
    subscribe,
    use: () => useSyncExternalStore(subscribe, get),
  }
}
