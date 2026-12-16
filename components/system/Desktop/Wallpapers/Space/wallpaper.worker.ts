import { type GalaxyInputMessage } from "components/system/Desktop/Wallpapers/Galaxy/input";
import {
  createSpaceRenderer,
  type SpaceConfig,
  type SpaceRenderer,
} from "components/system/Desktop/Wallpapers/Space/renderer";
import { type OffscreenRenderProps } from "components/system/Desktop/Wallpapers/types";

let renderer: SpaceRenderer | undefined;
let canvasScale = 1;

globalThis.addEventListener(
  "message",
  ({
    data,
  }: {
    data: DOMRect | GalaxyInputMessage | OffscreenRenderProps | string;
  }) => {
    if (typeof data === "string") return;

    if (data instanceof DOMRect) {
      renderer?.resize(data.width * canvasScale, data.height * canvasScale);
    } else if ("canvas" in data && data.canvas) {
      renderer?.destroy();
      canvasScale = data.devicePixelRatio || 1;

      try {
        renderer = createSpaceRenderer(
          data.canvas,
          data.config as Partial<SpaceConfig>
        );
      } catch (error) {
        globalThis.postMessage({
          message: (error as Error)?.message,
          type: "[error]",
        });
      }
    } else if ("type" in data) {
      if (data.type === "tilt") renderer?.setTilt(data.x, data.y);
      else if (data.type === "visibility") renderer?.setVisible(data.visible);
    }
  },
  { passive: true }
);
