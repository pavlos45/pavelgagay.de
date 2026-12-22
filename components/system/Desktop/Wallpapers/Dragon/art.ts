// ASCII art, the eye stacks three frames: open, shut, startled
const DRAGON = String.raw`                \||/
                |  <span class="eye"><i>@</i><i>-</i><i>O</i></span>___oo
      /\  /\   / (__,,,,|
     ) /^\) ^\/ _)
     )   /^\/   _)
     )   _ /  / _)
 /\  )/\/ ||  | )_)
&lt;  &gt;      |(,,) )__)
 ||      /    \)___)\
 | \____(      )___) )___
  \______(_______;;; __;;;`;
const FIRE = [
  String.raw`                           ,  ( .  ) '
                          ~~=={{(( (  ))  )
                           ~=={{(((  ) )
                           '  ( . ) ,`,
  String.raw`                            ' .  ) ( , .
                          ~=={{(( ((  ) ) )
                           ~~={{(( ( ))  )
                            . ) ( '  .`,
  String.raw`                           .  ( ,  ) .  '
                          ~~=={{((( ( ))  ) )
                           ~=={{(( ( ) )  )
                             , ( )  . '`,
];

export const HTML = `
<div class="bob">
<div class="shake">
<div class="fire">${FIRE.map((frame) => `<pre>${frame}</pre>`).join("")}</div>
<pre>${DRAGON}</pre>
</div>
</div>`;

export const DRAGON_PORTRAIT = "@media (max-aspect-ratio: 3 / 4)";

// --u is one unit of the 1920x1080 stage the dragon was drawn on. On a phone
// it fills the width and sits below the desktop icons.
export const DRAGON_BOX = `
--u: min(100vw / 1920, 100vh / 1080); height: calc(520 * var(--u)); left: calc(50% - 540 * var(--u)); position: absolute; top: calc(50% - 160 * var(--u)); width: calc(1080 * var(--u));
${DRAGON_PORTRAIT} { --u: calc(100vw / 1000); bottom: 80px; left: calc(-138 * var(--u)); top: auto; }
`;

export const CSS = `
@font-face { font-family: "Dragon Mono"; font-weight: 700; src: url("/System/Dragon/dragon.ttf") format("truetype"); }
.dragon-stage { background: #fff; height: 100%; left: 0; pointer-events: none; position: absolute; top: 0; user-select: none; width: 100%; z-index: -1; }
.dragon { ${DRAGON_BOX} animation: dragon-build .9s steps(11) backwards; }
.dragon .bob, .dragon .shake { height: 100%; left: 0; position: absolute; top: 0; width: 100%; }
.dragon pre { color: #d6111b; font: 700 calc(40 * var(--u)) / 1.15 "Dragon Mono", monospace; font-variant-ligatures: none; left: calc(228 * var(--u)); margin: 0; position: absolute; top: 0; transition: color .3s linear; }
.dragon .fire { opacity: 0; transition: opacity .3s linear; }
.dragon .fire pre { color: #ff4a1c; opacity: 0; }
.dragon .eye { display: inline-grid; }
.dragon .eye i { font-style: normal; grid-area: 1 / 1; }
.dragon .eye i:nth-child(n+2) { opacity: 0; }

.dragon .bob { animation: dragon-bob 4s ease-in-out infinite; }
.dragon .eye i:nth-child(1) { animation: dragon-open 4s step-end infinite; }
.dragon .eye i:nth-child(2) { animation: dragon-shut 4s step-end infinite; }

.dragon.awake .bob { animation-play-state: paused; }
.dragon.awake .shake { animation: dragon-shake .3s step-end infinite; }
.dragon.awake pre { color: #ff1f1f; transition-duration: .15s; }
.dragon.awake .fire { opacity: 1; transition-duration: .15s; }
.dragon.awake .fire pre { animation: dragon-flame .3s step-end infinite; color: #ff4a1c; }
.dragon.awake .fire pre:nth-child(2) { animation-delay: -.2s; }
.dragon.awake .fire pre:nth-child(3) { animation-delay: -.1s; }
.dragon.awake .eye i { animation: none; opacity: 0; }
.dragon.awake .eye i:nth-child(3) { opacity: 1; }

/* Line by line, with room for the last line, which hangs out of the box */
@keyframes dragon-build { from { clip-path: inset(0 0 100%); } to { clip-path: inset(0 0 -10%); } }
@keyframes dragon-bob { 50% { transform: translateY(calc(-10 * var(--u))); } }
@keyframes dragon-open { 0%, 85%, 90.833% { opacity: 1; } 81.667%, 88.333% { opacity: 0; } }
@keyframes dragon-shut { 0%, 85%, 90.833% { opacity: 0; } 81.667%, 88.333% { opacity: 1; } }
@keyframes dragon-flame { 0% { opacity: 1; } 33.333%, 100% { opacity: 0; } }
@keyframes dragon-shake {
  0% { transform: none; }
  16.667% { transform: translateX(calc(3 * var(--u))); }
  33.333% { transform: translateX(calc(-2 * var(--u))); }
  50% { transform: translateX(calc(2 * var(--u))); }
  66.667% { transform: translateX(calc(-3 * var(--u))); }
  83.333% { transform: translateX(calc(1 * var(--u))); }
}

@media (prefers-reduced-motion: reduce) {
  .dragon, .dragon * { animation: none !important; }
  .dragon .fire pre:first-child { opacity: 1; }
}`;
