import type { Animal, Mood } from './Figure'

export interface Persona {
  name: string
  character: string
  /** Kurze Reaktion je Zugkategorie, steht vor der Erklärung des Coachs */
  says: Record<Mood, string>
  /** Dasselbe für Züge des Gegners: Der Trainer hält zu dir. */
  saysRival: Record<Mood, string>
}

export const PERSONAS: Record<Animal, Persona> = {
  lola: {
    name: 'Lola', character: 'frech und laut',
    says: {
      brilliant: 'Das erzähl ich dem ganzen Park!', great: 'Zwinker. Damit hat keiner gerechnet!', best: 'Perfekt! Dafür gibt es zwei Leckerli.',
      excellent: 'Stark! Weiter so, weiter so!', good: 'Kann man so machen.', book: 'Hab ich gelesen. Bis Seite drei.',
      inaccuracy: 'Einspruch! Das geht besser.', mistake: 'Hey! Das war so nicht abgesprochen.', miss: 'Halt! Der Knochen war für uns!', blunder: 'Nein, nein, nein! Ich guck nicht!',
    },
    saysRival: {
      brilliant: 'Angeber.', great: 'Na gut. Der war nicht übel.', best: 'Pff. Hätte ich auch gesehen.',
      excellent: 'Ich knurre mal vorsichtshalber.', good: 'Langweilig. Los, du bist dran!', book: 'Den kenn ich auch.',
      inaccuracy: 'Ha, da ist eine Lücke!', mistake: 'Fehler! Los, fass!', miss: 'Nicht gesehen! Hihi.', blunder: 'Hahaha! Ich kann nicht mehr!',
    },
  },
  nico: {
    name: 'Nico', character: 'herzlich und treu',
    says: {
      brilliant: 'Wow! Ich bin so stolz auf dich!', great: 'Genau so! Das war richtig stark.', best: 'Besser geht es nicht. Komm, Knuddeln!',
      excellent: 'Mmh, lecker gespielt!', good: 'Guter Zug. Ich bleib bei dir.', book: 'Das steht so in meinem Buch.',
      inaccuracy: 'Hm? Da war doch noch was Besseres.', mistake: 'Oje. Nicht schlimm, das üben wir.', miss: 'Da flog gerade ein Knochen vorbei!', blunder: 'Ich kann nicht hinsehen!',
    },
    saysRival: {
      brilliant: 'Uff, der war stark. Wir bleiben dran!', great: 'Starker Zug da drüben. Kopf hoch!', best: 'Gut gespielt. Das kannst du auch.',
      excellent: 'Ordentlich. Bleib schön aufmerksam.', good: 'Alles ruhig. Du bist dran!', book: 'Auch das steht in meinem Buch.',
      inaccuracy: 'Da wackelt dein Gegner ein bisschen.', mistake: 'Ein Fehler! Schnapp ihn dir!', miss: 'Glück gehabt, das wurde übersehen!', blunder: 'Autsch! Das tut ja schon beim Zusehen weh.',
    },
  },
  shoki: {
    name: 'Shoki', character: 'trocken und weise',
    says: {
      brilliant: 'Gut, jetzt bin ich wach.', great: 'Nicht schlecht. Für einen Menschen.', best: 'Schnurr. Genau mein Zug.',
      excellent: 'Der hätte von mir sein können.', good: 'Akzeptabel.', book: 'Theorie. Weck mich, wenn es spannend wird.',
      inaccuracy: 'Soso.', mistake: 'Ich sage nichts. Mein Blick reicht.', miss: 'Da schwamm gerade ein Fisch vorbei.', blunder: 'Sag Bescheid, wenn es vorbei ist.',
    },
    saysRival: {
      brilliant: 'Beeindruckend. Leider nicht von dir.', great: 'Den hätte ich auch gespielt.', best: 'Solide Arbeit da drüben.',
      excellent: 'Sauber. Bleib wachsam.', good: 'Nichts, was mich weckt.', book: 'Theorie. Gähn.',
      inaccuracy: 'Dein Gegner wird nachlässig.', mistake: 'Beute. Jetzt zuschlagen.', miss: 'Übersehen. Wie ein Hund.', blunder: 'Peinlich. Zum Glück nicht für dich.',
    },
  },
}
export const ANIMALS = Object.keys(PERSONAS) as Animal[]
