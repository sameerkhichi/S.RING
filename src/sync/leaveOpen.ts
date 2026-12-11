import type { AppStateStatus } from 'react-native';

export type LeaveOpenAction = 'arm' | 'cancel' | 'none';

// Force-quit from the app switcher usually lands on inactive first.
// Home / leave-in-background reaches background, where we cancel so a
// correctly backgrounded app is not nagged.
export function leaveOpenAppStateAction(previous: AppStateStatus, next: AppStateStatus): LeaveOpenAction {
  if (next === 'active' || next === 'background') return 'cancel';
  if (next === 'inactive' && previous === 'active') return 'arm';
  return 'none';
}

export const LEAVE_OPEN_TITLE = 'Leave S.RING open';
export const LEAVE_OPEN_BODY =
  'Leaving S.RING open will auto sync your ring with the app to keep all your data up to date.';
