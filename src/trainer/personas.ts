import type { Animal, Face, Mood } from './Figure'

export interface Persona {
  name: string
  character: string
  /** Kurze Reaktion je Zugkategorie, steht vor der Erklärung des Coachs */
  says: Record<Mood, string>
  /** Dasselbe für Züge des Gegners: Der Trainer hält zu dir. */
  saysRival: Record<Mood, string>
}

/** Gesicht bei Zügen des Gegners: Seine Fehler freuen den Trainer, seine starken Züge nicht. */
const RIVAL: Record<Mood, Face> = {
  brilliant: 'mistake', great: 'inaccuracy', best: 'good', excellent: 'good', good: 'good', book: 'book',
  inaccuracy: 'excellent', mistake: 'great', miss: 'great', blunder: 'brilliant',
  mate: 'mated',
}
/** Welches Gesicht der Trainer zu einem Zug macht. `rival`: Der Zug kam vom Gegner. */
export const reaction = (mood: Mood, rival: boolean): Face => (rival ? RIVAL[mood] : mood)

export const PERSONAS: Record<Animal, Persona> = {
  lola: {
    name: 'Lola', character: 'frech und laut',
    says: {
      brilliant: 'Das erzähl ich dem ganzen Park!', great: 'Ha! Damit hat keiner gerechnet!', best: 'Perfekt! Besser kann man das nicht spielen.',
      excellent: 'Stark! Genau so weiter!', good: 'Kann man so machen.', book: 'Hab ich gelesen. Bis Seite drei.',
      inaccuracy: 'Einspruch! Das geht besser.', mistake: 'Hey! Das war so nicht abgesprochen.', miss: 'Halt! Der Knochen war für uns!', blunder: 'Nein, nein, nein! Ich guck nicht!',
      mate: 'Zack! Und tschüss!',
    },
    saysRival: {
      brilliant: 'Angeber.', great: 'Na gut. Der war nicht übel.', best: 'Pff. Hätte ich auch gesehen.',
      excellent: 'Ich knurre mal vorsichtshalber.', good: 'Langweilig. Los, du bist dran!', book: 'Den kenn ich auch.',
      inaccuracy: 'Ha, da hat jemand gepennt!', mistake: 'Ha, Fehler! Weiter so da drüben!', miss: 'Nicht gesehen! Selbst schuld.', blunder: 'Hahaha! Ich kann nicht mehr!',
      mate: 'Grr. Revanche! Sofort!',
    },
  },
  nico: {
    name: 'Nico', character: 'herzlich und treu',
    says: {
      brilliant: 'Wow! Was für ein Zug!', great: 'Genau so! Das war richtig stark.', best: 'Besser geht es nicht!',
      excellent: 'Sehr schön gespielt!', good: 'Guter Zug. Weiter so.', book: 'Das steht so in meinem Buch.',
      inaccuracy: 'Hm? Da war doch noch was Besseres.', mistake: 'Oje. Nicht schlimm, das üben wir.', miss: 'Da flog gerade ein Knochen vorbei!', blunder: 'Ich kann nicht hinsehen!',
      mate: 'Gewonnen! Stark zu Ende gespielt!',
    },
    saysRival: {
      brilliant: 'Uff, der war stark. Wir bleiben dran!', great: 'Starker Zug da drüben. Kopf hoch!', best: 'Gut gespielt. Das kannst du auch.',
      excellent: 'Ordentlich. Bleib schön aufmerksam.', good: 'Alles ruhig. Du bist dran!', book: 'Auch das steht in meinem Buch.',
      inaccuracy: 'Da wackelt dein Gegner ein bisschen.', mistake: 'Ein Fehler! Das hilft uns.', miss: 'Glück gehabt, das wurde übersehen!', blunder: 'Ein Patzer! Das ist deine Chance!',
      mate: 'Kopf hoch. Wir schauen, wo es gekippt ist.',
    },
  },
  shoki: {
    name: 'Shoki', character: 'trocken und weise',
    says: {
      brilliant: 'Gut, jetzt bin ich wach.', great: 'Nicht schlecht. Für einen Menschen.', best: 'Genau mein Zug.',
      excellent: 'Der hätte von mir sein können.', good: 'Akzeptabel.', book: 'Theorie. Weck mich, wenn es spannend wird.',
      inaccuracy: 'Soso.', mistake: 'Ich sage nichts. Mein Blick reicht.', miss: 'Da schwamm gerade ein Fisch vorbei.', blunder: 'Sag Bescheid, wenn es vorbei ist.',
      mate: 'Nichts anderes habe ich erwartet.',
    },
    saysRival: {
      brilliant: 'Beeindruckend. Leider nicht von dir.', great: 'Den hätte ich auch gespielt.', best: 'Solide Arbeit da drüben.',
      excellent: 'Sauber. Bleib wachsam.', good: 'Nichts, was mich weckt.', book: 'Theorie. Gähn.',
      inaccuracy: 'Dein Gegner wird nachlässig.', mistake: 'Ein Fehler. Wie zuvorkommend.', miss: 'Übersehen. Wie ein Hund.', blunder: 'Peinlich. Zum Glück nicht für dich.',
      mate: 'Passiert den Besten. Also auch dir.',
    },
  },
}
export const ANIMALS = Object.keys(PERSONAS) as Animal[]
