import { makeCanvas } from './canvas.ts';
import type { Effects } from './effects.ts';
import { ROCKS, SAUCERS, type Game } from './game.ts';
import { seeded } from './random.ts';
import { HEIGHT, WIDTH, type Point } from './space.ts';
import { SPRITE_SIZE, loadSprites } from './sprites.ts';

const SHIP_SIZE = 47; // of the whole picture, which has some space around the rocket
const SAUCER_SCALE = 3.1; // the size of its picture for its radius
const FLAME_TOP = 15.5; // from the middle of the ship to the end of its engine
const FLAME_WIDTH = 10.5;
const FLAME_LENGTHS = [27, 20, 25, 17]; // in turn, to flicker
const SPARE_SIZE = 28;
const MARGIN = 14;
const STATUS_MIDDLE = 25;
const MAX_SPARES = 6; // drawn one by one, before it turns to a number
const FLICKER = 0.05; // seconds each flame shows
const STARS = 90;

export class Renderer {
  readonly canvas: HTMLCanvasElement;
  /** Once every picture has loaded, or failed to. Until then they're left out. */
  readonly loaded: Promise<unknown>;
  private readonly context: CanvasRenderingContext2D;
  private readonly sprites = loadSprites();
  private readonly sky = drawSky();

  constructor () {
    ({ canvas: this.canvas, context: this.context } = makeCanvas(WIDTH, HEIGHT));
    this.context.imageSmoothingQuality = 'high'; // the pictures are shrunk a lot
    const { rocket, flame, rocks, saucer } = this.sprites;
    this.loaded = Promise.allSettled([rocket, flame, saucer, ...rocks.map(({ image }) => image)].map((image) => image.decode()));
  }

  /** The time is in seconds, for anything that moves by itself */
  draw (game: Game, { sparks }: Effects, best: number, time: number): void {
    const { context, sprites } = this;
    context.drawImage(this.sky, 0, 0, WIDTH, HEIGHT);
    for (const { x, y, size, color, age } of sparks) {
      context.globalAlpha = 1 - age;
      context.fillStyle = color;
      context.fillRect(x - size / 2, y - size / 2, size, size);
    }
    context.globalAlpha = 1;
    context.fillStyle = '#fff';
    for (const { x, y } of game.shots) {
      context.beginPath();
      context.arc(x, y, 2, 0, Math.PI * 2);
      context.fill();
    }
    for (const rock of game.rocks) {
      const { image, radius } = sprites.rocks[rock.shape];
      this.drawSprite(image, rock, ROCKS[rock.size].radius * SPRITE_SIZE / radius, rock.angle);
    }
    const { saucer, ship } = game;
    if (saucer !== undefined) {
      this.drawSprite(sprites.saucer, saucer, SAUCERS[saucer.size].radius * SAUCER_SCALE);
    }
    if (ship !== undefined) {
      if (ship.thrusting) {
        const length = FLAME_LENGTHS[Math.floor(time / FLICKER) % FLAME_LENGTHS.length];
        this.drawAround(ship, FLAME_TOP + length, ship.angle, () => { this.drawImage(sprites.flame, -FLAME_WIDTH / 2, FLAME_TOP, FLAME_WIDTH, length); });
      }
      this.drawSprite(sprites.rocket, ship, SHIP_SIZE, ship.angle);
    }
    this.drawStatus(game, best);
  }

  /** A picture that never loaded would throw */
  private drawImage (image: HTMLImageElement, x: number, y: number, width: number, height: number): void {
    if (image.complete && image.naturalWidth > 0) {
      this.context.drawImage(image, x, y, width, height);
    }
  }

  private drawSprite (image: HTMLImageElement, place: Point, size: number, angle = 0): void {
    const reach = size * Math.SQRT1_2; // to a corner, whichever way it's turned
    this.drawAround(place, reach, angle, () => { this.drawImage(image, -size / 2, -size / 2, size, size); });
  }

  /** Paints with this place as the origin. Anything over an edge shows at the opposite one as well. */
  private drawAround ({ x, y }: Point, reach: number, angle: number, paint: () => void): void {
    const { context } = this;
    for (const left of [x - WIDTH, x, x + WIDTH]) {
      for (const top of [y - HEIGHT, y, y + HEIGHT]) {
        if (left > -reach && left < WIDTH + reach && top > -reach && top < HEIGHT + reach) {
          context.save();
          context.translate(left, top);
          context.rotate(angle);
          paint();
          context.restore();
        }
      }
    }
  }

  private drawStatus ({ score, ships, ship, over }: Game, best: number): void {
    const { context, sprites } = this;
    context.save();
    context.globalAlpha = 0.85;
    context.fillStyle = '#f1efe9';
    context.font = '600 22px system-ui, sans-serif';
    context.textBaseline = 'middle';
    context.fillText(score.toLocaleString(), MARGIN, STATUS_MIDDLE);
    context.textAlign = 'center';
    context.font = '600 15px system-ui, sans-serif';
    context.fillText(`Best ${Math.max(best, score).toLocaleString()}`, WIDTH / 2, STATUS_MIDDLE);
    // The one in play is on the field
    const spares = over ? 0 : ship === undefined ? ships : ships - 1;
    const right = WIDTH - MARGIN - SPARE_SIZE / 2;
    if (spares > MAX_SPARES) {
      context.textAlign = 'right';
      context.fillText(`${spares} ×`, right - SPARE_SIZE / 2 - 4, STATUS_MIDDLE);
    }
    for (let i = 0; i < (spares > MAX_SPARES ? 1 : spares); i++) {
      this.drawImage(sprites.rocket, right - i * SPARE_SIZE - SPARE_SIZE / 2, STATUS_MIDDLE - SPARE_SIZE / 2, SPARE_SIZE, SPARE_SIZE);
    }
    context.restore();
  }
}

function drawSky (): HTMLCanvasElement {
  const { canvas, context } = makeCanvas(WIDTH, HEIGHT);
  const random = seeded(1);
  context.fillStyle = '#0d1020';
  context.fillRect(0, 0, WIDTH, HEIGHT);
  context.fillStyle = '#fff';
  for (let i = 0; i < STARS; i++) {
    const size = 0.8 + random();
    context.globalAlpha = 0.15 + random() * 0.4;
    context.fillRect(random() * WIDTH, random() * HEIGHT, size, size);
  }
  return canvas;
}
