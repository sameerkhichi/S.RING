import type { StepSample } from './model';

// Body profile. It stays on the phone. Weight and height are kept in metric, and the units the person
// typed are remembered only so the form reopens the same way. The calculations are written out in
// docs/S-RING.txt under "Body profile and calculations".

export type Sex = 'female' | 'male';
export type WeightUnit = 'kg' | 'lb';
export type HeightUnit = 'cm' | 'ftin';

export type BodyProfile = {
  // YYYY-MM-DD. Age is worked out from it, so it never goes stale.
  birthday: string | null;
  sex: Sex | null;
  weightKg: number | null;
  heightCm: number | null;
  weightUnit: WeightUnit;
  heightUnit: HeightUnit;
};

export const emptyProfile: BodyProfile = {
  birthday: null,
  sex: null,
  weightKg: null,
  heightCm: null,
  weightUnit: 'kg',
  heightUnit: 'cm',
};

export const MIN_AGE = 13;
export const MAX_AGE = 120;
export const MIN_WEIGHT_KG = 20;
export const MAX_WEIGHT_KG = 350;
export const MIN_HEIGHT_CM = 90;
export const MAX_HEIGHT_CM = 250;

const KG_PER_LB = 0.45359237;
const CM_PER_INCH = 2.54;
const MINUTES_PER_DAY = 24 * 60;

// Mifflin-St Jeor sex constant. Skipping sex uses the midpoint of the other two: (5 + -161) / 2.
const SEX_CONSTANT: Record<Sex, number> = { male: 5, female: -161 };
const SEX_CONSTANT_UNKNOWN = -78;

// Stride as a share of height.
const STRIDE_FACTOR: Record<Sex, number> = { male: 0.415, female: 0.413 };
const STRIDE_FACTOR_UNKNOWN = 0.414;

// Net kcal for each kilogram of body weight over each kilometer walked.
const WALKING_KCAL_PER_KG_KM = 0.5;

export function lbToKg(pounds: number): number {
  return pounds * KG_PER_LB;
}

export function kgToLb(kilograms: number): number {
  return kilograms / KG_PER_LB;
}

export function feetInchesToCm(feet: number, inches: number): number {
  return (feet * 12 + inches) * CM_PER_INCH;
}

// Inches round to a tenth and carry into feet, so 71.99 inches reads 6 ft 0 in.
export function cmToFeetInches(cm: number): { feet: number; inches: number } {
  const totalInches = cm / CM_PER_INCH;
  let feet = Math.floor(totalInches / 12);
  let inches = Math.round((totalInches - feet * 12) * 10) / 10;
  if (inches >= 12) {
    feet += 1;
    inches = 0;
  }
  return { feet, inches };
}

export function weightInUnit(kg: number, unit: WeightUnit): number {
  return unit === 'lb' ? kgToLb(kg) : kg;
}

// One decimal at most, with no trailing zero.
export function formatNumber(value: number): string {
  return String(Math.round(value * 10) / 10);
}

export function weightKgFromInput(text: string, unit: WeightUnit): number | null {
  const value = decimalFrom(text);
  if (value === null) return null;
  const kg = unit === 'lb' ? lbToKg(value) : value;
  return kg >= MIN_WEIGHT_KG && kg <= MAX_WEIGHT_KG ? kg : null;
}

export function heightCmFromCm(text: string): number | null {
  const value = decimalFrom(text);
  if (value === null) return null;
  return inHeightRange(value) ? value : null;
}

export function heightCmFromFeetInches(feetText: string, inchesText: string): number | null {
  const feet = decimalFrom(feetText);
  const inches = inchesText.trim() === '' ? 0 : decimalFrom(inchesText);
  if (feet === null || inches === null || inches >= 12) return null;
  const cm = feetInchesToCm(feet, inches);
  return inHeightRange(cm) ? cm : null;
}

function inHeightRange(cm: number): boolean {
  return cm >= MIN_HEIGHT_CM && cm <= MAX_HEIGHT_CM;
}

function decimalFrom(text: string): number | null {
  const trimmed = text.trim().replace(',', '.');
  if (!/^\d+(\.\d+)?$/.test(trimmed)) return null;
  const value = Number(trimmed);
  return Number.isFinite(value) ? value : null;
}

// Strict YYYY-MM-DD for a real date that is not in the future and gives an age from 13 to 120.
// Returns the same text on success, so a caller can store it.
export function parseBirthday(text: string, now = new Date()): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return null;
  const clean = `${match[1]}-${match[2]}-${match[3]}`;
  const age = completedYears(year, month, day, now);
  if (age < MIN_AGE || age > MAX_AGE) return null;
  return clean;
}

// Completed years from the birthday to the phone's local date.
export function ageOn(birthday: string | null | undefined, now = new Date()): number | null {
  if (!birthday) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(birthday);
  if (!match) return null;
  const age = completedYears(Number(match[1]), Number(match[2]), Number(match[3]), now);
  return age >= 0 ? age : null;
}

function completedYears(year: number, month: number, day: number, now: Date): number {
  let years = now.getFullYear() - year;
  const beforeBirthday = now.getMonth() + 1 < month || (now.getMonth() + 1 === month && now.getDate() < day);
  if (beforeBirthday) years -= 1;
  return years;
}

