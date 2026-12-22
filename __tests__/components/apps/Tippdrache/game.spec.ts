import {
  createGame,
  currentObstacle,
  type Game,
  getResult,
  isJumping,
  jumpHeight,
  step,
  typeLetter,
} from "components/apps/Tippdrache/game";
import { OBSTACLES } from "components/apps/Tippdrache/sprites";
import { WORDS } from "components/apps/Tippdrache/words";

const FRAME = 1 / 60;

const seededRandom = (seed: number): (() => number) => {
  let state = seed;

  return () => {
    state = (state * 16_807) % 2_147_483_647;

    return state / 2_147_483_647;
  };
};

const typeWord = (game: Game): void =>
  [...currentObstacle(game).word].forEach((letter) => typeLetter(game, letter));

// Types at a steady pace until the game is over
const playAt = (wpm: number, seed: number, maxSeconds = 600): Game => {
  const game = createGame(WORDS.de, seededRandom(seed));
  let nextLetter = 0.5;

  while (!game.over && game.elapsed < maxSeconds) {
    if (game.elapsed >= nextLetter) {
      typeLetter(game, currentObstacle(game).word[game.typed]);
      nextLetter += 12 / wpm;
    }

    step(game, FRAME);
  }

  return game;
};

const pointsAt = (level: number): number => {
  const game = createGame(WORDS.de, seededRandom(4));

  game.level = level;
  typeWord(game);

  return game.score;
};

describe("typing game", () => {
  it("ends at the first obstacle when nobody types", () => {
    const game = playAt(0.001, 1);

    expect(game.over).toBe(true);
    expect(game.wordCount).toBe(0);
  });

  it("jumps over an obstacle once its word is typed", () => {
    const game = createGame(WORDS.de, seededRandom(2));
    const [{ position }] = game.obstacles;
    let highest = 0;

    typeWord(game);
    while (game.distance < position) {
      step(game, FRAME);
      highest = Math.max(highest, jumpHeight(game));
    }

    const tallest = Math.max(...OBSTACLES.map(({ length }) => length));

    expect(game.over).toBe(false);
    expect(isJumping(game)).toBe(true);
    expect(highest).toBeGreaterThan(tallest);
  });

  it("keeps the typed letters after a typo but ends the streak", () => {
    const game = createGame(WORDS.de, seededRandom(3));

    typeWord(game);
    expect(game.combo).toBe(1);

    const [first] = currentObstacle(game).word;

    typeLetter(game, first);

    expect(typeLetter(game, "?")).toBe("miss");
    expect(game.typed).toBe(1);
    expect(game.combo).toBe(0);
    expect(getResult(game).accuracy).toBeLessThan(100);
  });

  it("gives more points for the same word on a higher level", () => {
    expect(pointsAt(5)).toBeGreaterThan(pointsAt(1));
  });

  it("gets harder, so faster typing gets further", () => {
    const [slow, medium, fast] = [20, 45, 80].map((wpm) => {
      const games = Array.from({ length: 20 }, (_, seed) =>
        playAt(wpm, seed + 1)
      );

      expect(games.every(({ over }) => over)).toBe(true);

      return games.reduce((sum, { score }) => sum + score, 0) / games.length;
    });

    expect(medium).toBeGreaterThan(slow);
    expect(fast).toBeGreaterThan(medium);
  });

  it("keeps up with someone who types far ahead", () => {
    const game = playAt(140, 6, 20);

    expect(game.over).toBe(false);
    expect(
      game.obstacles.filter(
        ({ position, ready }) => ready && position > game.distance
      ).length
    ).toBeLessThan(8);
  });

  it("measures the typing speed", () => {
    const { wpm } = getResult(playAt(40, 5));

    expect(wpm).toBeGreaterThanOrEqual(38);
    expect(wpm).toBeLessThanOrEqual(42);
  });
});

describe("words", () => {
  it.each(Object.entries(WORDS))("%s can be typed everywhere", (_, words) => {
    expect(words.filter((word) => !/^[a-z]{3,14}$/.test(word))).toStrictEqual(
      []
    );
    expect(new Set(words).size).toBe(words.length);
  });

  it.each(Object.entries(WORDS))("%s has enough of any length", (_, words) => {
    [3, 4, 5, 6, 7, 8, 9, 10].forEach((length) =>
      expect(
        words.filter((word) => word.length === length).length
      ).toBeGreaterThan(3)
    );
  });
});
