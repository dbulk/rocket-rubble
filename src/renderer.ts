import { makeCanvas, sizeCanvas } from './canvas.ts';
import type { Effects } from './effects.ts';
import { drawIcons } from './icons.ts';
import { IRON_HITS, ROCKS, SAUCERS, type Drop, type Game, type Rock, type Shot } from './game.ts';
import { seeded } from './random.ts';
import { FIELD, angleOf, type Field, type Point } from './space.ts';
import { SPRITE_SIZE, drawIron, loadSprites } from './sprites.ts';
import { POWERUPS, WEAPON_SECONDS } from './weapons.ts';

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
const FULL_STATUS = 0.7; // pixels to a field unit, below which the status is drawn larger to stay readable
const MAX_STATUS_SCALE = 1.8;
const SHIELD_SIZE = 25; // from the middle of the ship
const LASER_LENGTH = 34;
const DROP_SIZE = 30;
const LAST_CALL = 3; // seconds that a powerup blinks before it's gone

export class Renderer {
  readonly canvas: HTMLCanvasElement;
  /** Once every picture has loaded, or failed to. Until then they're left out. */
  readonly loaded: Promise<unknown>;
  private readonly context: CanvasRenderingContext2D;
  private readonly sprites = loadSprites();
  private field = FIELD;
  private sky = drawSky(FIELD);
  /** Pixels to leave above the status, for whatever the page has there */
  statusTop = 0;
  private readonly icons = drawIcons();
  private iron: CanvasImageSource[] = []; // made from the pictures of rocks, once they've loaded

  constructor () {
    ({ canvas: this.canvas, context: this.context } = makeCanvas(FIELD.width, FIELD.height));
    const { rocket, flame, rocks, saucer } = this.sprites;
    this.loaded = Promise.allSettled([rocket, flame, saucer, ...rocks.map(({ image }) => image)].map((image) => image.decode()))
      .then(() => { this.iron = rocks.map(({ image, radius }) => drawIron(image, radius)); });
  }

  /** The time is in seconds, for anything that moves by itself */
  draw (game: Game, { sparks, callout }: Effects, best: number, time: number): void {
    const { context, sprites } = this;
    if (this.field !== game.field) {
      this.field = game.field;
      sizeCanvas(context, this.field.width, this.field.height);
      this.sky = drawSky(this.field);
    }
    const { width, height } = this.field;
    context.imageSmoothingQuality = 'high'; // the pictures are shrunk a lot
    context.drawImage(this.sky, 0, 0, width, height);
    for (const { x, y, size, color, age } of sparks) {
      context.globalAlpha = 1 - age;
      context.fillStyle = color;
      context.fillRect(x - size / 2, y - size / 2, size, size);
    }
    context.globalAlpha = 1;
    game.shots.forEach((shot) => { this.drawShot(shot); });
    game.rocks.forEach((rock) => { this.drawRock(rock); });
    game.drops.forEach((drop) => { this.drawDrop(drop, time); });
    const { saucer, ship } = game;
    if (saucer !== undefined) {
      this.drawSprite(sprites.saucer, saucer, SAUCERS[saucer.size].radius * SAUCER_SCALE);
    }
    if (ship !== undefined) {
      if (ship.thrusting) {
        const length = FLAME_LENGTHS[Math.floor(time / FLICKER) % FLAME_LENGTHS.length];
        this.drawAround(ship, FLAME_TOP + length, ship.angle, () => { this.drawImage(sprites.flame, -FLAME_WIDTH / 2, FLAME_TOP, FLAME_WIDTH, length); });
      }
      context.globalAlpha = game.safe > 0 && time % 0.2 < 0.1 ? 0.35 : 1;
      this.drawSprite(sprites.rocket, ship, SHIP_SIZE, ship.angle);
      context.globalAlpha = 1;
      if (game.shielded) {
        this.drawShield(ship);
      }
    }
    if (callout !== undefined) {
      const { text, color, x, y, age } = callout;
      context.globalAlpha = Math.min(1, 2 - age * 2);
      context.fillStyle = color;
      context.font = '700 18px system-ui, sans-serif';
      context.textAlign = 'center';
      context.fillText(text, Math.min(width - 60, Math.max(60, x)), Math.max(60, y - 28 - age * 25));
      context.textAlign = 'start';
      context.globalAlpha = 1;
    }
    this.drawStatus(game, best);
  }

  private drawShot ({ x, y, vx, vy, weapon }: Shot): void {
    const { context } = this;
    context.fillStyle = weapon === 'gun' ? '#fff' : POWERUPS[weapon].color;
    if (weapon === 'laser') {
      this.drawAround({ x, y }, LASER_LENGTH, angleOf({ x: vx, y: vy }), () => { context.fillRect(-1.5, 0, 3, LASER_LENGTH); });
      return;
    }
    context.beginPath();
    context.arc(x, y, weapon === 'gun' ? 2 : 2.5, 0, Math.PI * 2);
    context.fill();
  }

