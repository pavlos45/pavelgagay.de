/* eslint-disable no-param-reassign -- The game changes 60 times a second, copies would only make garbage */
import { OBSTACLES } from "components/apps/Tippdrache/sprites";
import { LONGEST_WORD, SHORTEST_WORD } from "components/apps/Tippdrache/words";

export type Obstacle = {
  // Way to the obstacle from the one before
  gap: number;
  kind: number;
  position: number;
  // Its word is typed, so the runner will jump over it
  ready: boolean;
  word: string;
};

type Jump = {
  from: number;
  peak: number;
  to: number;
};

// Distances are in pixels of the pixel art, measured at the runner's middle
export type Game = {
  boost: number;
  combo: number;
  distance: number;
  elapsed: number;
  flawless: boolean;
  hits: number;
  jump?: Jump;
  level: number;
  misses: number;
  obstacles: Obstacle[];
  over: boolean;
  random: () => number;
  score: number;
  typed: number;
  typedLetters: number;
  typedSeconds: number;
  wordCount: number;
  words: readonly string[];
  wordStart: number;
};

export type Typed = "close" | "hit" | "miss" | "word";

const BOOST = 2.6;
const FIRST_GAP_SECONDS = 1.5;
const JUMP_HEIGHT = 34;
const LEVEL_DISTANCE = 1400;
const MAX_COMBO_BONUS = 10;
const MAX_SPEED = 185;
const MIN_GAP = 160;
const REACTION_SECONDS = 0.8;
const RUNNER_REACH = 9;
const SLOW_MOTION = 0.35;
const WAITING_OBSTACLES = 3;

const clamp = (value: number, min: number, max: number): number =>
  Math.min(Math.max(value, min), max);

const levelSpeed = (level: number): number =>
  Math.min(80 + (level - 1) * 7, MAX_SPEED);

// Words per minute that are just enough to survive, one word is 5 letters
const levelWpm = (level: number): number => 15 + (level - 1) * 6;

// Every level is worth a quarter more than the first
const levelBonus = (level: number): number => 1 + (level - 1) / 4;

const jumpReach = (level: number): number =>
  clamp(levelSpeed(level) * 0.42, 38, 75);

const hitDistance = ({ kind }: Obstacle): number =>
  OBSTACLES[kind][0].length / 2 + RUNNER_REACH;

const pickWord = ({ level, obstacles, random, words }: Game): string => {
  const longest = clamp(Math.floor(4 + level * 0.7), 4, LONGEST_WORD);
  const shortest = clamp(Math.floor(level / 3) + 2, SHORTEST_WORD, 7);
  const waiting = new Set(obstacles.map(({ word }) => word));
  const choices = words.filter(
    (word) =>
      word.length >= shortest && word.length <= longest && !waiting.has(word)
  );

  const pool = choices.length > 0 ? choices : words;

  return pool[Math.floor(random() * pool.length)];
};

const addObstacle = (game: Game, extraSeconds = 0): void => {
  const { distance, level, obstacles, random } = game;
  const word = pickWord(game);
  const seconds =
    REACTION_SECONDS + extraSeconds + (word.length * 12) / levelWpm(level);
  const gap = Math.max(levelSpeed(level) * seconds, MIN_GAP);

  obstacles.push({
    gap,
    kind: Math.floor(random() * Math.min(level + 1, OBSTACLES.length)),
    position: (obstacles[obstacles.length - 1]?.position ?? distance) + gap,
    ready: false,
    word,
  });
};

export const createGame = (
  words: readonly string[],
  random = Math.random
): Game => {
  const game: Game = {
    boost: 1,
    combo: 0,
    distance: 0,
    elapsed: 0,
    flawless: true,
    hits: 0,
    level: 1,
    misses: 0,
    obstacles: [],
    over: false,
    random,
    score: 0,
    typed: 0,
    typedLetters: 0,
    typedSeconds: 0,
    wordCount: 0,
    words,
    wordStart: 0,
  };

  addObstacle(game, FIRST_GAP_SECONDS);
  while (game.obstacles.length < WAITING_OBSTACLES) addObstacle(game);

  return game;
};

// One waits behind every word that gets typed, so there always is one
export const currentObstacle = ({ obstacles }: Game): Obstacle =>
  obstacles.find(({ ready }) => !ready) as Obstacle;

