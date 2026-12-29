import { useMemo } from 'react'
import { Board } from '../components/Board'
import { Icon, LinkButton, Notice, Page, Choice } from '../components/ui'
import type { Color } from '../chess/types'
import { progress, useTree, useTrees } from '../data/training'
import { createStore } from '../data/store'
import { plural } from '../format'
import { href } from '../router'
import { OPENINGS, type OpeningDef } from '../training/openings'
import { knownCount, setupPositions } from '../training/tree'

const side = createStore<{ color: Color }>({ color: 'w' })
const SIDES = { w: OPENINGS.filter((o) => o.color === 'w'), b: OPENINGS.filter((o) => o.color === 'b') }

/** Auswahl: Welche Eröffnung möchtest du lernen? */
export function TrainingView() {
  const { color } = side.use()
  const { setup, boxes } = progress.use()
  const defs = SIDES[color]
  const trees = useTrees(defs)
  const groups = [...new Set(defs.map((d) => d.group))]

  const status = (d: OpeningDef) => {
    const tree = trees.get(d.id)
    const known = tree ? knownCount(tree, boxes) : 0
    if (known > 0) return `${Math.round((known / tree!.nodes.length) * 100)}%`
    return setup[d.id] ? 'Begonnen' : ''
  }
  return (
    <Page title="Eröffnungen">
      <Choice hideLabel label="Farbe" value={color} onChange={(c) => side.set({ color: c })} options={[{ value: 'w', label: 'Mit Weiß' }, { value: 'b', label: 'Mit Schwarz' }]} />
      {groups.map((group) => (
        <section key={group} className="mt-8">
          <h2 className="mb-1 text-small font-semibold text-muted">{group}</h2>
          <ul>
            {defs.filter((d) => d.group === group).map((d) => (
              <li key={d.id} className="border-t border-line last:border-b">
                <a href={href.opening(d.id)} className="grid min-h-18 grid-cols-[minmax(0,1fr)_auto_20px] items-center gap-3 rounded-m no-underline transition-colors duration-100 hover:bg-surface active:bg-raised">
                  <span className="min-w-0">
                    <span className="block font-semibold">{d.name}</span>
                    <span className="block text-small text-muted">{d.tagline}</span>
                  </span>
                  <span className="font-mono text-small text-muted">{status(d)}</span>
                  <span className="text-muted"><Icon name="forward" size={20} /></span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </Page>
  )
}

/** Eine Eröffnung: Grundidee, Zielstellung und die zwei Lernschritte. */
export function OpeningView({ def }: { def: OpeningDef }) {
  const { setup, boxes } = progress.use()
  const tree = useTree(def)
  const goal = useMemo(() => setupPositions(def).at(-1)!, [def])
  const level = setup[def.id] ?? 0
  const known = tree ? knownCount(tree, boxes) : 0
  const steps = [
    { title: 'Aufbau lernen', text: level === 2 ? 'Sitzt. Gern noch einmal auffrischen.' : level === 1 ? 'Jetzt noch einmal ohne Pfeile.' : `${plural(def.setup.length, 'Zug', 'Züge')}, der Gegner steht still.`, done: level === 2, to: href.setup(def.id) },
    { title: 'Auf Gegner reagieren', text: tree ? (known ? `${known} von ${tree.nodes.length} Stellungen sitzen.` : `Die ${tree.nodes.length} häufigsten Stellungen.`) : ' ', done: !!tree && known === tree.nodes.length, to: href.replies(def.id) },
  ]
  const next = level === 2 ? steps[1] : steps[0]

  return (
    <main className="mx-auto w-full max-w-[600px] px-4 pt-[calc(env(safe-area-inset-top)+16px)] pb-[calc(env(safe-area-inset-bottom)+116px)]">
      <a href={href.training} className="-ml-2 inline-flex min-h-12 items-center gap-1 rounded-m pr-3 font-medium text-muted no-underline transition-colors duration-100 hover:text-text"><Icon name="back" />Eröffnungen</a>
      <h1 className="mt-2 mb-2 text-display">{def.name}</h1>
      <p className="mb-6 text-muted">{def.idea}</p>
      <figure className="mb-8">
        <div className="mx-auto grid max-w-[338px] justify-items-center border border-edge"><Board fen={goal.after} orientation={def.color} label={`Zielstellung ${def.name}`} /></div>
        <figcaption className="mt-2 text-center text-small text-muted">So soll dein Aufbau am Ende aussehen.</figcaption>
      </figure>
      <ol className="border-b border-line">
        {steps.map((s, i) => (
          <li key={s.title} className="border-t border-line">
            <a href={s.to} className="grid min-h-18 grid-cols-[32px_minmax(0,1fr)_20px] items-center gap-3 rounded-m no-underline transition-colors duration-100 hover:bg-surface active:bg-raised">
              <span className={`grid size-8 place-items-center rounded-full border font-mono font-semibold ${s.done ? 'border-win bg-win text-[#fff]' : 'border-edge'}`}>{s.done ? <Icon name="check" size={20} /> : i + 1}</span>
              <span><span className="block font-semibold">{s.title}{s.done && <span className="sr-only">, geschafft</span>}</span><span className="block text-small text-muted">{s.text}</span></span>
              <span className="text-muted"><Icon name="forward" size={20} /></span>
            </a>
          </li>
        ))}
      </ol>
      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-bg pb-[env(safe-area-inset-bottom)]">
        <div className="mx-auto grid max-w-[600px] px-4 py-3"><LinkButton variant="primary" href={next.to}>{next.title}</LinkButton></div>
      </div>
    </main>
  )
}

export function UnknownOpening() {
  return <Page title="Eröffnungen" back={{ href: href.training, label: 'Eröffnungen' }}><Notice tone="error">Diese Eröffnung gibt es hier nicht.</Notice></Page>
}
