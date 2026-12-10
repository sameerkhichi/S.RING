import assert from 'node:assert/strict';
import test from 'node:test';

import type { StepSample } from './model';
import {
  ageOn,
  blockEnergy,
  cmToFeetInches,
  dayFraction,
  emptyProfile,
  energyForDay,
  feetInchesToCm,
  heightCmFromCm,
  heightCmFromFeetInches,
  kgToLb,
  lbToKg,
  missingFields,
  parseBirthday,
  profileComplete,
  profileFrom,
  restingCaloriesPerDay,
  strideMeters,
  todayEnergy,
  weightKgFromInput,
  type BodyProfile,
} from './profile';

const now = new Date(2026, 10, 10, 12, 0, 0);

function profile(patch: Partial<BodyProfile> = {}): BodyProfile {
  return { ...emptyProfile, birthday: '1996-11-10', sex: 'male', weightKg: 70, heightCm: 180, ...patch };
}

function block(hours: number, steps: number, calories: number, distanceMeters: number, dayOffset = 0): StepSample {
  const date = new Date(now);
  date.setDate(date.getDate() + dayOffset);
  date.setHours(hours, 0, 0, 0);
  return { timestamp: date.toISOString(), steps, calories, distanceMeters };
}

test('pounds and kilograms convert both ways', () => {
  assert.ok(Math.abs(lbToKg(154) - 69.85322) < 1e-4);
  assert.ok(Math.abs(kgToLb(70) - 154.3236) < 1e-3);
  assert.ok(Math.abs(kgToLb(lbToKg(200)) - 200) < 1e-9);
});

test('feet and inches convert to centimeters and back', () => {
  assert.ok(Math.abs(feetInchesToCm(5, 10) - 177.8) < 1e-9);
  assert.deepEqual(cmToFeetInches(177.8), { feet: 5, inches: 10 });
  assert.deepEqual(cmToFeetInches(182.88), { feet: 6, inches: 0 });
  // 182.85 cm is 71.99 inches, so it carries to 6 ft 0 in rather than 5 ft 12 in.
  assert.deepEqual(cmToFeetInches(182.85), { feet: 6, inches: 0 });
});

test('weight and height inputs convert and stay inside their ranges', () => {
  assert.equal(weightKgFromInput('70', 'kg'), 70);
  assert.ok(Math.abs((weightKgFromInput('154', 'lb') ?? 0) - 69.85322) < 1e-4);
  assert.equal(weightKgFromInput('70,5', 'kg'), 70.5);
  assert.equal(weightKgFromInput('', 'kg'), null);
  assert.equal(weightKgFromInput('abc', 'kg'), null);
  assert.equal(weightKgFromInput('10', 'kg'), null);
  assert.equal(weightKgFromInput('400', 'kg'), null);
  assert.equal(weightKgFromInput('30', 'lb'), null);

  assert.equal(heightCmFromCm('180'), 180);
  assert.equal(heightCmFromCm('50'), null);
  assert.equal(heightCmFromCm('300'), null);
  assert.ok(Math.abs((heightCmFromFeetInches('5', '10') ?? 0) - 177.8) < 1e-9);
  assert.ok(Math.abs((heightCmFromFeetInches('6', '') ?? 0) - 182.88) < 1e-9);
  assert.equal(heightCmFromFeetInches('5', '12'), null);
  assert.equal(heightCmFromFeetInches('', '10'), null);
  assert.equal(heightCmFromFeetInches('1', '0'), null);
});

test('a birthday has to be a real date, not in the future, and between 13 and 120', () => {
  assert.equal(parseBirthday('1996-11-10', now), '1996-11-10');
  assert.equal(parseBirthday(' 1996-11-10 ', now), '1996-11-10');
  assert.equal(parseBirthday('1996-13-10', now), null);
  assert.equal(parseBirthday('1997-02-29', now), null);
  assert.equal(parseBirthday('2000-02-29', now), '2000-02-29');
  assert.equal(parseBirthday('10/11/1996', now), null);
  assert.equal(parseBirthday('2027-01-01', now), null);
  assert.equal(parseBirthday('2020-01-01', now), null);
  assert.equal(parseBirthday('2013-11-10', now), '2013-11-10');
  assert.equal(parseBirthday('2013-11-11', now), null);
  assert.equal(parseBirthday('1900-01-01', now), null);
});

test('age counts completed years from the local date', () => {
  assert.equal(ageOn('1996-11-10', now), 30);
  assert.equal(ageOn('1996-11-11', now), 29);
  assert.equal(ageOn('1996-11-09', now), 30);
  assert.equal(ageOn('2000-02-29', new Date(2026, 1, 28)), 25);
  assert.equal(ageOn('2000-02-29', new Date(2026, 2, 1)), 26);
  assert.equal(ageOn(null, now), null);
  assert.equal(ageOn('nope', now), null);
});

test('stored values that do not hold up are dropped', () => {
  assert.deepEqual(profileFrom(undefined, now), emptyProfile);
  assert.deepEqual(profileFrom('x', now), emptyProfile);
  assert.deepEqual(
    profileFrom(
      { birthday: '1996-11-10', sex: 'male', weightKg: 70, heightCm: 180, weightUnit: 'lb', heightUnit: 'ftin' },
      now,
    ),
    { birthday: '1996-11-10', sex: 'male', weightKg: 70, heightCm: 180, weightUnit: 'lb', heightUnit: 'ftin' },
  );
  assert.deepEqual(
    profileFrom({ birthday: '2999-01-01', sex: 'other', weightKg: -3, heightCm: 'tall', weightUnit: 'st' }, now),
    emptyProfile,
  );
});