export const nextWord = ({ obstacles }: Game): string =>
  obstacles.filter(({ ready }) => !ready)[1]?.word ?? "";

// 1 when the word shows up, 0 when the runner hits the obstacle
export const timeLeft = (game: Game): number => {
  const obstacle = currentObstacle(game);
  const reach = hitDistance(obstacle);

  return clamp(
    (obstacle.position - game.distance - reach) / (obstacle.gap - reach),
    0,
    1
  );
};

export const wordPoints = (
  { length }: string,
  level: number,
  combo: number
): number =>
  Math.round(
    length * 2 * levelBonus(level) * (1 + Math.min(combo, MAX_COMBO_BONUS) / 10)
  );

export const typeLetter = (game: Game, letter: string): Typed => {
  const obstacle = currentObstacle(game);
  const { position, word } = obstacle;

  if (letter !== word[game.typed]) {
    game.combo = 0;
    game.flawless = false;
    game.misses += 1;

    return "miss";
  }

  if (game.typed === 0) game.wordStart = game.elapsed;

  game.hits += 1;
  game.typed += 1;

  if (game.typed < word.length) return "hit";

  if (game.flawless) game.combo += 1;

  game.flawless = true;
  game.score += wordPoints(word, game.level, game.combo);
  game.typed = 0;
  // The clock starts with the first letter, so that one is not counted
  game.typedLetters += word.length - 1;
  game.typedSeconds += game.elapsed - game.wordStart;
  game.wordCount += 1;
  obstacle.ready = true;
  addObstacle(game);

  const isClose =
    position - game.distance < hitDistance(obstacle) + RUNNER_REACH;

  if (isClose) game.boost = SLOW_MOTION;

  return isClose ? "close" : "word";
};

export const isJumping = ({ distance, jump }: Game): boolean =>
  jump !== undefined && distance < jump.to;

export const jumpHeight = (game: Game): number => {
  const { distance, jump } = game;

  if (!jump || !isJumping(game)) return 0;

  const { from, peak, to } = jump;
  const progress =
    distance < peak
      ? (peak - distance) / (peak - from)
      : (distance - peak) / (to - peak);

  // Flatter on top than a throw, the dragon glides
  return JUMP_HEIGHT * (1 - progress ** 2.6);
};

export const step = (game: Game, seconds: number): void => {
  if (game.over) return;

  game.elapsed += seconds;
  game.level = 1 + Math.floor(game.distance / LEVEL_DISTANCE);

  const ahead = game.obstacles.find(
    ({ position }) => position > game.distance
  ) as Obstacle;
  const wayToGo = ahead.position - game.distance;

  if (!ahead.ready && wayToGo <= hitDistance(ahead)) {
    game.over = true;

    return;
  }

  const reach = jumpReach(game.level);

  if (ahead.ready && !isJumping(game) && wayToGo <= reach) {
    game.jump = {
      from: game.distance,
      peak: ahead.position,
      to: ahead.position + reach,
    };
  }

  // Dashes to the obstacle once its word is typed, so nobody has to wait, and
  // faster with every word more. Only a single jump is worth slowing down for.
  const readyCount = game.obstacles.filter(
    ({ position, ready }) => ready && position > game.distance
  ).length;
  const isLastJump = readyCount < 2 && isJumping(game);
  const boost = isLastJump ? 1 : Math.max(readyCount * BOOST, 1);
  const easing = boost < game.boost ? 14 : 6;

  game.boost += (boost - game.boost) * Math.min(seconds * easing, 1);

  const way = levelSpeed(game.level) * game.boost * seconds;

  game.distance += way;
  game.score += (way / 30) * levelBonus(game.level);

  while (game.obstacles[0].position < game.distance - 120) {
    game.obstacles.shift();
  }
};

export type Result = {
  accuracy: number;
  score: number;
  wordCount: number;
  wpm: number;
};

export const getWpm = ({ typedLetters, typedSeconds }: Game): number =>
  typedSeconds > 0 ? Math.round((typedLetters * 12) / typedSeconds) : 0;

export const getResult = (game: Game): Result => {
  const { hits, misses, score, wordCount } = game;

  return {
    accuracy: Math.round((hits / Math.max(hits + misses, 1)) * 100),
    score: Math.floor(score),
    wordCount,
    wpm: getWpm(game),
  };
};