  private drawRock (rock: Rock): void {
    const { image, radius } = this.sprites.rocks[rock.shape];
    const reach = ROCKS[rock.size].radius;
    const size = reach * SPRITE_SIZE / radius;
    const iron = rock.iron ? this.iron[rock.shape] : undefined;
    if (iron === undefined) {
      this.drawSprite(image, rock, size, rock.angle);
      return;
    }
    this.drawAround(rock, size * Math.SQRT1_2, rock.angle, () => {
      this.context.drawImage(iron, -size / 2, -size / 2, size, size);
      for (let i = rock.hits; i < IRON_HITS; i++) {
        this.drawCrack(reach, i * 2.4);
      }
    });
  }

  /** Glowing, from the edge of a rock to past its middle */
  private drawCrack (reach: number, angle: number): void {
    const { context } = this;
    context.save();
    context.rotate(angle);
    context.beginPath();
    for (const [x, y] of [[0.02, -0.95], [-0.14, -0.6], [0.1, -0.4], [-0.08, -0.1], [0.12, 0.1], [0.02, 0.35]]) {
      context.lineTo(x * reach, y * reach);
    }
    context.lineJoin = 'round';
    context.strokeStyle = '#ff7a2e';
    context.lineWidth = 4;
    context.stroke();
    context.strokeStyle = '#ffe9a8';
    context.lineWidth = 1.5;
    context.stroke();
    context.restore();
  }

  private drawDrop (drop: Drop, time: number): void {
    if (drop.life > LAST_CALL || time % 0.3 < 0.2) {
      this.drawAround(drop, DROP_SIZE, 0, () => {
        this.context.drawImage(this.icons[drop.type], -DROP_SIZE / 2, -DROP_SIZE / 2, DROP_SIZE, DROP_SIZE);
      });
    }
  }

  private drawShield (ship: Point): void {
    const { context } = this;
    this.drawAround(ship, SHIELD_SIZE + 2, 0, () => {
      context.beginPath();
      context.arc(0, 0, SHIELD_SIZE, 0, Math.PI * 2);
      context.fillStyle = 'rgb(124 200 255 / 0.15)';
      context.fill();
      context.strokeStyle = POWERUPS.shield.color;
      context.lineWidth = 2;
      context.stroke();
    });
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
    const { context, field: { width, height } } = this;
    for (const left of [x - width, x, x + width]) {
      for (const top of [y - height, y, y + height]) {
        if (left > -reach && left < width + reach && top > -reach && top < height + reach) {
          context.save();
          context.translate(left, top);
          context.rotate(angle);
          paint();
          context.restore();
        }
      }
    }
  }

  private drawStatus ({ score, ships, ship, over, weapon, weaponLeft }: Game, best: number): void {
    const { context, sprites } = this;
    const { clientWidth, clientHeight } = this.canvas;
    const pixels = Math.min(clientWidth / this.field.width, clientHeight / this.field.height) || 1; // to a unit, or 1 while it isn't on a page
    const scale = Math.min(MAX_STATUS_SCALE, Math.max(1, FULL_STATUS / pixels));
    const width = this.field.width / scale;
    context.save();
    context.translate(0, this.statusTop / pixels);
    context.scale(scale, scale);
    context.globalAlpha = 0.85;
    context.fillStyle = '#f1efe9';
    context.font = '600 22px system-ui, sans-serif';
    context.textBaseline = 'middle';
    context.fillText(score.toLocaleString(), MARGIN, STATUS_MIDDLE);
    if (weapon !== 'gun') {
      const { color } = POWERUPS[weapon];
      context.drawImage(this.icons[weapon], MARGIN, STATUS_MIDDLE + 16, 24, 24);
      context.fillStyle = 'rgb(255 255 255 / 0.2)';
      context.fillRect(MARGIN + 32, STATUS_MIDDLE + 26, 80, 4);
      context.fillStyle = color;
      context.fillRect(MARGIN + 32, STATUS_MIDDLE + 26, 80 * weaponLeft / WEAPON_SECONDS, 4);
      context.fillStyle = '#f1efe9';
    }
    context.textAlign = 'center';
    context.font = '600 15px system-ui, sans-serif';
    context.fillText(`Best ${Math.max(best, score).toLocaleString()}`, width / 2, STATUS_MIDDLE);
    // The one in play is on the field
    const spares = over ? 0 : ship === undefined ? ships : ships - 1;
    const right = width - MARGIN - SPARE_SIZE / 2;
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

function drawSky ({ width, height }: Field): HTMLCanvasElement {
  const { canvas, context } = makeCanvas(width, height);
  const random = seeded(1);
  context.fillStyle = '#0d1020';
  context.fillRect(0, 0, width, height);
  context.fillStyle = '#fff';
  for (let i = 0; i < STARS; i++) {
    const size = 0.8 + random();
    context.globalAlpha = 0.15 + random() * 0.4;
    context.fillRect(random() * width, random() * height, size, size);
  }
  return canvas;
}
