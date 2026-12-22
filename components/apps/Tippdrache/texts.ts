import { type Language } from "components/apps/Tippdrache/words";

type Texts = {
  accuracy: string;
  again: string;
  buy: string;
  close: string;
  combo: string;
  gameOver: string;
  howTo: string;
  inUse: string;
  level: string;
  missing: string;
  paused: string;
  points: string;
  record: string;
  resume: string;
  shop: string;
  skins: string;
  switchLanguage: string;
  themes: string;
  use: string;
  words: string;
};

const TEXTS: Record<Language, Texts> = {
  de: {
    accuracy: "GENAU",
    again: "nochmal",
    buy: "Kaufen",
    close: "KNAPP!",
    combo: "SERIE",
    gameOver: "GAME OVER",
    howTo: "TIPPE DAS WORT ZUM STARTEN",
    inUse: "AKTIV",
    level: "LEVEL",
    missing: "FEHLEN",
    paused: "PAUSE",
    points: "PUNKTE",
    record: "NEUER REKORD!",
    resume: "TIPPE WEITER",
    shop: "SHOP",
    skins: "SKINS",
    switchLanguage: "Switch to English",
    themes: "FARBEN",
    use: "NEHMEN",
    words: "WÖRTER",
  },
  en: {
    accuracy: "ACCURATE",
    again: "again",
    buy: "Buy",
    close: "CLOSE!",
    combo: "STREAK",
    gameOver: "GAME OVER",
    howTo: "TYPE THE WORD TO START",
    inUse: "IN USE",
    level: "LEVEL",
    missing: "TO GO",
    paused: "PAUSED",
    points: "POINTS",
    record: "NEW RECORD!",
    resume: "KEEP TYPING",
    shop: "SHOP",
    skins: "SKINS",
    switchLanguage: "Auf Deutsch umstellen",
    themes: "COLORS",
    use: "USE",
    words: "WORDS",
  },
};

export default TEXTS;
