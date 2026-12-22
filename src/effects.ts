import { ROCKS, type GameEvent } from './game.ts';
import type { Random } from './random.ts';
import { drift, vector, type Body, type Field } from './space.ts';
import { POWERUPS } from './weapons.ts';

const CALLOUT_SECONDS = 1.3;

/** Age runs from 0 to 1, when it's gone */
export interface Spark extends Body { readonly color: string, readonly size: number, readonly life: number, age: number }

/** What was picked up, rising from where that was. Age runs from 0 to 1, when it's gone. */
export interface Callout { readonly text: string, readonly color: string, readonly x: number, readonly y: number, age: number }

/** Bits flying off whatever breaks, and the names of powerups. Only for looks. */
export class Effects {
  sparks: Spark[] = [];
  callout: Callout | undefined;
  private readonly random: Random;

  constructor (random: Random) {
    this.random = random;
  }

  /** With reduced motion there are only callouts */
  react (event: GameEvent, reducedMotion: boolean): void {
    if (event.type === 'pickup') {
      const { name, color } = POWERUPS[event.powerup];
      this.callout = { text: name, color, x: event.x, y: event.y, age: 0 };
    } else if (reducedMotion) {
      return;
    } else if (event.type === 'dent') {
      this.burst(event, 10, '#cfe4f7', 150, 0.4);
    } else if (event.type === 'shield') {
      this.burst(event, 30, POWERUPS.shield.color, 170, 0.6);
    } else if (event.type === 'rock') {
      this.burst(event, Math.ceil(ROCKS[event.size].radius / 2), '#c9a26b', 90, 0.7);
    } else if (event.type === 'saucer') {
      this.burst(event, 24, '#c4e3b2', 130, 0.9);
    } else if (event.type === 'ship') {
      this.burst(event, 20, '#f1efe9', 90, 1.6);
      this.burst(event, 20, '#ff9d3c', 140, 1);
    }
  }

  step (dt: number, field: Field): void {
    if (this.callout !== undefined) {
      this.callout.age += dt / CALLOUT_SECONDS;
      if (this.callout.age >= 1) {
        this.callout = undefined;
      }
    }
    for (const spark of this.sparks) {
      drift(spark, dt, field);
      spark.age += dt / spark.life;
    }
    this.sparks = this.sparks.filter(({ age }) => age < 1);
  }

  private burst ({ x, y }: { x: number, y: number }, count: number, color: string, speed: number, life: number): void {
    for (let i = 0; i < count; i++) {
      const { x: vx, y: vy } = vector(this.random() * Math.PI * 2, this.random() * speed);
      this.sparks.push({ x, y, vx, vy, color, size: 1.5 + this.random() * 2.5, life: life * (0.5 + this.random() / 2), age: 0 });
    }
  }
}
