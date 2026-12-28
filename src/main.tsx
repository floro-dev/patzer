import { Component, StrictMode, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { APP_NAME } from './appName'
import './index.css'

document.title = APP_NAME

/** Letztes Netz: statt weißer Seite eine Erklärung und ein Weg zurück. */
class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null }
  static getDerivedStateFromError = (error: Error) => ({ error })
  render() {
    if (!this.state.error) return this.props.children
    return (
      <main className="mx-auto max-w-xl space-y-4 p-6 pt-[calc(env(safe-area-inset-top)+32px)]">
        <h1 className="text-2xl font-bold">Hier ist etwas schiefgelaufen</h1>
        <p className="text-muted">Deine Partien sind weiterhin gespeichert. Fehlermeldung: {this.state.error.message}</p>
        <button className="min-h-11 rounded-lg bg-primary px-4 font-bold text-on-primary" onClick={() => { location.hash = '#/'; location.reload() }}>Neu starten</button>
      </main>
    )
  }
}

createRoot(document.getElementById('root')!).render(<StrictMode><ErrorBoundary><App /></ErrorBoundary></StrictMode>)
