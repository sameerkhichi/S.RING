import { stressDayKey, stressHistoryDays, type MetricSample, type UploadPayload } from './model';
import { scoreSleepNight } from './sleepScore';

// Resilience estimates how well recovery offsets stress over the last 14 days. Oura's own model is
// not published, so this is an approximation from what the ring stores: its stress estimate, heart
// rate, HRV, steps and sleep stages. Every number below is heuristic and not clinical.

export type ResilienceLevel = 'Limited' | 'Adequate' | 'Solid' | 'Strong' | 'Exceptional';
export type RecoveryLevel = 'Pay attention' | 'Fair' | 'Good' | 'Optimal';

export const RESILIENCE_WINDOW_DAYS = 14;
export const MIN_COMPLETE_DAYS = 5;
export const MIN_WEAR_DAYS = 10;

const MIN_DAYTIME_SAMPLES = 6;
const STRESS_MODERATE = 50;
const RELAXED_MAX = 24;
const QUIET_STEPS = 20;
const RESTORATIVE_TARGET_SHARE = 0.35;
const SLOT_CAP_MS = 60 * 60 * 1000;
const LAST_SLOT_MS = 30 * 60 * 1000;
const QUARTER_MS = 15 * 60 * 1000;
const BASELINE_DAYS = 28;
const BASELINE_MIN_NIGHTS = 3;
const LOWEST_HEART_SAMPLES = 3;
const RECOVERY_INDEX_MIN_SAMPLES = 6;

// Weights of one day's value. Night is the largest share.
const WEIGHT_STRESS = 0.3;
const WEIGHT_DAY_RECOVERY = 0.2;
const WEIGHT_NIGHT_RECOVERY = 0.5;

export type ResilienceNight = {
  startedAt: string;
  endedAt: string;
  sleepScore: number;
  restingHr: number | null;
  hrvAverage: number | null;
  recoveryIndexPosition: number | null;
  recoveryIndexScore: number | null;
  // These two need a personal baseline, so scoring fills them in.
  restingHrScore: number | null;
  hrvScore: number | null;
  score: number | null;
};

export type ResilienceRecord = {
  key: string;
  // The ring gave something for this day or night. Ten of these are needed to trust the baselines.
  worn: boolean;
  daytimeSamples: number;
  stressAverage: number | null;
  stressLoad: number | null;
  stressScore: number | null;
  coveredMinutes: number;
  restorativeMinutes: number;
  daytimeRecovery: number | null;
  night: ResilienceNight | null;
  // Daytime recovery and night recovery blended, without stress.
  recovery: number | null;
  daily: number | null;
  // Daytime and a night that ended this day are both present.
  complete: boolean;
};

export type ResilienceComponents = {
  stress: number;
  daytimeRecovery: number;
  nightRecovery: number;
};

export type ResilienceReading = {
  score: number;
  level: ResilienceLevel;
  recovery: { score: number; level: RecoveryLevel };
  daysUsed: number;
  components: ResilienceComponents;
};

export type ResilienceStatus = {
  reading: ResilienceReading | null;
  completeDays: number;
  wearDays: number;
};

export type ResilienceWeekPoint = {
  key: string;
  value: number | null;
  level: ResilienceLevel | null;
  today: boolean;
};

export type ResilienceOverview = {
  current: ResilienceStatus;
  previous: ResilienceStatus;
  week: ResilienceWeekPoint[];
  change: 'up' | 'down' | 'steady' | null;
};

const LEVELS: ResilienceLevel[] = ['Limited', 'Adequate', 'Solid', 'Strong', 'Exceptional'];

export function resilienceLevel(score: number): ResilienceLevel {
  if (score < 40) return 'Limited';
  if (score < 55) return 'Adequate';
  if (score < 70) return 'Solid';
  if (score < 85) return 'Strong';
  return 'Exceptional';
}

export function recoveryLevel(score: number): RecoveryLevel {
  if (score < 50) return 'Pay attention';
  if (score < 70) return 'Fair';
  if (score < 85) return 'Good';
  return 'Optimal';
}

export function levelRank(level: ResilienceLevel): number {
  return LEVELS.indexOf(level);
}

