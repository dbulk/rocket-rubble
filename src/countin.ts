import { el } from './dom.ts';

const COUNT = 3; // seconds

/** Counts 3, 2, 1 over the frozen game before play carries on, so the player can find their place. It always starts again from 3. */
export class CountIn {
  readonly element = el('div', { className: 'count', hidden: true });
  private request: number | undefined; // the next frame, while it's counting

  start (onDone: () => void): void {
    this.stop();
    const began = performance.now();
    const show = (left: number): void => {
      const label = String(left);
      if (this.element.textContent !== label) {
        this.element.textContent = label;
      }
    };
    const frame = (now: number): void => {
      const passed = Math.max(0, now - began) / 1000; // a frame can be timed from just before the start
      if (passed >= COUNT) {
        this.stop();
        onDone();
      } else {
        show(COUNT - Math.floor(passed));
        this.request = requestAnimationFrame(frame);
      }
    };
    show(COUNT);
    this.element.hidden = false;
    this.request = requestAnimationFrame(frame);
  }

  stop (): void {
    if (this.request !== undefined) {
      cancelAnimationFrame(this.request);
      this.request = undefined;
    }
    this.element.hidden = true;
  }
}
