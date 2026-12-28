// Kopiert die Single-Thread-Lite-Variante von Stockfish nach public/engine.
// Nur diese Variante läuft ohne COOP/COEP-Header, also auch auf GitHub Pages und in Safari.
import { copyFileSync, mkdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
const { findEngine } = require('stockfish')
const source = findEngine('lite-single')
const target = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'engine')

mkdirSync(target, { recursive: true })
copyFileSync(source, join(target, 'stockfish.js'))
copyFileSync(source.replace(/\.js$/, '.wasm'), join(target, 'stockfish.wasm'))
copyFileSync(join(dirname(require.resolve('stockfish/package.json')), 'Copying.txt'), join(target, 'LICENSE.txt'))
console.log('Stockfish kopiert nach public/engine')
