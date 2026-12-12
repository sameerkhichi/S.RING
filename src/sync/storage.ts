import AsyncStorage from '@react-native-async-storage/async-storage';

import { debugLog } from '../ble/debugLog';
import { firmwareFrom, pendingFrom } from '../ble/ringSettings';
import { recordDiagnosticEvent } from '../diagnostics/testFlightDiagnostics';
import {
  defaultRingChecks,
  defaultSettings,
  isAccelSample,
  isMetricSample,
  isSleepNight,
  isVitalSpot,
  processedWindowFrom,
  RING_HEART_RATE_MINUTES,
  uploadModeFrom,
  wakeNoticeFrom,
  withoutImplausibleTimes,
  type AppSettings,
  type RingChecks,
  type UploadPayload,
} from '../model';
import { ageOn, profileFrom } from '../profile';
import { updateResilience } from './resilienceStore';
import {
  compactQueue,
  MAX_QUEUE_BYTES,
  parseStoredQueue,
  type PendingUpload,
} from './queue';
import { batteryThresholdFrom } from './batteryAlert';
import { goalFrom } from './goalAlert';
import { reportBattery, reportTemperature } from './notifyBattery';
import { reportGoals } from './notifyGoals';
import { emptyAutoSyncState, type AutoSyncState } from './schedule';

const SETTINGS_KEY = 'blescraper.settings';
const QUEUE_KEY = 'blescraper.queue';
const LAST_KEY = 'blescraper.lastPayload';
const AUTO_SYNC_KEY = 'blescraper.autoSync';

export async function loadSettings(): Promise<AppSettings> {
  const raw = await AsyncStorage.getItem(SETTINGS_KEY);
  if (!raw) return defaultSettings;
  const parsed = JSON.parse(raw) as Partial<AppSettings>;
  return {
    apiUrl: typeof parsed.apiUrl === 'string' ? parsed.apiUrl : '',
    apiKey: typeof parsed.apiKey === 'string' ? parsed.apiKey : '',
    ringId: typeof parsed.ringId === 'string' ? parsed.ringId : null,
    ringName: typeof parsed.ringName === 'string' ? parsed.ringName : null,
    autoSync: typeof parsed.autoSync === 'boolean' ? parsed.autoSync : true,
    factoryGestures: parsed.factoryGestures === true,
    ringChecks: ringChecksFrom(parsed.ringChecks),
    firmware: firmwareFrom(parsed.firmware),
    pendingFirmware: pendingFrom(parsed.pendingFirmware),
    uploadMode: uploadModeFrom(parsed.uploadMode),
    processedWindow: processedWindowFrom(parsed.processedWindow),
    wakeNotifications: typeof parsed.wakeNotifications === 'boolean' ? parsed.wakeNotifications : true,
    wakeNotice: wakeNoticeFrom(parsed.wakeNotice),
    lowBatteryPercent: batteryThresholdFrom(parsed.lowBatteryPercent),
    stepGoal: goalFrom('steps', parsed.stepGoal),
    calorieGoal: goalFrom('calories', parsed.calorieGoal),
    goalNotifications: typeof parsed.goalNotifications === 'boolean' ? parsed.goalNotifications : true,
    profile: profileFrom(parsed.profile),
    sleepDebtResetAt:
      typeof parsed.sleepDebtResetAt === 'string' && Number.isFinite(Date.parse(parsed.sleepDebtResetAt))
        ? parsed.sleepDebtResetAt
        : null,
  };
}

function heartRateMinutesFrom(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return RING_HEART_RATE_MINUTES;
  const minutes = Math.round(value);
  if (minutes < 1 || minutes > 255) return RING_HEART_RATE_MINUTES;
  return minutes;
}

function ringChecksFrom(value: unknown): RingChecks {
  if (!value || typeof value !== 'object') return defaultRingChecks;
  const checks = value as Partial<RingChecks>;
  return {
    heartRate: typeof checks.heartRate === 'boolean' ? checks.heartRate : true,
    heartRateMinutes: heartRateMinutesFrom(checks.heartRateMinutes),
    spo2: typeof checks.spo2 === 'boolean' ? checks.spo2 : true,
    stress: typeof checks.stress === 'boolean' ? checks.stress : true,
    hrv: typeof checks.hrv === 'boolean' ? checks.hrv : true,
  };
}

export async function saveSettings(settings: AppSettings): Promise<void> {
  await AsyncStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
}

export async function loadQueue(): Promise<PendingUpload[]> {
  const raw = await AsyncStorage.getItem(QUEUE_KEY);
  const parsed = parseStoredQueue(raw);
  if (parsed.oversizedBytes !== null) {
    const mb = (parsed.oversizedBytes / (1024 * 1024)).toFixed(1);
    await AsyncStorage.removeItem(QUEUE_KEY).catch(() => undefined);
    debugLog(`Cleared oversized upload queue (${mb} MB). Saved health history was kept.`);
    recordDiagnosticEvent('queue-reset', `Cleared ${mb} MB oversized queue`);
    return [];
  }
  if (parsed.corrupted) {
    await AsyncStorage.removeItem(QUEUE_KEY).catch(() => undefined);
    debugLog('Cleared unreadable upload queue. Saved health history was kept.');
    recordDiagnosticEvent('queue-reset', 'Cleared unreadable queue');
    return [];
  }
  if (parsed.compacted) {
    await saveQueue(parsed.queue).catch(() => undefined);
  }
  return parsed.queue;
}

