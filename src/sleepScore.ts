import type { SleepNight, SleepStage } from './model';

export type SleepScoreLabel = 'Excellent' | 'Good' | 'Fair' | 'Poor';

export type SleepScoreParts = {
  duration: number;
  efficiency: number;
  architecture: number;
  continuity: number;
  endedInDeepSleep: boolean;
};

export type SleepScore = {
  score: number;
  label: SleepScoreLabel;
  endedInDeepSleep: boolean;
};

export type ScoredSleepNight = SleepNight & {
  score: number;
  scoreLabel: SleepScoreLabel;
  endedInDeepSleep: boolean;
  sleepDebtMinutes: number;
};

// Age is optional. Without it, the adult row below applies and the deep band stays 13% to 23%.
// These bands are heuristic, based on National Sleep Foundation duration ranges and the usual
// decline of deep sleep with age. They are not clinical.
export type SleepBands = {
  // Hours of sleep the person is assumed to need. Debt counts against this.
  needMinutes: number;
  // Hours asleep that score 100 on duration: from `plateauLow` to `plateauHigh`.
  plateauLow: number;
  plateauHigh: number;
  // Deep sleep as a share of minutes asleep that scores 100.
  deepLow: number;
  deepHigh: number;
};

const ADULT_BANDS: SleepBands = { needMinutes: 8 * 60, plateauLow: 7, plateauHigh: 9, deepLow: 13, deepHigh: 23 };

export function sleepBands(age?: number | null): SleepBands {
  if (age === null || age === undefined || !Number.isFinite(age)) return ADULT_BANDS;
  if (age < 18) return { needMinutes: 9 * 60, plateauLow: 8, plateauHigh: 10, deepLow: 13, deepHigh: 23 };
  if (age < 40) return ADULT_BANDS;
  if (age < 65) return { ...ADULT_BANDS, deepLow: 11, deepHigh: 21 };
  return { needMinutes: 7.5 * 60, plateauLow: 7, plateauHigh: 8, deepLow: 8, deepHigh: 18 };
}

// (hours, score) knots. The plateau runs from L to H, the short side falls 21, 30, and 30 points an hour
// below L, and the long side mirrors it above H. For L = 7 and H = 9 this is 0h, 4h, 5h, 6h, 7–9h, then out to 13h.
function durationKnots(bands: SleepBands): Array<[number, number]> {
  const low = bands.plateauLow;
  const high = bands.plateauHigh;
  return [
    [0, 0],
    [low - 3, 19],
    [low - 2, 49],
    [low - 1, 79],
    [low, 100],
    [high, 100],
    [high + 1, 79],
    [high + 2, 49],
    [high + 3, 19],
    [high + 4, 0],
  ];
}

export function durationScore(minutesAsleep: number, age?: number | null): number {
  return betweenKnots(minutesAsleep / 60, durationKnots(sleepBands(age)));
}

export function efficiencyScore(minutesAsleep: number, minutesInBed: number): number {
  if (minutesInBed <= 0) return 0;
  const percent = (minutesAsleep / minutesInBed) * 100;
  if (percent >= 90) return 100;
  if (percent <= 60) return 0;
  return ((percent - 60) / 30) * 100;
}

export function architectureScore(
  night: Pick<SleepNight, 'minutesAsleep' | 'minutesDeep' | 'minutesRem' | 'minutesLight'>,
  age?: number | null,
): number {
  if (night.minutesAsleep <= 0) return 0;
  const bands = sleepBands(age);
  const share = (minutes: number) => (minutes / night.minutesAsleep) * 100;
  const deep = bandScore(share(night.minutesDeep), bands.deepLow, bands.deepHigh);
  const rem = bandScore(share(night.minutesRem), 20, 25);
  const light = bandScore(share(night.minutesLight), 50, 60);
  return deep * 0.45 + rem * 0.45 + light * 0.1;
}

export function continuityScore(minutesAwake: number, awakenings: number): number {
  const awake = falloff(minutesAwake, 20, 60);
  const wakes = falloff(awakenings, 1, 6);
  return (awake + wakes) / 2;
}

export function endedInDeepSleep(stages: SleepStage[]): boolean {
  for (let index = stages.length - 1; index >= 0; index -= 1) {
    const stage = stages[index];
    if (!stage || stage.stage === 'awake') continue;
    return stage.stage === 'deep';
  }
  return false;
}

