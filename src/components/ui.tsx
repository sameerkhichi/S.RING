import { useEffect, useRef, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Animated,
  Easing,
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { tap } from '../haptics';
import { ChevronIcon, type IconProps } from './icons';

// Graphite surfaces with titanium highlights, to sit alongside the chrome ring logo.
// Red is kept for heart rate and alerts. Every metric has its own colour.
export const colors = {
  bg: '#050506',
  card: '#101013',
  raised: '#18181c',
  line: 'rgba(255,255,255,0.09)',
  text: '#f5f5f7',
  muted: '#9a9aa4',
  accent: '#e9e9ef',
  accentText: '#08080a',
  danger: '#ff6b6b',
  ok: '#3ddc84',
  warn: '#f0c36a',
  on: '#34c759',
  heart: '#ff453a',
  oxygen: '#4ac8ff',
  temperature: '#ffb340',
  stress: '#bf7bff',
  // Regeneration green, a little cooler than the activity green.
  resilience: '#4cd99a',
  sleep: '#7f8cff',
  activity: '#30e08a',
  calories: '#ff7a45',
};

const TINT_HEIGHT = 150;

let gradientCount = 0;

function useGradientId(): string {
  const id = useRef<string | null>(null);
  if (id.current === null) {
    gradientCount += 1;
    id.current = `card-tint-${gradientCount}`;
  }
  return id.current;
}

export function Card({
  children,
  style,
  tint,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  tint?: string;
}) {
  const gradientId = useGradientId();
  return (
    <View style={[styles.card, style]}>
      {tint ? (
        // A fixed-height wash from the top edge, so tall and short cards are shaded alike.
        <Svg height={TINT_HEIGHT} pointerEvents="none" style={styles.tint} width="100%">
          <Defs>
            <LinearGradient id={gradientId} x1="0" x2="0" y1="0" y2="1">
              <Stop offset="0" stopColor={tint} stopOpacity={0.08} />
              <Stop offset="0.5" stopColor={tint} stopOpacity={0.025} />
              <Stop offset="1" stopColor={tint} stopOpacity={0} />
            </LinearGradient>
          </Defs>
          <Rect fill={`url(#${gradientId})`} height={TINT_HEIGHT} width="100%" x="0" y="0" />
        </Svg>
      ) : null}
      <View pointerEvents="none" style={styles.sheen} />
      {children}
    </View>
  );
}

// A card that opens a history screen. Press it and it dips, then springs back.
export function MetricCard({
  title,
  color,
  icon: Icon,
  onPress,
  action,
  caption,
  children,
  style,
}: {
  title: string;
  color: string;
  icon: (props: IconProps) => ReactNode;
  onPress: () => void;
  action?: ReactNode;
  caption?: string | null;
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const scale = useRef(new Animated.Value(1)).current;
  const press = (to: number) =>
    Animated.spring(scale, { toValue: to, speed: 40, bounciness: 4, useNativeDriver: true }).start();

  return (
    <Animated.View style={{ transform: [{ scale }] }}>
      <Pressable
        accessibilityHint="Opens the history"
        accessibilityLabel={title}
        accessibilityRole="button"
        onPress={() => {
          tap();
          onPress();
        }}
        onPressIn={() => press(0.985)}
        onPressOut={() => press(1)}
      >
        <Card style={[styles.metric, style]} tint={color}>
          <View style={styles.metricHeader}>
            <View style={[styles.metricBadge, { backgroundColor: `${color}1c` }]}>
              <Icon color={color} size={18} />
            </View>
            <View style={styles.metricTitleBox}>
              <Text style={styles.metricTitle}>{title}</Text>
              {caption ? <Text style={styles.metricCaption}>{caption}</Text> : null}
            </View>
            {action}
            <ChevronIcon color={colors.muted} size={18} />
          </View>
          {children}
        </Card>
      </Pressable>
    </Animated.View>
  );
}

// The small round button in a card header. It starts a measurement, or stops one.
export function RoundButton({
  icon: Icon,
  color,
  label,
  onPress,
  disabled = false,
  busy = false,
}: {
  icon: (props: IconProps) => ReactNode;
  color: string;
  label: string;
  onPress: () => void;
  disabled?: boolean;
  busy?: boolean;
}) {
  return (
    <Pressable
      accessibilityLabel={label}
      accessibilityRole="button"
      accessibilityState={{ disabled, busy }}
      disabled={disabled}
      hitSlop={6}
      onPress={() => {
        tap();
        onPress();
      }}
      style={({ pressed }) => [
        styles.round,
        { backgroundColor: `${color}1f`, borderColor: `${color}40` },
        disabled && styles.disabled,
        pressed && styles.roundPressed,
      ]}
    >
      {busy ? <ActivityIndicator color={color} size="small" /> : <Icon color={color} size={16} />}
    </Pressable>
  );
}

// Fades and lifts into place. Give each card a later delay and the screen fills in one after another.
export function FadeIn({
  children,
  delay = 0,
  style,
}: {
  children: ReactNode;
  delay?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const progress = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.timing(progress, {
      toValue: 1,
      delay,
      duration: 480,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [delay, progress]);

  return (
    <Animated.View
      style={[
        style,
        {
          opacity: progress,
          transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [18, 0] }) }],
        },
      ]}
    >
      {children}
    </Animated.View>
  );
}

