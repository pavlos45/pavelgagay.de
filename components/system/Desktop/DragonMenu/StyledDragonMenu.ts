import styled, { keyframes } from "styled-components";
import {
  DRAGON_BOX,
  DRAGON_PORTRAIT,
} from "components/system/Desktop/Wallpapers/Dragon/art";

const appear = keyframes`
  from {
    opacity: 0;
  }
`;

type StyledDragonMenuProps = {
  $visible: boolean;
};

/* The tail sits 13 characters in and has to end above the head */
const StyledDragonMenu = styled.section<StyledDragonMenuProps>`
  ${DRAGON_BOX}
  opacity: ${({ $visible }) => ($visible ? "100%" : "0%")};
  pointer-events: none;
  transition:
    opacity 0.3s linear,
    visibility 0.3s;
  visibility: ${({ $visible }) => ($visible ? "visible" : "hidden")};

  /* Speaks once the dragon is drawn */
  > div {
    animation: ${appear} 0.3s linear 0.9s backwards;
    background-color: #fff;
    bottom: 100%;
    color: #d6111b;
    font:
      700 calc(34 * var(--u)) / 1.15 "Dragon Mono",
      monospace;
    font-variant-ligatures: none;
    left: calc(425 * var(--u));
    position: absolute;
    white-space: pre;
  }

  p,
  button {
    display: block;
    font: inherit;
  }

  button {
    background-color: transparent;
    color: inherit;
    cursor: pointer;
    pointer-events: ${({ $visible }) => ($visible ? "auto" : undefined)};
    position: relative;

    span {
      cursor: inherit;
    }

    &:hover .label,
    &:focus-visible .label {
      background-color: #d6111b;
      color: #fff;
    }
  }

  .touch-gap {
    display: none;
  }

  ${DRAGON_PORTRAIT} {
    > div {
      font-size: calc(41 * var(--u));
      left: calc(380 * var(--u));
    }

    .touch-gap {
      display: block;
    }

    /* Reaches half into the gaps, so fingers have a bigger target */
    button::after {
      content: "";
      inset: -0.55em 0;
      position: absolute;
    }
  }
`;

export default StyledDragonMenu;
