import type { ButtonHTMLAttributes, ReactNode } from 'react'

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' | 'quiet' | 'danger' }

const VARIANT = {
  primary: 'bg-primary text-on-primary',
  secondary: 'bg-control text-text',
  quiet: 'text-text underline decoration-line decoration-2 underline-offset-4 px-1',
  danger: 'bg-control text-[#ff8b95] [[data-theme=light]_&]:text-[#b01f35]',
}

export function Button({ variant = 'primary', className = '', ...rest }: ButtonProps) {
  return <button type="button" {...rest} className={`min-h-11 rounded-lg px-4 py-2 font-bold transition-[filter,opacity] active:brightness-90 disabled:opacity-45 ${VARIANT[variant]} ${className}`} />
}

export function Segmented<T extends string>({ value, options, onChange, label, compact = false }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; label: string; compact?: boolean }) {
  return (
    <div role="radiogroup" aria-label={label} className={`flex rounded-lg bg-control ${compact ? 'p-0.5' : 'p-1'}`}>
      {options.map((o) => (
        <button key={o.value} type="button" role="radio" aria-checked={o.value === value} onClick={() => onChange(o.value)}
          className={`${compact ? 'min-h-8' : 'min-h-9'} flex-1 rounded-md px-2 text-[16px] font-bold ${o.value === value ? 'bg-primary text-on-primary' : 'text-muted'}`}>
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function Select<T extends string>({ value, options, onChange, label }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <label className="relative block min-w-0 flex-1">
      <span className="sr-only">{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value as T)} className="min-h-11 w-full appearance-none truncate rounded-lg bg-control py-2 pr-7 pl-3 font-medium text-text">
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
      <svg viewBox="0 0 12 8" aria-hidden className="pointer-events-none absolute top-1/2 right-2.5 w-3 -translate-y-1/2"><path d="M1 1.5l5 5 5-5" fill="none" stroke="currentColor" strokeWidth="2" /></svg>
    </label>
  )
}

export function Page({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <main className="mx-auto w-full max-w-2xl px-4 pt-[calc(env(safe-area-inset-top)+14px)] pb-[calc(env(safe-area-inset-bottom)+92px)]">
      <header className="mb-4 flex min-h-11 items-center justify-between gap-3">
        <h1 className="text-[30px] leading-tight font-extrabold">{title}</h1>
        {action}
      </header>
      {children}
    </main>
  )
}

export function Empty({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <div className="py-10">
      <h2 className="mb-2 text-xl font-bold">{title}</h2>
      <p className="mb-6 max-w-[42ch] text-muted">{children}</p>
      {action}
    </div>
  )
}

export function Notice({ tone = 'info', children }: { tone?: 'info' | 'error'; children: ReactNode }) {
  return <p role={tone === 'error' ? 'alert' : 'status'} className={`border-l-4 bg-raised px-3 py-2 ${tone === 'error' ? 'border-loss' : 'border-primary'}`}>{children}</p>
}

export function Progress({ value }: { value: number }) {
  return (
    <div className="h-1.5 overflow-hidden rounded-full bg-control" role="progressbar" aria-valuenow={Math.round(value * 100)} aria-valuemin={0} aria-valuemax={100}>
      <div className="h-full origin-left bg-primary transition-transform duration-200" style={{ transform: `scaleX(${value})` }} />
    </div>
  )
}

const PATHS = {
  games: 'M6 3.5h12v17H6zM9 8h6M9 12h6M9 16h3.5',
  openings: 'M12 20.5v-7M12 13.5L6 7.5M12 13.5l6-6M6 7.5v-3M6 7.5H3.5M18 7.5v-3M18 7.5h2.5',
  puzzles: 'M12 12m-8.5 0a8.500 8.500 0 1 0 17 0a8.500 8.500 0 1 0 -17 0M12 12m-4 0a4 4 0 1 0 8 0a4 4 0 1 0 -8 0M12 12h.01',
  settings: 'M4 7.500h9M17 7.500h3M4 16.500h3M11 16.500h9M15 7.500m-2 0a2 2 0 1 0 4 0a2 2 0 1 0 -4 0M9 16.500m-2 0a2 2 0 1 0 4 0a2 2 0 1 0 -4 0',
  back: 'M14.500 5.500L8 12l6.500 6.500', forward: 'M9.500 5.500L16 12l-6.500 6.500', first: 'M17.500 5.500L11 12l6.500 6.500M7 5.500v13',
  flip: 'M7.500 4v15M7.500 4L4 7.500M7.500 4L11 7.500M16.500 20V5M16.500 20l3.500-3.500M16.500 20L13 16.500',
  alert: 'M6 21V4M6 4.500h11.500l-2.500 4 2.500 4H6', close: 'M6 6l12 12M18 6L6 18', share: 'M12 14.500V3.500M8 7l4-3.500L16 7M7 10.500H5.500v10h13v-10H17',
}
export type IconName = keyof typeof PATHS

export function Icon({ name, size = 24 }: { name: IconName; size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="shrink-0">
      <path d={PATHS[name]} />
    </svg>
  )
}