export async function saveQueue(queue: PendingUpload[]): Promise<void> {
  const compacted = compactQueue(queue);
  if (compacted.length === 0) {
    await AsyncStorage.removeItem(QUEUE_KEY);
    return;
  }
  let json = JSON.stringify(compacted);
  if (json.length > MAX_QUEUE_BYTES && compacted.length > 1) {
    json = JSON.stringify(compacted.slice(-1));
  }
  if (json.length > MAX_QUEUE_BYTES) {
    const mb = (json.length / (1024 * 1024)).toFixed(1);
    await AsyncStorage.removeItem(QUEUE_KEY).catch(() => undefined);
    debugLog(`Skipped saving oversized upload queue (${mb} MB).`);
    recordDiagnosticEvent('queue-skip', `Skipped ${mb} MB queue write`);
    return;
  }
  await AsyncStorage.setItem(QUEUE_KEY, json);
}

export type StorageSizes = {
  queueBytes: number;
  lastPayloadBytes: number;
  resilienceBytes: number;
  debugLogBytes: number;
};

export async function getStorageSizes(): Promise<StorageSizes> {
  const [queueRaw, lastRaw, resilienceRaw, debugRaw] = await Promise.all([
    AsyncStorage.getItem(QUEUE_KEY).catch(() => null),
    AsyncStorage.getItem(LAST_KEY).catch(() => null),
    AsyncStorage.getItem('blescraper.resilience').catch(() => null),
    AsyncStorage.getItem('blescraper.debugLog').catch(() => null),
  ]);
  return {
    queueBytes: queueRaw?.length ?? 0,
    lastPayloadBytes: lastRaw?.length ?? 0,
    resilienceBytes: resilienceRaw?.length ?? 0,
    debugLogBytes: debugRaw?.length ?? 0,
  };
}

export async function loadLastPayload(): Promise<UploadPayload | null> {
  const raw = await AsyncStorage.getItem(LAST_KEY);
  if (!raw) return null;
  const parsed = JSON.parse(raw) as UploadPayload;
  return {
    ...parsed,
    spo2: typeof parsed.spo2 === 'number' ? parsed.spo2 : null,
    bodyTemperatureC: typeof parsed.bodyTemperatureC === 'number' ? parsed.bodyTemperatureC : null,
    vitalSpots: Array.isArray(parsed.vitalSpots) ? parsed.vitalSpots.filter(isVitalSpot) : [],
    accelerometer: isAccelSample(parsed.accelerometer) ? parsed.accelerometer : null,
    stress: Array.isArray(parsed.stress) ? withoutImplausibleTimes(parsed.stress.filter(isMetricSample)) : [],
    hrv: Array.isArray(parsed.hrv) ? withoutImplausibleTimes(parsed.hrv.filter(isMetricSample)) : [],
    sleep: Array.isArray(parsed.sleep) ? parsed.sleep.filter(isSleepNight) : [],
  };
}

export async function saveLastPayload(payload: UploadPayload): Promise<void> {
  await AsyncStorage.setItem(LAST_KEY, JSON.stringify(payload));
  const settings = await loadSettings();
  try {
    await updateResilience(payload, ageOn(settings.profile.birthday));
  } catch {
    // A failed resilience save must not stop the reading from being kept or its alerts from running.
  }
  await reportBattery(payload.battery, settings.lowBatteryPercent);
  await reportTemperature(payload.bodyTemperatureC);
  await reportGoals(payload.steps ?? [], settings);
}

export async function loadAutoSyncState(): Promise<AutoSyncState> {
  const raw = await AsyncStorage.getItem(AUTO_SYNC_KEY);
  if (!raw) return emptyAutoSyncState;
  const parsed = JSON.parse(raw) as Partial<AutoSyncState>;
  return {
    logsAt: timeOrNull(parsed.logsAt),
    vitalsAt: timeOrNull(parsed.vitalsAt),
    sleepAt: timeOrNull(parsed.sleepAt),
    failedAt: timeOrNull(parsed.failedAt),
    asleepAt: timeOrNull(parsed.asleepAt),
    uploadAt: timeOrNull(parsed.uploadAt),
  };
}

export async function saveAutoSyncState(state: AutoSyncState): Promise<void> {
  await AsyncStorage.setItem(AUTO_SYNC_KEY, JSON.stringify(state));
}

function timeOrNull(value: unknown): string | null {
  if (typeof value !== 'string' || !Number.isFinite(Date.parse(value))) return null;
  return value;
}
