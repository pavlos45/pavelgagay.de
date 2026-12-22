import { DOCUMENTS_PATH, SYSTEM_PATH } from "utils/constants";

type Project = {
  cover: string;
  kind: string;
  preview?: string;
  title: string;
  url: string;
};

const MEDIA_PATH = `${SYSTEM_PATH}/Projects`;
const PAGES_PATH = `${DOCUMENTS_PATH}/Projekte`;

const projects: Project[] = [
  {
    cover: `${MEDIA_PATH}/fpv-drohnen.webp`,
    kind: "Eigenbau",
    preview: `${MEDIA_PATH}/fpv-drohnen.mp4`,
    title: "FPV-Drohnen",
    url: `${PAGES_PATH}/FPV-Drohnen.md`,
  },
  {
    cover: `${MEDIA_PATH}/platte-98.webp`,
    kind: "Mac-App",
    preview: `${MEDIA_PATH}/platte-98.mp4`,
    title: "PLATTE 98",
    url: `${PAGES_PATH}/PLATTE 98.md`,
  },
  {
    cover: `${MEDIA_PATH}/linux-kernel.svg`,
    kind: "Bachelorarbeit · TU Berlin",
    title: "Linux-Kernel im Vergleich",
    url: `${PAGES_PATH}/Linux-Kernel im Vergleich.md`,
  },
  {
    cover: `${MEDIA_PATH}/messgeraet.webp`,
    kind: "Eigenbau",
    title: "Luftqualitäts-Messgerät",
    url: `${PAGES_PATH}/Luftqualitäts-Messgerät.md`,
  },
  {
    cover: `${MEDIA_PATH}/yt-2-mp3.webp`,
    kind: "Mac-App",
    preview: `${MEDIA_PATH}/yt-2-mp3.mp4`,
    title: "YT 2 MP3",
    url: `${PAGES_PATH}/YT 2 MP3.md`,
  },
  {
    cover: `${MEDIA_PATH}/resell-ruler.webp`,
    kind: "iPhone-App",
    title: "Resell-Ruler",
    url: `${PAGES_PATH}/Resell-Ruler.md`,
  },
  {
    cover: `${MEDIA_PATH}/innovationswerkstatt.svg`,
    kind: "TU Berlin · 2026",
    title: "Innovationswerkstatt",
    url: `${PAGES_PATH}/Innovationswerkstatt.md`,
  },
];

export default projects;
