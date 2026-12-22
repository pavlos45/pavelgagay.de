import {
  type SkinId,
  SKINS,
  type ThemeId,
  THEMES,
} from "components/apps/Tippdrache/catalog";
import { type Language } from "components/apps/Tippdrache/words";

export type Save = {
  best: number;
  language: Language;
  points: number;
  skin: SkinId;
  skins: SkinId[];
  theme: ThemeId;
  themes: ThemeId[];
};

const STORAGE_KEY = "tippdrache";

const DEFAULT_SAVE: Save = {
  best: 0,
  language: "de",
  points: 0,
  skin: "dragon",
  skins: ["dragon"],
  theme: "day",
  themes: ["day"],
};

const toPoints = (value: unknown): number =>
  Number.isFinite(value) ? Math.max(0, Math.floor(value as number)) : 0;

const toOwned = <T extends string>(
  value: unknown,
  items: Record<T, unknown>,
  free: T
): T[] =>
  (Object.keys(items) as T[]).filter(
    (item) => item === free || (Array.isArray(value) && value.includes(item))
  );

// Anyone can edit the storage, or have one from an older version
export const parseSave = (json: null | string): Save => {
  let stored: Partial<Record<keyof Save, unknown>> = {};

  try {
    stored = (JSON.parse(json || "{}") || {}) as typeof stored;
  } catch {
    // Start over with a new one
  }

  const skins = toOwned(stored.skins, SKINS, DEFAULT_SAVE.skin);
  const themes = toOwned(stored.themes, THEMES, DEFAULT_SAVE.theme);

  return {
    best: toPoints(stored.best),
    language: stored.language === "en" ? "en" : "de",
    points: toPoints(stored.points),
    skin: skins.find((skin) => skin === stored.skin) ?? DEFAULT_SAVE.skin,
    skins,
    theme: themes.find((theme) => theme === stored.theme) ?? DEFAULT_SAVE.theme,
    themes,
  };
};

export const loadSave = (): Save => {
  try {
    return parseSave(localStorage.getItem(STORAGE_KEY));
  } catch {
    return DEFAULT_SAVE;
  }
};

export const storeSave = (save: Save): void => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(save));
  } catch {
    // Private windows can refuse, the game goes on without
  }
};

export const addRun = (save: Save, score: number): Save => ({
  ...save,
  best: Math.max(save.best, score),
  points: save.points + score,
});

// Buys the skin or puts it on, whichever is possible
export const chooseSkin = (save: Save, skin: SkinId): Save => {
  if (save.skins.includes(skin)) return { ...save, skin };

  const { price } = SKINS[skin];

  return save.points < price
    ? save
    : {
        ...save,
        points: save.points - price,
        skin,
        skins: [...save.skins, skin],
      };
};

export const chooseTheme = (save: Save, theme: ThemeId): Save => {
  if (save.themes.includes(theme)) return { ...save, theme };

  const { price } = THEMES[theme];

  return save.points < price
    ? save
    : {
        ...save,
        points: save.points - price,
        theme,
        themes: [...save.themes, theme],
      };
};
