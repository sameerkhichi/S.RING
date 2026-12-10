import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

import { debugLog } from '../ble/debugLog';
import { activityForLocalDay, type AppSettings, type StepSample } from '../model';
import { todayEnergy } from '../profile';
import {
  goalHitCopy,
  goalMissCopy,
  goalMissTime,
  nextGoalNotice,
  type GoalKind,
  type GoalNotice,
} from './goalAlert';
import { ensureAndroidChannel, ensureNotificationPermission, enqueueDelivery, loadNotifications } from './notifyBattery';

const NOTICE_KEY = 'blescraper.goalNotice';
const CHANNEL_ID = 'ring-goals';
const KINDS: GoalKind[] = ['steps', 'calories'];

let loggedMissingPermission = false;

type GoalSettings = Pick<AppSettings, 'stepGoal' | 'calorieGoal' | 'goalNotifications' | 'profile'>;

export function reportGoals(steps: StepSample[], settings: GoalSettings): Promise<void> {
  return enqueueDelivery(() => deliverGoals(steps, settings));
}

function missId(kind: GoalKind): string {
  return `goal-miss-${kind}`;
}

async function deliverGoals(steps: StepSample[], settings: GoalSettings): Promise<void> {
  try {
    const now = new Date();
    const activity = activityForLocalDay(steps, now);
    const previous = await loadNotice();
    const decision = nextGoalNotice(
      previous,
      { steps: Math.round(activity.steps), calories: Math.round(todayEnergy(steps, settings.profile, now).active) },
      { steps: settings.stepGoal, calories: settings.calorieGoal },
      settings.goalNotifications,
      now,
    );

    const notifications = await loadNotifications();
    if (!notifications) return;

    for (const kind of decision.cancelMiss) {
      await notifications.cancelScheduledNotificationAsync(missId(kind)).catch(() => undefined);
    }
    if (decision.hit.length === 0 && decision.scheduleMiss.length === 0) {
      if (decision.next && !sameNotice(previous, decision.next)) await saveNotice(decision.next);
      return;
    }

    await ensureAndroidChannel(notifications, CHANNEL_ID, 'Activity goals', [0, 200, 120, 200]);
    const allowed = await ensureNotificationPermission(false);
    if (!allowed) {
      if (!loggedMissingPermission) {
        loggedMissingPermission = true;
        debugLog('Activity goal notifications skipped. Notification permission is off.');
      }
      return;
    }

    for (const kind of decision.hit) {
      const copy = goalHitCopy(kind);
      await notifications.scheduleNotificationAsync({
        identifier: `goal-hit-${kind}-${decision.next?.day ?? ''}`,
        content: {
          title: copy.title,
          body: copy.body,
          sound: 'default',
          interruptionLevel: 'active',
          data: { kind: 'goal-hit', goal: kind },
        },
        trigger: Platform.OS === 'android' ? { channelId: CHANNEL_ID } : null,
      });
      debugLog(copy.body);
    }

    const when = goalMissTime(now);
    for (const kind of decision.scheduleMiss) {
      const copy = goalMissCopy(kind);
      await notifications.scheduleNotificationAsync({
        identifier: missId(kind),
        content: {
          title: copy.title,
          body: copy.body,
          sound: 'default',
          interruptionLevel: 'active',
          data: { kind: 'goal-miss', goal: kind },
        },
        trigger: {
          type: notifications.SchedulableTriggerInputTypes.DATE,
          date: when,
          channelId: Platform.OS === 'android' ? CHANNEL_ID : undefined,
        },
      });
    }

    if (decision.next && !sameNotice(previous, decision.next)) await saveNotice(decision.next);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Could not send the activity goal notification.';
    debugLog(message);
  }
}

async function loadNotice(): Promise<GoalNotice | null> {
  const raw = await AsyncStorage.getItem(NOTICE_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<GoalNotice>;
    if (typeof parsed.day !== 'string') return null;
    return { day: parsed.day, steps: parsed.steps === true, calories: parsed.calories === true };
  } catch {
    return null;
  }
}

async function saveNotice(notice: GoalNotice): Promise<void> {
  await AsyncStorage.setItem(NOTICE_KEY, JSON.stringify(notice));
}

function sameNotice(left: GoalNotice | null, right: GoalNotice | null): boolean {
  if (left === right) return true;
  if (!left || !right) return false;
  return KINDS.every((kind) => left[kind] === right[kind]) && left.day === right.day;
}
