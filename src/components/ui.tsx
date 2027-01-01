import { useEffect, useId, useRef, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode } from 'react'

const PATHS = {
  home: 'M4 11l8-7 8 7M6 9.5V20h12V9.5M10 20v-6h4v6',
  games: 'M5 4h14v16H5zM9 9h6M9 13h6',
  openings: 'M12 20v-7M12 13L6 7M12 13l6-6M6 7V4M6 7H3M18 7V4M18 7h3',
  practice: 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18M12 8a4 4 0 1 0 0 8a4 4 0 1 0 0-8M12 12h.01',
  play: 'M12 3.5a3 3 0 1 0 0 6a3 3 0 1 0 0-6M8.5 9.5h7M10.5 9.5c0 4-1 6-3 8h9c-2-2-3-4-3-8M6 20.5h12',
  settings: 'M4 8h9M17 8h3M4 16h3M11 16h9M15 6a2 2 0 1 0 0 4a2 2 0 1 0 0-4M9 14a2 2 0 1 0 0 4a2 2 0 1 0 0-4',
  back: 'M15 5l-7 7 7 7',
  forward: 'M9 5l7 7-7 7',
  down: 'M5 9l7 7 7-7',
  flip: 'M8 4v15M8 4L4 8M8 4l4 4M16 20V5M16 20l4-4M16 20l-4-4',
  minus: 'M5 12h14',
  plus: 'M5 12h14M12 5v14',
  close: 'M6 6l12 12M18 6L6 18',
  repeat: 'M4 12a8 8 0 0 1 14-5l2 2M20 4v5h-5M20 12a8 8 0 0 1-14 5l-2-2M4 20v-5h5',
  check: 'M5 13l5 5L19 7',
  stats: 'M5 20V11M12 20V4M19 20v-6',
  share: 'M12 15V4M8 7l4-4 4 4M7 11H5v10h14V11h-2',
}
export type IconName = keyof typeof PATHS

export function Icon({ name, size = 24 }: { name: IconName; size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="shrink-0">
      <path d={PATHS[name]} />
    </svg>
  )
}

const BASE = 'inline-flex items-center justify-center gap-2 rounded-m border text-center font-semibold transition-colors duration-100 no-underline '
const OFF = 'disabled:border-line disabled:bg-transparent disabled:text-muted aria-busy:cursor-progress '
const VARIANT = {
  primary: 'min-h-13 px-5 border-accent bg-accent text-on-accent hover:bg-accent-hover hover:border-accent-hover active:brightness-90 aria-busy:border-accent aria-busy:bg-accent aria-busy:text-on-accent',
  secondary: 'min-h-12 px-4 border-edge bg-raised text-text hover:bg-hover active:bg-surface',
  quiet: 'min-h-12 px-2 border-transparent bg-transparent text-text underline decoration-edge underline-offset-4 hover:decoration-text active:text-muted',
  danger: 'min-h-12 px-4 border-edge bg-transparent text-danger hover:bg-raised active:bg-surface',
}
type Variant = keyof typeof VARIANT

export function Button({ variant = 'secondary', loading = false, className = '', disabled, children, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; loading?: boolean }) {
  return (
    <button type="button" {...rest} disabled={disabled || loading} aria-busy={loading || undefined} className={`${BASE}${OFF}${VARIANT[variant]} ${className}`}>
      {loading && <span className="spinner" aria-hidden />}
      {children}
    </button>
  )
}

export function LinkButton({ variant = 'secondary', className = '', ...rest }: { href: string; variant?: Variant; className?: string; children: ReactNode; target?: string; rel?: string }) {
  return <a {...rest} className={`${BASE}${VARIANT[variant]} ${className}`} />
}

