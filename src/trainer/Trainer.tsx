import { useState, type ReactNode } from 'react'
import { Button } from '../components/ui'
import { settings, updateSettings } from '../data/settings'
import { Figure, type Animal, type Mood } from './Figure'
import { ANIMALS, PERSONAS, reaction } from './personas'

/** Der gewählte Trainer oder null, wenn ohne Trainer gespielt wird. */
export function useTrainer(): Animal | null {
  const { trainer } = settings.use()
  return trainer && trainer !== 'none' ? trainer : null
}

/** Spruch des Trainers zu einer Zugkategorie; ohne Trainer nichts. */
export function Quip({ mood, rival = false }: { mood: Mood; rival?: boolean }) {
  const trainer = useTrainer()
  return trainer && <p className="mb-2 last:mb-0">{PERSONAS[trainer][rival ? 'saysRival' : 'says'][mood]}</p>
}

/**
 * Trainer mit Sprechblase. Ohne Trainer erscheint nur der Inhalt.
 * `play` startet die Reaktion neu, wenn sich der Wert ändert (etwa bei jedem Zug).
 * `rival`: Es geht um einen Zug des Gegners, dann hält der Trainer zu dir.
 * `below` steht in voller Breite darunter, für Texte, die in der Blase zu lang würden.
 */
export function Speech({ mood: about, rival = false, play, below, children }: { mood: Mood; rival?: boolean; play: string | number; below?: ReactNode; children: ReactNode }) {
  const trainer = useTrainer()
  const mood = reaction(about, rival)
  if (!trainer) return <div className="pb-3">{children}{below && <div className="mt-2">{below}</div>}</div>
  if (below)
    return (
      <>
        <div className="grid grid-cols-[72px_minmax(0,1fr)] items-end gap-3 border-b border-line">
          <Figure key={`${play}-${mood}`} animal={trainer} mood={mood} name={PERSONAS[trainer].name} loops={3} />
          <div className="speech mb-3 min-w-0 rounded-m border border-edge bg-surface px-3 py-2">{children}</div>
        </div>
        <div className="py-3">{below}</div>
      </>
    )
  return (
    <div className="grid min-h-full grid-cols-[clamp(72px,21vw,96px)_minmax(0,1fr)] items-end gap-3">
      {/* Bleibt unten stehen, wenn der Text länger ist als der Platz. */}
      <div className="sticky bottom-0 self-end pt-4"><Figure key={`${play}-${mood}`} animal={trainer} mood={mood} name={PERSONAS[trainer].name} loops={3} /></div>
      <div className="speech mb-3 min-w-0 self-end rounded-m border border-edge bg-surface px-4 py-3">{children}</div>
    </div>
  )
}

/** Auswahl aus drei Karten, dazu „Ohne Trainer“. */
export function TrainerChoice({ value, onChange }: { value: Animal | 'none'; onChange: (v: Animal | 'none') => void }) {
  return (
    <fieldset>
      <legend className="sr-only">Trainer</legend>
      <div className="grid grid-cols-3 gap-2">
        {ANIMALS.map((a) => (
          <label key={a} className="relative grid cursor-pointer justify-items-center gap-1 rounded-m border border-edge px-1 pt-3 pb-3 text-center transition-colors duration-100 hover:bg-surface has-checked:border-text has-checked:bg-raised has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent">
            <input type="radio" name="trainer" checked={value === a} onChange={() => onChange(a)} className="absolute inset-0 size-full cursor-inherit appearance-none outline-none" />
            <span className="w-full max-w-28"><Figure key={value === a ? 'an' : 'aus'} animal={a} mood={value === a ? 'best' : 'good'} name={PERSONAS[a].name} loops={2} /></span>
            <span className="text-title font-bold">{PERSONAS[a].name}</span>
            <span className="text-small text-muted">{PERSONAS[a].character}</span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}

/** Einmalige Frage beim ersten Start (und nach dem Update). */
export function TrainerWelcome() {
  const [choice, setChoice] = useState<Animal | 'none'>('lola')
  const name = choice === 'none' ? '' : PERSONAS[choice].name
  return (
    <main className="mx-auto w-full max-w-[600px] px-4 pt-[calc(env(safe-area-inset-top)+48px)] pb-[calc(env(safe-area-inset-bottom)+32px)]">
      <h1 className="mb-2 text-display">Wer soll dein Trainer sein?</h1>
      <p className="mb-8 text-muted">Dein Trainer begleitet dich durch deine Partien und reagiert auf jeden Zug. Du kannst später jederzeit wechseln.</p>
      <TrainerChoice value={choice} onChange={setChoice} />
      <div className="mt-8 grid gap-3">
        <Button variant="primary" onClick={() => updateSettings({ trainer: choice })}>Mit {name} loslegen</Button>
        <Button variant="quiet" onClick={() => updateSettings({ trainer: 'none' })}>Ohne Trainer spielen</Button>
      </div>
    </main>
  )
}
