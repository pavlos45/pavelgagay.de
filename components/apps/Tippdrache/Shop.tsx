import { useEffect, useRef } from "react";
import {
  type Skin,
  type SkinId,
  SKINS,
  type Theme,
  type ThemeId,
  THEMES,
} from "components/apps/Tippdrache/catalog";
import PixelText from "components/apps/Tippdrache/PixelText";
import {
  chooseSkin,
  chooseTheme,
  type Save,
} from "components/apps/Tippdrache/save";
import {
  createView,
  drawObstacle,
  drawRunner,
  drawScanlines,
  drawWorld,
  type Look,
} from "components/apps/Tippdrache/scene";
import { RUNNER_WIDTH } from "components/apps/Tippdrache/sprites";
import TEXTS from "components/apps/Tippdrache/texts";
import { PREVENT_SCROLL } from "utils/constants";
import { toSorted } from "utils/functions";

type PreviewProps = {
  look: Look;
};

const PREVIEW_HEIGHT = 50;
const PREVIEW_WIDTH = 88;
const PREVIEW_SCALE = 3;
const PREVIEW_SPEED = 60;

const byPrice = <T extends { price: number }>(
  items: Record<string, T>
): [string, T][] =>
  toSorted(Object.entries(items), ([, a], [, b]) => a.price - b.price);

const Preview: FC<PreviewProps> = ({ look }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const view = createView(canvasRef.current as HTMLCanvasElement);
    const canMove = !window.matchMedia("(prefers-reduced-motion: reduce)")
      .matches;
    const preview = view && {
      ...view,
      ground: PREVIEW_HEIGHT - 5,
      height: PREVIEW_HEIGHT,
      scale: PREVIEW_SCALE,
      width: PREVIEW_WIDTH,
    };
    let frame = 0;
    const draw = (now: number): void => {
      if (!preview) return;

      const seconds = now / 1000;
      const scroll = canMove ? seconds * PREVIEW_SPEED : 0;

      // From the middle to the cactus, which keeps coming back
      const cactus = PREVIEW_WIDTH / 2 + 10 - (scroll % (PREVIEW_WIDTH + 20));

      preview.context.setTransform(PREVIEW_SCALE, 0, 0, PREVIEW_SCALE, 0, 0);
      drawWorld(preview, look.theme, scroll, seconds);
      drawObstacle(preview, look.theme, 0, PREVIEW_WIDTH / 2 + cactus);
      drawRunner(
        preview,
        look,
        {
          height: Math.max(0, 18 - cactus ** 2 / 45),
          scroll,
          seconds,
        },
        (PREVIEW_WIDTH - RUNNER_WIDTH) / 2
      );
      if (look.theme.scanlines) drawScanlines(preview);
      if (canMove) frame = window.requestAnimationFrame(draw);
    };

    frame = window.requestAnimationFrame(draw);

    return () => window.cancelAnimationFrame(frame);
  }, [look]);

  return (
    <canvas
      ref={canvasRef}
      height={PREVIEW_HEIGHT * PREVIEW_SCALE}
      width={PREVIEW_WIDTH * PREVIEW_SCALE}
    />
  );
};

type CardProps = {
  isOwned: boolean;
  isUsed: boolean;
  item: Skin | Theme;
  look: Look;
  onChoose: () => void;
  save: Save;
};

const Card: FC<CardProps> = ({
  isOwned,
  isUsed,
  item: { name, price },
  look,
  onChoose,
  save: { language, points },
}) => {
  const texts = TEXTS[language];
  const missing = isOwned ? 0 : Math.max(price - points, 0);
  let status = `${price}`;

  if (isUsed) status = texts.inUse;
  else if (isOwned) status = texts.use;

  return (
    <li>
      <button
        aria-disabled={missing > 0}
        aria-label={[
          name[language],
          isOwned ? status : `${texts.buy}: ${price} ${texts.points}`,
          missing > 0 && `${missing} ${texts.missing}`,
        ]
          .filter(Boolean)
          .join(", ")}
        aria-pressed={isUsed}
        onClick={onChoose}
        type="button"
      >
        <Preview look={look} />
        <PixelText>{name[language].toUpperCase()}</PixelText>
        <span className="status">
          <PixelText>{status}</PixelText>
        </span>
        {missing > 0 && (
          <span
            className="saved"
            style={{ width: `${(points / price) * 100}%` }}
          />
        )}
      </button>
    </li>
  );
};

type ShopProps = {
  onClose: () => void;
  onSave: (save: Save) => void;
  save: Save;
};

const Shop: FC<ShopProps> = ({ onClose, onSave, save }) => {
  const closeRef = useRef<HTMLButtonElement>(null);
  const shopRef = useRef<HTMLElement>(null);
  const { language, points, skin, skins, theme, themes } = save;
  const texts = TEXTS[language];

  useEffect(() => closeRef.current?.focus(PREVENT_SCROLL), []);

  useEffect(() => {
    const shop = shopRef.current;
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== "Escape") return;

      event.preventDefault();
      onClose();
    };

    shop?.addEventListener("keydown", onKeyDown);

    return () => shop?.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  return (
    <section ref={shopRef} aria-label={texts.shop} className="shop">
      {/* Not a <header>, windows stretch what comes after one */}
      <div className="bar">
        <PixelText>{texts.shop}</PixelText>
        <span className="points">
          <PixelText>{`${points} ${texts.points}`}</PixelText>
        </span>
        <button ref={closeRef} aria-label="OK" onClick={onClose} type="button">
          <PixelText>OK</PixelText>
        </button>
      </div>
      <h2>
        <PixelText>{texts.skins}</PixelText>
      </h2>
      <ol>
        {byPrice<Skin>(SKINS).map(([id, item]) => (
          <Card
            key={id}
            isOwned={skins.includes(id as SkinId)}
            isUsed={id === skin}
            item={item}
            look={{ skin: item, theme: THEMES[theme] }}
            onChoose={() => onSave(chooseSkin(save, id as SkinId))}
            save={save}
          />
        ))}
      </ol>
      <h2>
        <PixelText>{texts.themes}</PixelText>
      </h2>
      <ol>
        {byPrice<Theme>(THEMES).map(([id, item]) => (
          <Card
            key={id}
            isOwned={themes.includes(id as ThemeId)}
            isUsed={id === theme}
            item={item}
            look={{ skin: SKINS[skin], theme: item }}
            onChoose={() => onSave(chooseTheme(save, id as ThemeId))}
            save={save}
          />
        ))}
      </ol>
    </section>
  );
};

export default Shop;
