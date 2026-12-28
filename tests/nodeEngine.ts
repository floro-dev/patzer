import { createRequire } from 'node:module'
import { Engine, type EnginePort } from '../src/engine/engine'

/** Echter Stockfish (dieselbe WASM-Datei wie in der App) unter Node. */
export function nodeEngine(): Engine {
  const connect = (): EnginePort => {
    const init = createRequire(import.meta.url)('stockfish')
    const queue: string[] = []
    let onLine: (l: string) => void = () => {}
    const loading = init('lite-single', (l: string) => onLine(l))
    let sf: { processCommand(c: string): void; terminate?(): void } | undefined
    const send = (c: string) => setTimeout(() => sf!.processCommand(c))
    void Promise.resolve(loading).then((ready) => {
      sf = ready
      queue.splice(0).forEach(send)
    })
    return {
      post: (c) => (sf ? send(c) : void queue.push(c)),
      listen: (l) => { onLine = (raw) => raw.split('\n').forEach(l) },
      close: () => sf?.terminate?.(),
    }
  }
  return new Engine(connect)
}
