import AsyncStorage from '@react-native-async-storage/async-storage';

import {
  buildResilienceRecords,
  isResilienceRecord,
  mergeResilienceRecords,
  scoreResilienceRecords,
  withoutResilienceRange,
  type ResilienceRecord,
} from '../resilience';
import type { UploadPayload } from '../model';

const RESILIENCE_KEY = 'blescraper.resilience';

// One scored record per local day. They stay after the ring and the saved samples drop a day, so the
// 14-day window and the baselines do not shrink when old samples go.
export async function loadResilienceRecords(): Promise<ResilienceRecord[]> {
  const raw = await AsyncStorage.getItem(RESILIENCE_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? scoreResilienceRecords(parsed.filter(isResilienceRecord)) : [];
  } catch {
    return [];
  }
}

export async function saveResilienceRecords(records: ResilienceRecord[]): Promise<void> {
  await AsyncStorage.setItem(RESILIENCE_KEY, JSON.stringify(records));
}

// Recomputes the days the payload covers and keeps every stored day it no longer has.
export async function updateResilience(payload: UploadPayload, age: number | null): Promise<ResilienceRecord[]> {
  const merged = mergeResilienceRecords(await loadResilienceRecords(), buildResilienceRecords(payload, age));
  await saveResilienceRecords(merged);
  return merged;
}

export async function dropResilienceRange(startMs: number, endMs: number): Promise<ResilienceRecord[]> {
  const kept = withoutResilienceRange(await loadResilienceRecords(), startMs, endMs);
  await saveResilienceRecords(kept);
  return kept;
}
