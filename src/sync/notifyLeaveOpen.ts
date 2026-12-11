import { debugLog } from '../ble/debugLog';
import { loadNotifications } from './notifyBattery';

export const LEAVE_OPEN_NOTIFICATION_ID = 'ring-leave-open';

let pending: Promise<void> = Promise.resolve();

// Native lifecycles own scheduling on both platforms:
// - iOS: AppDelegate (withLeaveOpenNotice) arms on applicationDidEnterBackground with a
//   short beginBackgroundTask + 1.2s cancel, clears on applicationDidBecomeActive, and posts
//   immediately on applicationWillTerminate. Doing the 1.2s cancel in JS failed because iOS
//   suspends an idle app before the JS timer fires.
// - Android: MainActivity.onTaskRemoved posts on swipe-away.
export function armLeaveOpenNotice(): Promise<void> {
  return Promise.resolve();
}

export function cancelLeaveOpenNotice(): Promise<void> {
  const run = pending.then(deliverCancel);
  pending = run.then(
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
