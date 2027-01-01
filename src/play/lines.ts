import type { Animal, Face } from '../trainer/Figure'

/** Was während der Partie gerade passiert ist, aus Sicht des Trainers als Gegner */
export type Moment = 'start' | 'takes' | 'loses' | 'checks' | 'checked' | 'wins' | 'lost' | 'draw'

export const FACE: Record<Moment, Face> = { start: 'good', takes: 'great', loses: 'mistake', checks: 'excellent', checked: 'inaccuracy', wins: 'mate', lost: 'mated', draw: 'good' }

export const LINES: Record<Animal, Record<Moment, string>> = {
  lola: {
    start: 'Na los, trau dich!', takes: 'Meins!', loses: 'Hey! Das war meins.', checks: 'Schach! Jetzt wird es laut.', checked: 'Pff. Davor hab ich keine Angst.',
    wins: 'Zack! Und tschüss!', lost: 'Grr. Revanche! Sofort!', draw: 'Unentschieden? Wie langweilig!',
  },
  nico: {
    start: 'Schön, dass du spielst. Los geht es!', takes: 'Den nehme ich mir.', loses: 'Gut gesehen.', checks: 'Achtung, Schach!', checked: 'Oh, Schach. Da muss ich aufpassen.',
    wins: 'Gewonnen! Danke für die Partie.', lost: 'Du hast gewonnen. Stark gespielt!', draw: 'Unentschieden. Das war eng.',
  },
  shoki: {
    start: 'Ich habe Zeit.', takes: 'Danke.', loses: 'Sieh an.', checks: 'Schach.', checked: 'Ist mir aufgefallen.',
    wins: 'Nichts anderes habe ich erwartet.', lost: 'Na gut. Einmal darfst du.', draw: 'Remis. Damit kann ich leben.',
  },
}

/** Spielweise, wie sie `bot.ts` umsetzt */
export const STYLE: Record<Animal, string> = {
  lola: 'Gibt gern Schach, ob es etwas bringt oder nicht.',
  nico: 'Entwickelt in Ruhe und bringt den König in Sicherheit.',
  shoki: 'Tauscht Figuren ab, wo immer es geht.',
}
