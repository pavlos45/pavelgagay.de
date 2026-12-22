import { useEffect, useRef, useState } from "react";
import { THEMES } from "components/apps/Tippdrache/catalog";
import { type Result } from "components/apps/Tippdrache/game";
import PixelText from "components/apps/Tippdrache/PixelText";
import {
  createRunner,
  type Phase,
  type Runner,
} from "components/apps/Tippdrache/runner";
import {
  addRun,
  loadSave,
  type Save,
  storeSave,
} from "components/apps/Tippdrache/save";
import Shop from "components/apps/Tippdrache/Shop";
import StyledTippdrache from "components/apps/Tippdrache/StyledTippdrache";
import TEXTS from "components/apps/Tippdrache/texts";
import AppContainer, {
  useAppContainer,
} from "components/system/Apps/AppContainer";
import { type ComponentProcessProps } from "components/system/Apps/RenderComponent";
import { useProcess } from "contexts/process";
import { PREVENT_SCROLL } from "utils/constants";
import { haltEvent } from "utils/functions";

// Phones only report what changed in the text field, not which key it was
const LONGEST_INPUT = 40;

const Tippdrache: FC<ComponentProcessProps> = ({ id }) => {
  const containerProps = useAppContainer(id);
  const { setLoading } = containerProps;
  const { minimized = false } = useProcess(id);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const lastValueRef = useRef("");
  const runnerRef = useRef<Runner>(undefined);
  const [isShopOpen, setIsShopOpen] = useState(false);
  const [phase, setPhase] = useState<Phase>("title");
  const [result, setResult] = useState<Result>();
  const [save, setSave] = useState<Save>(loadSave);
  const { accent, panel, text, textDim } = THEMES[save.theme].colors;
  const texts = TEXTS[save.language];
  const isMenu = phase === "title" || phase === "over";

  const focusInput = (): void => inputRef.current?.focus(PREVENT_SCROLL);
  const onInput = ({
    currentTarget,
  }: React.InputEvent<HTMLInputElement>): void => {
    const value = currentTarget.value.toLowerCase();
    const added = value.startsWith(lastValueRef.current)
      ? value.slice(lastValueRef.current.length)
      : "";

    lastValueRef.current = value;
    [...added.replaceAll(/\s/g, "")].forEach((letter) =>
      runnerRef.current?.type(letter)
    );

    if (value.length > LONGEST_INPUT && inputRef.current) {
      inputRef.current.value = "";
      lastValueRef.current = "";
    }
  };
  const onKeyDown = (event: React.KeyboardEvent<HTMLInputElement>): void => {
    if (event.key === "Enter") {
      runnerRef.current?.play();
    } else if (event.key === "Escape" && phase === "run") {
      event.preventDefault();
      runnerRef.current?.pause();
    } else if (event.repeat && event.key.length === 1) {
      event.preventDefault();
    }
  };

  useEffect(() => {
    const runner = createRunner(
      canvasRef.current as HTMLCanvasElement,
      {
        onGameOver: (newResult) => {
          setResult(newResult);
          setSave((currentSave) => addRun(currentSave, newResult.score));
        },
        onPhase: setPhase,
        onWord: (word) => inputRef.current?.setAttribute("aria-label", word),
      },
      loadSave()
    );

    runnerRef.current = runner;
    setLoading(false);

    return runner.destroy;
  }, [setLoading]);

  useEffect(() => {
    runnerRef.current?.setSave(save);
    storeSave(save);
  }, [save]);

  useEffect(
    () => runnerRef.current?.setActive(!isShopOpen && !minimized),
    [isShopOpen, minimized]
  );

  useEffect(() => {
    if (!isShopOpen && !containerProps.loading) {
      inputRef.current?.focus(PREVENT_SCROLL);
    }
  }, [containerProps.loading, isShopOpen]);

  return (
    <AppContainer {...containerProps} StyledComponent={StyledTippdrache}>
      <div
        style={
          {
            "--accent": accent,
            "--panel": panel,
            "--text": text,
            "--text-dim": textDim,
          } as React.CSSProperties
        }
      >
        <canvas ref={canvasRef} className="stage" />
        <input
          ref={inputRef}
          autoCapitalize="none"
          autoComplete="off"
          autoCorrect="off"
          onBlur={() => runnerRef.current?.pause()}
          onClick={() => {
            if (phase === "paused") runnerRef.current?.play();
          }}
          onContextMenuCapture={haltEvent}
          onInput={onInput}
          onKeyDown={onKeyDown}
          spellCheck={false}
          tabIndex={isShopOpen ? -1 : undefined}
          type="text"
        />
        {isMenu && !isShopOpen && (
          <nav>
            <button onClick={() => setIsShopOpen(true)} type="button">
              <PixelText>{`${texts.shop} · ${save.points}`}</PixelText>
            </button>
            <button
              aria-label={texts.switchLanguage}
              onClick={() => {
                setSave({
                  ...save,
                  language: save.language === "de" ? "en" : "de",
                });
                focusInput();
              }}
              type="button"
            >
              <PixelText>{save.language.toUpperCase()}</PixelText>
            </button>
          </nav>
        )}
        {isShopOpen && (
          <Shop
            onClose={() => setIsShopOpen(false)}
            onSave={setSave}
            save={save}
          />
        )}
        <p className="status-text" role="status">
          {phase === "over" &&
            result &&
            `${texts.gameOver}, ${result.score} ${texts.points}, ${result.wpm} WPM`}
        </p>
      </div>
    </AppContainer>
  );
};

export default Tippdrache;
