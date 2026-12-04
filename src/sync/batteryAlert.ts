import type { BatteryReading } from '../model';

export const LOW_BATTERY_PERCENT = 15;
export const LOW_BATTERY_MIN_PERCENT = 5;
export const LOW_BATTERY_MAX_PERCENT = 50;
export const LOW_BATTERY_REMIND_HOURS = 4;
export const LOW_BATTERY_REMIND_MS = LOW_BATTERY_REMIND_HOURS * 60 * 60 * 1000;

export function batteryThresholdFrom(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return LOW_BATTERY_PERCENT;
  const percent = Math.round(value);
  if (percent < LOW_BATTERY_MIN_PERCENT) return LOW_BATTERY_MIN_PERCENT;
  if (percent > LOW_BATTERY_MAX_PERCENT) return LOW_BATTERY_MAX_PERCENT;
  return percent;
}

export type BatteryNotice = {
  level: number;
  notifiedAt: string;
};

export function batteryAlertCopy(battery: BatteryReading): { title: string; body: string } {
  return {
    title: 'Ring battery is low',
    body: battery.charging
      ? `The ring is at ${battery.level}% and charging.`
      : `The ring is at ${battery.level}%. Charge it soon.`,
  };
}

// A reading under the chosen percent notifies once, then again when the level falls
// or the reminder interval passes. A reading at or above that percent clears the memory.
export function nextBatteryNotice(
  battery: BatteryReading | null,
  previous: BatteryNotice | null,
  now: number,
  threshold = LOW_BATTERY_PERCENT,
): { notify: boolean; next: BatteryNotice | null } {
  const level = knownLevel(battery);
  if (level === null) return { notify: false, next: previous };
  if (level >= batteryThresholdFrom(threshold)) return { notify: false, next: null };

  const notifiedAt = previous ? Date.parse(previous.notifiedAt) : Number.NaN;
  const due = !previous || !Number.isFinite(notifiedAt) || now - notifiedAt >= LOW_BATTERY_REMIND_MS;
  const dropped = previous !== null && level < previous.level;
  if (!due && !dropped) return { notify: false, next: previous };

  return {
    notify: true,
    next: { level, notifiedAt: new Date(now).toISOString() },
  };
}

function knownLevel(battery: BatteryReading | null): number | null {
  if (!battery || !Number.isInteger(battery.level)) return null;
  if (battery.level < 0 || battery.level > 100) return null;
  return battery.level;
}
