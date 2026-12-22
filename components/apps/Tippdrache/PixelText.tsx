import {
  GLYPH_ADVANCE,
  GLYPH_HEIGHT,
  glyphPixels,
  textWidth,
} from "components/apps/Tippdrache/glyphs";

type PixelTextProps = {
  children: string;
};

const PixelText: FC<PixelTextProps> = ({ children }) => (
  <svg
    aria-label={children}
    className="pixel-text"
    role="img"
    shapeRendering="crispEdges"
    style={{
      height: `calc(${GLYPH_HEIGHT} * var(--text-pixel))`,
      width: `calc(${textWidth(children)} * var(--text-pixel))`,
    }}
    viewBox={`0 0 ${textWidth(children)} ${GLYPH_HEIGHT}`}
  >
    <path
      d={[...children]
        .flatMap((character, index) =>
          glyphPixels(character).map(
            ([x, y]) => `M${index * GLYPH_ADVANCE + x} ${y}h1v1h-1z`
          )
        )
        .join("")}
      fill="currentColor"
    />
  </svg>
);

export default PixelText;
