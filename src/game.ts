import { seeded, type Random } from './random.ts';
import { FIELD, angleOf, between, distance, drift, vector, type Body, type Field, type Point } from './space.ts';
import { WEAPONS, WEAPON_SECONDS, type PowerupType, type Weapon } from './weapons.ts';

export const SHIPS = 3;
export const EXTRA_SHIP = 10000; // points for each one
export const ROCK_SHAPES = 5;

export const SHIP_RADIUS = 11;
const SHOT_RADIUS = 2;

const TURN_SPEED = 4.4; // radians a second
const THRUST = 280;
const DRAG = 0.45; // share of its speed a coasting ship loses each second, roughly
const MAX_SPEED = 420;

const DROP_RADIUS = 14;
const DROP_SPEED = 35;
export const DROP_SECONDS = 10; // before a powerup is gone
const SAFE_SECONDS = 1.2; // after a shield takes a hit, to get away from the pieces

const RETURN_SECONDS = 2;
const CLEARING = 130; // how far everything has to be from the middle for a new ship to appear
const JUMP_SECONDS = 0.8;
const JUMP_RISK = 1 / 6; // of blowing up on the way out of hyperspace

const FIRST_ROCKS = 4;
const MORE_ROCKS = 2; // each wave
const MAX_ROCKS = 11; // at the start of a wave
const ROCK_CLEARANCE = 170; // from the ship when a wave starts
const WAVE_SECONDS = 2; // between waves
const FIRST_IRON = 3; // the first wave with an iron rock. Every second wave after has one more.
const MAX_IRON = 5;
export const IRON_HITS = 3;
const IRON_WORTH = 3; // times the points of a plain one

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
export interface Rock extends Body {
  readonly size: RockSize, readonly shape: number, angle: number, readonly spin: number
  /** Only large rocks are iron. They take more hits, and break into plain ones. */
  readonly iron: boolean
  hits: number // left to take
}

export interface Saucer extends Body { readonly size: SaucerSize, reload: number, turn: number }

/** Life is the seconds it has left */
export interface Shot extends Body {
  readonly from: 'ship' | 'saucer', readonly weapon: Weapon, life: number
  readonly volley: number // the same for all that were fired at once
  readonly passed: Rock[] // which it can't hit, having gone through them or the rock they came from
}

/** A powerup to fly into. Life is the seconds it has left. */
export interface Drop extends Body { readonly type: PowerupType, life: number }

/** Turn runs from -1 (left) to 1 (right). Fire is whether it's held, which only matters to an automatic weapon. */
export interface Controls { turn: number, thrust: boolean, fire: boolean }

/** All that a player can do. The same seed, first field, steps and input always give the same game. */
export interface Input extends Partial<Controls> {
  /** Fires once, with any weapon */
  readonly shoot?: boolean
  /** Into hyperspace, to come out anywhere at all */
  readonly jump?: boolean
  /** A new shape for the field, as when a phone is turned */
  readonly field?: Field
}

