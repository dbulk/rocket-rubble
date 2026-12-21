import type { Random } from './random.ts';
import { HEIGHT, WIDTH, angleOf, between, distance, drift, vector, type Body, type Point } from './space.ts';

export const SHIPS = 3;
export const EXTRA_SHIP = 10000; // points for each one
export const MAX_SHOTS = 4; // of the player's at once
export const ROCK_SHAPES = 5;

export const SHIP_RADIUS = 11;
const SHOT_RADIUS = 2;

const TURN_SPEED = 4.4; // radians a second
const THRUST = 280;
const DRAG = 0.45; // share of its speed a coasting ship loses each second, roughly
const MAX_SPEED = 420;

const SHOT_SPEED = 480;
const SHOT_SECONDS = 1.1;

const RETURN_SECONDS = 2;
const CLEARING = 130; // how far everything has to be from the middle for a new ship to appear
const JUMP_SECONDS = 0.8;
const JUMP_RISK = 1 / 6; // of blowing up on the way out of hyperspace

const FIRST_ROCKS = 4;
const MORE_ROCKS = 2; // each wave
const MAX_ROCKS = 11; // at the start of a wave
const ROCK_CLEARANCE = 170; // from the ship when a wave starts
const WAVE_SECONDS = 2; // between waves

const SAUCER_SHOTS = 2;
const SAUCER_RELOAD = 1;
const SAUCER_TURN = 1.2; // seconds between changes of direction
const SMALL_ONLY = 40000; // the score by which every saucer is a small one
const WORST_AIM = 0.5; // radians a small saucer can miss by, shrinking to none at SMALL_ONLY

const SLOW_BEAT = 1; // seconds between beats as a wave starts
const FAST_BEAT = 0.25;
const BEAT_RAMP = 60; // seconds to get from one to the other

export type RockSize = 'large' | 'medium' | 'small';
export type SaucerSize = 'large' | 'small';

export const ROCKS: Readonly<Record<RockSize, { radius: number, points: number, slowest: number, fastest: number, splits?: RockSize }>> = {
  large: { radius: 42, points: 20, slowest: 30, fastest: 75, splits: 'medium' },
  medium: { radius: 22, points: 50, slowest: 45, fastest: 115, splits: 'small' },
  small: { radius: 11, points: 100, slowest: 60, fastest: 160 }
};

export const SAUCERS: Readonly<Record<SaucerSize, { radius: number, points: number, speed: number }>> = {
  large: { radius: 18, points: 200, speed: 100 },
  small: { radius: 10, points: 1000, speed: 140 }
};

/** The angle is where the nose points: clockwise from straight up */
export interface Ship extends Body { angle: number, thrusting: boolean }

/** The shape picks a drawing. That and the angle are only for looks, as rocks are hit as circles. */
export interface Rock extends Body { readonly size: RockSize, readonly shape: number, angle: number, readonly spin: number }

export interface Saucer extends Body { readonly size: SaucerSize, reload: number, turn: number }

/** Life is the seconds it has left */
export interface Shot extends Body { readonly from: 'ship' | 'saucer', life: number }

/** Turn runs from -1 (left) to 1 (right) */
export interface Controls { turn: number, thrust: boolean }

export type GameEvent =
  | { type: 'fire' | 'saucerFire' | 'jump' | 'extra' | 'wave' }
  | { type: 'beat', high: boolean }
  | { type: 'rock', size: RockSize, x: number, y: number } // broken, like the next two
  | { type: 'saucer' | 'ship', x: number, y: number };

/** The rules and physics. Positions are centers, in field units, and everything wraps around the edges. Time is in seconds. */
export class Game {
  score = 0;
  wave = 0;
  /** Left to lose, with the one in play */
  ships = SHIPS;
  ship: Ship | undefined;
  rocks: Rock[] = [];
  shots: Shot[] = [];
  saucer: Saucer | undefined;
  private readonly random: Random;
  private events: GameEvent[] = [];
  private jumping = false;
  private shipWait = 0; // until a ship can come back, or the game is over
  private waveWait = 0;
  private saucerWait = 0;
  private waveTime = 0;
  private beatWait = SLOW_BEAT;
  private beatHigh = false;

