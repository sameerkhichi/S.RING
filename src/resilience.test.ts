import assert from 'node:assert/strict';
import test from 'node:test';

import { stressDayKey, type HeartRateSample, type MetricSample, type SleepNight, type StepSample, type UploadPayload } from './model';
import {
  addDays,
  buildResilienceRecords,
  mergeResilienceRecords,
  MIN_COMPLETE_DAYS,
  MIN_WEAR_DAYS,
  recoveryLevel,
  resilienceLevel,
  resilienceOverview,
  resilienceStatus,
  scoreResilienceRecords,
  withoutResilienceRange,
  type ResilienceRecord,
} from './resilience';

const now = new Date(2026, 10, 20, 15, 0, 0);

function at(dayOffset: number, hours: number, minutes = 0): string {
  const date = new Date(now);
  date.setDate(date.getDate() + dayOffset);
  date.setHours(hours, minutes, 0, 0);
  return date.toISOString();
}

function key(dayOffset: number): string {
  const date = new Date(now);
  date.setDate(date.getDate() + dayOffset);
  const day = stressDayKey(date);
  if (!day) throw new Error('missing day');
  return day;
}

function night(dayOffset: number, asleep = 420): SleepNight {
  const startedAt = at(dayOffset - 1, 22);
  const endedAt = at(dayOffset, 6);
  return {
    daysAgo: Math.max(0, -dayOffset),
    startedAt,
    endedAt,
    minutesAsleep: asleep,
    minutesInBed: 8 * 60,
    minutesLight: Math.round(asleep * 0.55),
    minutesDeep: Math.round(asleep * 0.18),
    minutesRem: Math.round(asleep * 0.22),
    minutesAwake: 30,
    minutesUnknown: 0,
    awakenings: 1,
    stages: [
      { stage: 'light', minutes: Math.round(asleep * 0.55), startedAt },
      { stage: 'deep', minutes: Math.round(asleep * 0.18), startedAt: at(dayOffset - 1, 23) },
      { stage: 'rem', minutes: Math.round(asleep * 0.22), startedAt: at(dayOffset, 2) },
      { stage: 'awake', minutes: 30, startedAt: at(dayOffset, 5, 30) },
    ],
    cycles: [],
  };
}

function daytimeStress(dayOffset: number, value: number): MetricSample[] {
  return [8, 9, 10, 11, 12, 13, 14, 15].map((hour) => ({ timestamp: at(dayOffset, hour), value }));
}

function quietSteps(dayOffset: number): StepSample[] {
  return [8, 9, 10, 11, 12, 13, 14, 15].map((hour) => ({
    timestamp: at(dayOffset, hour),
    steps: 5,
    calories: 1,
    distanceMeters: 4,
  }));
}

function overnightHeart(dayOffset: number, bpm: number): HeartRateSample[] {
  return [23, 0, 1, 2, 3, 4, 5].map((hour, index) => ({
    timestamp: hour >= 22 ? at(dayOffset - 1, hour) : at(dayOffset, hour),
    bpm: bpm + (index === 2 ? -4 : index),
  }));
}

function overnightHrv(dayOffset: number, value: number): MetricSample[] {
  return [23, 1, 3, 5].map((hour) => ({
    timestamp: hour >= 22 ? at(dayOffset - 1, hour) : at(dayOffset, hour),
    value,
  }));
}

function payloadForDays(days: number, patch?: (dayOffset: number) => Partial<{ stress: number; asleep: number }>): UploadPayload {
  const stress: MetricSample[] = [];
  const steps: StepSample[] = [];
  const heartRate: HeartRateSample[] = [];
  const hrv: MetricSample[] = [];
  const sleep: SleepNight[] = [];
  for (let ago = days - 1; ago >= 0; ago -= 1) {
    const dayOffset = -ago;
    const edit = patch?.(dayOffset) ?? {};
    stress.push(...daytimeStress(dayOffset, edit.stress ?? 20));
    steps.push(...quietSteps(dayOffset));
    heartRate.push(...overnightHeart(dayOffset, 52));
    hrv.push(...overnightHrv(dayOffset, 55));
    sleep.push(night(dayOffset, edit.asleep ?? 420));
  }
  return {
    source: 'colmi-r09',
    syncedAt: at(0, 15),
    ring: { id: 'ring', name: 'R09' },
    battery: null,
    realtimeHeartRate: null,
    spo2: null,
    bodyTemperatureC: null,
    vitalSpots: [],
    accelerometer: null,
    heartRate,
    steps,
    stress,
    hrv,
    sleep,
    warnings: [],
  };
}