test('missing fields name what the profile still needs', () => {
  assert.deepEqual(missingFields(emptyProfile, now), ['birthday', 'weight', 'height']);
  assert.deepEqual(missingFields(profile({ weightKg: null }), now), ['weight']);
  assert.equal(profileComplete(profile(), now), true);
  assert.equal(profileComplete(profile({ heightCm: null }), now), false);
  // Sex is optional.
  assert.equal(profileComplete(profile({ sex: null }), now), true);
});

test('resting energy follows Mifflin-St Jeor for each sex choice', () => {
  // 10 * 70 + 6.25 * 180 - 5 * 30 = 1675
  assert.equal(restingCaloriesPerDay(profile({ sex: 'male' }), now), 1680);
  assert.equal(restingCaloriesPerDay(profile({ sex: 'female' }), now), 1514);
  assert.equal(restingCaloriesPerDay(profile({ sex: null }), now), 1597);
  assert.equal(restingCaloriesPerDay(profile({ weightKg: null }), now), null);
  assert.equal(restingCaloriesPerDay(profile({ heightCm: null }), now), null);
  assert.equal(restingCaloriesPerDay(profile({ birthday: null }), now), null);
});

test('the day fraction runs from midnight to the end of the day', () => {
  assert.equal(dayFraction(new Date(2026, 10, 10, 0, 0, 0)), 0);
  assert.equal(dayFraction(new Date(2026, 10, 10, 12, 0, 0)), 0.5);
  assert.ok(Math.abs(dayFraction(new Date(2026, 10, 10, 23, 59, 59)) - 1) < 1e-3);
});

test('stride is a share of height that depends on sex', () => {
  assert.ok(Math.abs((strideMeters(profile({ sex: 'male' })) ?? 0) - 0.747) < 1e-9);
  assert.ok(Math.abs((strideMeters(profile({ sex: 'female' })) ?? 0) - 0.7434) < 1e-9);
  assert.ok(Math.abs((strideMeters(profile({ sex: null })) ?? 0) - 0.7452) < 1e-9);
  assert.equal(strideMeters(profile({ heightCm: null })), null);
});

test('a block uses height for distance and weight for calories, and falls back to the ring', () => {
  const sample = block(9, 1000, 40, 700);
  const full = blockEnergy(sample, profile({ sex: 'male' }));
  assert.ok(Math.abs(full.distanceMeters - 747) < 1e-9);
  // 0.5 * 70 * 0.747
  assert.ok(Math.abs(full.activeCalories - 26.145) < 1e-9);

  const weightOnly = blockEnergy(sample, profile({ heightCm: null }));
  assert.equal(weightOnly.distanceMeters, 700);
  assert.ok(Math.abs(weightOnly.activeCalories - 24.5) < 1e-9);

  const heightOnly = blockEnergy(sample, profile({ weightKg: null }));
  assert.ok(Math.abs(heightOnly.distanceMeters - 747) < 1e-9);
  assert.equal(heightOnly.activeCalories, 40);

  assert.deepEqual(blockEnergy(sample, emptyProfile), { activeCalories: 40, distanceMeters: 700 });
});

test('today adds the resting burn so far to the active calories', () => {
  const steps = [block(9, 1000, 40, 700), block(10, 1000, 40, 700), block(9, 5000, 500, 4000, -1)];
  const energy = todayEnergy(steps, profile({ sex: 'male' }), now);
  assert.ok(Math.abs(energy.active - 2 * 26.145) < 1e-9);
  assert.equal(energy.resting, 840);
  assert.ok(Math.abs((energy.total ?? 0) - (840 + 2 * 26.145)) < 1e-9);
  assert.ok(Math.abs(energy.distanceMeters - 1494) < 1e-9);
  assert.equal(energy.personalized, true);
});

test('without a full profile the total is empty and the ring numbers stand', () => {
  const steps = [block(9, 1000, 40, 700), block(10, 1000, 40, 700)];
  const energy = todayEnergy(steps, emptyProfile, now);
  assert.deepEqual(energy, { active: 80, resting: null, total: null, distanceMeters: 1400, personalized: false });

  const noBirthday = todayEnergy(steps, profile({ birthday: null }), now);
  assert.equal(noBirthday.total, null);
  assert.equal(noBirthday.personalized, true);
});

test('an earlier day gets the whole day of resting burn', () => {
  const yesterday = new Date(now);
  yesterday.setDate(yesterday.getDate() - 1);
  const key = `${yesterday.getFullYear()}-${String(yesterday.getMonth() + 1).padStart(2, '0')}-${String(yesterday.getDate()).padStart(2, '0')}`;
  const samples = [block(9, 1000, 40, 700, -1)];
  const past = energyForDay(samples, key, profile({ sex: 'male' }), now);
  assert.equal(past.restingCalories, 1680);
  assert.ok(Math.abs((past.totalCalories ?? 0) - (1680 + 26.145)) < 1e-9);

  const todayKey = `${now.getFullYear()}-11-10`;
  const today = energyForDay([block(9, 1000, 40, 700)], todayKey, profile({ sex: 'male' }), now);
  assert.equal(today.restingCalories, 840);
});
