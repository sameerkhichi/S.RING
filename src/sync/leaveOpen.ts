import type { AppStateStatus } from 'react-native';

export type LeaveOpenAction = 'arm' | 'cancel' | 'none';

// Ignore inactive (Control Center, app switcher, system alerts).
// Arm only once the app actually enters background; coming back to active clears it.
export function leaveOpenAppStateAction(previous: AppStateStatus, next: AppStateStatus): LeaveOpenAction {
  if (next === 'active') return 'cancel';
  if (next === 'background' && previous !== 'background') return 'arm';
  return 'none';
}

export const LEAVE_OPEN_ARM_DELAY_SECONDS = 2;
export const LEAVE_OPEN_CANCEL_DELAY_MS = 1200;

export const LEAVE_OPEN_TITLE = 'Leave S.RING open';
export const LEAVE_OPEN_BODY =
  'Leaving S.RING open will auto sync your ring with the app to keep all your data up to date.';
