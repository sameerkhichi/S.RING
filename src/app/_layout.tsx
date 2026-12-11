import '../sync/backgroundSync';
import { router, Stack } from 'expo-router';
import { Platform, Pressable, StyleSheet } from 'react-native';

import { SlidersIcon } from '../components/icons';
import { AppProvider } from '../state/AppProvider';
import { colors } from '../components/ui';
import { tap } from '../haptics';

function SettingsButton() {
  return (
    <Pressable
      accessibilityLabel="Settings"
      accessibilityRole="button"
      hitSlop={8}
      onPress={() => {
        tap();
        router.push('/controls');
      }}
      style={styles.headerButton}
    >
      <SlidersIcon color={colors.text} size={22} />
    </Pressable>
  );
}

// iOS draws the vitals header as frosted glass over the scrolling cards.
const glassHeader =
  Platform.OS === 'ios'
    ? ({ headerTransparent: true, headerBlurEffect: 'systemChromeMaterialDark' } as const)
    : {};

export default function RootLayout() {
  return (
    <AppProvider>
      <Stack
        screenOptions={{
          contentStyle: { backgroundColor: colors.bg },
          headerShadowVisible: false,
          headerStyle: { backgroundColor: colors.bg },
          headerTintColor: colors.text,
          headerTitleStyle: { fontWeight: '700' },
        }}
      >
        <Stack.Screen name="index" options={{ headerShown: false, title: 'Home' }} />
        <Stack.Screen
          name="dashboard"
          options={{
            title: 'Vitals',
            headerBackTitle: 'Home',
            animation: 'fade_from_bottom',
            headerRight: () => <SettingsButton />,
            ...glassHeader,
          }}
        />
        <Stack.Screen name="scan" options={{ title: 'Choose ring' }} />
        <Stack.Screen name="motion" options={{ title: 'Accelerometer' }} />
        <Stack.Screen name="sleep" options={{ title: 'Sleep' }} />
        <Stack.Screen name="stress" options={{ title: 'Stress history' }} />
        <Stack.Screen name="stress-day" options={{ title: 'Stress' }} />
        <Stack.Screen name="resilience" options={{ title: 'Resilience history' }} />
        <Stack.Screen name="resilience-day" options={{ title: 'Resilience' }} />
        <Stack.Screen name="heart" options={{ title: 'Heart rate history' }} />
        <Stack.Screen name="heart-day" options={{ title: 'Heart rate' }} />
        <Stack.Screen name="oxygen" options={{ title: 'Blood oxygen history' }} />
        <Stack.Screen name="oxygen-day" options={{ title: 'Blood oxygen' }} />
        <Stack.Screen name="temperature" options={{ title: 'Body temperature history' }} />
        <Stack.Screen name="temperature-day" options={{ title: 'Body temperature' }} />
        <Stack.Screen name="activity" options={{ title: 'Activity history' }} />
        <Stack.Screen name="activity-day" options={{ title: 'Activity' }} />
        <Stack.Screen name="config" options={{ title: 'Config' }} />
        <Stack.Screen name="debug" options={{ title: 'Debug' }} />
        <Stack.Screen name="controls" options={{ title: 'Settings' }} />
        <Stack.Screen name="settings" options={{ title: 'Endpoint Settings' }} />
        <Stack.Screen name="queue" options={{ title: 'Waiting to send' }} />
      </Stack>
    </AppProvider>
  );
}

const styles = StyleSheet.create({
  headerButton: {
    paddingHorizontal: 4,
    paddingVertical: 6,
  },
});
