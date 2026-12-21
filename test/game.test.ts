import assert from 'node:assert/strict';
import { test } from 'node:test';
import { EXTRA_SHIP, Game, MAX_SHOTS, ROCKS, SHIPS, type Controls, type GameEvent, type Rock, type RockSize, type Saucer, type Ship } from '../src/game.ts';
import { seeded } from '../src/random.ts';
import { HEIGHT, WIDTH, distance } from '../src/space.ts';

const DT = 1 / 240;
const IDLE: Controls = { turn: 0, thrust: false };

const rock = (size: RockSize, x: number, y: number): Rock => ({ size, x, y, vx: 0, vy: 0, shape: 0, angle: 0, spin: 0 });
const saucer = (props: Partial<Saucer>): Saucer => ({ size: 'large', x: 0, y: 0, vx: 0, vy: 0, reload: 99, turn: 99, ...props });

/** One still rock, out of the way in the corner, so that the wave goes on */
function quiet (seed = 1): Game & { ship: Ship } {
  const game = new Game(seeded(seed));
  game.rocks = [rock('small', 20, 20)];
  return game as Game & { ship: Ship };
}

function run (game: Game, seconds: number, controls = IDLE): GameEvent[] {
  return Array.from({ length: Math.round(seconds / DT) }, () => game.step(DT, controls)).flat();
}

const types = (events: GameEvent[]): string[] => events.map(({ type }) => type).filter((type) => type !== 'beat');

test('the same seed and inputs always play the same', () => {
  const play = (seed: number): unknown => {
    const game = new Game(seeded(seed));
    for (let i = 0; i < 40; i++) {
      game.fire();
      run(game, 0.5, { turn: i % 3 - 1, thrust: i % 4 === 0 });
    }
    return JSON.parse(JSON.stringify(game));
  };
  assert.deepEqual(play(1), play(1));
  assert.notDeepEqual(play(1), play(2));
});

test('the ship pushes the way it points, coasts on, and slows down', () => {
  const game = quiet();
  run(game, 0.5, { turn: 0, thrust: true });
  const speed = -game.ship.vy;
  assert.ok(speed > 100);
  assert.equal(game.ship.vx, 0);
  run(game, 0.5, { turn: 1, thrust: false });
  assert.ok(game.ship.angle > 1);
  assert.equal(game.ship.vx, 0); // turning alone doesn't steer it
  assert.ok(-game.ship.vy < speed && -game.ship.vy > speed / 2);
});

test('things leave at one edge and come back at the other', () => {
  const game = quiet();
  Object.assign(game.ship, { x: WIDTH - 1, y: 1, vx: 200, vy: -200 });
  run(game, 0.05);
  assert.ok(game.ship.x < 20);
  assert.ok(game.ship.y > HEIGHT - 20);
  assert.equal(distance({ x: 5, y: 300 }, { x: WIDTH - 5, y: 300 }), 10);
});

test('only so many shots at once, until they run out', () => {
  const game = quiet();
  for (let i = 0; i < MAX_SHOTS + 3; i++) {
    game.fire();
  }
  assert.equal(game.shots.length, MAX_SHOTS);
  run(game, 1.2);
  assert.equal(game.shots.length, 0);
  game.fire();
  assert.equal(game.shots.length, 1);
});

test('rocks split in two, twice, for more points each time', () => {
  for (const [size, left] of [['large', ['medium', 'medium']], ['medium', ['small', 'small']], ['small', []]] as const) {
    const game = quiet();
    game.rocks = [rock(size, WIDTH / 2, HEIGHT / 2 - 100)];
    game.fire();
    while (game.shots.length > 0) {
      game.step(DT, IDLE);
    }
    assert.deepEqual(game.rocks.map(({ size }) => size), left);
    assert.equal(game.score, ROCKS[size].points);
  }
});

test('a crash costs a ship, and the next one waits for the middle to be clear', () => {
  const game = quiet();
  const blocking = rock('large', WIDTH / 2, HEIGHT / 2 + 100);
  game.rocks = [rock('small', WIDTH / 2, HEIGHT / 2), blocking];
  assert.deepEqual(types(game.step(DT, IDLE)), ['ship', 'rock']);
  assert.equal(game.ships, SHIPS - 1);
  run(game, 5);
  assert.equal(game.ship, undefined);
  blocking.x = 0;
  run(game, DT);
  assert.notEqual(game.ship, undefined);
});

test('losing the last ship ends the game, after a moment', () => {
  const game = quiet();
  game.ships = 1;
  game.rocks.push(rock('small', WIDTH / 2, HEIGHT / 2));
  run(game, 1);
  assert.equal(game.ships, 0);
  assert.equal(game.over, false);
  run(game, 2);
  assert.equal(game.over, true);
  assert.equal(game.ship, undefined);
  assert.deepEqual(game.step(DT, IDLE), []);
});

test('enough points win a ship', () => {
  const game = quiet();
  game.score = EXTRA_SHIP - 10;
  game.rocks.push(rock('small', WIDTH / 2, HEIGHT / 2 - 50));
  game.fire();
  assert.ok(types(run(game, 0.3)).includes('extra'));
  assert.equal(game.ships, SHIPS + 1);
});

test('each wave has more rocks, up to a point, and none start on the ship', () => {
  const game = new Game(seeded(3));
  const counts = [game.rocks.length];
  for (let i = 0; i < 5; i++) {
    game.rocks = [];
    Object.assign(game.ship as Ship, { x: 5, y: 5 });
    while (game.rocks.length === 0) {
      game.step(DT, IDLE);
    }
    assert.ok(game.rocks.every((rock) => distance(rock, game.ship as Ship) > 150));
    counts.push(game.rocks.length);
  }
  assert.deepEqual(counts, [4, 6, 8, 10, 11, 11]);
});

test('hyperspace moves the ship, and sometimes destroys it', () => {
  let lost = 0;
  for (let seed = 0; seed < 200; seed++) {
    const game = quiet(seed);
    game.jump();
    assert.deepEqual(types(game.step(DT, IDLE)), ['jump']);
    run(game, 0.9);
    if (game.ships < SHIPS) {
      lost++;
    } else {
      assert.notEqual(game.ship?.x, WIDTH / 2);
    }
  }
  assert.ok(lost > 15 && lost < 60, `lost ${lost}`);
});

test('a saucer turns up, crosses, and leaves', () => {
  const game = quiet();
  let seen = false;
  for (let i = 0; i < 40 / DT && !(seen && game.saucer === undefined); i++) {
    game.step(DT, IDLE);
    game.shots = [];
    seen ||= game.saucer !== undefined;
  }
  assert.ok(seen);
  assert.equal(game.saucer, undefined);
});

test('a small saucer shoots straight at the ship late in the game', () => {
  const game = quiet();
  game.score = 50000;
  game.saucer = saucer({ size: 'small', x: 200, y: 150, reload: 0 });
  assert.ok(types(run(game, 1)).includes('ship'));
});

test('saucers score when shot, but not when they hit a rock', () => {
  const shot = quiet();
  shot.saucer = saucer({ x: WIDTH / 2, y: HEIGHT / 2 - 100 });
  shot.fire();
  run(shot, 0.3);
  assert.equal(shot.saucer, undefined);
  assert.equal(shot.score, 200);

  const crashed = quiet();
  crashed.saucer = saucer({ x: 25, y: 20 });
  assert.deepEqual(types(crashed.step(DT, IDLE)), ['rock', 'saucer']);
  assert.equal(crashed.score, 0);
});
