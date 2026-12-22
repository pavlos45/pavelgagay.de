/* eslint-disable no-param-reassign -- Canvases and their contexts are set up by assignment */
import { SKINS, THEMES } from "components/apps/Tippdrache/catalog";
import {
  addCrash,
  addDust,
  addPopup,
  addWordBurst,
  createEffects,
  drawEffects,
  type Effects,
  stepEffects,
} from "components/apps/Tippdrache/effects";
import {
  createGame,
  currentObstacle,
  type Game,
  getResult,
  getWpm,
  isJumping,
  jumpHeight,
  nextWord,
  type Result,
  step,
  timeLeft,
  typeLetter,
  wordPoints,
} from "components/apps/Tippdrache/game";
import { GLYPH_ADVANCE, textWidth } from "components/apps/Tippdrache/glyphs";
import { type Save } from "components/apps/Tippdrache/save";
import {
  createView,
  drawCenteredText,
  drawObstacle,
  drawRunner,
  drawScanlines,
  drawSpeedLines,
  drawText,
  drawWorld,
  type Look,
  RUNNER_CENTER,
  runnerTop,
  type View,
} from "components/apps/Tippdrache/scene";
import TEXTS from "components/apps/Tippdrache/texts";
import { WORDS } from "components/apps/Tippdrache/words";

export type Phase = "over" | "paused" | "run" | "title";

type Callbacks = {
  onGameOver: (result: Result) => void;
  onPhase: (phase: Phase) => void;
  onWord: (word: string) => void;
};

export type Runner = {
  destroy: () => void;
  pause: () => void;
  // Starts, or goes on after a pause
  play: () => void;
  setActive: (active: boolean) => void;
  setSave: (save: Save) => void;
  type: (letter: string) => void;
};

const BLINK_SECONDS = 0.45;
const FLAME_SECONDS = 0.35;
const LONGEST_LAG = 0.5;
const LONGEST_STEP = 0.05;
const MISS_SECONDS = 0.25;
// Letters still on their way should not start the next run
const OVER_LOCK_SECONDS = 0.7;
const SHAKE_SECONDS = 0.35;
const START_WORD = "start";
const TITLE = "TIPPDRACHE";
const TITLE_SPEED = 60;
const WORD_SIZE = 2;
const WORD_TOP = 24;
const MENU_WORD_TOP = 60;

const pad = (value: number): string =>
  Math.floor(value).toString().padStart(5, "0");

