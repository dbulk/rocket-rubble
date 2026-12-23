import { reducedMotion } from './dom.ts';
import { seeded } from './random.ts';
import { SPRITE_SIZE, type Sprites } from './sprites.ts';
import type { Backdrop } from './start.ts';

const STILL = 4; // seconds in, a moment with the rocket in view
const STARS = 110;
const ROCKS = 9;
const CROSSING = 0.06; // of the way across that the rocket flies each second
const FLICKER = 30; // radians a second, of the flame's length

const wrap = (value: number, size: number): number => ((value % size) + size) % size;

/** Rocks drifting by behind the start screen, and the rocket flying past them. It holds still for reduced motion. */
export class Drift implements Backdrop {
  readonly element = document.createElement('canvas');
  private readonly sprites: Sprites;
  private readonly stillness = matchMedia('(prefers-reduced-motion: reduce)');
  private readonly resizing = new ResizeObserver(() => { this.draw(); });
  private request: number | undefined;
  private time = STILL;
  // All from 0 to 1, for a box of any size
  private readonly stars: number[][];
  private readonly rocks: number[][];

  constructor (sprites: Sprites) {
    this.sprites = sprites;
    const random = seeded(3);
    const several = (count: number, numbers: number): number[][] =>
      Array.from({ length: count }, () => Array.from({ length: numbers }, random));
    this.stars = several(STARS, 4);
    this.rocks = several(ROCKS, 7);
  }

  start (): void {
    this.stop();
    this.resizing.observe(this.element);
    this.stillness.addEventListener('change', this.run);
    this.run();
  }

  stop (): void {
    this.cancel();
    this.resizing.disconnect();
    this.stillness.removeEventListener('change', this.run);
  }

  /** Draws the moment it's at. Call it when the pictures have loaded, as nothing else would while it's still. */
  draw (): void {
    const { clientWidth: width, clientHeight: height } = this.element;
    const context = this.element.getContext('2d');
    if (context === null || width === 0 || height === 0) {
      return;
    }
    const scale = window.devicePixelRatio;
    const [across, down] = [Math.round(width * scale), Math.round(height * scale)];
    if (this.element.width !== across || this.element.height !== down) {
      this.element.width = across;
      this.element.height = down;
    }
    context.setTransform(scale, 0, 0, scale, 0, 0);
    context.imageSmoothingQuality = 'high';
    this.drawSky(context, width, height);
    this.drawRocks(context, width, height);
    context.fillStyle = 'rgb(10 13 30 / .55)'; // so the text stands out
    context.fillRect(0, 0, width, height);
    this.drawRocket(context, width, height);
  }

  private readonly run = (): void => {
    this.cancel();
    if (reducedMotion()) {
      this.time = STILL;
      this.draw();
    } else {
      this.request = requestAnimationFrame(this.frame);
    }
  };

  private readonly frame = (now: number): void => {
    this.time = now / 1000;
    this.draw();
    this.request = requestAnimationFrame(this.frame);
  };

  private cancel (): void {
    if (this.request !== undefined) {
      cancelAnimationFrame(this.request);
      this.request = undefined;
    }
  }

  private drawSky (context: CanvasRenderingContext2D, width: number, height: number): void {
    context.fillStyle = '#0a0d1e';
    context.fillRect(0, 0, width, height);
    context.fillStyle = '#cdd6f5';
    for (const [x, y, size, light] of this.stars) {
      context.globalAlpha = 0.2 + light * 0.6;
      context.fillRect(x * width, y * height, 1 + size * 1.4, 1 + size * 1.4);
    }
    context.globalAlpha = 1;
  }

  private drawRocks (context: CanvasRenderingContext2D, width: number, height: number): void {
    const { rocks } = this.sprites;
    this.rocks.forEach(([x, y, size, vx, vy, spin, angle], i) => {
      const reach = Math.min(width, height) * (0.06 + size * 0.125);
      const { image, radius } = rocks[i % rocks.length];
      const picture = reach * SPRITE_SIZE / radius;
      // Out of sight past one edge before it comes in at the other
      const [spanX, spanY] = [width + picture * 2, height + picture * 2];
      context.save();
      context.translate(
        wrap(x * spanX + this.time * (vx - 0.5) * 50, spanX) - picture,
        wrap(y * spanY + this.time * (vy - 0.5) * 36, spanY) - picture
      );
      context.rotate(angle * Math.PI * 2 + this.time * (spin - 0.5) * 0.5);
      drawImage(context, image, -picture / 2, -picture / 2, picture, picture);
      context.restore();
    });
  }

  /** From the bottom left to the top right, over and over */
  private drawRocket (context: CanvasRenderingContext2D, width: number, height: number): void {
    const { rocket, flame } = this.sprites;
    const size = Math.min(width, height) * 0.17;
    const way = wrap(this.time * CROSSING + 0.1, 1.3) - 0.15;
    context.save();
    context.translate(way * width, height * (0.9 - way * 0.75));
    context.rotate(Math.atan2(width, height * 0.75));
    drawImage(context, flame, -size * 0.13, size * 0.3, size * 0.26, size * (0.4 + 0.05 * Math.sin(this.time * FLICKER)));
    drawImage(context, rocket, -size / 2, -size / 2, size, size);
    context.restore();
  }
}

/** A picture that never loaded would throw */
function drawImage (context: CanvasRenderingContext2D, image: HTMLImageElement, x: number, y: number, width: number, height: number): void {
  if (image.complete && image.naturalWidth > 0) {
    context.drawImage(image, x, y, width, height);
  }
}