export function Button({
  label,
  onPress,
  disabled = false,
  tone = 'primary',
  haptic = true,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  tone?: 'primary' | 'secondary' | 'danger';
  // Set to false when the caller plays its own haptic.
  haptic?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={() => {
        if (haptic) tap();
        onPress();
      }}
      style={({ pressed }) => [
        styles.button,
        tone === 'secondary' && styles.secondary,
        tone === 'danger' && styles.danger,
        disabled && styles.disabled,
        pressed && styles.pressed,
      ]}
    >
      <Text
        style={[
          styles.buttonLabel,
          tone === 'secondary' && styles.secondaryLabel,
          tone === 'danger' && styles.dangerLabel,
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.card,
    borderColor: colors.line,
    borderRadius: 20,
    borderWidth: 1,
    gap: 6,
    overflow: 'hidden',
    padding: 16,
  },
  tint: {
    left: 0,
    position: 'absolute',
    right: 0,
    top: 0,
  },
  sheen: {
    backgroundColor: 'rgba(255,255,255,0.07)',
    height: 1,
    left: 24,
    position: 'absolute',
    right: 24,
    top: 0,
  },
  metric: {
    gap: 12,
  },
  metricHeader: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 10,
  },
  metricBadge: {
    alignItems: 'center',
    borderRadius: 11,
    height: 34,
    justifyContent: 'center',
    width: 34,
  },
  metricTitleBox: {
    flex: 1,
    gap: 1,
  },
  metricTitle: {
    color: colors.text,
    fontSize: 17,
    fontWeight: '700',
  },
  metricCaption: {
    color: colors.muted,
    fontSize: 12,
    lineHeight: 16,
  },
  round: {
    alignItems: 'center',
    borderRadius: 18,
    borderWidth: 1,
    height: 36,
    justifyContent: 'center',
    width: 36,
  },
  roundPressed: {
    transform: [{ scale: 0.92 }],
  },
  button: {
    alignItems: 'center',
    backgroundColor: colors.accent,
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  secondary: {
    backgroundColor: colors.raised,
    borderColor: colors.line,
    borderWidth: 1,
  },
  danger: {
    backgroundColor: colors.raised,
    borderColor: colors.danger,
    borderWidth: 1,
  },
  disabled: {
    opacity: 0.45,
  },
  pressed: {
    opacity: 0.8,
  },
  buttonLabel: {
    color: colors.accentText,
    fontSize: 16,
    fontWeight: '700',
  },
  secondaryLabel: {
    color: colors.text,
  },
  dangerLabel: {
    color: colors.danger,
  },
});