export function addDays(key: string, delta: number): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key);
  if (!match) return null;
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]) + delta);
  return stressDayKey(date);
}

// Builds the measures for every local day the payload covers. Scores that depend on a personal
// baseline are left empty here. scoreResilienceRecords fills them in.
export function buildResilienceRecords(payload: UploadPayload | null, age: number | null = null): ResilienceRecord[] {
  if (!payload) return [];
  const sleep = payload.sleep ?? [];
  const dayStress = new Map(stressHistoryDays(payload.stress ?? [], sleep).map((day) => [day.key, day.samples]));
  const blocks = stepBlocks(payload.steps ?? []);
  const heart = heartSamples(payload.heartRate ?? []);
  const hrv = (payload.hrv ?? [])
    .filter((sample) => Number.isFinite(sample.value) && sample.value > 0 && Number.isFinite(Date.parse(sample.timestamp)))
    .map((sample) => ({ time: Date.parse(sample.timestamp), value: sample.value }))
    .sort((left, right) => left.time - right.time);

  const nights = new Map<string, (typeof sleep)[number]>();
  for (const night of sleep) {
    const end = Date.parse(night.endedAt);
    const start = Date.parse(night.startedAt);
    if (!Number.isFinite(end) || !Number.isFinite(start) || end <= start) continue;
    const key = stressDayKey(new Date(end));
    if (!key) continue;
    const existing = nights.get(key);
    if (!existing || night.minutesAsleep > existing.minutesAsleep) nights.set(key, night);
  }

  const worn = new Set<string>();
  for (const key of dayStress.keys()) worn.add(key);
  for (const key of nights.keys()) worn.add(key);
  for (const sample of heart) {
    const key = stressDayKey(new Date(sample.time));
    if (key) worn.add(key);
  }
  for (const sample of hrv) {
    const key = stressDayKey(new Date(sample.time));
    if (key) worn.add(key);
  }

  return [...worn]
    .sort((left, right) => left.localeCompare(right))
    .map((key) => {
      const day = daytimeMeasures(dayStress.get(key) ?? [], blocks);
      const night = nightMeasures(nights.get(key) ?? null, heart, hrv, age);
      return {
        key,
        worn: true,
        ...day,
        night,
        recovery: null,
        daily: null,
        complete: false,
      };
    });
}

type DaytimeMeasures = Pick<
  ResilienceRecord,
  | 'daytimeSamples'
  | 'stressAverage'
  | 'stressLoad'
  | 'stressScore'
  | 'coveredMinutes'
  | 'restorativeMinutes'
  | 'daytimeRecovery'
>;

function daytimeMeasures(samples: MetricSample[], blocks: Map<number, number>): DaytimeMeasures {
  if (samples.length < MIN_DAYTIME_SAMPLES) {
    return {
      daytimeSamples: samples.length,
      stressAverage: null,
      stressLoad: null,
      stressScore: null,
      coveredMinutes: 0,
      restorativeMinutes: 0,
      daytimeRecovery: null,
    };
  }
  const values = samples.map((sample) => sample.value);
  const average = mean(values);
  const heavy = (values.filter((value) => value >= STRESS_MODERATE).length / values.length) * 100;
  const load = 0.6 * average + 0.4 * heavy;

  let covered = 0;
  let restorative = 0;
  samples.forEach((sample, index) => {
    const time = Date.parse(sample.timestamp);
    const next = samples[index + 1];
    const span = next ? Math.min(Math.max(Date.parse(next.timestamp) - time, 0), SLOT_CAP_MS) : LAST_SLOT_MS;
    covered += span;
    if (sample.value > RELAXED_MAX) return;
    // A step block the ring never stored does not rule the sample out.
    const steps = blocks.get(Math.floor(time / QUARTER_MS));
    if (steps !== undefined && steps >= QUIET_STEPS) return;
    restorative += span;
  });
  const share = covered === 0 ? 0 : restorative / covered;

  return {
    daytimeSamples: samples.length,
    stressAverage: round1(average),
    stressLoad: round1(load),
    stressScore: round1(clamp(100 - load)),
    coveredMinutes: Math.round(covered / 60000),
    restorativeMinutes: Math.round(restorative / 60000),
    daytimeRecovery: round1(clamp((share / RESTORATIVE_TARGET_SHARE) * 100)),
  };
}

