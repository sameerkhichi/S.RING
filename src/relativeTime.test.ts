import assert from 'node:assert/strict';
import test from 'node:test';

import { formatAgo } from './relativeTime';

const now = Date.parse('2026-12-09T12:00:00.000Z');
const ago = (ms: number) => new Date(now - ms).toISOString();
const MIN = 60 * 1000;
const HOUR = 60 * MIN;

test('formatAgo reads recent times in minutes and hours', () => {
  assert.equal(formatAgo(ago(20 * 1000), now), 'just now');
  assert.equal(formatAgo(ago(5 * MIN), now), '5 min ago');
  assert.equal(formatAgo(ago(59 * MIN), now), '59 min ago');
  assert.equal(formatAgo(ago(HOUR), now), '1 hr ago');
  assert.equal(formatAgo(ago(5 * HOUR + 30 * MIN), now), '5 hr ago');
});

test('formatAgo reads older times in days', () => {
  assert.equal(formatAgo(ago(25 * HOUR), now), 'yesterday');
  assert.equal(formatAgo(ago(3 * 24 * HOUR), now), '3 days ago');
});

test('formatAgo treats a time slightly in the future as just now', () => {
  assert.equal(formatAgo(new Date(now + 2 * MIN).toISOString(), now), 'just now');
});

test('formatAgo returns null with nothing to show', () => {
  assert.equal(formatAgo(null, now), null);
  assert.equal(formatAgo('not a date', now), null);
});
