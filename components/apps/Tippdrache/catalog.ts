import {
  DINO_BODY,
  DRAGON_BODY,
  HEADBAND,
  ROBOT_BODY,
  type Sprite,
  type SpriteLayer,
  SUNGLASSES,
  TOP_HAT,
} from "components/apps/Tippdrache/sprites";
import { type Language } from "components/apps/Tippdrache/words";

export type Colors = {
  accent: string;
  danger: string;
  dim: string;
  glow: string;
  ground: string;
  hero: string;
  hill: string;
  ink: string;
  panel: string;
  shade: string;
  soft: string;
  text: string;
  textDim: string;
};

type Item = {
  name: Record<Language, string>;
  price: number;
};

export type Theme = Item & {
  backdrop?: "moon" | "sun";
  colors: Colors;
  scanlines?: boolean;
  // From the top to the horizon
  sky: readonly string[];
};

export type SpritePalette = Record<string, keyof Colors>;

export type Skin = Item & {
  body: Sprite;
  // Drawn over the body, played in turn
  extras?: readonly SpriteLayer[];
  eye?: readonly [x: number, y: number];
  hasWings: boolean;
  palette: SpritePalette;
};

const DRAGON_PALETTE: SpritePalette = {
  "*": "glow",
  "#": "hero",
  "+": "shade",
  x: "ink",
};

const DRAGON = {
  body: DRAGON_BODY,
  eye: [23, 4],
  hasWings: true,
  palette: DRAGON_PALETTE,
} as const;

export const SKINS = {
  dino: {
    body: DINO_BODY,
    eye: [23, 2],
    hasWings: false,
    name: { de: "Dino", en: "Dino" },
    palette: { "#": "text" },
    price: 12_000,
  },
  dragon: {
    ...DRAGON,
    name: { de: "Drache", en: "Dragon" },
    price: 0,
  },
  glasses: {
    ...DRAGON,
    extras: [SUNGLASSES],
    name: { de: "Brille", en: "Shades" },
    price: 1200,
  },
  hat: {
    ...DRAGON,
    extras: [TOP_HAT],
    name: { de: "Zylinder", en: "Top hat" },
    price: 500,
  },
  ninja: {
    ...DRAGON,
    extras: HEADBAND,
    name: { de: "Ninja", en: "Ninja" },
    price: 3000,
  },
  robot: {
    body: ROBOT_BODY,
    hasWings: true,
    name: { de: "Roboter", en: "Robot" },
    palette: { "*": "hero", "#": "textDim", "+": "soft", x: "ink" },
    price: 7000,
  },
} satisfies Record<string, Skin>;

export const THEMES = {
  amber: {
    colors: {
      accent: "#fff0b8",
      danger: "#ff7a3d",
      dim: "#a86f00",
      glow: "#fff0b8",
      ground: "#170d00",
      hero: "#ffcf5c",
      hill: "#231500",
      ink: "#e39a00",
      panel: "#170d00",
      shade: "#b87900",
      soft: "#5c3d00",
      text: "#ffb000",
      textDim: "#c78a08",
    },
    name: { de: "Bernstein", en: "Amber" },
    price: 4000,
    scanlines: true,
    sky: ["#170d00"],
  },
  day: {
    colors: {
      accent: "#d6111b",
      danger: "#d6111b",
      dim: "#7d7d7d",
      glow: "#ff7a1c",
      ground: "#f7f7f7",
      hero: "#d6111b",
      hill: "#ededed",
      ink: "#535353",
      panel: "#f7f7f7",
      shade: "#8f0b12",
      soft: "#cfcfcf",
      text: "#535353",
      textDim: "#6f6f6f",
    },
    name: { de: "Tag", en: "Day" },
    price: 0,
    sky: ["#f7f7f7"],
  },
  gameboy: {
    colors: {
      accent: "#3f6b12",
      danger: "#0f380f",
      dim: "#306230",
      glow: "#e0f08a",
      ground: "#9bbc0f",
      hero: "#306230",
      hill: "#92b30f",
      ink: "#0f380f",
      panel: "#9bbc0f",
      shade: "#0f380f",
      soft: "#7d9f0f",
      text: "#0f380f",
      textDim: "#28521f",
    },
    name: { de: "Game Boy", en: "Game Boy" },
    price: 2000,
    sky: ["#9bbc0f"],
  },
  night: {
    backdrop: "moon",
    colors: {
      accent: "#ff7b7f",
      danger: "#ff7b7f",
      dim: "#8b8ea3",
      glow: "#ffb13d",
      ground: "#17181f",
      hero: "#ff5a5f",
      hill: "#20222d",
      ink: "#c9cbd6",
      panel: "#17181f",
      shade: "#a8323a",
      soft: "#454959",
      text: "#e4e6ef",
      textDim: "#9a9db0",
    },
    name: { de: "Nacht", en: "Night" },
    price: 800,
    sky: ["#17181f"],
  },
  sunset: {
    backdrop: "sun",
    colors: {
      accent: "#ffc46b",
      danger: "#ff9d9d",
      dim: "#5a2a63",
      glow: "#ffe08a",
      ground: "#1f1238",
      hero: "#fff3dc",
      hill: "#5b2560",
      ink: "#1f1238",
      panel: "#2b1b4d",
      shade: "#ffb988",
      soft: "#a4406f",
      text: "#fff0d9",
      textDim: "#e2bfd2",
    },
    name: { de: "Abendrot", en: "Sunset" },
    price: 9000,
    sky: ["#2b1b4d", "#46205a", "#6b2a65", "#96386a", "#c44d62", "#ee7a59"],
  },
} satisfies Record<string, Theme>;

export type SkinId = keyof typeof SKINS;
export type ThemeId = keyof typeof THEMES;
