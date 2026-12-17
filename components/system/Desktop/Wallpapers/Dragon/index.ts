import { REDUCED_MOTION_PERCENT } from "components/system/Desktop/Wallpapers/constants";
import { type WallpaperConfig } from "components/system/Desktop/Wallpapers/types";

const RIV_URL = "/System/Dragon/dragon.riv";
// Self-hosted instead of unpkg; must match the installed @rive-app/canvas version
const WASM_URL = "/System/Dragon/rive.wasm";

// Red ASCII dragon (Rive). Its state machine wakes it while the pointer is over it
const Dragon = async (
  el: HTMLElement | null,
  _config?: WallpaperConfig,
  fallback?: () => void
): Promise<void> => {
  if (!el) return;

  const { matches: prefersReducedMotion } = window.matchMedia(
    "(prefers-reduced-motion: reduce)"
  );
  // Fall back to Space, not the generic fallback: as the default wallpaper that
  // would go to an empty slideshow, which loops straight back here
  const showSpace = (): void => {
    window.WallpaperDestroy?.();
    import("components/system/Desktop/Wallpapers/Space")
      .then(({ default: Space }) =>
        Space(
          el,
          { speed: prefersReducedMotion ? REDUCED_MOTION_PERCENT : 1 },
          fallback
        )
      )
      .catch(fallback);
  };

  try {
    const { Alignment, Fit, Layout, Rive, RuntimeLoader } =
      await import("@rive-app/canvas");
    const canvas = document.createElement("canvas");

    RuntimeLoader.setWasmUrl(WASM_URL);
    canvas.style.backgroundColor = "#fff";
    canvas.setAttribute("aria-hidden", "true");
    el.append(canvas);

    const rive = new Rive({
      artboard: "Dragon Wallpaper",
      autoBind: true,
      // Reduced motion: first frame only, the state machine never advances
      autoplay: !prefersReducedMotion,
      canvas,
      layout: new Layout({ alignment: Alignment.Center, fit: Fit.Contain }),
      onLoad: () => rive.resizeDrawingSurfaceToCanvas(),
      onLoadError: showSpace,
      src: RIV_URL,
      stateMachine: "Dragon Mood",
    });
    // Icons and windows cover the canvas, so hand the pointer to Rive's own canvas listeners
    const forward =
      (type: string) =>
      ({ clientX, clientY }: MouseEvent): void => {
        canvas.dispatchEvent(new MouseEvent(type, { clientX, clientY }));
      };
    const onMove = forward("mousemove");
    const onOut = (event: MouseEvent): void => {
      if (!event.relatedTarget) forward("mouseout")(event);
    };
    const resizeObserver = new ResizeObserver(() =>
      rive.resizeDrawingSurfaceToCanvas()
    );

    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerdown", onMove, { passive: true });
    document.addEventListener("mouseout", onOut);
    resizeObserver.observe(el);

    window.WallpaperDestroy = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerdown", onMove);
      document.removeEventListener("mouseout", onOut);
      resizeObserver.disconnect();
      rive.cleanup();
      canvas.remove();
      window.WallpaperDestroy = undefined;
    };
  } catch {
    showSpace();
  }
};

export default Dragon;
