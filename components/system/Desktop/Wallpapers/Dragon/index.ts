import { CSS, HTML } from "components/system/Desktop/Wallpapers/Dragon/art";

// Red ASCII dragon. Greets on load, breathes fire while the pointer is over it
const Dragon = (el: HTMLElement | null): void => {
  if (!el) return;

  // A second load can start before the first import resolves
  window.WallpaperDestroy?.();

  const stage = document.createElement("div");
  const style = document.createElement("style");
  const dragon = document.createElement("div");

  stage.className = "dragon-stage";
  style.textContent = CSS;
  dragon.className = "dragon";
  dragon.setAttribute("role", "img");
  dragon.setAttribute(
    "aria-label",
    "Roter ASCII-Drache. Er sagt: Hi, ich bin Pavels Drache. Womit fangen wir an?"
  );
  dragon.innerHTML = HTML;
  stage.append(style, dragon);
  el.append(stage);

  // Icons and windows cover the dragon, so :hover would never match
  const onMove = ({ clientX, clientY }: MouseEvent): void => {
    const { bottom, left, right, top } = dragon.getBoundingClientRect();

    dragon.classList.toggle(
      "awake",
      clientX >= left && clientX <= right && clientY >= top && clientY <= bottom
    );
  };
  const onOut = ({ relatedTarget }: MouseEvent): void => {
    if (!relatedTarget) dragon.classList.remove("awake");
  };

  window.addEventListener("pointermove", onMove, { passive: true });
  window.addEventListener("pointerdown", onMove, { passive: true });
  document.addEventListener("mouseout", onOut);

  window.WallpaperDestroy = () => {
    window.removeEventListener("pointermove", onMove);
    window.removeEventListener("pointerdown", onMove);
    document.removeEventListener("mouseout", onOut);
    stage.remove();
    window.WallpaperDestroy = undefined;
  };
};

export default Dragon;