test('levels follow the documented bands', () => {
  assert.equal(resilienceLevel(39), 'Limited');
  assert.equal(resilienceLevel(40), 'Adequate');
  assert.equal(resilienceLevel(54), 'Adequate');
  assert.equal(resilienceLevel(55), 'Solid');
  assert.equal(resilienceLevel(69), 'Solid');
  assert.equal(resilienceLevel(70), 'Strong');
  assert.equal(resilienceLevel(84), 'Strong');
  assert.equal(resilienceLevel(85), 'Exceptional');
  assert.equal(recoveryLevel(39), 'Limited');
  assert.equal(recoveryLevel(40), 'Adequate');
  assert.equal(recoveryLevel(54), 'Adequate');
  assert.equal(recoveryLevel(55), 'Solid');
  assert.equal(recoveryLevel(69), 'Solid');
  assert.equal(recoveryLevel(70), 'Strong');
  assert.equal(recoveryLevel(84), 'Strong');
  assert.equal(recoveryLevel(85), 'Exceptional');
});

test('daytime stress load and restorative minutes need six samples', () => {
  const thin: UploadPayload = {
    ...payloadForDays(1),
    stress: daytimeStress(0, 20).slice(0, 4),
  };
  const day = scoreResilienceRecords(buildResilienceRecords(thin)).find((record) => record.key === key(0));
  assert.ok(day);
  assert.equal(day.daytimeSamples, 4);
  assert.equal(day.stressScore, null);
  assert.equal(day.daytimeRecovery, null);
  assert.equal(day.complete, false);

  const full = scoreResilienceRecords(buildResilienceRecords(payloadForDays(1))).find((record) => record.key === key(0));
  assert.ok(full);
  assert.ok(full.daytimeSamples >= 6);
  assert.ok(full.stressScore !== null);
  assert.ok(full.daytimeRecovery !== null);
  assert.ok(full.stressLoad !== null && full.stressLoad < 40);
  assert.ok(full.restorativeMinutes > 0);
});

test('a high-stress quiet day still scores restorative time from relaxed samples', () => {
  const mixed = payloadForDays(1, () => ({ stress: 20 }));
  mixed.stress = [
    ...[8, 9, 10, 11].map((hour) => ({ timestamp: at(0, hour), value: 18 })),
    ...[12, 13, 14, 15].map((hour) => ({ timestamp: at(0, hour), value: 80 })),
  ];
  const day = scoreResilienceRecords(buildResilienceRecords(mixed)).find((record) => record.key === key(0));
  assert.ok(day);
  assert.ok(day.stressScore !== null && day.stressScore < 60);
  assert.ok(day.daytimeRecovery !== null && day.daytimeRecovery > 0);
  assert.ok(day.restorativeMinutes > 0);
  assert.ok(day.restorativeMinutes < day.coveredMinutes);
});

test('night recovery needs sleep and fills baselines after three earlier nights', () => {
  const early = scoreResilienceRecords(buildResilienceRecords(payloadForDays(2)));
  const first = early.find((record) => record.key === key(-1));
  assert.ok(first?.night);
  assert.equal(first?.night?.restingHrScore, null);
  assert.equal(first?.night?.hrvScore, null);
  assert.ok(first?.night?.score !== null);

  const later = scoreResilienceRecords(buildResilienceRecords(payloadForDays(5)));
  const fifth = later.find((record) => record.key === key(0));
  assert.ok(fifth?.night?.restingHrScore !== null);
  assert.ok(fifth?.night?.hrvScore !== null);
  assert.ok(fifth?.complete);
});

