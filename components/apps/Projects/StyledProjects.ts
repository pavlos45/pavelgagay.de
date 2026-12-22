import styled from "styled-components";
import ScrollBars from "styles/common/ScrollBars";
import { DEFAULT_SCROLLBAR_WIDTH } from "utils/constants";

const StyledProjects = styled.div`
  ${ScrollBars(DEFAULT_SCROLLBAR_WIDTH, 0, 0, "light")};
  background-color: #f9f9f9;
  container-type: inline-size;
  height: 100%;

  ol {
    display: grid;
    gap: 16px;
    grid-template-columns: 1fr 1fr;
    list-style: none;
    padding: 16px;

    @container (width < 420px) {
      grid-template-columns: 1fr;
    }
  }

  button {
    background-color: #fff;
    border: 1px solid #ccc;
    color: #000;
    cursor: pointer;
    display: block;
    font-family: inherit;
    text-align: left;
    width: 100%;

    * {
      cursor: inherit;
    }

    &:hover,
    &:focus-visible {
      border-color: ${({ theme }) => theme.colors.selectionHighlight};
      box-shadow: 0 0 0 1px ${({ theme }) => theme.colors.selectionHighlight};
    }
  }

  figure {
    aspect-ratio: 4 / 3;
    overflow: hidden;
    position: relative;
  }

  img,
  video {
    display: block;
    height: 100%;
    object-fit: cover;
    width: 100%;
  }

  video {
    inset: 0;
    position: absolute;
  }

  strong,
  small {
    display: block;
    padding: 0 12px;
  }

  strong {
    font-size: 16px;
    padding-top: 10px;
  }

  small {
    color: #595959;
    font-size: 13px;
    padding-bottom: 11px;
    padding-top: 2px;
  }
`;

export default StyledProjects;