  constructor (random: Random) {
    this.random = random;
    this.placeShip({ x: WIDTH / 2, y: HEIGHT / 2 });
    this.startWave();
  }

  /** A moment after the last ship is lost, so that its end is seen */
  get over (): boolean {
    return this.ships === 0 && this.shipWait <= 0;
  }

  fire (): void {
    const { ship } = this;
    if (ship !== undefined && this.countShots('ship') < MAX_SHOTS) {
      this.shoot('ship', ship, ship.angle, SHIP_RADIUS);
      this.events.push({ type: 'fire' });
    }
  }

  /** Into hyperspace, to come out anywhere at all */
  jump (): void {
    if (this.ship !== undefined) {
      this.ship = undefined;
      this.jumping = true;
      this.shipWait = JUMP_SECONDS;
      this.events.push({ type: 'jump' });
    }
  }

  /** Moves everything on by dt. Returns what has happened since the last step. */
  step (dt: number, controls: Controls): GameEvent[] {
    if (!this.over) {
      this.moveShip(dt, controls);
      for (const rock of this.rocks) {
        drift(rock, dt);
        rock.angle += rock.spin * dt;
      }
      this.moveSaucer(dt);
      for (const shot of this.shots) {
        drift(shot, dt);
        shot.life -= dt;
      }
      this.shots = this.shots.filter(({ life }) => life > 0);
      this.hitWithShots();
      this.crash();
      this.runWave(dt);
    }
    const { events } = this;
    this.events = [];
    return events;
  }

  private moveShip (dt: number, { turn, thrust }: Controls): void {
    const { ship } = this;
    if (ship === undefined) {
      this.shipWait -= dt;
      if (this.shipWait <= 0) {
        this.returnShip();
      }
      return;
    }
    ship.angle += Math.min(1, Math.max(-1, turn)) * TURN_SPEED * dt;
    ship.thrusting = thrust;
    if (thrust) {
      const push = vector(ship.angle, THRUST * dt);
      ship.vx += push.x;
      ship.vy += push.y;
    }
    const slowing = Math.min(Math.exp(-DRAG * dt), MAX_SPEED / Math.hypot(ship.vx, ship.vy));
    ship.vx *= slowing;
    ship.vy *= slowing;
    drift(ship, dt);
  }

  private returnShip (): void {
    if (this.jumping) {
      this.jumping = false;
      this.placeShip({ x: this.random() * WIDTH, y: this.random() * HEIGHT });
      if (this.random() < JUMP_RISK) {
        this.loseShip();
      }
      return;
    }
    const middle = { x: WIDTH / 2, y: HEIGHT / 2 };
    const threats = [
      ...this.rocks,
      ...this.shots.filter(({ from }) => from === 'saucer'),
      ...(this.saucer === undefined ? [] : [this.saucer])
    ];
    if (this.ships > 0 && threats.every((threat) => distance(threat, middle) > CLEARING)) {
      this.placeShip(middle);
    }
  }

  private placeShip ({ x, y }: Point): void {
    this.ship = { x, y, vx: 0, vy: 0, angle: 0, thrusting: false };
  }

  private loseShip (): void {
    if (this.ship !== undefined) {
      this.events.push({ type: 'ship', x: this.ship.x, y: this.ship.y });
      this.ship = undefined;
      this.ships--;
      this.shipWait = RETURN_SECONDS;
    }
  }

  private countShots (from: Shot['from']): number {
    return this.shots.filter((shot) => shot.from === from).length;
  }