test('the 5 complete days and 10 wear days gates hold the reading back', () => {
  const short = scoreResilienceRecords(buildResilienceRecords(payloadForDays(8)));
  const blocked = resilienceStatus(short, key(0));
  assert.equal(blocked.reading, null);
  assert.ok(blocked.completeDays >= MIN_COMPLETE_DAYS || blocked.wearDays < MIN_WEAR_DAYS);

  const enough = scoreResilienceRecords(buildResilienceRecords(payloadForDays(12)));
  const open = resilienceStatus(enough, key(0));
  assert.ok(open.reading);
  assert.ok(open.completeDays >= MIN_COMPLETE_DAYS);
  assert.ok(open.wearDays >= MIN_WEAR_DAYS);
  assert.ok(open.reading.recovery.score >= 0);
  assert.ok(open.reading.components.stress >= 0);
});

test('one bad night moves the 14-day score only a little', () => {
  const steady = scoreResilienceRecords(buildResilienceRecords(payloadForDays(12)));
  const before = resilienceStatus(steady, key(0)).reading;
  assert.ok(before);

  const rough = scoreResilienceRecords(
    buildResilienceRecords(
      payloadForDays(12, (dayOffset) => (dayOffset === 0 ? { asleep: 180, stress: 80 } : { stress: 20, asleep: 420 })),
    ),
  );
  const after = resilienceStatus(rough, key(0)).reading;
  assert.ok(after);
  assert.ok(before.score - after.score < 12);
  assert.ok(after.score > 40);
});

test('recovery can stay high when stress is high', () => {
  const stressed = scoreResilienceRecords(
    buildResilienceRecords(payloadForDays(12, () => ({ stress: 75, asleep: 450 }))),
  );
  const reading = resilienceStatus(stressed, key(0)).reading;
  assert.ok(reading);
  assert.ok(reading.components.stress < 50);
  assert.ok(reading.recovery.score > reading.score);
});

test('was is the window ending yesterday', () => {
  const records = scoreResilienceRecords(buildResilienceRecords(payloadForDays(14)));
  const overview = resilienceOverview(records, now);
  assert.ok(overview.current.reading);
  assert.ok(overview.previous.reading);
  assert.equal(overview.week.length, 7);
  assert.equal(overview.week[6]?.today, true);
  assert.equal(overview.week[6]?.key, key(0));
});

test('stored days stay when fresh samples drop them, and a range delete removes them', () => {
  const stored = scoreResilienceRecords(buildResilienceRecords(payloadForDays(12)));
  const fresh = scoreResilienceRecords(buildResilienceRecords(payloadForDays(3)));
  const merged = mergeResilienceRecords(stored, fresh);
  assert.ok(merged.some((record) => record.key === key(-11)));
  assert.ok(merged.some((record) => record.key === key(0)));

  const start = new Date(now);
  start.setDate(start.getDate() - 3);
  start.setHours(0, 0, 0, 0);
  const end = new Date(now);
  end.setHours(23, 59, 59, 999);
  const kept = withoutResilienceRange(merged, start.getTime(), end.getTime());
  assert.equal(kept.some((record) => record.key === key(0)), false);
  assert.equal(kept.some((record) => record.key === key(-2)), false);
  assert.ok(kept.some((record) => record.key === key(-11)));
});

test('addDays moves a local calendar key', () => {
  assert.equal(addDays('2026-11-20', -1), '2026-11-19');
  assert.equal(addDays('2026-11-01', -1), '2026-10-31');
  assert.equal(addDays('bad', 1), null);
});

test('an incomplete day without a night does not count toward the window', () => {
  const payload = payloadForDays(12);
  payload.sleep = payload.sleep.filter((item) => stressDayKey(new Date(item.endedAt)) !== key(0));
  const records = scoreResilienceRecords(buildResilienceRecords(payload));
  const today = records.find((record: ResilienceRecord) => record.key === key(0));
  assert.ok(today);
  assert.equal(today.complete, false);
  assert.equal(today.night, null);
});