export function sleepScoreParts(night: SleepNight, age?: number | null): SleepScoreParts {
  return {
    duration: durationScore(night.minutesAsleep, age),
    efficiency: efficiencyScore(night.minutesAsleep, night.minutesInBed),
    architecture: architectureScore(night, age),
    continuity: continuityScore(night.minutesAwake, night.awakenings),
    endedInDeepSleep: endedInDeepSleep(night.stages),
  };
}

export function scoreSleepNight(night: SleepNight, age?: number | null): SleepScore {
  const parts = sleepScoreParts(night, age);
  const weighted = (parts.duration * 0.3 + parts.efficiency * 0.25 + parts.architecture * 0.25 + parts.continuity * 0.15) / 0.95;
  const penalized = parts.endedInDeepSleep ? weighted - 5 : weighted;
  const score = clampScore(penalized);
  return { score, label: scoreLabel(score), endedInDeepSleep: parts.endedInDeepSleep };
}

// `debtResetAt` is when the person cleared their debt. Nights that started at or before it carry none.
export function annotateSleep(nights: SleepNight[], age?: number | null, debtResetAt?: string | null): ScoredSleepNight[] {
  const debt = new Map<SleepNight, number>();
  const need = sleepBands(age).needMinutes;
  const resetMs = debtResetAt ? Date.parse(debtResetAt) : Number.NaN;
  const ordered = [...nights].sort((left, right) => left.startedAt.localeCompare(right.startedAt));
  let balance = 0;
  for (const night of ordered) {
    if (Number.isFinite(resetMs) && Date.parse(night.startedAt) <= resetMs) {
      balance = 0;
      debt.set(night, 0);
      continue;
    }
    balance = Math.min(0, balance + night.minutesAsleep - need);
    debt.set(night, balance < 0 ? -balance : 0);
  }
  return nights.map((night) => {
    const scored = scoreSleepNight(night, age);
    return {
      ...night,
      score: scored.score,
      scoreLabel: scored.label,
      endedInDeepSleep: scored.endedInDeepSleep,
      sleepDebtMinutes: debt.get(night) ?? 0,
    };
  });
}

export function debtForNight(
  nights: SleepNight[],
  night: SleepNight,
  age?: number | null,
  debtResetAt?: string | null,
): number {
  const index = nights.indexOf(night);
  if (index < 0) {
    const resetMs = debtResetAt ? Date.parse(debtResetAt) : Number.NaN;
    if (Number.isFinite(resetMs) && Date.parse(night.startedAt) <= resetMs) return 0;
    return Math.max(0, sleepBands(age).needMinutes - night.minutesAsleep);
  }
  return annotateSleep(nights, age, debtResetAt)[index]?.sleepDebtMinutes ?? 0;
}

export function sleepDebtLabel(minutes: number): string {
  if (minutes <= 0) return 'No sleep debt';
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0) return `Debt ${rest}m`;
  if (rest === 0) return `Debt ${hours}h`;
  return `Debt ${hours}h ${rest}m`;
}

function bandScore(percent: number, low: number, high: number): number {
  if (percent >= low && percent <= high) return 100;
  const outside = percent < low ? low - percent : percent - high;
  return Math.max(0, 100 - outside * 5);
}

function falloff(value: number, fullUntil: number, zeroAt: number): number {
  if (value <= fullUntil) return 100;
  if (value >= zeroAt) return 0;
  return (100 * (zeroAt - value)) / (zeroAt - fullUntil);
}

function betweenKnots(hours: number, knots: Array<[number, number]>): number {
  const first = knots[0];
  const last = knots[knots.length - 1];
  if (!first || !last) return 0;
  if (hours <= first[0]) return first[1];
  if (hours >= last[0]) return last[1];
  for (let index = 1; index < knots.length; index += 1) {
    const left = knots[index - 1];
    const right = knots[index];
    if (!left || !right || hours > right[0]) continue;
    const span = right[0] - left[0];
    if (span <= 0) return right[1];
    const t = (hours - left[0]) / span;
    return left[1] + t * (right[1] - left[1]);
  }
  return last[1];
}

function clampScore(value: number): number {
  return Math.round(Math.min(100, Math.max(0, value)));
}

function scoreLabel(score: number): SleepScoreLabel {
  if (score >= 85) return 'Excellent';
  if (score >= 70) return 'Good';
  if (score >= 50) return 'Fair';
  return 'Poor';
}