  /** A shot leaves from the edge of whatever fired it, and keeps that one's own movement */
  private shoot (from: Shot['from'], { x, y, vx, vy }: Body, angle: number, radius: number): void {
    const start = vector(angle, radius);
    const speed = vector(angle, SHOT_SPEED);
    this.shots.push({ from, x: x + start.x, y: y + start.y, vx: vx + speed.x, vy: vy + speed.y, life: SHOT_SECONDS });
  }

  /** It crosses once, from one side to the other, weaving up and down */
  private moveSaucer (dt: number): void {
    const { saucer } = this;
    if (saucer === undefined) {
      if (this.rocks.length > 0 && this.ship !== undefined) {
        this.saucerWait -= dt;
        if (this.saucerWait <= 0) {
          this.launchSaucer();
        }
      }
      return;
    }
    const nextX = saucer.x + saucer.vx * dt;
    if (nextX < 0 || nextX >= WIDTH) {
      this.removeSaucer();
      return;
    }
    drift(saucer, dt);
    saucer.turn -= dt;
    if (saucer.turn <= 0) {
      saucer.turn = SAUCER_TURN;
      saucer.vy = (Math.floor(this.random() * 3) - 1) * Math.abs(saucer.vx);
    }
    saucer.reload -= dt;
    if (saucer.reload <= 0 && this.ship !== undefined && this.countShots('saucer') < SAUCER_SHOTS) {
      saucer.reload = SAUCER_RELOAD;
      const miss = (this.random() * 2 - 1) * WORST_AIM * (1 - this.progress);
      const angle = saucer.size === 'small' ? angleOf(between(saucer, this.ship)) + miss : this.random() * Math.PI * 2;
      this.shoot('saucer', { ...saucer, vx: 0, vy: 0 }, angle, SAUCERS[saucer.size].radius);
      this.events.push({ type: 'saucerFire' });
    }
  }

  /** Towards the hardest saucers, from 0 to 1 */
  private get progress (): number {
    return Math.min(1, this.score / SMALL_ONLY);
  }

  private launchSaucer (): void {
    const size = this.random() < this.progress ? 'small' : 'large';
    const right = this.random() < 0.5;
    const { speed } = SAUCERS[size];
    this.saucer = {
      size,
      x: right ? 0 : WIDTH - 1,
      y: (0.1 + this.random() * 0.8) * HEIGHT,
      vx: right ? speed : -speed,
      vy: 0,
      reload: SAUCER_RELOAD,
      turn: SAUCER_TURN
    };
  }

  private removeSaucer (): void {
    this.saucer = undefined;
    this.saucerWait = Math.max(4, 12 - this.wave) + this.random() * 5;
  }

  private hitWithShots (): void {
    this.shots = this.shots.filter((shot) => {
      const byPlayer = shot.from === 'ship';
      const rock = this.rocks.find((rock) => distance(shot, rock) < ROCKS[rock.size].radius + SHOT_RADIUS);
      if (rock !== undefined) {
        this.breakRock(rock, byPlayer);
        return false;
      }
      const { saucer, ship } = this;
      if (byPlayer && saucer !== undefined && distance(shot, saucer) < SAUCERS[saucer.size].radius + SHOT_RADIUS) {
        this.breakSaucer(true);
        return false;
      }
      if (!byPlayer && ship !== undefined && distance(shot, ship) < SHIP_RADIUS + SHOT_RADIUS) {
        this.loseShip();
        return false;
      }
      return true;
    });
  }

  /** Whatever runs into something else is destroyed along with it */
  private crash (): void {
    const { ship, saucer } = this;
    if (ship !== undefined) {
      const rock = this.rocks.find((rock) => distance(ship, rock) < ROCKS[rock.size].radius + SHIP_RADIUS);
      if (rock !== undefined) {
        this.loseShip();
        this.breakRock(rock, true);
      } else if (saucer !== undefined && distance(ship, saucer) < SAUCERS[saucer.size].radius + SHIP_RADIUS) {
        this.loseShip();
        this.breakSaucer(true);
        return;
      }
    }
    if (saucer !== undefined) {
      const rock = this.rocks.find((rock) => distance(saucer, rock) < ROCKS[rock.size].radius + SAUCERS[saucer.size].radius);
      if (rock !== undefined) {
        this.breakRock(rock, false);
        this.breakSaucer(false);
      }
    }
  }

