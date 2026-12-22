import assert from 'node:assert/strict';
import { test } from 'node:test';
import { EXTRA_SHIP, Game, IRON_HITS, ROCKS, SHIPS, type Controls, type GameEvent, type Input, type Rock, type RockSize, type Saucer, type Ship } from '../src/game.ts';
import { FIELD, distance, shapeField } from '../src/space.ts';
import { WEAPONS, WEAPON_SECONDS } from '../src/weapons.ts';

const { width: WIDTH, height: HEIGHT } = FIELD;
const DT = 1 / 240;
const IDLE: Controls = { turn: 0, thrust: false, fire: false };

const rock = (size: RockSize, x: number, y: number): Rock => ({ size, x, y, vx: 0, vy: 0, shape: 0, angle: 0, spin: 0, iron: false, hits: 1 });
const saucer = (props: Partial<Saucer>): Saucer => ({ size: 'large', x: 0, y: 0, vx: 0, vy: 0, reload: 99, turn: 99, ...props });

/** One still rock, out of the way in the corner, so that the wave goes on */
function quiet (seed = 1): Game & { ship: Ship } {
  const game = new Game(seed);
  game.rocks = [rock('small', 20, 20)];
  return game as Game & { ship: Ship };
}

function run (game: Game, seconds: number, controls = IDLE): GameEvent[] {
  return Array.from({ length: Math.round(seconds / DT) }, () => game.step(DT, controls)).flat();
}

const types = (events: GameEvent[]): string[] => events.map(({ type }) => type).filter((type) => type !== 'beat');

test('a seed and a list of inputs give the same game again', () => {
  const play = (seed: number): { game: Game, inputs: Input[] } => {
    const game = new Game(seed);
    const inputs = Array.from({ length: 20 / DT }, (_, i): Input => {
      const half = Math.floor(i * DT * 2);
      return {
        turn: half % 3 - 1,
        thrust: half % 4 === 0,
        fire: true,
        shoot: i % 60 === 0,
        jump: i === 1500,
        field: i === 1000 ? shapeField(0.5) : undefined
      };
    });
    inputs.forEach((input) => { game.step(DT, input); });
    return { game, inputs };
  };
  const { game, inputs } = play(1);
  assert.ok(game.score > 0, 'it got somewhere');
  const { seed, moves } = JSON.parse(JSON.stringify({ seed: game.seed, moves: inputs })) as { seed: number, moves: Input[] };
  const again = new Game(seed);
  moves.forEach((input) => { again.step(DT, input); });
  assert.deepEqual(JSON.stringify(again), JSON.stringify(game));
  assert.notEqual(JSON.stringify(play(2).game), JSON.stringify(game));
});

test('a step of no time only takes the input', () => {
  const game = quiet();
  Object.assign(game.ship, { vx: 100 });
  const { x } = game.ship;
  assert.deepEqual(types(game.step(0, { shoot: true, thrust: true })), ['fire']);
  assert.equal(game.shots.length, 1);
  assert.equal(game.ship.x, x);
});

test('the ship pushes the way it points, coasts on, and slows down', () => {
  const game = quiet();
  run(game, 0.5, { ...IDLE, thrust: true });
  const speed = -game.ship.vy;
  assert.ok(speed > 100);
  assert.equal(game.ship.vx, 0);
  run(game, 0.5, { ...IDLE, turn: 1 });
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
  assert.equal(distance({ x: 5, y: 300 }, { x: WIDTH - 5, y: 300 }, FIELD), 10);
});

test('only so many shots at once, until they run out', () => {
  const game = quiet();
  for (let i = 0; i < WEAPONS.gun.limit + 3; i++) {
    game.step(0, { shoot: true });
  }
  assert.equal(game.shots.length, WEAPONS.gun.limit);
  run(game, 1.2);
  assert.equal(game.shots.length, 0);
  game.step(0, { shoot: true });
  assert.equal(game.shots.length, 1);
});

