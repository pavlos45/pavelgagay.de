import styled from "styled-components";

const StyledTippdrache = styled.div`
  --text-pixel: 2px;

  height: 100%;
  overflow: hidden;
  position: relative;
  user-select: none;

  > div {
    background-color: var(--panel);
    color: var(--text);
    height: 100%;
    position: relative;
  }

  .stage,
  .stage + input {
    height: 100%;
    inset: 0;
    position: absolute;
    width: 100%;
  }

  /* Catches the typing. 16px keeps iPhones from zooming in on it. */
  .stage + input {
    background: none;
    border: 0;
    caret-color: transparent;
    color: transparent;
    cursor: default;
    font-size: 16px;
    opacity: 0%;
    outline: 0;
    padding: 0;
  }

  .pixel-text {
    display: block;
    flex-shrink: 0;
  }

  nav {
    bottom: calc(3 * var(--pixel, 2px));
    display: flex;
    gap: 8px;
    justify-content: center;
    left: 0;
    pointer-events: none;
    position: absolute;
    right: 0;

    > * {
      padding: 8px 12px;
      pointer-events: auto;
    }
  }

  button {
    background-color: var(--panel);
    border: var(--text-pixel) solid var(--text-dim);
    color: var(--text);
    cursor: pointer;

    * {
      cursor: inherit;
      pointer-events: none;
    }

    &:hover,
    &:focus-visible {
      border-color: var(--accent);
      color: var(--accent);
      outline: 0;
    }

    &:active {
      translate: 0 var(--text-pixel);
    }
  }

  .status-text {
    clip-path: inset(50%);
    height: 1px;
    overflow: hidden;
    position: absolute;
    white-space: nowrap;
    width: 1px;
  }

  .shop {
    background-color: var(--panel);
    container-type: inline-size;
    inset: 0;
    overflow-y: auto;
    padding: 0 16px 16px;
    position: absolute;
    scrollbar-color: var(--text-dim) var(--panel);
    scrollbar-width: thin;

    .bar {
      align-items: center;
      background-color: var(--panel);
      display: flex;
      gap: 16px;
      padding: 12px 0;
      position: sticky;
      top: 0;
      z-index: 1;

      > :last-child {
        padding: 8px 12px;
      }
    }

    .points {
      color: var(--accent);
      margin-left: auto;
    }

    h2 {
      color: var(--text-dim);
      margin: 8px 0;
    }

    ol {
      display: grid;
      gap: 10px;
      grid-template-columns: repeat(3, 1fr);
      list-style: none;
      margin-bottom: 16px;

      @container (width < 420px) {
        grid-template-columns: 1fr 1fr;
      }
    }

    li button {
      align-items: center;
      display: flex;
      flex-direction: column;
      gap: 8px;
      height: 100%;
      overflow: hidden;
      padding: 0 0 12px;
      position: relative;
      width: 100%;

      &[aria-pressed="true"] {
        border-color: var(--accent);
      }

      &[aria-disabled="true"] {
        cursor: default;

        &:active {
          translate: none;
        }
      }
    }

    canvas {
      display: block;
      image-rendering: pixelated;
      width: 100%;
    }

    .status {
      color: var(--text-dim);
    }

    [aria-pressed="true"] .status {
      color: var(--accent);
    }

    /* How much of the price is there already */
    .saved {
      background-color: var(--accent);
      bottom: 0;
      height: 4px;
      left: 0;
      position: absolute;
    }
  }
`;

export default StyledTippdrache;
