export type GoalKind = 'steps' | 'calories';

export type GoalSpec = {
  min: number;
  max: number;
  step: number;
  fallback: number;
};

export const GOAL_OPTIONS: Record<GoalKind, GoalSpec> = {
  steps: { min: 1000, max: 50000, step: 500, fallback: 10000 },
  calories: { min: 100, max: 3000, step: 50, fallback: 500 },
};

export const GOAL_MISS_HOUR = 21;

export type GoalNotice = {
  day: string;
  steps: boolean;
  calories: boolean;
};

export type GoalTotals = Record<GoalKind, number>;

export type GoalDecision = {
  hit: GoalKind[];
  scheduleMiss: GoalKind[];
  cancelMiss: GoalKind[];
  next: GoalNotice | null;
};

const KINDS: GoalKind[] = ['steps', 'calories'];

export function goalValues(kind: GoalKind): number[] {
  const { min, max, step } = GOAL_OPTIONS[kind];
  const values: number[] = [];
  for (let value = min; value <= max; value += step) values.push(value);
  return values;
}

// Snaps to the nearest step on the drum and keeps the result inside the range.
export function goalFrom(kind: GoalKind, value: unknown): number {
  const { min, max, step, fallback } = GOAL_OPTIONS[kind];
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  const snapped = min + Math.round((value - min) / step) * step;
  return Math.min(max, Math.max(min, snapped));
}

// A fraction from 0 to 1. Going past the goal still reads as a full lap.
export function goalProgress(value: number, goal: number): number {
  if (!Number.isFinite(value) || !Number.isFinite(goal) || goal <= 0) return 0;
  return Math.min(1, Math.max(0, value / goal));
}

export function goalDayKey(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

export function goalMissTime(now: Date): Date {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate(), GOAL_MISS_HOUR, 0, 0, 0);
}

const NOUN: Record<GoalKind, string> = { steps: 'step', calories: 'calorie' };

export function goalHitCopy(kind: GoalKind): { title: string; body: string } {
  return { title: 'Goal reached', body: `You hit your ${NOUN[kind]} target!` };
}

export function goalMissCopy(kind: GoalKind): { title: string; body: string } {
  return {
    title: 'Activity goal',
    body: `You didn't quite reach your ${NOUN[kind]} target today, let's give it another go tomorrow!`,
  };
}

// A goal that is reached notifies once that day and clears its evening reminder.
// A goal that is still open keeps a miss notice waiting for the evening hour.
// Turning the switch off clears everything that was waiting.
export function nextGoalNotice(
  previous: GoalNotice | null,
  totals: GoalTotals,
  goals: GoalTotals,
  enabled: boolean,
  now: Date,
): GoalDecision {
  if (!enabled) return { hit: [], scheduleMiss: [], cancelMiss: [...KINDS], next: previous };

  const day = goalDayKey(now);
  const state: GoalNotice = previous && previous.day === day ? { ...previous } : { day, steps: false, calories: false };
  const beforeEvening = now.getTime() < goalMissTime(now).getTime();

  const hit: GoalKind[] = [];
  const scheduleMiss: GoalKind[] = [];
  const cancelMiss: GoalKind[] = [];

  for (const kind of KINDS) {
    const met = totals[kind] >= goals[kind];
    if (met) {
      cancelMiss.push(kind);
      if (!state[kind]) {
        hit.push(kind);
        state[kind] = true;
      }
      continue;
    }
    // Reached earlier today and the goal was raised afterwards: no miss notice.
    if (state[kind] || !beforeEvening) {
      cancelMiss.push(kind);
      continue;
    }
    scheduleMiss.push(kind);
  }

  return { hit, scheduleMiss, cancelMiss, next: state };
}