function nightMeasures(
  night: UploadPayload['sleep'][number] | null,
  heart: { time: number; value: number }[],
  hrv: { time: number; value: number }[],
  age: number | null,
): ResilienceNight | null {
  if (!night) return null;
  const start = Date.parse(night.startedAt);
  const end = Date.parse(night.endedAt);
  const inside = (time: number) => time >= start && time < end;
  const beats = heart.filter((sample) => inside(sample.time));
  const rates = beats.map((sample) => sample.value).sort((left, right) => left - right);
  const restingHr = rates.length >= LOWEST_HEART_SAMPLES ? mean(rates.slice(0, LOWEST_HEART_SAMPLES)) : null;

  let position: number | null = null;
  if (beats.length >= RECOVERY_INDEX_MIN_SAMPLES) {
    let lowest = beats[0];
    for (const beat of beats) if (beat.value < lowest.value) lowest = beat;
    position = clamp((lowest.time - start) / (end - start), 0, 1);
  }

  const hrvValues = hrv.filter((sample) => inside(sample.time)).map((sample) => sample.value);

  return {
    startedAt: night.startedAt,
    endedAt: night.endedAt,
    sleepScore: scoreSleepNight(night, age).score,
    restingHr: restingHr === null ? null : round1(restingHr),
    hrvAverage: hrvValues.length === 0 ? null : round1(mean(hrvValues)),
    recoveryIndexPosition: position === null ? null : round2(position),
    recoveryIndexScore: position === null ? null : round1(between(position, [[0.5, 100], [0.9, 0]])),
    restingHrScore: null,
    hrvScore: null,
    score: null,
  };
}

// Fills in everything that needs a baseline, the night score, the recovery blend, and the daily value.
// Baselines are the mean of earlier nights in the 28 days before, and need three of them.
export function scoreResilienceRecords(records: ResilienceRecord[]): ResilienceRecord[] {
  const ordered = [...records].sort((left, right) => left.key.localeCompare(right.key));
  return ordered.map((record, index) => {
    const earlier = ordered.slice(0, index).filter((item) => daysBetween(item.key, record.key) <= BASELINE_DAYS);
    const restBase = baseline(earlier.map((item) => item.night?.restingHr ?? null));
    const hrvBase = baseline(earlier.map((item) => item.night?.hrvAverage ?? null));

    let night: ResilienceNight | null = null;
    if (record.night) {
      const restingHrScore =
        record.night.restingHr !== null && restBase !== null
          ? round1(between(record.night.restingHr - restBase, [[-3, 100], [0, 75], [6, 0]]))
          : null;
      const hrvScore =
        record.night.hrvAverage !== null && hrvBase !== null
          ? round1(between(record.night.hrvAverage / hrvBase, [[0.7, 0], [1, 75], [1.1, 100]]))
          : null;
      const parts = [record.night.sleepScore, restingHrScore, hrvScore, record.night.recoveryIndexScore].filter(
        (part): part is number => part !== null,
      );
      night = { ...record.night, restingHrScore, hrvScore, score: round1(mean(parts)) };
    }

    const stressScore = record.stressScore;
    const dayRecovery = record.daytimeRecovery;
    const nightScore = night?.score ?? null;
    const complete = stressScore !== null && dayRecovery !== null && nightScore !== null;
    const recovery =
      dayRecovery !== null && nightScore !== null
        ? round1((WEIGHT_DAY_RECOVERY * dayRecovery + WEIGHT_NIGHT_RECOVERY * nightScore) / (WEIGHT_DAY_RECOVERY + WEIGHT_NIGHT_RECOVERY))
        : null;
    const daily = complete
      ? round1(WEIGHT_STRESS * stressScore + WEIGHT_DAY_RECOVERY * dayRecovery + WEIGHT_NIGHT_RECOVERY * nightScore)
      : null;
    return { ...record, night, recovery, daily, complete };
  });
}

// Stored days stay when the ring and the saved samples no longer have them. A fresh day replaces its stored copy.
export function mergeResilienceRecords(stored: ResilienceRecord[], fresh: ResilienceRecord[]): ResilienceRecord[] {
  const byKey = new Map<string, ResilienceRecord>();
  for (const record of stored) byKey.set(record.key, record);
  for (const record of fresh) byKey.set(record.key, record);
  return scoreResilienceRecords([...byKey.values()]);
}

