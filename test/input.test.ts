import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Keys, Touches } from '../src/input.ts';

function touch (): { touches: Touches, log: string[] } {
  const log: string[] = [];
  return { log, touches: new Touches((code) => { log.push(`+${code}`); }, (code) => { log.push(`-${code}`); }) };
}

test('either key for a turn works, and both ways cancel out', () => {
  const keys = new Keys();
  assert.equal(keys.press('KeyA'), true);
  assert.equal(keys.controls.turn, -1);
  keys.press('ArrowRight');
  assert.equal(keys.controls.turn, 0);
  keys.releaseAll();
  assert.deepEqual(keys.controls, { turn: 0, thrust: false, fire: false });
  assert.equal(keys.press('KeyQ'), false);
});

test('each finger holds its own button', () => {
  const { touches, log } = touch();
  touches.down(1, 'ArrowLeft');
  touches.down(2, 'Space');
  touches.up(1);
  touches.up(2);
  assert.deepEqual(log, ['+ArrowLeft', '+Space', '-ArrowLeft', '-Space']);
});

test('a button stays down until the last finger leaves it', () => {
  const { touches, log } = touch();
  touches.down(1, 'ArrowUp');
  touches.down(2, 'ArrowUp');
  touches.up(1);
  assert.deepEqual(log, ['+ArrowUp', '+ArrowUp']);
  touches.up(2);
  assert.equal(log[2], '-ArrowUp');
});

test('a thumb slides between turns, but never onto anything else', () => {
  const { touches, log } = touch();
  touches.down(1, 'ArrowLeft');
  touches.move(1, undefined);
  touches.move(1, 'ArrowRight');
  assert.deepEqual(log, ['+ArrowLeft', '-ArrowLeft', '+ArrowRight']);
  touches.move(1, 'ArrowDown');
  touches.down(2, 'ArrowUp');
  touches.move(2, 'ArrowDown');
  assert.equal(log.length, 4);
});