test('rocks split in two, twice, for more points each time', () => {
  for (const [size, left] of [['large', ['medium', 'medium']], ['medium', ['small', 'small']], ['small', []]] as const) {
    const game = quiet();
    game.rocks = [rock(size, WIDTH / 2, HEIGHT / 2 - 100)];
    game.step(0, { shoot: true });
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
  game.step(0, { shoot: true });
  assert.ok(types(run(game, 0.3)).includes('extra'));
  assert.equal(game.ships, SHIPS + 1);
});

test('each wave has more rocks, up to a point, and none start on the ship', () => {
  const game = new Game(3);
  const counts = [game.rocks.length];
  for (let i = 0; i < 5; i++) {
    game.rocks = [];
    Object.assign(game.ship as Ship, { x: 5, y: 5 });
    while (game.rocks.length === 0) {
      game.step(DT, IDLE);
    }
    assert.ok(game.rocks.every((rock) => distance(rock, game.ship as Ship, FIELD) > 150));
    counts.push(game.rocks.length);
  }
  assert.deepEqual(counts, [4, 6, 8, 10, 11, 11]);
});

test('hyperspace moves the ship, and sometimes destroys it', () => {
  let lost = 0;
  for (let seed = 0; seed < 200; seed++) {
    const game = quiet(seed);
    assert.deepEqual(types(game.step(DT, { jump: true })), ['jump']);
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
  shot.step(0, { shoot: true });
  run(shot, 0.3);
  assert.equal(shot.saucer, undefined);
  assert.equal(shot.score, 200);

  const crashed = quiet();
  crashed.saucer = saucer({ x: 25, y: 20 });
  assert.deepEqual(types(crashed.step(DT, IDLE)), ['rock', 'saucer']);
  assert.equal(crashed.score, 0);
});

test('spread fires a fan, two at a time, and the machine gun fires while held', () => {
  const spread = quiet();
  spread.take('spread');
  spread.step(0, { shoot: true });
  assert.equal(spread.shots.length, 5);
  run(spread, 0.2);
  spread.step(0, { shoot: true });
  run(spread, 0.2);
  spread.step(0, { shoot: true });
  assert.equal(spread.shots.length, 10);

  const machine = quiet();
  machine.take('machine');
  run(machine, 0.5, { ...IDLE, fire: true });
  assert.ok(machine.shots.length >= 4);
  const gun = quiet();
  run(gun, 0.5, { ...IDLE, fire: true });
  assert.equal(gun.shots.length, 0);
});

test('a laser goes through every rock in line, but not their pieces', () => {
  const game = quiet();
  game.take('laser');
  game.rocks = [rock('large', WIDTH / 2, HEIGHT / 2 - 100), { ...rock('large', WIDTH / 2, HEIGHT / 2 - 200), iron: true, hits: IRON_HITS }];
  game.step(0, { shoot: true });
  run(game, 0.3);
  assert.deepEqual(game.rocks.map(({ size }) => size), ['medium', 'medium', 'medium', 'medium']);
});

test('iron takes more hits, pays more, and breaks into plain rock', () => {
  const game = quiet();
  game.rocks = [{ ...rock('large', WIDTH / 2, HEIGHT / 2 - 100), iron: true, hits: IRON_HITS }];
  for (let hit = 1; hit <= IRON_HITS; hit++) {
    assert.equal(game.rocks.length, 1);
    game.step(0, { shoot: true });
    assert.ok(types(run(game, 0.2)).includes(hit < IRON_HITS ? 'dent' : 'rock'));
  }
  assert.equal(game.score, ROCKS.large.points * 3);
  assert.ok(game.rocks.every(({ iron }) => !iron));
});

test('a shield takes one hit, with a moment to get away', () => {
  const game = quiet();
  game.take('shield');
  game.rocks = [rock('small', WIDTH / 2, HEIGHT / 2), rock('small', WIDTH / 2, HEIGHT / 2)];
  assert.deepEqual(types(game.step(DT, IDLE)), ['shield', 'rock']);
  run(game, 1);
  assert.equal(game.ships, SHIPS);
  run(game, 0.5);
  assert.equal(game.ships, SHIPS - 1);
});

test('a saucer shot down leaves a powerup, which runs out', () => {
  const game = quiet();
  game.saucer = saucer({ size: 'small', x: WIDTH / 2, y: HEIGHT / 2 - 100 });
  game.step(0, { shoot: true });
  run(game, 0.3);
  assert.equal(game.drops.length, 2);
  game.drops = [{ ...game.drops[0], type: 'laser', x: game.ship.x, y: game.ship.y }];
  assert.ok(types(game.step(DT, IDLE)).includes('pickup'));
  assert.equal(game.weapon, 'laser');
  game.saucer = undefined;
  assert.ok(types(run(game, WEAPON_SECONDS + 0.1)).includes('expire'));
  assert.equal(game.weapon, 'gun');
});

test('iron rocks come from wave 3', () => {
  const game = new Game(3);
  const counts = [];
  for (let i = 0; i < 5; i++) {
    counts.push(game.rocks.filter(({ iron }) => iron).length);
    game.rocks = [];
    while (game.rocks.length === 0) {
      game.step(DT, IDLE);
    }
  }
  assert.deepEqual(counts, [0, 0, 1, 1, 2]);
});

test('another shape of field has the same area, and everything keeps its place in it', () => {
  const tall = shapeField(0.5);
  assert.ok(Math.abs(tall.width / tall.height - 0.5) < 1e-9);
  assert.ok(Math.abs(tall.width * tall.height - WIDTH * HEIGHT) < 1e-6);
  assert.ok(shapeField(0.01).width > 400);

  const game = quiet();
  game.rocks = [rock('small', WIDTH, HEIGHT / 4)];
  run(game, 0.1);
  game.step(0, { field: tall });
  assert.ok(distance(game.ship, { x: tall.width / 2, y: tall.height / 2 }, tall) < 1e-6);
  assert.ok(Math.abs(game.rocks[0].y - tall.height / 4) < 1e-6);
  assert.ok(game.safe > 0);
  Object.assign(game.ship, { y: tall.height - 1, vy: 200 });
  run(game, 0.05);
  assert.ok(game.ship.y < 20);
});
