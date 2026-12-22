import { Fragment, useEffect, useRef, useState } from "react";
import StyledDragonMenu from "components/system/Desktop/DragonMenu/StyledDragonMenu";
import { useProcesses, useProcessesActions } from "contexts/process";
import { useSessionLoaded, useWallpaperImage } from "contexts/session";
import { DOCUMENTS_PATH, ICON_PATH } from "utils/constants";

const WIDTH = 28;

const GREETING = ["Hi, ich bin Pavels Drache.", "Womit fangen wir an?"];

const ANSWERS: { icon?: string; label: string; pid: string; url?: string }[] = [
  { label: "Projekte", pid: "Projects" },
  {
    icon: `${ICON_PATH}/profile.webp`,
    label: "Wer ist Pavel?",
    pid: "Marked",
    url: `${DOCUMENTS_PATH}/Über mich.md`,
  },
  {
    icon: `${ICON_PATH}/contact.webp`,
    label: "Kontakt",
    pid: "Marked",
    url: `${DOCUMENTS_PATH}/Kontakt.md`,
  },
];

const EMPTY_LINE = `|${" ".repeat(WIDTH)}|`;

const DragonMenu = (): React.ReactNode => {
  const { open } = useProcessesActions();
  const processCount = Object.keys(useProcesses()).length;
  const processCountRef = useRef(0);
  const sessionLoaded = useSessionLoaded();
  const hasDragon =
    useWallpaperImage() === "DRAGON" &&
    sessionLoaded &&
    !window.DEBUG_DISABLE_WALLPAPER;
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    if (processCount > processCountRef.current) setVisible(false);

    processCountRef.current = processCount;
  }, [processCount]);

  useEffect(() => {
    // The desktop's icon list covers the dragon, so it never gets the click
    const onClick = ({ clientX, clientY, target }: MouseEvent): void => {
      if (!(target instanceof Element) || !target.matches("main > ol")) return;

      const { bottom, left, right, top } =
        document.querySelector(".dragon")?.getBoundingClientRect() ??
        new DOMRect();

      if (
        clientX > left &&
        clientX < right &&
        clientY > top &&
        clientY < bottom
      ) {
        setVisible(true);
      }
    };

    if (hasDragon) window.addEventListener("click", onClick);

    return () => window.removeEventListener("click", onClick);
  }, [hasDragon]);

  return (
    hasDragon && (
      <StyledDragonMenu $visible={visible} aria-label="Pavels Drache">
        <div>
          <p aria-hidden>{`.${"-".repeat(WIDTH)}.`}</p>
          {GREETING.map((line) => (
            <p key={line}>
              <span aria-hidden>| </span>
              {line}
              <span
                aria-hidden
              >{`${" ".repeat(WIDTH - 1 - line.length)}|`}</span>
            </p>
          ))}
          <p aria-hidden>{EMPTY_LINE}</p>
          {ANSWERS.map(({ icon, label, pid, url }) => (
            <Fragment key={label}>
              <button onClick={() => open(pid, { url }, icon)} type="button">
                <span aria-hidden>{"| "}</span>
                <span className="label">
                  <span aria-hidden>{"> "}</span>
                  {label}
                </span>
                <span aria-hidden>
                  {`${" ".repeat(WIDTH - 3 - label.length)}|`}
                </span>
              </button>
              <p className="touch-gap" aria-hidden>
                {EMPTY_LINE}
              </p>
            </Fragment>
          ))}
          <p aria-hidden>{`'${"-".repeat(12)}. .${"-".repeat(WIDTH - 15)}'`}</p>
          <p aria-hidden>{`${" ".repeat(13)}|/`}</p>
        </div>
      </StyledDragonMenu>
    )
  );
};

export default DragonMenu;
