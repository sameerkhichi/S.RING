import assert from 'node:assert/strict';
import test from 'node:test';

import {
  GOAL_OPTIONS,
  goalDayKey,
  goalFrom,
  goalHitCopy,
  goalMissCopy,
  goalMissTime,
  goalProgress,
  goalValues,
  nextGoalNotice,
  type GoalNotice,
} from './goalAlert';

const goals = { steps: 10000, calories: 500 };
const morning = new Date(2026, 10, 7, 9, 0, 0);
const afternoon = new Date(2026, 10, 7, 15, 30, 0);
const night = new Date(2026, 10, 7, 21, 30, 0);

test('goals snap to the drum and stay in range', () => {
  assert.equal(goalFrom('steps', undefined), 10000);
  assert.equal(goalFrom('steps', '8000'), 10000);
  assert.equal(goalFrom('steps', 8200), 8000);
  assert.equal(goalFrom('steps', 8250), 8500);
  assert.equal(goalFrom('steps', 10), GOAL_OPTIONS.steps.min);
  assert.equal(goalFrom('steps', 1e9), GOAL_OPTIONS.steps.max);
  assert.equal(goalFrom('calories', 520), 500);
  assert.equal(goalFrom('calories', Number.NaN), 500);
});

test('the drum lists every step from the minimum to the maximum', () => {
  const steps = goalValues('steps');
  assert.equal(steps[0], 1000);
  assert.equal(steps[steps.length - 1], 50000);
  assert.equal(steps.length, 99);
  const calories = goalValues('calories');
  assert.equal(calories[0], 100);
  assert.equal(calories[calories.length - 1], 3000);
  assert.equal(calories.length, 59);
  assert.ok(steps.includes(GOAL_OPTIONS.steps.fallback));
  assert.ok(calories.includes(GOAL_OPTIONS.calories.fallback));
});

test('progress stays between zero and one', () => {
  assert.equal(goalProgress(0, 10000), 0);
  assert.equal(goalProgress(2500, 10000), 0.25);
  assert.equal(goalProgress(25000, 10000), 1);
  assert.equal(goalProgress(-5, 10000), 0);
  assert.equal(goalProgress(10, 0), 0);
});

test('an open goal waits for the evening miss notice', () => {
  const decision = nextGoalNotice(null, { steps: 3000, calories: 120 }, goals, true, morning);
  assert.deepEqual(decision.hit, []);
  assert.deepEqual(decision.scheduleMiss, ['steps', 'calories']);
  assert.deepEqual(decision.cancelMiss, []);
  assert.deepEqual(decision.next, { day: goalDayKey(morning), steps: false, calories: false });
});

test('reaching a goal notifies once and clears its miss notice', () => {
  const first = nextGoalNotice(null, { steps: 10200, calories: 120 }, goals, true, afternoon);
  assert.deepEqual(first.hit, ['steps']);
  assert.deepEqual(first.cancelMiss, ['steps']);
  assert.deepEqual(first.scheduleMiss, ['calories']);
  assert.equal(first.next?.steps, true);

  const again = nextGoalNotice(first.next, { steps: 11000, calories: 120 }, goals, true, afternoon);
  assert.deepEqual(again.hit, []);
  assert.deepEqual(again.cancelMiss, ['steps']);
  assert.deepEqual(again.scheduleMiss, ['calories']);
});

test('both goals can be reached in the same sync', () => {
  const decision = nextGoalNotice(null, { steps: 12000, calories: 640 }, goals, true, afternoon);
  assert.deepEqual(decision.hit, ['steps', 'calories']);
  assert.deepEqual(decision.scheduleMiss, []);
});

test('a goal raised after it was reached does not schedule a miss', () => {
  const reached: GoalNotice = { day: goalDayKey(afternoon), steps: true, calories: false };
  const decision = nextGoalNotice(reached, { steps: 10500, calories: 100 }, { steps: 15000, calories: 500 }, true, afternoon);
  assert.deepEqual(decision.hit, []);
  assert.deepEqual(decision.cancelMiss, ['steps']);
  assert.deepEqual(decision.scheduleMiss, ['calories']);
});

test('a new day forgets yesterday', () => {
  const yesterday: GoalNotice = { day: '2026-11-06', steps: true, calories: true };
  const decision = nextGoalNotice(yesterday, { steps: 10100, calories: 90 }, goals, true, morning);
  assert.deepEqual(decision.hit, ['steps']);
  assert.deepEqual(decision.scheduleMiss, ['calories']);
  assert.deepEqual(decision.next, { day: goalDayKey(morning), steps: true, calories: false });
});

test('nothing is scheduled once the evening hour has passed', () => {
  const decision = nextGoalNotice(null, { steps: 3000, calories: 100 }, goals, true, night);
  assert.deepEqual(decision.scheduleMiss, []);
  assert.deepEqual(decision.cancelMiss, ['steps', 'calories']);
});

test('turning the switch off cancels waiting notices and sends none', () => {
  const previous: GoalNotice = { day: goalDayKey(afternoon), steps: false, calories: false };
  const decision = nextGoalNotice(previous, { steps: 20000, calories: 900 }, goals, false, afternoon);
  assert.deepEqual(decision.hit, []);
  assert.deepEqual(decision.scheduleMiss, []);
  assert.deepEqual(decision.cancelMiss, ['steps', 'calories']);
  assert.equal(decision.next, previous);
});

test('the miss notice is set for 9 PM local time', () => {
  const when = goalMissTime(afternoon);
  assert.equal(when.getHours(), 21);
  assert.equal(when.getMinutes(), 0);
  assert.equal(when.getDate(), afternoon.getDate());
});

test('the copy names the goal', () => {
  assert.equal(goalHitCopy('steps').body, 'You hit your step target!');
  assert.equal(goalHitCopy('calories').body, 'You hit your calorie target!');
  assert.equal(
    goalMissCopy('steps').body,
    "You didn't quite reach your step target today, let's give it another go tomorrow!",
  );
  assert.equal(
    goalMissCopy('calories').body,
    "You didn't quite reach your calorie target today, let's give it another go tomorrow!",
  );
});
