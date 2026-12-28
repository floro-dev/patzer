export type Notation = 'de' | 'figurine' | 'en'

const MAP: Record<Notation, Record<string, string>> = {
  de: { K: 'K', Q: 'D', R: 'T', B: 'L', N: 'S' },
  figurine: { K: '♔', Q: '♕', R: '♖', B: '♗', N: '♘' },
  en: { K: 'K', Q: 'Q', R: 'R', B: 'B', N: 'N' },
}

/** Übersetzt englisches SAN in die gewünschte Schreibweise: Nxf7 → Sxf7 */
export const formatSan = (san: string, notation: Notation) => san.replace(/[KQRBN]/g, (p) => MAP[notation][p])
