import { Component, StrictMode, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { APP_NAME } from './appName'
import { Button } from './components/ui'
import './index.css'

document.title = APP_NAME

/** Letztes Netz: statt weißer Seite eine Erklärung und ein Weg zurück. */
class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null }
  static getDerivedStateFromError = (error: Error) => ({ error })
  render() {
    if (!this.state.error) return this.props.children
    return (
      <main className="mx-auto grid max-w-[600px] gap-4 px-4 pt-[calc(env(safe-area-inset-top)+48px)]">
        <h1 className="text-display">Hier ist etwas schiefgelaufen</h1>
        <p className="text-muted">Deine Partien sind weiterhin gespeichert. Fehlermeldung: {this.state.error.message}</p>
        <Button variant="primary" onClick={() => { location.hash = '#/'; location.reload() }}>Neu starten</Button>
      </main>
    )
  }
}

createRoot(document.getElementById('root')!).render(<StrictMode><ErrorBoundary><App /></ErrorBoundary></StrictMode>)