// Drops every stored day the range touches. A day that still has samples is rebuilt from them on the next save.
export function withoutResilienceRange(records: ResilienceRecord[], startMs: number, endMs: number): ResilienceRecord[] {
  return records.filter((record) => {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(record.key);
    if (!match) return true;
    const first = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3])).getTime();
    const next = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]) + 1).getTime();
    return !(first <= endMs && next > startMs);
  });
}

export function isResilienceRecord(value: unknown): value is ResilienceRecord {
  if (!value || typeof value !== 'object') return false;
  const record = value as ResilienceRecord;
  const numberOrNull = (field: unknown) => field === null || typeof field === 'number';
  return (
    typeof record.key === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(record.key) &&
    typeof record.worn === 'boolean' &&
    typeof record.complete === 'boolean' &&
    typeof record.daytimeSamples === 'number' &&
    typeof record.coveredMinutes === 'number' &&
    typeof record.restorativeMinutes === 'number' &&
    numberOrNull(record.stressAverage) &&
    numberOrNull(record.stressLoad) &&
    numberOrNull(record.stressScore) &&
    numberOrNull(record.daytimeRecovery) &&
    numberOrNull(record.recovery) &&
    numberOrNull(record.daily) &&
    (record.night === null ||
      (typeof record.night === 'object' &&
        typeof record.night.sleepScore === 'number' &&
        typeof record.night.startedAt === 'string' &&
        typeof record.night.endedAt === 'string'))
  );
}

// The 14 local days ending on `endKey`, recent days weighted more, 14 for the newest down to 1.
export function resilienceStatus(records: ResilienceRecord[], endKey: string): ResilienceStatus {
  const byKey = new Map(records.map((record) => [record.key, record]));
  const wearDays = records.filter((record) => record.worn && record.key <= endKey).length;
  let weight = 0;
  let total = 0;
  let recoveryTotal = 0;
  let stress = 0;
  let dayRecovery = 0;
  let nightRecovery = 0;
  let used = 0;

  for (let ago = 0; ago < RESILIENCE_WINDOW_DAYS; ago += 1) {
    const key = addDays(endKey, -ago);
    const record = key ? byKey.get(key) : undefined;
    if (!record || !record.complete || record.daily === null || record.recovery === null) continue;
    const w = RESILIENCE_WINDOW_DAYS - ago;
    weight += w;
    used += 1;
    total += w * record.daily;
    recoveryTotal += w * record.recovery;
    stress += w * (record.stressScore ?? 0);
    dayRecovery += w * (record.daytimeRecovery ?? 0);
    nightRecovery += w * (record.night?.score ?? 0);
  }

  if (used < MIN_COMPLETE_DAYS || wearDays < MIN_WEAR_DAYS) {
    return { reading: null, completeDays: used, wearDays };
  }
  const score = Math.round(total / weight);
  const recovery = Math.round(recoveryTotal / weight);
  return {
    completeDays: used,
    wearDays,
    reading: {
      score,
      level: resilienceLevel(score),
      recovery: { score: recovery, level: recoveryLevel(recovery) },
      daysUsed: used,
      components: {
        stress: Math.round(stress / weight),
        daytimeRecovery: Math.round(dayRecovery / weight),
        nightRecovery: Math.round(nightRecovery / weight),
      },
    },
  };
}

// The status as of every stored day that has a reading, for the month grid.
export function resilienceHistory(records: ResilienceRecord[]): { key: string; reading: ResilienceReading }[] {
  const days: { key: string; reading: ResilienceReading }[] = [];
  for (const record of records) {
    const reading = resilienceStatus(records, record.key).reading;
    if (reading) days.push({ key: record.key, reading });
  }
  return days;
}

