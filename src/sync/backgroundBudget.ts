let expired = false;
let inFlight = 0;
let lastBeganAt = 0;

// A wake that never reports back (iOS suspended it mid-run) must not block the
// foreground forever. iOS gives a wake well under this.
export const WAKE_STALE_MS = 3 * 60 * 1000;

export function beginBackgroundAttempt(now = Date.now()): void {
  expired = false;
  inFlight += 1;
  lastBeganAt = now;
}

export function endBackgroundAttempt(): void {
  inFlight = Math.max(0, inFlight - 1);
}

export function noteBackgroundExpired(): void {
  expired = true;
}

export function backgroundExpired(): boolean {
  return expired;
}

// True while a background wake is still using the ring. The foreground waits
// for it so the two do not open and close the same connection at once.
export function backgroundWakeRunning(now = Date.now()): boolean {
  return inFlight > 0 && now - lastBeganAt < WAKE_STALE_MS;
}

export function resetBackgroundBudgetForTesting(): void {
  expired = false;
  inFlight = 0;
  lastBeganAt = 0;
}
