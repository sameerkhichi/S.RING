import { withoutImplausibleTimes, type UploadPayload } from '../model';

export const MAX_QUEUE_ITEMS = 24;
export const MAX_QUEUE_BYTES = 12 * 1024 * 1024;

export type PendingUpload = {
  id: string;
  createdAt: string;
  payload: UploadPayload;
};

export type ParsedQueueResult = {
  queue: PendingUpload[];
  oversizedBytes: number | null;
  corrupted: boolean;
  compacted: boolean;
};

export type FlushResult = {
  sent: number;
  remaining: PendingUpload[];
  error: string | null;
};

// Ids removed while a send is already running. flushQueue checks this before each post.
const droppedIds = new Set<string>();
let nextIdSequence = 0;

export function markDropped(id: string): void {
  droppedIds.add(id);
}

export function forgetDropped(id: string): void {
  droppedIds.delete(id);
}

function withoutDropped(queue: PendingUpload[]): PendingUpload[] {
  if (droppedIds.size === 0) return queue;
  return queue.filter((item) => !droppedIds.has(item.id));
}

// A full-sync or auto-sync payload carries stored history logs. Every newer snapshot already includes
// the merged history from earlier ones, so keeping multiple snapshots only multiplies memory and disk use.
export function isSnapshotPayload(payload: UploadPayload | null | undefined): boolean {
  if (!payload) return false;
  return (
    (payload.heartRate?.length ?? 0) > 0 ||
    (payload.steps?.length ?? 0) > 0 ||
    (payload.hrv?.length ?? 0) > 0 ||
    (payload.sleep?.length ?? 0) > 0 ||
    (payload.stress?.length ?? 0) > 1 ||
    (payload.vitalSpots?.length ?? 0) > 1
  );
}

// Keeps at most one full-history snapshot (the newest) alongside spot readings, capped to MAX_QUEUE_ITEMS.
export function compactQueue(queue: PendingUpload[]): PendingUpload[] {
  let latestSnapshotIndex = -1;
  for (let index = queue.length - 1; index >= 0; index -= 1) {
    if (isSnapshotPayload(queue[index]?.payload)) {
      latestSnapshotIndex = index;
      break;
    }
  }
  const deduplicated = queue.filter((item, index) => {
    if (!item?.payload) return false;
    if (!isSnapshotPayload(item.payload)) return true;
    return index === latestSnapshotIndex;
  });
  return deduplicated.length > MAX_QUEUE_ITEMS
    ? deduplicated.slice(deduplicated.length - MAX_QUEUE_ITEMS)
    : deduplicated;
}

export function parseStoredQueue(raw: string | null, maxBytes = MAX_QUEUE_BYTES): ParsedQueueResult {
  if (!raw) {
    return { queue: [], oversizedBytes: null, corrupted: false, compacted: false };
  }
  if (raw.length > maxBytes) {
    return { queue: [], oversizedBytes: raw.length, corrupted: false, compacted: false };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { queue: [], oversizedBytes: null, corrupted: true, compacted: false };
  }
  if (!Array.isArray(parsed)) {
    return { queue: [], oversizedBytes: null, corrupted: true, compacted: false };
  }
  // Waiting packets from the old stress reader carry samples dated 1970 through 2023.
  const sanitized = (parsed as PendingUpload[]).map((item) =>
    item?.payload
      ? {
          ...item,
          payload: {
            ...item.payload,
            stress: withoutImplausibleTimes(item.payload.stress),
            hrv: withoutImplausibleTimes(item.payload.hrv),
          },
        }
      : item,
  );
  const compacted = compactQueue(sanitized);
  return {
    queue: compacted,
    oversizedBytes: null,
    corrupted: false,
    compacted: compacted.length !== sanitized.length,
  };
}

export function enqueue(
  queue: PendingUpload[],
  payload: UploadPayload,
  now = new Date(),
): PendingUpload[] {
  const base = isSnapshotPayload(payload)
    ? queue.filter((item) => !isSnapshotPayload(item.payload))
    : queue;
  nextIdSequence += 1;
  const combined = [
    ...base,
    {
      id: `${now.getTime()}-${nextIdSequence}`,
      createdAt: now.toISOString(),
      payload,
    },
  ];
  return combined.length > MAX_QUEUE_ITEMS
    ? combined.slice(combined.length - MAX_QUEUE_ITEMS)
    : combined;
}

export function removeFromQueue(queue: PendingUpload[], id: string): PendingUpload[] {
  return queue.filter((item) => item.id !== id);
}

export async function flushQueue(
  queue: PendingUpload[],
  post: (payload: UploadPayload) => Promise<void>,
): Promise<FlushResult> {
  const remaining = [...queue];
  let sent = 0;

  while (remaining.length > 0) {
    if (droppedIds.has(remaining[0].id)) {
      remaining.shift();
      continue;
    }
    try {
      await post(remaining[0].payload);
      remaining.shift();
      sent += 1;
    } catch (error) {
      return {
        sent,
        remaining: withoutDropped(remaining),
        error: error instanceof Error ? error.message : 'Upload failed.',
      };
    }
  }

  return { sent, remaining: withoutDropped(remaining), error: null };
}