export function resilienceOverview(records: ResilienceRecord[], now = new Date()): ResilienceOverview {
  const todayKey = stressDayKey(now) ?? '';
  const yesterday = addDays(todayKey, -1) ?? todayKey;
  const current = resilienceStatus(records, todayKey);
  const previous = resilienceStatus(records, yesterday);
  const byKey = new Map(records.map((record) => [record.key, record]));

  const week: ResilienceWeekPoint[] = [];
  for (let ago = 6; ago >= 0; ago -= 1) {
    const key = addDays(todayKey, -ago);
    if (!key) continue;
    const value = byKey.get(key)?.daily ?? null;
    week.push({
      key,
      value: value === null ? null : Math.round(value),
      level: value === null ? null : resilienceLevel(value),
      today: ago === 0,
    });
  }

  let change: ResilienceOverview['change'] = null;
  if (current.reading && previous.reading) {
    const rank = levelRank(current.reading.level);
    const was = levelRank(previous.reading.level);
    change = rank > was ? 'up' : rank < was ? 'down' : 'steady';
  }
  return { current, previous, week, change };
}

export type ResilienceMonthScore = {
  level: ResilienceLevel;
  days: number;
};

// The most common rolling level that month. Ties go to the higher level.
export function resilienceMonthScore(
  history: { key: string; reading: ResilienceReading }[],
  year: number,
  month: number,
): ResilienceMonthScore | null {
  const prefix = `${year}-${String(month + 1).padStart(2, '0')}-`;
  const picked = history.filter((day) => day.key.startsWith(prefix));
  if (picked.length === 0) return null;
  const counts = new Map<ResilienceLevel, number>();
  for (const day of picked) counts.set(day.reading.level, (counts.get(day.reading.level) ?? 0) + 1);
  let best: ResilienceLevel = picked[0].reading.level;
  let bestCount = 0;
  for (const level of LEVELS) {
    const count = counts.get(level) ?? 0;
    if (count > bestCount || (count === bestCount && levelRank(level) > levelRank(best))) {
      best = level;
      bestCount = count;
    }
  }
  return { level: best, days: picked.length };
}

export function shortLevel(level: ResilienceLevel): string {
  if (level === 'Limited') return 'Lim';
  if (level === 'Adequate') return 'Adeq';
  if (level === 'Exceptional') return 'Exc';
  return level;
}

function stepBlocks(steps: UploadPayload['steps']): Map<number, number> {
  const blocks = new Map<number, number>();
  for (const block of steps) {
    const time = Date.parse(block.timestamp);
    if (!Number.isFinite(time) || !Number.isFinite(block.steps)) continue;
    const slot = Math.floor(time / QUARTER_MS);
    blocks.set(slot, (blocks.get(slot) ?? 0) + block.steps);
  }
  return blocks;
}

function heartSamples(samples: UploadPayload['heartRate']): { time: number; value: number }[] {
  return samples
    .filter((sample) => Number.isFinite(sample.bpm) && sample.bpm > 0 && Number.isFinite(Date.parse(sample.timestamp)))
    .map((sample) => ({ time: Date.parse(sample.timestamp), value: sample.bpm }))
    .sort((left, right) => left.time - right.time);
}

function baseline(values: (number | null)[]): number | null {
  const present = values.filter((value): value is number => value !== null);
  return present.length >= BASELINE_MIN_NIGHTS ? mean(present) : null;
}

function daysBetween(from: string, to: string): number {
  const a = parseKey(from);
  const b = parseKey(to);
  if (a === null || b === null) return Infinity;
  return Math.round((b - a) / (24 * 60 * 60 * 1000));
}

function parseKey(key: string): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key);
  return match ? Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])) : null;
}

// Linear between (x, score) knots, flat outside them. The x values rise from the first knot to the last.
function between(x: number, knots: [number, number][]): number {
  const first = knots[0];
  const last = knots[knots.length - 1];
  if (!first || !last) return 0;
  if (x <= first[0]) return first[1];
  if (x >= last[0]) return last[1];
  for (let index = 1; index < knots.length; index += 1) {
    const left = knots[index - 1];
    const right = knots[index];
    if (!left || !right || x > right[0]) continue;
    const t = (x - left[0]) / (right[0] - left[0]);
    return left[1] + t * (right[1] - left[1]);
  }
  return last[1];
}

function clamp(value: number, low = 0, high = 100): number {
  return Math.min(high, Math.max(low, value));
}

function mean(values: number[]): number {
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}
