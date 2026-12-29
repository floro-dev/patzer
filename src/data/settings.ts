import type { AnalysisLevel } from '../engine/analyzeGame'
import { createStore } from './store'

export interface Settings {
  /** Eigene Spielernamen; der erste ist der Chess.com-Name */
  usernames: string[]
  level: AnalysisLevel
  notation: 'de' | 'figurine' | 'en'
  theme: 'dark' | 'light' | 'system'
  coordinates: boolean
  installHintDismissed: boolean
  /** Zuletzt gewählte Anzahl beim Import */
  importCount: 10 | 50 | 100
}

// Schlüssel aus der Zeit vor der Umbenennung, damit Einstellungen erhalten bleiben
const KEY = 'patzer-settings'
const DEFAULTS: Settings = { usernames: [], level: 'standard', notation: 'de', theme: 'dark', coordinates: true, installHintDismissed: false, importCount: 10 }

function load(): Settings {
  try {
    return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }
  } catch {
    return DEFAULTS
  }
}

export const settings = createStore<Settings>(load())

export function updateSettings(patch: Partial<Settings>) {
  settings.set(patch)
  try {
    localStorage.setItem(KEY, JSON.stringify(settings.get()))
  } catch {
    // Privater Modus: Einstellungen gelten dann nur für diese Sitzung.
  }
}
