export interface Field { readonly width: number, readonly height: number }

export const FIELD: Field = { width: 800, height: 600 };

// Beyond these the field would be too thin to play in
const NARROWEST = 0.45;
const WIDEST = 2.6;

/** A field of another shape, width over height. The area stays the same, and with it how crowded the rocks are. */
export function shapeField (shape: number): Field {
  const width = Math.sqrt(FIELD.width * FIELD.height * Math.min(WIDEST, Math.max(NARROWEST, shape)));
  return { width, height: FIELD.width * FIELD.height / width };
}

export interface Point { x: number, y: number }

/** Something that drifts. Velocities are in field units a second. */
export interface Body extends Point { vx: number, vy: number }

const wrap = (value: number, size: number): number => ((value % size) + size) % size;

/** Moves it on, and back in at the opposite edge when it leaves */
export function drift (body: Body, dt: number, { width, height }: Field): void {
  body.x = wrap(body.x + body.vx * dt, width);
  body.y = wrap(body.y + body.vy * dt, height);
}

/** The shortest way from one point to another, which may be over an edge */
export function between (from: Point, to: Point, { width, height }: Field): Point {
  return {
    x: wrap(to.x - from.x + width / 2, width) - width / 2,
    y: wrap(to.y - from.y + height / 2, height) - height / 2
  };
}

export function distance (from: Point, to: Point, field: Field): number {
  const { x, y } = between(from, to, field);
  return Math.hypot(x, y);
}

/** A vector of this length. Angles are in radians, clockwise from straight up. */
export const vector = (angle: number, length: number): Point =>
  ({ x: Math.sin(angle) * length, y: -Math.cos(angle) * length });

export const angleOf = ({ x, y }: Point): number => Math.atan2(x, -y);
