import { el } from '@dbulk/game-shell';
import type { Touches } from './input.ts';

const BUTTONS = {
  turn: [['ArrowLeft', '◄', 'Turn left'], ['ArrowRight', '►', 'Turn right']],
  act: [['ArrowDown', 'Hyperspace', ''], ['ArrowUp', 'Thrust', ''], ['Space', 'Fire', '']]
} as const;

/** Buttons for each thumb, that work for as long as they're touched, several at a time. Styles decide whether they show. */
export function makePads (touches: Touches): HTMLElement[] {
  const codeAt = ({ clientX, clientY }: PointerEvent, pad: HTMLElement): string | undefined => {
    const target = (pad.getRootNode() as ShadowRoot).elementFromPoint(clientX, clientY);
    return target instanceof HTMLElement ? target.dataset.code : undefined;
  };
  return (['turn', 'act'] as const).map((name) => {
    const pad = el('div', { className: `pad ${name}` }, ...BUTTONS[name].map(([code, text, label]) => {
      // Out of the way of the Tab key, as a keyboard has its own keys for these
      const button = el('button', { type: 'button', tabIndex: -1, className: code.toLowerCase() }, text);
      button.dataset.code = code;
      if (label !== '') {
        button.ariaLabel = label;
      }
      return button;
    }));
    pad.addEventListener('pointerdown', (event) => {
      const code = codeAt(event, pad);
      if (code !== undefined) {
        pad.setPointerCapture(event.pointerId); // to hear of it wherever it's let go
        touches.down(event.pointerId, code);
      }
    });
    pad.addEventListener('pointermove', (event) => { touches.move(event.pointerId, codeAt(event, pad)); });
    pad.addEventListener('lostpointercapture', ({ pointerId }) => { touches.up(pointerId); });
    pad.addEventListener('mousedown', (event) => { event.preventDefault(); }); // no taking focus
    pad.addEventListener('contextmenu', (event) => { event.preventDefault(); }); // from a long press
    return pad;
  });
}