export const createRunner = (
  canvas: HTMLCanvasElement,
  { onGameOver, onPhase, onWord }: Callbacks,
  initialSave: Save
): Runner => {
  const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
  let effects: Effects = createEffects();
  let frame = 0;
  let game: Game | undefined;
  let isActive = true;
  let isRecord = false;
  let lastFrame = 0;
  let letterTimes: number[] = [];
  let menuTyped = 0;
  let missTime = Number.NEGATIVE_INFINITY;
  let overTime = 0;
  let phase: Phase = "title";
  let result: Result | undefined;
  let save = initialSave;
  let seconds = 0;
  let titleScroll = 0;
  let view: undefined | View;
  let wordTime = Number.NEGATIVE_INFINITY;

  const texts = (): (typeof TEXTS)["de"] => TEXTS[save.language];
  const look = (): Look => ({
    skin: SKINS[save.skin],
    theme: THEMES[save.theme],
  });
  const menuWord = (): string =>
    phase === "over" ? texts().again : START_WORD;
  const announceWord = (): void =>
    onWord(phase === "run" && game ? currentObstacle(game).word : menuWord());
  const setPhase = (newPhase: Phase): void => {
    phase = newPhase;
    onPhase(phase);
    if (phase !== "paused") announceWord();
  };

  const start = (): void => {
    effects = createEffects();
    game = createGame(WORDS[save.language]);
    letterTimes = [];
    menuTyped = 0;
    setPhase("run");
  };

  const finish = (finished: Game): void => {
    result = getResult(finished);
    isRecord = result.score > save.best;
    letterTimes = [];
    menuTyped = 0;
    missTime = Number.NEGATIVE_INFINITY;
    overTime = seconds;
    if (view && !motionQuery.matches) addCrash(effects, view);
    setPhase("over");
    onGameOver(result);
  };

  const drawWord = (
    currentView: View,
    word: string,
    typed: number,
    top: number
  ): void => {
    const { accent, danger, text } = look().theme.colors;
    const missAge = seconds - missTime;
    const isMissed = missAge < MISS_SECONDS;
    const shake =
      isMissed && !motionQuery.matches
        ? Math.sin(missAge * 60) * 3 * (1 - missAge / MISS_SECONDS)
        : 0;
    const left =
      Math.round((currentView.width - textWidth(word, WORD_SIZE)) / 2) + shake;
    const advance = GLYPH_ADVANCE * WORD_SIZE;

    [...word].forEach((letter, index) => {
      const x = left + index * advance;
      const hopAge = seconds - (letterTimes[index] ?? Number.NEGATIVE_INFINITY);
      const hop = hopAge < 0.16 ? Math.sin((hopAge / 0.16) * Math.PI) * 3 : 0;
      const isCurrent = index === typed;
      const color = index < typed ? accent : text;

      drawText(
        currentView,
        letter,
        x,
        top - hop,
        isCurrent && isMissed ? danger : color,
        WORD_SIZE
      );

      if (isCurrent && (isMissed || seconds % (BLINK_SECONDS * 2) < 0.7)) {
        currentView.context.fillStyle = isMissed ? danger : accent;
        currentView.context.fillRect(
          x,
          top + 16,
          advance - WORD_SIZE,
          WORD_SIZE
        );
      }
    });
  };

  const drawHud = (currentView: View, currentGame: Game): void => {
    const { accent, text, textDim } = look().theme.colors;
    const score = pad(currentGame.score);
    const best = `HI ${pad(Math.max(save.best, currentGame.score))}`;
    const scoreX = currentView.width - textWidth(score) - 5;
    const level = `${texts().level} ${currentGame.level}`;
    const wpm = getWpm(currentGame);

    drawText(currentView, score, scoreX, 5, text);
    drawText(
      currentView,
      best,
      scoreX - textWidth(best) - GLYPH_ADVANCE * 1.5,
      5,
      textDim
    );
    drawText(currentView, level, 5, 5, text);
    if (wpm > 0) {
      drawText(
        currentView,
        `${wpm} WPM`,
        5 + textWidth(level) + GLYPH_ADVANCE * 1.5,
        5,
        textDim
      );
    }
    if (phase !== "over" && currentGame.combo > 1) {
      drawText(
        currentView,
        `${texts().combo} ×${currentGame.combo}`,
        5,
        15,
        accent
      );
    }
  };

  const drawRunText = (currentView: View, currentGame: Game): void => {
    const { danger, soft, textDim } = look().theme.colors;
    const { word } = currentObstacle(currentGame);
    const rest = timeLeft(currentGame);
    const barWidth = Math.max(textWidth(word, WORD_SIZE), 40);
    const barLeft = Math.round((currentView.width - barWidth) / 2);

    drawWord(currentView, word, currentGame.typed, WORD_TOP);
    currentView.context.fillStyle = soft;
    currentView.context.fillRect(barLeft, WORD_TOP + 21, barWidth, 1);
    currentView.context.fillStyle = rest < 0.3 ? danger : textDim;
    currentView.context.fillRect(barLeft, WORD_TOP + 21, barWidth * rest, 1);
    drawCenteredText(
      currentView,
      nextWord(currentGame),
      WORD_TOP + 26,
      textDim
    );
  };

  const drawMenuText = (currentView: View): void => {
    const { accent, text, textDim } = look().theme.colors;

    if (phase === "title") {
      drawCenteredText(currentView, TITLE, 20, accent, WORD_SIZE);
      drawCenteredText(currentView, texts().howTo, 42, textDim);
    } else if (result) {
      const { accuracy, score, wordCount, wpm } = result;
      const { accuracy: accurate, points, record, words } = texts();
      const showRecord = isRecord && seconds % (BLINK_SECONDS * 2) < 0.6;

      drawCenteredText(currentView, texts().gameOver, 18, text, WORD_SIZE);
      drawCenteredText(
        currentView,
        showRecord ? record : `+${score} ${points}`,
        38,
        accent
      );
      drawCenteredText(
        currentView,
        `${wpm} WPM · ${accuracy}% ${accurate} · ${wordCount} ${words}`,
        48,
        textDim
      );
    }

    drawWord(currentView, menuWord(), menuTyped, MENU_WORD_TOP);
  };

  const draw = (): void => {
    if (!view) return;

    const currentLook = look();
    const { theme } = currentLook;
    const { colors, scanlines } = theme;
    const { context } = view;
    const shakeAge = seconds - overTime;
    const isShaking =
      phase === "over" && shakeAge < SHAKE_SECONDS && !motionQuery.matches;
    const scroll = titleScroll + (game?.distance ?? 0);
    const height = game ? jumpHeight(game) : 0;

    context.save();
    if (isShaking) {
      const force = 3 * (1 - shakeAge / SHAKE_SECONDS);

      context.translate(
        Math.round(Math.sin(shakeAge * 90) * force),
        Math.round(Math.cos(shakeAge * 70) * force)
      );
    }

    drawWorld(view, theme, scroll, seconds);
    if (game && game.boost > 1.4 && !motionQuery.matches) {
      drawSpeedLines(view, colors, scroll);
    }
    game?.obstacles.forEach(({ kind, position }) => {
      const x = RUNNER_CENTER + position - (game?.distance ?? 0);

      if (view && x < view.width + 20) drawObstacle(view, theme, kind, x);
    });
    drawRunner(view, currentLook, {
      dead: phase === "over",
      flame: seconds - wordTime < FLAME_SECONDS && phase === "run",
      height,
      scroll,
      seconds,
    });
    drawEffects(effects, view, colors);
    context.restore();

    if (phase === "paused") {
      drawCenteredText(view, texts().paused, 24, colors.text, WORD_SIZE);
      drawCenteredText(view, texts().resume, 46, colors.textDim);
    } else if (phase === "run" && game) {
      drawRunText(view, game);
    } else {
      drawMenuText(view);
    }

    if (game) drawHud(view, game);
    if (scanlines) drawScanlines(view);
  };

  const advance = (passed: number): void => {
    seconds += passed;
    stepEffects(effects, passed);

    if (phase === "title") titleScroll += TITLE_SPEED * passed;
    if (phase !== "run" || !game) return;

    const wasJumping = isJumping(game);

    step(game, passed);

    const showDust = view && !motionQuery.matches;

    if (showDust && wasJumping !== isJumping(game)) {
      addDust(effects, view as View, 9);
    } else if (
      showDust &&
      !isJumping(game) &&
      Math.random() < passed * 7 * game.boost
    ) {
      addDust(effects, view as View, 1);
    }

    if (game.over) finish(game);
  };

  const loop = (now: number): void => {
    frame = window.requestAnimationFrame(loop);
    // Several small steps after a slow frame, so the clock stays right
    for (
      let rest = Math.min((now - lastFrame) / 1000, LONGEST_LAG);
      rest > 0;
      rest -= LONGEST_STEP
    ) {
      advance(Math.min(rest, LONGEST_STEP));
    }
    lastFrame = now;
    draw();
    // Nothing moves until the game goes on
    if (phase === "paused") {
      window.cancelAnimationFrame(frame);
      frame = 0;
    }
  };

  const wake = (): void => {
    if (frame || !isActive) return;

    lastFrame = performance.now();
    frame = window.requestAnimationFrame(loop);
  };

  const sleep = (): void => {
    window.cancelAnimationFrame(frame);
    frame = 0;
  };

  const resize = (): void => {
    const { clientHeight, clientWidth, parentElement } = canvas;

    if (clientHeight === 0 || clientWidth === 0) return;

    const ratio = window.devicePixelRatio || 1;

    canvas.height = Math.round(clientHeight * ratio);
    canvas.width = Math.round(clientWidth * ratio);
    view = createView(canvas);
    if (view) {
      parentElement?.style.setProperty("--pixel", `${view.scale / ratio}px`);
    }
    draw();
  };

  const typeInMenu = (letter: string): void => {
    if (phase === "over" && seconds - overTime < OVER_LOCK_SECONDS) return;

    if (letter === menuWord()[menuTyped]) {
      letterTimes[menuTyped] = seconds;
      menuTyped += 1;
      if (menuTyped === menuWord().length) start();
    } else {
      missTime = seconds;
    }
  };

  const typeInRun = (currentGame: Game, letter: string): void => {
    const { level, typed } = currentGame;
    const { word } = currentObstacle(currentGame);
    const typedLetter = typeLetter(currentGame, letter);

    if (typedLetter === "miss") {
      missTime = seconds;
    } else if (typedLetter === "hit") {
      letterTimes[typed] = seconds;
    } else {
      letterTimes = [];
      missTime = Number.NEGATIVE_INFINITY;
      wordTime = seconds;

      if (view) {
        effects.popups = [];

        const top = runnerTop(view, jumpHeight(currentGame)) - 6;

        addPopup(
          effects,
          `+${wordPoints(word, level, currentGame.combo)}`,
          top,
          "accent"
        );
        if (typedLetter === "close") {
          addPopup(effects, texts().close, top - 10, "danger");
        }
        if (!motionQuery.matches) {
          addWordBurst(effects, view, word, WORD_TOP, WORD_SIZE);
        }
      }

      announceWord();
    }
  };

  const play = (): void => {
    if (phase === "paused") {
      setPhase("run");
      wake();
    } else if (
      phase === "title" ||
      (phase === "over" && seconds - overTime > OVER_LOCK_SECONDS)
    ) {
      start();
    }
  };

  const observer = new ResizeObserver(resize);

  observer.observe(canvas);
  announceWord();
  wake();

  return {
    destroy: () => {
      observer.disconnect();
      sleep();
    },
    pause: () => {
      if (phase === "run") setPhase("paused");
    },
    play,
    setActive: (active) => {
      isActive = active;
      if (active) wake();
      else sleep();
    },
    setSave: (newSave) => {
      const isNewLanguage = newSave.language !== save.language;

      save = newSave;
      if (isNewLanguage && phase !== "run") {
        letterTimes = [];
        menuTyped = 0;
        announceWord();
      }
      draw();
    },
    type: (letter) => {
      if (phase === "paused") play();
      if (phase === "run" && game) typeInRun(game, letter);
      else typeInMenu(letter);
    },
  };
};
