import type { AnalysisLevel } from '../engine/analyzeGame'
import type { Animal } from '../trainer/Figure'
import type { Theme } from '../training/tactics'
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
  /** null = noch nicht gefragt */
  trainer: Animal | 'none' | null
  /** Ende der neuesten Partie, die schon abgeholt wurde (Sekunden). Ältere bringt der Abgleich nicht zurück, auch gelöschte nicht. */
  syncedUntil: number
  /** Zuletzt benutzter Bereich unter „Üben“ */
  practice: 'own' | 'tactics' | 'openings'
  tacticsTheme: Theme | 'all'
  /** Zuletzt gewählter Gegner, Stärke und Farbe unter „Spielen“; elo 0 = noch nicht gewählt */
  opponent: Animal | null
  opponentElo: number
  opponentColor: 'w' | 'b' | 'random'
}

// Schlüssel aus der Zeit vor der Umbenennung, damit Einstellungen erhalten bleiben
const KEY = 'patzer-settings'
const DEFAULTS: Settings = { usernames: [], level: 'standard', notation: 'de', theme: 'dark', coordinates: true, installHintDismissed: false, importCount: 10, trainer: null, syncedUntil: 0, practice: 'own', tacticsTheme: 'all', opponent: null, opponentElo: 0, opponentColor: 'random' }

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
