import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import DragonMenu from "components/system/Desktop/DragonMenu";

const mockOpen = jest.fn();
let mockProcesses: Record<string, unknown>;
let mockWallpaper: string;

jest.mock<object>("contexts/process", () => ({
  useProcesses: () => mockProcesses,
  useProcessesActions: () => ({ open: mockOpen }),
}));
jest.mock<object>("contexts/session", () => ({
  useSessionLoaded: () => true,
  useWallpaperImage: () => mockWallpaper,
}));

const clickDesktop = (clientX: number): void =>
  act(() => {
    document
      .querySelector("main > ol")
      ?.dispatchEvent(
        new MouseEvent("click", { bubbles: true, clientX, clientY: 150 })
      );
  });

describe("dragon menu", () => {
  let root: Root;
  let desktop: HTMLElement;

  const render = (): void => act(() => root.render(<DragonMenu />));
  const menuVisibility = (): string =>
    getComputedStyle(desktop.querySelector("section") as HTMLElement)
      .visibility;

  beforeEach(() => {
    (
      globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
    ).IS_REACT_ACT_ENVIRONMENT = true;
    mockProcesses = {};
    mockWallpaper = "DRAGON";
    document.body.innerHTML = `<main><ol></ol><div class="dragon"></div><div id="root"></div></main>`;
    desktop = document.querySelector("#root") as HTMLElement;
    root = createRoot(desktop);
    render();
  });

  afterEach(() => act(() => root.unmount()));

  it("opens what was picked", () => {
    const [projects, about] = desktop.querySelectorAll("button");

    projects.click();
    expect(mockOpen).toHaveBeenLastCalledWith(
      "Projects",
      { url: undefined },
      undefined
    );
    about.click();
    expect(mockOpen).toHaveBeenLastCalledWith(
      "Marked",
      { url: "/Users/Public/Documents/Über mich.md" },
      "/System/Icons/profile.webp"
    );
  });

  it("hides for a window and comes back when the dragon is clicked", () => {
    expect(menuVisibility()).toBe("visible");

    mockProcesses = { Marked: {} };
    render();
    expect(menuVisibility()).toBe("hidden");

    const dragon = document.querySelector(".dragon") as HTMLElement;
    dragon.getBoundingClientRect = () =>
      ({ bottom: 200, left: 100, right: 200, top: 100 }) as DOMRect;

    clickDesktop(50);
    expect(menuVisibility()).toBe("hidden");
    clickDesktop(150);
    expect(menuVisibility()).toBe("visible");
  });

  it("stays away from other wallpapers", () => {
    mockWallpaper = "SPACE";
    render();
    expect(desktop.querySelector("section")).toBeNull();
  });
});
