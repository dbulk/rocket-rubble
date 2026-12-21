export const WIDTH = 800;
export const HEIGHT = 600;

export interface Point { x: number, y: number }

/** Something that drifts. Velocities are in field units a second. */
export interface Body extends Point { vx: number, vy: number }

const wrap = (value: number, size: number): number => ((value % size) + size) % size;

/** Moves it on, and back in at the opposite edge when it leaves */
export function drift (body: Body, dt: number): void {
  body.x = wrap(body.x + body.vx * dt, WIDTH);
  body.y = wrap(body.y + body.vy * dt, HEIGHT);
}

/** The shortest way from one point to another, which may be over an edge */
export function between (from: Point, to: Point): Point {
  return {
    x: wrap(to.x - from.x + WIDTH / 2, WIDTH) - WIDTH / 2,
    y: wrap(to.y - from.y + HEIGHT / 2, HEIGHT) - HEIGHT / 2
  };
}

export function distance (from: Point, to: Point): number {
  const { x, y } = between(from, to);
  return Math.hypot(x, y);
}

/** A vector of this length. Angles are in radians, clockwise from straight up. */
export const vector = (angle: number, length: number): Point =>
  ({ x: Math.sin(angle) * length, y: -Math.cos(angle) * length });

export const angleOf = ({ x, y }: Point): number => Math.atan2(x, -y);
