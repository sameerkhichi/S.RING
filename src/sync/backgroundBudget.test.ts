import assert from 'node:assert/strict';
import test, { beforeEach } from 'node:test';

import {
  WAKE_STALE_MS,
  backgroundExpired,
  backgroundWakeRunning,
  beginBackgroundAttempt,
  endBackgroundAttempt,
  noteBackgroundExpired,
  resetBackgroundBudgetForTesting,
} from './backgroundBudget';

beforeEach(() => resetBackgroundBudgetForTesting());

test('a wake is running from its start until it ends', () => {
  assert.equal(backgroundWakeRunning(1000), false);
  beginBackgroundAttempt(1000);
  assert.equal(backgroundWakeRunning(2000), true);
  endBackgroundAttempt();
  assert.equal(backgroundWakeRunning(2000), false);
});

test('an expired wake still counts as running until it ends', () => {
  beginBackgroundAttempt(1000);
  noteBackgroundExpired();
  assert.equal(backgroundExpired(), true);
  assert.equal(backgroundWakeRunning(2000), true);
  endBackgroundAttempt();
  assert.equal(backgroundWakeRunning(2000), false);
});

test('overlapping wakes keep the foreground waiting until both end', () => {
  beginBackgroundAttempt(1000);
  beginBackgroundAttempt(1500);
  endBackgroundAttempt();
  assert.equal(backgroundWakeRunning(2000), true);
  endBackgroundAttempt();
  assert.equal(backgroundWakeRunning(2000), false);
});

test('a wake that never reports back stops blocking the foreground', () => {
  beginBackgroundAttempt(1000);
  assert.equal(backgroundWakeRunning(1000 + WAKE_STALE_MS - 1), true);
  assert.equal(backgroundWakeRunning(1000 + WAKE_STALE_MS), false);
});

test('a new wake clears the expired flag from the last one', () => {
  beginBackgroundAttempt(1000);
  noteBackgroundExpired();
  endBackgroundAttempt();
  beginBackgroundAttempt(5000);
  assert.equal(backgroundExpired(), false);
});

test('ending more often than beginning never goes negative', () => {
  endBackgroundAttempt();
  endBackgroundAttempt();
  beginBackgroundAttempt(1000);
  assert.equal(backgroundWakeRunning(1500), true);
});
