import Dragon from "components/system/Desktop/Wallpapers/Dragon";

const move = (clientX: number, clientY: number): boolean =>
  window.dispatchEvent(new MouseEvent("pointermove", { clientX, clientY }));

describe("dragon wallpaper", () => {
  it("greets, wakes under the pointer and cleans up", () => {
    const desktop = document.createElement("main");

    Dragon(desktop);
    Dragon(desktop);

    expect(desktop.children).toHaveLength(1);
    expect(desktop.querySelector(".bubble")?.textContent).toContain(
      "Hi, ich bin Pavels Drache."
    );

    const dragon = desktop.querySelector(".dragon") as HTMLElement;

    dragon.getBoundingClientRect = () =>
      ({ bottom: 200, left: 100, right: 200, top: 100 }) as DOMRect;

    move(150, 150);
    expect(dragon.classList.contains("awake")).toBe(true);
    move(50, 150);
    expect(dragon.classList.contains("awake")).toBe(false);

    window.WallpaperDestroy?.();
    expect(desktop.children).toHaveLength(0);
  });
});
