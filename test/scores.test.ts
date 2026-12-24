import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

test('scores.json sets both limits, for a page to check scores by', () => {
  const { boards } = JSON.parse(readFileSync(new URL('../src/public/scores.json', import.meta.url), 'utf8')) as
    { boards: Record<string, { most: number, perSecond: number }> };
  assert.deepEqual(Object.keys(boards), ['main']);
  assert.ok(boards.main.most > 0 && boards.main.perSecond > 0);
});
