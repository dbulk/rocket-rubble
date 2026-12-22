import type { Controls } from './game.ts';

// By position on the keyboard, so that WASD works on any layout
const LEFT_KEYS = ['ArrowLeft', 'KeyA'];
const RIGHT_KEYS = ['ArrowRight', 'KeyD'];
const THRUST_KEYS = ['ArrowUp', 'KeyW'];
const FIRE_KEYS = ['Space'];
const JUMP_KEYS = ['ArrowDown', 'KeyS'];

/** What a key does once each time it's pressed, however long it's held */
export function action (code: string): 'shoot' | 'jump' | undefined {
  return FIRE_KEYS.includes(code) ? 'shoot' : JUMP_KEYS.includes(code) ? 'jump' : undefined;
}

/** The keys that work for as long as they're held */
export class Keys {
  private readonly held = new Set<string>();

  /** Returns whether it's one of them */
  press (code: string): boolean {
    const known = [LEFT_KEYS, RIGHT_KEYS, THRUST_KEYS, FIRE_KEYS].some((keys) => keys.includes(code));
    if (known) {
      this.held.add(code);
    }
    return known;
  }

  release (code: string): void { this.held.delete(code); }
  releaseAll (): void { this.held.clear(); }

  get controls (): Controls {
    const isHeld = (code: string): boolean => this.held.has(code);
    return {
      turn: Number(RIGHT_KEYS.some(isHeld)) - Number(LEFT_KEYS.some(isHeld)),
      thrust: THRUST_KEYS.some(isHeld),
      fire: FIRE_KEYS.some(isHeld)
    };
  }
}

/** Which on-screen button each finger holds, by the key it stands for */
export class Touches {
  private readonly fingers = new Map<number, string>();
  private readonly press: (code: string) => void;
  private readonly release: (code: string) => void;

  constructor (press: (code: string) => void, release: (code: string) => void) {
    this.press = press;
    this.release = release;
  }

  down (finger: number, code: string): void {
    this.up(finger);
    this.fingers.set(finger, code);
    this.press(code);
  }

  /** A thumb can slide between the buttons for turning. The others have to be tapped, so none goes off by accident. */
  move (finger: number, code: string | undefined): void {
    const held = this.fingers.get(finger);
    const turns = (key: string | undefined): boolean => key !== undefined && (LEFT_KEYS.includes(key) || RIGHT_KEYS.includes(key));
    if (code !== undefined && code !== held && turns(held) && turns(code)) {
      this.down(finger, code);
    }
  }

  up (finger: number): void {
    const code = this.fingers.get(finger);
    this.fingers.delete(finger);
    if (code !== undefined && ![...this.fingers.values()].includes(code)) { // another finger may be on it
      this.release(code);
    }
  }

  clear (): void { this.fingers.clear(); }
}
