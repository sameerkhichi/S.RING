import { Platform } from 'react-native';

import { debugLog } from '../ble/debugLog';
import { LEAVE_OPEN_BODY, LEAVE_OPEN_TITLE } from './leaveOpen';
import { ensureAndroidChannel, ensureNotificationPermission, loadNotifications } from './notifyBattery';

const CHANNEL_ID = 'ring-leave-open';
export const LEAVE_OPEN_NOTIFICATION_ID = 'ring-leave-open';
const ARM_DELAY_SECONDS = 2;

let arming: Promise<void> = Promise.resolve();

export function armLeaveOpenNotice(): Promise<void> {
  const run = arming.then(deliverArm);
  arming = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

export function cancelLeaveOpenNotice(): Promise<void> {
  const run = arming.then(deliverCancel);
  arming = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

async function deliverArm(): Promise<void> {
  try {
    const notifications = await loadNotifications();
    if (!notifications) return;
    await ensureAndroidChannel(notifications, CHANNEL_ID, 'Keep S.RING open', [0, 180]);
    const allowed = await ensureNotificationPermission(false);
    if (!allowed) {
      debugLog('Leave-open notification skipped. Notification permission is off.');
      return;
    }
    await notifications.cancelScheduledNotificationAsync(LEAVE_OPEN_NOTIFICATION_ID).catch(() => undefined);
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
        seconds: ARM_DELAY_SECONDS,
        channelId: Platform.OS === 'android' ? CHANNEL_ID : undefined,
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Could not schedule the leave-open notification.';
    debugLog(message);
  }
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
