export default `
/* A phone's edges, beside the game, take this color */
@media (pointer: coarse) { :host { --fg: #f1efe9; --bg: #0d1020; } }
/* As wide as its height leaves room for */
.page { width: min(100%, max(calc(200 * var(--px)), (100cqh - calc(72 * var(--px))) * 4 / 3)); margin: 0 auto; padding: calc(10 * var(--px)); }
.start {
  --fg: #f1efe9;
  --bg: #0a0d1e;
  --key: rgb(70 82 120 / .75);
  --go: #f08a24;
  --on-go: #1a1005;
  --veil: rgb(10 13 30 / .7);
}
.start h1 { color: #f3c27a; }
.start h1 svg { width: min(74cqw, 72cqh); filter: drop-shadow(0 .9cqh 0 #8a4f1d) drop-shadow(0 .9cqh 0 #4b2a10); }
.page canvas {
  display: block;
  width: 100%;
  margin-top: calc(10 * var(--px));
  border-radius: calc(6 * var(--px));
  user-select: none;
  -webkit-user-select: none;
}
.playing canvas { cursor: none; }

/* On a touchscreen or in fullscreen the game fills the box, under the header and any buttons for the thumbs */
.pad { display: none; }
.fill { position: absolute; inset: 0; width: auto; padding: 0; background: #0d1020; color: #f1efe9; }
.fill canvas { position: absolute; inset: 0; height: 100%; margin: 0; border-radius: 0; object-fit: contain; touch-action: none; }
.fill header { padding: calc(8 * var(--px)) calc(12 * var(--px)) 0; }
.fill header > * { position: relative; z-index: 1; }
.fill button { background: rgb(120 135 175 / .35); color: #f1efe9; }
.touch .pad {
  position: absolute;
  bottom: calc(12 * var(--px));
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: calc(8 * var(--px));
  width: min(calc(200 * var(--px)), 50% - calc(16 * var(--px)));
  touch-action: none;
}
.touch .turn { left: calc(12 * var(--px)); }
.touch .act { right: calc(12 * var(--px)); }
.pad button { height: calc(78 * var(--px)); padding: 0; touch-action: none; -webkit-touch-callout: none; }
.pad .arrowdown { grid-column: 1 / -1; height: calc(44 * var(--px)); }
.touch .space { background: rgb(47 111 189 / .6); }
.pad button:active { filter: brightness(1.4); }
.turn button { font-size: calc(26 * var(--px)); }
@container (max-width: 500px) or (max-height: 500px) {
  .pad button { height: 60px; opacity: .8; }
  .pad .arrowdown { height: 34px; }
}
`;
