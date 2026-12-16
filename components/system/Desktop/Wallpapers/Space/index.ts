import { listenGalaxyInput } from "components/system/Desktop/Wallpapers/Galaxy/input";
import { type SpaceConfig } from "components/system/Desktop/Wallpapers/Space/renderer";
import { type WallpaperConfig } from "components/system/Desktop/Wallpapers/types";

// Main-thread fallback when OffscreenCanvas is unavailable (same renderer)
const Space = async (
  el: HTMLElement | null,
  config?: WallpaperConfig,
  fallback?: () => void
): Promise<void> => {
  if (!el) return;

  try {
    const { createSpaceRenderer } =
      await import("components/system/Desktop/Wallpapers/Space/renderer");
    const canvas = document.createElement("canvas");
    const scale = Math.min(window.devicePixelRatio || 1, 1.5);

    canvas.width = Math.floor(el.offsetWidth * scale);
    canvas.height = Math.floor(el.offsetHeight * scale);
    canvas.style.width = "100%";
    canvas.style.height = "100%";
    canvas.setAttribute("aria-hidden", "true");
    el.append(canvas);

    const renderer = createSpaceRenderer(
      canvas,
      config as Partial<SpaceConfig>
    );
    const stopInput = listenGalaxyInput({
      onTilt: (x, y) => renderer.setTilt(x, y),
      onVisibility: (visible) => renderer.setVisible(visible),
    });
    const resizeObserver = new ResizeObserver(() =>
      renderer.resize(el.offsetWidth * scale, el.offsetHeight * scale)
    );

    resizeObserver.observe(el);

    window.WallpaperDestroy = () => {
      resizeObserver.disconnect();
      stopInput();
      renderer.destroy();
      window.WallpaperDestroy = undefined;
    };
  } catch {
    fallback?.();
  }
};

export default Space;