/** Auswahl aus wenigen Möglichkeiten; echte Radio-Felder, damit Tastatur und VoiceOver funktionieren. */
export function Choice<T extends string>({ label, hideLabel = false, value, options, onChange, disabled }: {
  label: string; hideLabel?: boolean; value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; disabled?: boolean
}) {
  const name = useId()
  return (
    <fieldset disabled={disabled} className="min-w-0">
      <legend className={hideLabel ? 'sr-only' : 'mb-2 font-semibold'}>{label}</legend>
      <div className="grid auto-cols-fr grid-flow-col rounded-m border border-edge bg-surface">
        {options.map((o) => (
          <label key={o.value} className="relative -m-px grid min-h-12 cursor-pointer place-items-center rounded-m border border-transparent px-2 text-center font-medium text-muted transition-colors duration-100 hover:text-text has-checked:border-text has-checked:bg-raised has-checked:font-semibold has-checked:text-text has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent has-disabled:cursor-not-allowed">
            <input type="radio" name={name} value={o.value} checked={o.value === value} onChange={() => onChange(o.value)} className="absolute inset-0 size-full cursor-inherit appearance-none outline-none" />
            {o.label}
          </label>
        ))}
      </div>
    </fieldset>
  )
}

/** Umschalter zwischen „Meine Fehler“ und „Taktik“ */
export function Tabs({ label, items }: { label: string; items: { href: string; label: string; current: boolean }[] }) {
  return (
    <nav aria-label={label} className="grid auto-cols-fr grid-flow-col rounded-m border border-edge bg-surface">
      {items.map((i) => (
        <a key={i.href} href={i.href} aria-current={i.current ? 'page' : undefined}
          className="-m-px grid min-h-12 place-items-center rounded-m border border-transparent px-3 text-center font-medium whitespace-nowrap text-muted no-underline transition-colors duration-100 hover:text-text aria-[current=page]:border-text aria-[current=page]:bg-raised aria-[current=page]:font-semibold aria-[current=page]:text-text">{i.label}</a>
      ))}
    </nav>
  )
}

export function Select<T extends string>({ value, options, onChange, label }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <label className="relative block">
      <span className="sr-only">{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value as T)} className="min-h-12 w-full appearance-none truncate rounded-m border border-edge bg-surface pr-10 pl-4 font-medium text-text transition-colors duration-100 hover:bg-raised">
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
      <span className="pointer-events-none absolute inset-y-0 right-3 grid place-items-center"><Icon name="down" size={20} /></span>
    </label>
  )
}

export function Switch({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex min-h-12 cursor-pointer items-center justify-between gap-4">
      <span>{label}</span>
      <input type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)}
        className="relative h-8 w-13 shrink-0 cursor-pointer appearance-none rounded-full border border-edge bg-surface transition-colors duration-100 before:absolute before:top-1 before:left-1 before:size-[22px] before:rounded-full before:bg-muted before:transition-transform before:duration-100 checked:border-text checked:bg-text checked:before:translate-x-5 checked:before:bg-bg hover:border-text" />
    </label>
  )
}

/** Knöpfe, die immer an derselben Stelle über der Hauptnavigation (oder am unteren Rand) liegen, egal wie lang der Text darüber ist. */
export function ActionBar({ aboveTabs, children }: { aboveTabs: boolean; children: ReactNode }) {
  return (
    <>
      <div className={aboveTabs ? 'h-14' : 'h-18'} aria-hidden />
      <div className={`fixed inset-x-0 z-20 bg-bg ${aboveTabs ? 'bottom-[calc(env(safe-area-inset-bottom)+64px)]' : 'bottom-0 pb-[env(safe-area-inset-bottom)]'}`}>
        <div className="mx-auto grid max-w-[600px] auto-cols-fr grid-flow-col gap-3 px-4 pt-2 pb-3">{children}</div>
      </div>
    </>
  )
}

export function Field({ label, hint, error, className = '', ...rest }: InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string; error?: string | null }) {
  const id = useId()
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-2 block font-semibold">{label}</label>
      <input id={id} {...rest} aria-invalid={!!error || undefined} aria-describedby={error || hint ? `${id}-d` : undefined}
        className="min-h-13 w-full rounded-m border border-edge bg-surface px-4 text-text transition-colors duration-100 placeholder:text-muted hover:border-text disabled:border-line disabled:text-muted aria-invalid:border-danger" />
      {(error || hint) && <p id={`${id}-d`} role={error ? 'alert' : undefined} className={`mt-2 text-small ${error ? 'text-danger' : 'text-muted'}`}>{error ?? hint}</p>}
    </div>
  )
}

