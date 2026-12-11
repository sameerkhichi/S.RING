import { Platform } from 'react-native';

import { debugLog } from '../ble/debugLog';
import {
  LEAVE_OPEN_ARM_DELAY_SECONDS,
  LEAVE_OPEN_BODY,
  LEAVE_OPEN_CANCEL_DELAY_MS,
  LEAVE_OPEN_TITLE,
} from './leaveOpen';
import { ensureNotificationPermission, loadNotifications } from './notifyBattery';

export const LEAVE_OPEN_NOTIFICATION_ID = 'ring-leave-open';

let arming: Promise<void> = Promise.resolve();
let generation = 0;
let cancelTimer: ReturnType<typeof setTimeout> | null = null;

function clearCancelTimer(): void {
  if (cancelTimer !== null) {
    clearTimeout(cancelTimer);
    cancelTimer = null;
  }
}

// On iOS, arm schedules a 2s notification upon entering background and sets a 1.2s timer
// to cancel that pending request. If the app stays alive in the background (Home / app switch),
// the timer wins and no banner appears. If the user swipes it away first, the process dies,
// the cancel never runs, and iOS delivers the queued notification.
// Android handles swipe-away natively via MainActivity.onTaskRemoved.
export function armLeaveOpenNotice(): Promise<void> {
  if (Platform.OS !== 'ios') return Promise.resolve();
  clearCancelTimer();
  const token = ++generation;
  const startedAt = Date.now();
  const run = arming.then(() => deliverArm(token, startedAt));
  arming = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

export function cancelLeaveOpenNotice(): Promise<void> {
  clearCancelTimer();
  generation += 1;
  const run = arming.then(deliverCancel);
  arming = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

async function deliverArm(token: number, startedAt: number): Promise<void> {
  if (token !== generation) return;
  try {
    const notifications = await loadNotifications();
    if (!notifications || token !== generation) return;
    const allowed = await ensureNotificationPermission(false);
    if (token !== generation) return;
    if (!allowed) {
      debugLog('Leave-open notification skipped. Notification permission is off.');
      return;
    }
    await notifications.cancelScheduledNotificationAsync(LEAVE_OPEN_NOTIFICATION_ID).catch(() => undefined);
    if (token !== generation) return;
    await notifications.scheduleNotificationAsync({
      identifier: LEAVE_OPEN_NOTIFICATION_ID,
      content: {
        title: LEAVE_OPEN_TITLE,
        body: LEAVE_OPEN_BODY,
        sound: 'default',
        interruptionLevel: 'active',
        data: { kind: 'leave-open' },
      },
      trigger: {
        type: notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
        seconds: LEAVE_OPEN_ARM_DELAY_SECONDS,
        repeats: false,
      },
    });
    if (token !== generation) {
      await notifications.cancelScheduledNotificationAsync(LEAVE_OPEN_NOTIFICATION_ID).catch(() => undefined);
      return;
    }
    const remainingMs = Math.max(100, LEAVE_OPEN_CANCEL_DELAY_MS - (Date.now() - startedAt));
    cancelTimer = setTimeout(() => {
      cancelTimer = null;
      if (token !== generation) return;
      void cancelPendingOnly();
    }, remainingMs);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Could not schedule the leave-open notification.';
    debugLog(message);
  }
}

function cancelPendingOnly(): Promise<void> {
  const run = arming.then(async () => {
    try {
      const notifications = await loadNotifications();
      if (!notifications) return;
      await notifications.cancelScheduledNotificationAsync(LEAVE_OPEN_NOTIFICATION_ID).catch(() => undefined);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Could not cancel the leave-open notification.';
      debugLog(message);
    }
  });
  arming = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

async function deliverCancel(): Promise<void> {
  try {
    const notifications = await loadNotifications();
    if (!notifications) return;
    await notifications.cancelScheduledNotificationAsync(LEAVE_OPEN_NOTIFICATION_ID).catch(() => undefined);
    await notifications.dismissNotificationAsync(LEAVE_OPEN_NOTIFICATION_ID).catch(() => undefined);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Could not clear the leave-open notification.';
    debugLog(message);
  }
}