export function profileFrom(value: unknown, now = new Date()): BodyProfile {
  if (!value || typeof value !== 'object') return emptyProfile;
  const raw = value as Partial<Record<keyof BodyProfile, unknown>>;
  const weight = raw.weightKg;
  const height = raw.heightCm;
  return {
    birthday: typeof raw.birthday === 'string' ? parseBirthday(raw.birthday, now) : null,
    sex: raw.sex === 'female' || raw.sex === 'male' ? raw.sex : null,
    weightKg:
      typeof weight === 'number' && Number.isFinite(weight) && weight >= MIN_WEIGHT_KG && weight <= MAX_WEIGHT_KG
        ? weight
        : null,
    heightCm:
      typeof height === 'number' && Number.isFinite(height) && inHeightRange(height) ? height : null,
    weightUnit: raw.weightUnit === 'lb' ? 'lb' : 'kg',
    heightUnit: raw.heightUnit === 'ftin' ? 'ftin' : 'cm',
  };
}

export type ProfileField = 'birthday' | 'weight' | 'height';

export function missingFields(profile: BodyProfile, now = new Date()): ProfileField[] {
  const missing: ProfileField[] = [];
  if (ageOn(profile.birthday, now) === null) missing.push('birthday');
  if (profile.weightKg === null) missing.push('weight');
  if (profile.heightCm === null) missing.push('height');
  return missing;
}

export function profileComplete(profile: BodyProfile, now = new Date()): boolean {
  return missingFields(profile, now).length === 0;
}

// kcal per day at rest. Needs birthday, weight, and height.
export function restingCaloriesPerDay(profile: BodyProfile, now = new Date()): number | null {
  const age = ageOn(profile.birthday, now);
  if (age === null || profile.weightKg === null || profile.heightCm === null) return null;
  const sex = profile.sex ? SEX_CONSTANT[profile.sex] : SEX_CONSTANT_UNKNOWN;
  return 10 * profile.weightKg + 6.25 * profile.heightCm - 5 * age + sex;
}

// The part of the day that has gone by on the phone's clock, as a fraction from 0 to 1.
export function dayFraction(now: Date): number {
  const minutes = now.getHours() * 60 + now.getMinutes() + now.getSeconds() / 60;
  return Math.min(1, Math.max(0, minutes / MINUTES_PER_DAY));
}

export function strideMeters(profile: BodyProfile): number | null {
  if (profile.heightCm === null) return null;
  const factor = profile.sex ? STRIDE_FACTOR[profile.sex] : STRIDE_FACTOR_UNKNOWN;
  return (profile.heightCm / 100) * factor;
}

export type BlockEnergy = {
  activeCalories: number;
  distanceMeters: number;
};

// Distance comes from height. Active calories come from weight. Either one falls back to the ring's own number.
export function blockEnergy(sample: StepSample, profile: BodyProfile): BlockEnergy {
  const stride = strideMeters(profile);
  const distanceMeters = stride === null ? sample.distanceMeters : sample.steps * stride;
  const activeCalories =
    profile.weightKg === null
      ? sample.calories
      : WALKING_KCAL_PER_KG_KM * profile.weightKg * (distanceMeters / 1000);
  return { activeCalories, distanceMeters };
}

export type DayEnergy = {
  // Corrected where the profile allows it. These are not rounded.
  activeCalories: number;
  distanceMeters: number;
  // Null until birthday, weight, and height are set.
  restingCalories: number | null;
  totalCalories: number | null;
  // True when a weight or a height changed the ring's numbers.
  personalized: boolean;
};

// Samples are one local day. The current day only counts the resting burn so far.
export function dayEnergy(samples: StepSample[], profile: BodyProfile, wholeDay: boolean, now = new Date()): DayEnergy {
  let activeCalories = 0;
  let distanceMeters = 0;
  for (const sample of samples) {
    if (!Number.isFinite(sample.steps) || !Number.isFinite(sample.calories) || !Number.isFinite(sample.distanceMeters)) {
      continue;
    }
    const block = blockEnergy(sample, profile);
    activeCalories += block.activeCalories;
    distanceMeters += block.distanceMeters;
  }
  const perDay = restingCaloriesPerDay(profile, now);
  const restingCalories = perDay === null ? null : wholeDay ? perDay : perDay * dayFraction(now);
  return {
    activeCalories,
    distanceMeters,
    restingCalories,
    totalCalories: restingCalories === null ? null : restingCalories + activeCalories,
    personalized: profile.weightKg !== null || profile.heightCm !== null,
  };
}

export type TodayEnergy = {
  active: number;
  resting: number | null;
  total: number | null;
  distanceMeters: number;
  personalized: boolean;
};

export function localDayKey(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

export function isLocalDay(timestamp: string, key: string): boolean {
  const date = new Date(timestamp);
  return !Number.isNaN(date.getTime()) && localDayKey(date) === key;
}

export function todayEnergy(steps: StepSample[], profile: BodyProfile, now = new Date()): TodayEnergy {
  const key = localDayKey(now);
  const today = steps.filter((sample) => isLocalDay(sample.timestamp, key));
  const energy = dayEnergy(today, profile, false, now);
  return {
    active: energy.activeCalories,
    resting: energy.restingCalories,
    total: energy.totalCalories,
    distanceMeters: energy.distanceMeters,
    personalized: energy.personalized,
  };
}

// The day keys use the phone's local date, so a day before today is a whole day of resting burn.
export function energyForDay(samples: StepSample[], key: string, profile: BodyProfile, now = new Date()): DayEnergy {
  return dayEnergy(samples, profile, key !== localDayKey(now), now);
}