export type GameEvent =
  | { type: 'saucerFire' | 'jump' | 'extra' | 'wave' }
  | { type: 'fire', weapon: Weapon }
  | { type: 'expire' } // the weapon ran out
  | { type: 'pickup', powerup: PowerupType, x: number, y: number }
  | { type: 'dent' | 'shield', x: number, y: number } // an iron rock or the shield took a hit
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
  drops: Drop[] = [];
  weapon: Weapon = 'gun';
  /** Seconds until it's back to the gun */
  weaponLeft = 0;
  shielded = false;
  /** Seconds that nothing can hit the ship */
  safe = 0;
  private reload = 0;
  private volleys = 0; // fired so far
  field: Field;
  readonly seed: number;
  private readonly random: Random;
  private events: GameEvent[] = [];
  private jumping = false;
  private shipWait = 0; // until a ship can come back, or the game is over
  private waveWait = 0;
  private saucerWait = 0;
  private waveTime = 0;
  private beatWait = SLOW_BEAT;
  private beatHigh = false;

  constructor (seed: number, field = FIELD) {
    this.seed = seed;
    this.random = seeded(seed);
    this.field = field;
    this.placeShip({ x: this.field.width / 2, y: this.field.height / 2 });
    this.startWave();
  }

  /** Stretches everything's place to match. That can put a rock on the ship, so it's safe for a moment. */
  private resize (field: Field): void {
    const { width, height } = this.field;
    if (field.width === width && field.height === height) {
      return;
    }
    for (const body of [...this.rocks, ...this.shots, ...this.drops, this.saucer, this.ship]) {
      if (body !== undefined) {
        body.x *= field.width / width;
        body.y *= field.height / height;
      }
    }
    this.field = field;
    if (this.waveTime > 0) {
      this.safe = Math.max(this.safe, SAFE_SECONDS);
    }
  }

  /** A moment after the last ship is lost, so that its end is seen */
  get over (): boolean {
    return this.ships === 0 && this.shipWait <= 0;
  }

  private fire (): void {
    const { ship, weapon } = this;
    const { limit, reload, count, across, wobble } = WEAPONS[weapon];
    if (ship === undefined || this.reload > 0 || this.countVolleys('ship') >= limit) {
      return;
    }
    this.reload = reload;
    this.volleys++;
    const aim = ship.angle + (this.random() * 2 - 1) * wobble;
    for (let i = 0; i < count; i++) {
      this.shoot('ship', weapon, ship, aim + (i - (count - 1) / 2) * across / count, SHIP_RADIUS);
    }
    this.events.push({ type: 'fire', weapon });
  }

  private jump (): void {
    if (this.ship !== undefined) {
      this.ship = undefined;
      this.jumping = true;
      this.shipWait = JUMP_SECONDS;
      this.events.push({ type: 'jump' });
    }
  }

  /** Moves everything on by dt, and returns what happened. With no time at all it only takes the input, for a new field while the game is paused. */
  step (dt: number, { turn = 0, thrust = false, fire = false, shoot, jump, field }: Input = {}): GameEvent[] {
    const controls = { turn, thrust, fire };
    if (field !== undefined) {
      this.resize(field);
    }
    if (shoot === true) {
      this.fire();
    }
    if (jump === true) {
      this.jump();
    }
    if (dt > 0 && !this.over) {
      this.moveShip(dt, controls);
      this.runWeapon(dt, controls);
      for (const rock of this.rocks) {
        drift(rock, dt, this.field);
        rock.angle += rock.spin * dt;
      }
      this.moveSaucer(dt);
      for (const shot of this.shots) {
        drift(shot, dt, this.field);
        shot.life -= dt;
      }
      this.shots = this.shots.filter(({ life }) => life > 0);
      this.moveDrops(dt);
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
    drift(ship, dt, this.field);
  }

  /** Nothing runs out while there's no ship to use it */
  private runWeapon (dt: number, { fire }: Controls): void {
    this.reload -= dt;
    if (this.ship === undefined) {
      return;
    }
    this.safe = Math.max(0, this.safe - dt);
    if (this.weapon !== 'gun') {
      this.weaponLeft -= dt;
      if (this.weaponLeft <= 0) {
        this.weapon = 'gun';
        this.events.push({ type: 'expire' });
      }
    }
    if (fire && WEAPONS[this.weapon].automatic) {
      this.fire();
    }
  }

  private moveDrops (dt: number): void {
    this.drops = this.drops.filter((drop) => {
      drift(drop, dt, this.field);
      drop.life -= dt;
      if (this.ship === undefined || distance(drop, this.ship, this.field) > SHIP_RADIUS + DROP_RADIUS) {
        return drop.life > 0;
      }
      this.take(drop.type);
      this.events.push({ type: 'pickup', powerup: drop.type, x: drop.x, y: drop.y });
      return false;
    });
  }

  take (type: PowerupType): void {
    if (type === 'shield') {
      this.shielded = true;
    } else {
      this.weapon = type;
      this.weaponLeft = WEAPON_SECONDS;
      this.reload = 0;
    }
  }

  private returnShip (): void {
    if (this.jumping) {
      this.jumping = false;
      this.placeShip({ x: this.random() * this.field.width, y: this.random() * this.field.height });
      if (this.random() < JUMP_RISK) {
        this.hitShip();
      }
      return;
    }
    const middle = { x: this.field.width / 2, y: this.field.height / 2 };
    const threats = [
      ...this.rocks,
      ...this.shots.filter(({ from }) => from === 'saucer'),
      ...(this.saucer === undefined ? [] : [this.saucer])
    ];
    if (this.ships > 0 && threats.every((threat) => distance(threat, middle, this.field) > CLEARING)) {
      this.placeShip(middle);
    }
  }

  private placeShip ({ x, y }: Point): void {
    this.ship = { x, y, vx: 0, vy: 0, angle: 0, thrusting: false };
  }

  /** A shield takes the hit, if there is one */
  private hitShip (): void {
    if (this.ship !== undefined && this.shielded) {
      this.shielded = false;
      this.safe = SAFE_SECONDS;
      this.events.push({ type: 'shield', x: this.ship.x, y: this.ship.y });
    } else {
      this.loseShip();
    }
  }

  private loseShip (): void {
    if (this.ship !== undefined) {
      this.weapon = 'gun';
      this.events.push({ type: 'ship', x: this.ship.x, y: this.ship.y });
      this.ship = undefined;
      this.ships--;
      this.shipWait = RETURN_SECONDS;
    }
  }

  private countVolleys (from: Shot['from']): number {
    return new Set(this.shots.filter((shot) => shot.from === from).map(({ volley }) => volley)).size;
  }

  /** A shot leaves from the edge of whatever fired it, and keeps that one's own movement */
  private shoot (from: Shot['from'], weapon: Weapon, { x, y, vx, vy }: Body, angle: number, radius: number): void {
    const start = vector(angle, radius);
    const { speed, life } = WEAPONS[weapon];
    const push = vector(angle, speed);
    this.shots.push({ from, weapon, volley: this.volleys, passed: [], x: x + start.x, y: y + start.y, vx: vx + push.x, vy: vy + push.y, life });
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
    if (nextX < 0 || nextX >= this.field.width) {
      this.removeSaucer();
      return;
    }
    drift(saucer, dt, this.field);
    saucer.turn -= dt;
    if (saucer.turn <= 0) {
      saucer.turn = SAUCER_TURN;
      saucer.vy = (Math.floor(this.random() * 3) - 1) * Math.abs(saucer.vx);
    }
    saucer.reload -= dt;
    if (saucer.reload <= 0 && this.ship !== undefined && this.countVolleys('saucer') < SAUCER_SHOTS) {
      saucer.reload = SAUCER_RELOAD;
      const miss = (this.random() * 2 - 1) * WORST_AIM * (1 - this.progress);
      const angle = saucer.size === 'small' ? angleOf(between(saucer, this.ship, this.field)) + miss : this.random() * Math.PI * 2;
      this.volleys++;
      this.shoot('saucer', 'gun', { ...saucer, vx: 0, vy: 0 }, angle, SAUCERS[saucer.size].radius);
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
      x: right ? 0 : this.field.width - 1,
      y: (0.1 + this.random() * 0.8) * this.field.height,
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
      const { damage, pierces } = WEAPONS[shot.weapon];
      const rock = this.rocks.find((rock) => distance(shot, rock, this.field) < ROCKS[rock.size].radius + SHOT_RADIUS && !shot.passed.includes(rock));
      if (rock !== undefined) {
        // It leaves the pieces alone, or one laser would turn a large rock to dust
        shot.passed.push(rock, ...this.hitRock(rock, damage, byPlayer));
        return pierces;
      }
      const { saucer, ship } = this;
      if (byPlayer && saucer !== undefined && distance(shot, saucer, this.field) < SAUCERS[saucer.size].radius + SHOT_RADIUS) {
        this.breakSaucer(true);
        return pierces;
      }
      if (!byPlayer && ship !== undefined && this.safe === 0 && distance(shot, ship, this.field) < SHIP_RADIUS + SHOT_RADIUS) {
        this.hitShip();
        return false;
      }
      return true;
    });
  }

  /** Whatever runs into something else is destroyed along with it */
  private crash (): void {
    const { ship, saucer } = this;
    if (ship !== undefined && this.safe === 0) {
      const rock = this.rocks.find((rock) => distance(ship, rock, this.field) < ROCKS[rock.size].radius + SHIP_RADIUS);
      if (rock !== undefined) {
        this.hitShip();
        this.breakRock(rock, true);
      } else if (saucer !== undefined && distance(ship, saucer, this.field) < SAUCERS[saucer.size].radius + SHIP_RADIUS) {
        this.hitShip();
        this.breakSaucer(true);
        return;
      }
    }
    if (saucer !== undefined) {
      const rock = this.rocks.find((rock) => distance(saucer, rock, this.field) < ROCKS[rock.size].radius + SAUCERS[saucer.size].radius);
      if (rock !== undefined) {
        this.breakRock(rock, false);
        this.breakSaucer(false);
      }
    }
  }

  /** Returns the pieces, if it broke */
  private hitRock (rock: Rock, damage: number, scores: boolean): Rock[] {
    rock.hits -= damage;
    if (rock.hits > 0) {
      this.events.push({ type: 'dent', x: rock.x, y: rock.y });
      return [];
    }
    return this.breakRock(rock, scores);
  }

  private breakRock (rock: Rock, scores: boolean): Rock[] {
    const { points, splits } = ROCKS[rock.size];
    this.rocks = this.rocks.filter((other) => other !== rock);
    this.events.push({ type: 'rock', size: rock.size, x: rock.x, y: rock.y });
    const pieces = splits === undefined ? [] : [this.makeRock(splits, rock, rock), this.makeRock(splits, rock, rock)];
    this.rocks.push(...pieces);
    if (scores) {
      this.addPoints(points * (rock.iron ? IRON_WORTH : 1));
    }
    return pieces;
  }

  private breakSaucer (scores: boolean): void {
    const { saucer } = this;
    if (saucer !== undefined) {
      this.events.push({ type: 'saucer', x: saucer.x, y: saucer.y });
      this.removeSaucer();
      if (scores) {
        this.addPoints(SAUCERS[saucer.size].points);
        this.dropPowerups(saucer);
      }
    }
  }

  /** Small saucers are harder to hit, so they leave two to choose from */
  private dropPowerups ({ size, x, y }: Saucer): void {
    const types: PowerupType[] = ['machine', 'spread', 'laser'];
    if (!this.shielded) {
      types.push('shield');
    }
    for (let i = 0; i < (size === 'small' ? 2 : 1); i++) {
      const [type] = types.splice(Math.floor(this.random() * types.length), 1);
      const { x: vx, y: vy } = vector(this.random() * Math.PI * 2, DROP_SPEED);
      this.drops.push({ type, x, y, vx, vy, life: DROP_SECONDS });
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
  private makeRock (size: RockSize, { x, y }: Point, parent?: Body, iron = false): Rock {
    const { slowest, fastest } = ROCKS[size];
    const speed = slowest + this.random() * (fastest - slowest);
    const push = vector(this.random() * Math.PI * 2, speed);
    const way = angleOf({ x: push.x + (parent?.vx ?? 0), y: push.y + (parent?.vy ?? 0) });
    const { x: vx, y: vy } = vector(way, speed);
    return {
      size, x, y, vx, vy, iron,
      hits: iron ? IRON_HITS : 1,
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
    const iron = Math.min(MAX_IRON, Math.max(0, Math.floor((this.wave - FIRST_IRON) / 2) + 1));
    this.rocks = Array.from({ length: count }, (_, i) => this.makeRock('large', this.findEdge(), undefined, i < iron));
  }

  /** Somewhere along the edges, and away from the ship */
  private findEdge (): Point {
    let place = { x: 0, y: 0 };
    for (let tries = 0; tries < 50; tries++) {
      const along = this.random();
      place = this.random() < 0.5 ? { x: along * this.field.width, y: 0 } : { x: 0, y: along * this.field.height };
      if (this.ship === undefined || distance(place, this.ship, this.field) > ROCK_CLEARANCE) {
        break;
      }
    }
    return place;
  }
}
