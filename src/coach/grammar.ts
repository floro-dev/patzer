import type { Color, PieceType } from '../chess/types'
import { squareName } from '../chess/board'

export type Case = 'nom' | 'akk' | 'dat'

const NOUN: Record<PieceType, { nom: string; obl: string; plural: string; female?: true }> = {
  p: { nom: 'Bauer', obl: 'Bauern', plural: 'Bauern' },
  n: { nom: 'Springer', obl: 'Springer', plural: 'Springer' },
  b: { nom: 'Läufer', obl: 'Läufer', plural: 'Läufer' },
  r: { nom: 'Turm', obl: 'Turm', plural: 'Türme' },
  q: { nom: 'Dame', obl: 'Dame', plural: 'Damen', female: true },
  k: { nom: 'König', obl: 'König', plural: 'Könige' },
}
const NUMBER = ['null', 'ein', 'zwei', 'drei', 'vier', 'fünf', 'sechs', 'sieben', 'acht']

const noun = (t: PieceType, c: Case) => (c === 'nom' ? NOUN[t].nom : NOUN[t].obl)
export const pieceName = (t: PieceType, c: Case = 'nom') => noun(t, c)
export const accusative = (t: PieceType) => (NOUN[t].female ? 'sie' : 'ihn')
const ending = (t: PieceType, c: Case) => (NOUN[t].female ? { nom: 'e', akk: 'e', dat: 'er' }[c] : { nom: '', akk: 'en', dat: 'em' }[c])

/** „ein Springer“, „eine Dame“, „einen Turm“ */
export const aPiece = (t: PieceType, c: Case) => `ein${ending(t, c)} ${noun(t, c)}`

/** „zwei Bauern“, „einen Springer“ */
export const count = (t: PieceType, n: number, c: Case) => (n === 1 ? aPiece(t, c) : `${NUMBER[n] ?? n} ${NOUN[t].plural}`)

export const list = (items: string[]) =>
  items.length < 2 ? (items[0] ?? '') : `${items.slice(0, -1).join(', ')} und ${items.at(-1)}`

export const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

/** Markiert einen Zug im Text; die Oberfläche setzt ihn in der gewählten Notation. */
export const mv = (san: string) => `⟦${san}⟧`

/**
 * Spricht die Partie aus Sicht des Nutzers an („du“, „dein Gegner“) oder neutral
 * („Weiß“, „Schwarz“), wenn unbekannt ist, wer gespielt hat.
 */
export class Voice {
  constructor(readonly me: Color | null) {}

  isMe = (c: Color) => this.me === c

  who(c: Color, kase: Case = 'nom'): string {
    if (this.me === null) return c === 'w' ? 'Weiß' : 'Schwarz'
    if (this.me === c) return { nom: 'du', akk: 'dich', dat: 'dir' }[kase]
    return { nom: 'dein Gegner', akk: 'deinen Gegner', dat: 'deinem Gegner' }[kase]
  }

  /** Wählt die Verbform: verb(c, 'verlierst', 'verliert') */
  verb = (c: Color, second: string, third: string) => (this.isMe(c) ? second : third)

  /** „du verlierst“ / „dein Gegner verliert“ */
  says = (c: Color, second: string, third: string) => `${this.who(c)} ${this.verb(c, second, third)}`

  /** „deinen Springer auf e5“ / „den gegnerischen Springer“ / „den weißen Springer“ */
  piece(t: PieceType, owner: Color, kase: Case, square?: number): string {
    const at = square === undefined ? '' : ` auf ${squareName(square)}`
    if (this.isMe(owner)) return `dein${ending(t, kase)} ${noun(t, kase)}${at}`
    const adjective = this.me === null ? (owner === 'w' ? 'weiße' : 'schwarze') : 'gegnerische'
    const female = NOUN[t].female
    const article = female ? { nom: 'die', akk: 'die', dat: 'der' }[kase] : { nom: 'der', akk: 'den', dat: 'dem' }[kase]
    const weak = kase === 'dat' || (kase === 'akk' && !female) ? 'n' : ''
    return `${article} ${adjective}${weak} ${noun(t, kase)}${at}`
  }

  /**
   * Eigene Figur der ziehenden Seite: „deinen Springer“, sonst schlicht „den Springer“.
   * Für Sätze, in denen ohnehin klar ist, wer zieht.
   */
  own(t: PieceType, owner: Color, kase: Case, square?: number, adjective?: string): string {
    const at = square === undefined ? '' : ` auf ${squareName(square)}`
    const female = NOUN[t].female
    const determiner = this.isMe(owner)
      ? `dein${ending(t, kase)}`
      : female ? { nom: 'die', akk: 'die', dat: 'der' }[kase] : { nom: 'der', akk: 'den', dat: 'dem' }[kase]
    const adj = adjective ? ` ${adjective}${kase === 'dat' || (kase === 'akk' && !female) ? 'en' : 'e'}` : ''
    return `${determiner}${adj} ${noun(t, kase)}${at}`
  }

}