/** `bar` ersetzt die sichtbare Überschrift, wo der Platz knapp ist; vorgelesen wird sie weiterhin. */
export function Page({ title, back, action, bar, children }: { title: string; back?: { href: string; label: string }; action?: ReactNode; bar?: ReactNode; children: ReactNode }) {
  return (
    <main className={`mx-auto w-full max-w-[600px] px-4 pt-[calc(env(safe-area-inset-top)+16px)] ${back ? 'pb-[calc(env(safe-area-inset-bottom)+32px)]' : 'pb-[calc(env(safe-area-inset-bottom)+104px)]'}`}>
      {back && <BackLink {...back} />}
      <header className={`flex min-h-12 items-center justify-between ${bar ? 'mb-3 gap-3' : 'mb-6 gap-4'}`}>
        <h1 className={bar ? 'sr-only' : 'text-display font-bold'}>{title}</h1>
        {bar}
        {action}
      </header>
      {children}
    </main>
  )
}

export function BackLink({ href, label }: { href: string; label: string }) {
  return <a href={href} className="-ml-2 inline-flex min-h-12 items-center gap-1 rounded-m pr-3 font-medium text-muted no-underline transition-colors duration-100 hover:text-text active:text-text"><Icon name="back" />{label}</a>
}

export function IconLink({ href, icon, label }: { href: string; icon: IconName; label: string }) {
  return <a href={href} aria-label={label} className="-mr-2 grid size-12 place-items-center rounded-m text-muted transition-colors duration-100 hover:bg-raised hover:text-text active:bg-raised"><Icon name={icon} /></a>
}

export function Empty({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <section className="py-8">
      <h2 className="mb-2 text-title">{title}</h2>
      <p className="mb-6 max-w-[42ch] text-muted">{children}</p>
      {action}
    </section>
  )
}

export function Notice({ tone = 'info', children }: { tone?: 'info' | 'error'; children: ReactNode }) {
  return <p role={tone === 'error' ? 'alert' : 'status'} className={`rounded-m border bg-surface px-4 py-3 ${tone === 'error' ? 'border-danger text-danger' : 'border-edge'}`}>{children}</p>
}

export function Progress({ value, label }: { value: number; label: string }) {
  return (
    <div className="h-2 overflow-hidden rounded-full bg-raised" role="progressbar" aria-label={label} aria-valuenow={Math.round(value * 100)} aria-valuemin={0} aria-valuemax={100}>
      <div className="h-full origin-left bg-text transition-transform duration-200" style={{ transform: `scaleX(${value})` }} />
    </div>
  )
}

/** Aufklappbarer Bereich für alles, was nicht ständig sichtbar sein muss. */
export function Disclosure({ title, children }: { title: string; children: ReactNode }) {
  return (
    <details className="group border-t border-line last:border-b">
      <summary className="flex min-h-14 items-center justify-between gap-4 font-semibold transition-colors duration-100 hover:text-muted">
        {title}
        <span className="transition-transform duration-150 group-open:rotate-180"><Icon name="down" size={20} /></span>
      </summary>
      <div className="pb-6">{children}</div>
    </details>
  )
}

/** Von unten einfahrender Dialog auf Basis von <dialog>, mit Fokusfalle und Escape vom Browser. */
export function Sheet({ title, open, onClose, children }: { title: string; open: boolean; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current!
    if (open && !dialog.open) dialog.showModal()
    if (!open && dialog.open) dialog.close()
  }, [open])
  return (
    <dialog ref={ref} className="sheet" aria-label={title} onClose={onClose} onClick={(e) => e.target === ref.current && onClose()}>
      <header className="flex min-h-14 items-center justify-between border-b border-line pl-4">
        <h2 className="text-title">{title}</h2>
        <button type="button" aria-label="Schließen" onClick={onClose} className="grid size-14 place-items-center text-muted transition-colors duration-100 hover:text-text"><Icon name="close" /></button>
      </header>
      <div className="overflow-y-auto overscroll-contain pb-[env(safe-area-inset-bottom)]">{open && children}</div>
    </dialog>
  )
}
