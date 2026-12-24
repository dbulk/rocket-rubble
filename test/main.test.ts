import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import { test } from 'node:test';
import { isRunning, look, press, wait } from './browser.ts';
import type { Game } from '../src/game.ts';

// Vite turns an imported picture into its address, and node can't
registerHooks({
  load: (url, context, next) => url.endsWith('.png')
    ? { format: 'module', source: 'export default "";', shortCircuit: true }
    : next(url, context)
});
await import('../src/main.ts'); // once there's a browser for it

type Rocket = HTMLElement & { game: Game, state: string };

function play (): Rocket {
  const element = document.createElement('rocket-rubble') as Rocket;
  document.body.replaceChildren(element);
  wait(1);
  look(element).click('Play');
  return element;
}

test('the start screen moves only while it shows on the page', () => {
  const element = document.createElement('rocket-rubble') as Rocket;
  document.body.replaceChildren(element);
  assert.equal(look(element).title, 'Rocket Rubble');
  assert.equal(isRunning(), true);
  element.remove();
  assert.equal(isRunning(), false);
  document.body.append(element);
  assert.equal(isRunning(), true);
  look(element).click('Play');
  press('p');
  assert.equal(isRunning(), false);
});

test('Space fires, and everything stops while it is paused', () => {
  const element = play();
  press(' ', 'Space');
  wait(0.1);
  const [shot] = element.game.shots;
  assert.equal(shot.from, 'ship');
  press('p');
  assert.equal(element.state, 'paused');
  assert.equal(isRunning(), false);
  const { y } = shot;
  wait(1);
  assert.equal(shot.y, y);
  press('Escape');
  wait(2.9);
  assert.equal(shot.y, y, 'not before the count is over');
  wait(0.2);
  assert.notEqual(shot.y, y);
});

test('the down arrow jumps', () => {
  const element = play();
  press('ArrowDown');
  wait(0.1);
  assert.equal(element.game.ship, undefined);
});

test('the last ship ends the game, and the next one starts afresh', () => {
  const element = play();
  const { game } = element;
  game.score = 120;
  game.ships = 1;
  const { ship } = game;
  assert.ok(ship !== undefined);
  game.rocks = [{ size: 'small', x: ship.x, y: ship.y, vx: 0, vy: 0, shape: 0, angle: 0, spin: 0, iron: false, hits: 1 }];
  wait(3);
  assert.equal(element.state, 'over');
  assert.equal(look(element).title, '220 points');
  wait(1);
  look(element).click('Play Again');
  assert.equal(element.state, 'playing');
  assert.equal(element.game.score, 0);
});

test('play counts in after a pause, and pausing again starts the count over', () => {
  const element = play();
  const count = element.shadowRoot?.querySelector<HTMLElement>('.count');
  assert.equal(count?.hidden, true, 'not for a new game');
  press('p');
  wait(1);
  look(element).click('Resume');
  assert.equal(element.state, 'counting');
  assert.equal(count.textContent, '3');
  wait(2.5);
  assert.equal(count.textContent, '1');
  press('p');
  assert.equal(element.state, 'paused');
  assert.equal(count.hidden, true);
  wait(5);
  assert.equal(element.state, 'paused');
  look(element).click('Resume');
  assert.equal(count.textContent, '3');
  wait(3.1);
  assert.equal(element.state, 'playing');
  assert.equal(count.hidden, true);
});

test('a key held through the count works from the start, but one pressed and let go does nothing', () => {
  const element = play();
  press('p');
  wait(1);
  look(element).click('Resume');
  press(' ', 'Space');
  document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', code: 'ArrowLeft', bubbles: true, composed: true }));
  const angle = element.game.ship?.angle;
  wait(2.9);
  assert.equal(element.game.ship?.angle, angle);
  wait(0.3);
  assert.notEqual(element.game.ship?.angle, angle);
  assert.equal(element.game.shots.length, 0);
  press('ArrowLeft'); // lets go
  element.remove();
});

test('scores and settings from earlier versions are still there', () => {
  for (const [key, saved] of [['mine', '[{"score":8250,"at":1766400000000}]'], ['best', '8250']]) {
    localStorage.clear();
    localStorage.setItem(`rocket-rubble:${key}`, saved);
    localStorage.setItem('rocket-rubble:muted', 'true');
    const element = document.createElement('rocket-rubble');
    document.body.replaceChildren(element);
    look(element).click('High Scores');
    assert.match(look(element).text, /8,250/, key);
    look(element).click('Sound: Off'); // throws if it isn't
  }
  localStorage.clear();
});
