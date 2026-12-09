import { Platform } from 'react-native';

type HapticsModule = typeof import('expo-haptics');

let hapticsModule: Promise<HapticsModule | null> | null = null;

function loadHaptics(): Promise<HapticsModule | null> {
  if (Platform.OS === 'web') return Promise.resolve(null);
  hapticsModule ??= import('expo-haptics').catch(() => null);
  return hapticsModule;
}

function run(action: (haptics: HapticsModule) => Promise<void>): void {
  void loadHaptics()
    .then((haptics) => (haptics ? action(haptics) : undefined))
    .catch(() => undefined);
}

// A light press, for buttons and tappable cards.
export function tap(): void {
  run((haptics) => haptics.impactAsync(haptics.ImpactFeedbackStyle.Light));
}

// One detent, for scrolling a wheel from value to value.
export function tick(): void {
  run((haptics) => haptics.selectionAsync());
}

export function success(): void {
  run((haptics) => haptics.notificationAsync(haptics.NotificationFeedbackType.Success));
}

export function warning(): void {
  run((haptics) => haptics.notificationAsync(haptics.NotificationFeedbackType.Warning));
}
