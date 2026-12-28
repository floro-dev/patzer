import { useRef, useState } from 'react'
import { Button, Notice, Page, Progress, Segmented } from '../components/ui'
import { importPgn } from '../chess/pgn'
import type { GameMeta } from '../chess/types'
import { fetchMonth, fetchMonths, monthKey, type Month } from '../data/chesscom'
import { addGames, enqueue } from '../data/library'
import { settings, updateSettings } from '../data/settings'
import { plural } from '../format'
import { go, href } from '../router'

const MONTHS = ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez']

interface Report {
  added: GameMeta[]
  known: number
  variants: number
  errors: string[]
}

export function ImportView() {
  const { usernames } = settings.use()
  const [tab, setTab] = useState<'chesscom' | 'pgn'>('chesscom')
  const [name, setName] = useState(usernames[0] ?? '')
  const [months, setMonths] = useState<Month[] | null>(null)
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const [text, setText] = useState('')
  const [color, setColor] = useState<'auto' | 'w' | 'b'>('auto')
  const [status, setStatus] = useState<{ label: string; value: number } | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [report, setReport] = useState<Report | null>(null)
  const file = useRef<HTMLInputElement>(null)
  const busy = status !== null

  const attempt = async (label: string, work: () => Promise<void>) => {
    setError(null)
    setReport(null)
    setStatus({ label, value: 0 })
    try {
      await work()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Das hat nicht geklappt.')
    } finally {
      setStatus(null)
    }
  }

  const loadMonths = () => attempt('Lade Monate', async () => {
    const list = await fetchMonths(name)
    if (!list.length) throw new Error('Zu diesem Namen gibt es bei Chess.com noch keine Partien.')
    updateSettings({ usernames: [name.trim(), ...usernames.filter((u) => u.toLowerCase() !== name.trim().toLowerCase())] })
    setMonths(list)
    setPicked(new Set([monthKey(list[0])]))
  })

  const importMonths = () => attempt('Lade Partien', async () => {
    const chosen = months!.filter((m) => picked.has(monthKey(m)))
    const total: Report = { added: [], known: 0, variants: 0, errors: [] }
    for (const [i, month] of chosen.entries()) {
      const label = `${MONTHS[month.month - 1]} ${month.year}`
      setStatus({ label, value: i / chosen.length })
      const result = await fetchMonth(name, month, { onProgress: (d, t) => setStatus({ label, value: (i + d / Math.max(1, t)) / chosen.length }) })
      const { added, known } = await addGames(result.games)
      total.added.push(...added)
      total.known += known
      total.variants += result.variants
      total.errors.push(...result.errors)
      setReport({ ...total })
    }
    setPicked(new Set())
  })

  const importText = (source: string) => attempt('Lese PGN', async () => {
    const { games, errors } = await importPgn(source, {
      usernames, assumeColor: color === 'auto' ? undefined : color, onProgress: (d, t) => setStatus({ label: 'Lese PGN', value: d / t }),
    })
    if (!games.length) throw new Error(errors[0] ? `Keine Partie lesbar. ${errors[0]}` : 'In diesem Text steckt keine Partie. Füge eine PGN mit Zügen ein.')
    const { added, known } = await addGames(games)
    setReport({ added, known, variants: 0, errors })
    setText('')
  })

  const years = [...new Set(months?.map((m) => m.year))]
  const toggle = (keys: string[], on: boolean) => {
    const next = new Set(picked)
    keys.forEach((k) => (on ? next.add(k) : next.delete(k)))
    setPicked(next)
  }

  return (
    <Page title="Importieren" action={<Button variant="quiet" onClick={() => go(href.games)}>Fertig</Button>}>
      <Segmented label="Quelle" value={tab} onChange={(t) => { setTab(t); setError(null) }} options={[{ value: 'chesscom', label: 'Chess.com' }, { value: 'pgn', label: 'PGN' }]} />

      {tab === 'chesscom' ? (
        <form className="mt-5" onSubmit={(e) => { e.preventDefault(); if (name.trim()) void loadMonths() }}>
          <label htmlFor="name" className="mb-1 block font-bold">Dein Chess.com-Name</label>
          <div className="flex gap-2">
            <input id="name" value={name} onChange={(e) => { setName(e.target.value); setMonths(null) }} autoCapitalize="none" autoCorrect="off" spellCheck={false} autoComplete="username"
              className="min-h-11 min-w-0 flex-1 rounded-lg border border-line bg-raised px-3" />
            <Button type="submit" variant={months ? 'secondary' : 'primary'} disabled={!name.trim() || busy}>Monate laden</Button>
          </div>
        </form>
      ) : (
        <div className="mt-5 space-y-4">
          <div>
            <label htmlFor="pgn" className="mb-1 block font-bold">PGN einfügen</label>
            <textarea id="pgn" value={text} onChange={(e) => setText(e.target.value)} rows={7} autoCapitalize="none" autoCorrect="off" spellCheck={false}
              placeholder="1. e4 e5 2. Nf3 Nc6 …" className="w-full rounded-lg border border-line bg-raised px-3 py-2 placeholder:text-muted" />
          </div>
          <div>
            <p className="mb-1 font-bold">Ich habe gespielt mit</p>
            <Segmented label="Eigene Farbe" value={color} onChange={setColor} options={[{ value: 'auto', label: 'Automatisch' }, { value: 'w', label: 'Weiß' }, { value: 'b', label: 'Schwarz' }]} />
          </div>
          <div className="flex flex-wrap gap-2">
            <Button disabled={!text.trim() || busy} onClick={() => importText(text)}>PGN importieren</Button>
            {/* Ohne accept-Filter: iOS graut .pgn-Dateien sonst aus. */}
            <input ref={file} type="file" multiple hidden onChange={async (e) => {
              const files = [...(e.target.files ?? [])]
              e.target.value = ''
              if (files.length) void importText((await Promise.all(files.map((f) => f.text()))).join('\n\n'))
            }} />
            <Button variant="secondary" disabled={busy} onClick={() => file.current?.click()}>Datei wählen</Button>
          </div>
        </div>
      )}

      <div className="mt-5 space-y-3" aria-live="polite">
        {status && <div><p className="mb-1.5 text-muted">{status.label}</p><Progress value={status.value} /></div>}
        {error && <Notice tone="error">{error}</Notice>}
        {report && !busy && (
          <div className="rounded-xl bg-raised p-4">
            <p className="text-lg font-bold">{report.added.length ? `${plural(report.added.length, 'Partie', 'Partien')} importiert` : 'Keine neuen Partien'}</p>
            {report.known > 0 && <p className="text-muted">{plural(report.known, 'Partie war', 'Partien waren')} schon da.</p>}
            {report.variants > 0 && <p className="text-muted">{plural(report.variants, 'Partie', 'Partien')} in Varianten wie Chess960 übersprungen.</p>}
            {report.errors.length > 0 && <details className="mt-1 text-muted"><summary>{plural(report.errors.length, 'Partie war', 'Partien waren')} nicht lesbar</summary>{report.errors.slice(0, 20).map((e) => <p key={e} className="text-sm">{e}</p>)}</details>}
            <div className="mt-3 flex flex-wrap gap-2">
              {report.added.length === 1 && <Button onClick={() => go(href.review(report.added[0].id))}>Partie ansehen</Button>}
              {report.added.length > 1 && <Button onClick={() => { enqueue(report.added.map((g) => g.id)); go(href.games) }}>Alle analysieren</Button>}
              <Button variant="secondary" onClick={() => go(href.games)}>Zu den Partien</Button>
            </div>
          </div>
        )}
      </div>

      {tab === 'chesscom' && months && (
        <div className="mt-6">
          {years.map((year) => {
            const available = months.filter((m) => m.year === year).map(monthKey)
            const allOn = available.every((k) => picked.has(k))
            return (
              <fieldset key={year} className="mb-5" disabled={busy}>
                <div className="mb-2 flex items-center justify-between">
                  <legend className="contents"><span className="tabular text-xl font-bold">{year}</span></legend>
                  <Button variant="quiet" onClick={() => toggle(available, !allOn)}>{allOn ? 'Keinen' : 'Alle'}</Button>
                </div>
                <div className="grid grid-cols-6 gap-1.5">
                  {MONTHS.map((label, i) => {
                    const key = monthKey({ year, month: i + 1 })
                    const on = picked.has(key)
                    return (
                      <button key={key} type="button" aria-pressed={on} disabled={!available.includes(key)} onClick={() => toggle([key], !on)}
                        className={`min-h-11 rounded-md font-bold disabled:opacity-25 ${on ? 'bg-primary text-on-primary' : 'bg-control'}`}>{label}</button>
                    )
                  })}
                </div>
              </fieldset>
            )
          })}
          <div className="sticky bottom-[calc(env(safe-area-inset-bottom)+76px)]">
            <Button className="w-full shadow-lg" disabled={!picked.size || busy} onClick={importMonths}>
              {picked.size ? `${plural(picked.size, 'Monat', 'Monate')} importieren` : 'Monate auswählen'}
            </Button>
          </div>
        </div>
      )}
    </Page>
  )
}