  private breakRock (rock: Rock, scores: boolean): void {
    const { points, splits } = ROCKS[rock.size];
    this.rocks = this.rocks.filter((other) => other !== rock);
    this.events.push({ type: 'rock', size: rock.size, x: rock.x, y: rock.y });
    if (splits !== undefined) {
      this.rocks.push(this.makeRock(splits, rock, rock), this.makeRock(splits, rock, rock));
    }
    if (scores) {
      this.addPoints(points);
    }
  }

  private breakSaucer (scores: boolean): void {
    const { saucer } = this;
    if (saucer !== undefined) {
      this.events.push({ type: 'saucer', x: saucer.x, y: saucer.y });
      this.removeSaucer();
      if (scores) {
        this.addPoints(SAUCERS[saucer.size].points);
      }
    }
  }

  private addPoints (points: number): void {
    const before = Math.floor(this.score / EXTRA_SHIP);
    this.score += points;
    // Too late once the last ship is lost, as when it takes a rock with it
    if (Math.floor(this.score / EXTRA_SHIP) > before && this.ships > 0) {
      this.ships++;
      this.events.push({ type: 'extra' });
    }
  }

  /** A piece of a broken rock goes roughly the way that one was going */
  private makeRock (size: RockSize, { x, y }: Point, parent?: Body): Rock {
    const { slowest, fastest } = ROCKS[size];
    const speed = slowest + this.random() * (fastest - slowest);
    const push = vector(this.random() * Math.PI * 2, speed);
    const way = angleOf({ x: push.x + (parent?.vx ?? 0), y: push.y + (parent?.vy ?? 0) });
    const { x: vx, y: vy } = vector(way, speed);
    return {
      size, x, y, vx, vy,
      shape: Math.floor(this.random() * ROCK_SHAPES),
      angle: this.random() * Math.PI * 2,
      spin: (this.random() * 2 - 1) * 0.8
    };
  }

  private runWave (dt: number): void {
    if (this.rocks.length === 0) {
      this.waveWait -= dt;
      if (this.waveWait <= 0 && this.saucer === undefined) {
        this.startWave();
        this.events.push({ type: 'wave' });
      }
      return;
    }
    this.waveTime += dt;
    this.beatWait -= dt;
    if (this.beatWait <= 0 && this.ship !== undefined) {
      this.beatWait = SLOW_BEAT - (SLOW_BEAT - FAST_BEAT) * Math.min(1, this.waveTime / BEAT_RAMP);
      this.beatHigh = !this.beatHigh;
      this.events.push({ type: 'beat', high: this.beatHigh });
    }
  }

  private startWave (): void {
    const count = Math.min(MAX_ROCKS, FIRST_ROCKS + this.wave * MORE_ROCKS);
    this.wave++;
    this.waveTime = 0;
    this.waveWait = WAVE_SECONDS;
    this.beatWait = SLOW_BEAT;
    this.saucerWait = Math.max(4, 12 - this.wave) + this.random() * 5;
    this.rocks = Array.from({ length: count }, () => this.makeRock('large', this.findEdge()));
  }

  /** Somewhere along the edges, and away from the ship */
  private findEdge (): Point {
    let place = { x: 0, y: 0 };
    for (let tries = 0; tries < 50; tries++) {
      const along = this.random();
      place = this.random() < 0.5 ? { x: along * WIDTH, y: 0 } : { x: 0, y: along * HEIGHT };
      if (this.ship === undefined || distance(place, this.ship) > ROCK_CLEARANCE) {
        break;
      }
    }
    return place;
  }
}
