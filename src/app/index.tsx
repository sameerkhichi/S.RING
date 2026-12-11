import { router, useIsFocused } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Animated,
  AppState,
  Easing,
  Image,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Defs, RadialGradient, Rect, Stop } from 'react-native-svg';

import { BoltIcon, ChevronIcon, MenuIcon, SlidersIcon } from '../components/icons';
import { SideMenu } from '../components/sideMenu';
import { colors, FadeIn } from '../components/ui';
import { success, tap } from '../haptics';
import { formatAgo } from '../relativeTime';
import { useAppState } from '../state/AppProvider';

const LOGO = require('../../assets/logo-mark.png') as number;
const AnimatedCircle = Animated.createAnimatedComponent(Circle);

const ARC_STROKE = 6;

function batteryTone(level: number, charging: boolean, lowPercent: number): string {
  if (charging) return colors.ok;
  if (level <= lowPercent) return colors.danger;
  if (level <= lowPercent + 15) return colors.warn;
  return colors.ok;
}

// Re-renders now and then so "5 min ago" keeps counting.
function useNow(everyMs: number): number {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), everyMs);
    return () => clearInterval(timer);
  }, [everyMs]);
  return now;
}

// True only while this screen is on top and the app is in the foreground. Looping
// animations start a moment after that, so a resume from the background is not
// competing with them while the app is still coming back.
const RESUME_DELAY_MS = 400;

function useAnimationsLive(): boolean {
  const focused = useIsFocused();
  const [active, setActive] = useState(AppState.currentState === 'active');
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (next) => setActive(next === 'active'));
    return () => subscription.remove();
  }, []);
  const wanted = focused && active;
  useEffect(() => {
    if (!wanted) {
      setSettled(false);
      return;
    }
    const timer = setTimeout(() => setSettled(true), RESUME_DELAY_MS);
    return () => clearTimeout(timer);
  }, [wanted]);
  return wanted && settled;
}

export default function HomeScreen() {
  const { busy, status, settings, lastPayload, sync } = useAppState();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [menuOpen, setMenuOpen] = useState(false);
  const now = useNow(30000);

  const stage = Math.min(width * 0.84, 340);
  const logoSize = Math.round(stage * 0.8);
  const radius = (stage - ARC_STROKE) / 2;
  const circumference = 2 * Math.PI * radius;

  const battery = lastPayload?.battery ?? null;
  const level = battery ? Math.max(0, Math.min(100, battery.level)) : null;
  const charging = battery?.charging ?? false;
  const tone = level === null ? colors.muted : batteryTone(level, charging, settings.lowBatteryPercent);
  const synced = formatAgo(lastPayload?.syncedAt, now);

  const enter = useRef(new Animated.Value(0)).current;
  const breathe = useRef(new Animated.Value(0)).current;
  const press = useRef(new Animated.Value(1)).current;
  const spin = useRef(new Animated.Value(0)).current;
  const arc = useRef(new Animated.Value(0)).current;
  const live = useAnimationsLive();

  useEffect(() => {
    Animated.spring(enter, { toValue: 1, friction: 7, tension: 40, useNativeDriver: true }).start();
  }, [enter]);

  useEffect(() => {
    if (!live) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(breathe, {
          toValue: 1,
          duration: 2800,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(breathe, {
          toValue: 0,
          duration: 2800,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [breathe, live]);

  useEffect(() => {
    Animated.timing(arc, {
      toValue: (level ?? 0) / 100,
      duration: 1000,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
  }, [arc, level]);

  useEffect(() => {
    if (!busy || !live) {
      if (!busy) spin.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.timing(spin, { toValue: 1, duration: 1400, easing: Easing.linear, useNativeDriver: true }),
    );
    loop.start();
    return () => loop.stop();
  }, [busy, live, spin]);

  const squeeze = (to: number) =>
    Animated.spring(press, { toValue: to, speed: 40, bounciness: to < 1 ? 0 : 10, useNativeDriver: true }).start();

  const openVitals = () => {
    tap();
    router.push('/dashboard');
  };

  // Holding the ring starts a download. The tap is left for the vitals.
  const syncNow = () => {
    if (!settings.ringId) {
      router.push('/scan');
      return;
    }
    if (busy) return;
    success();
    void sync();
  };

  const dashOffset = useMemo(
    () => arc.interpolate({ inputRange: [0, 1], outputRange: [circumference, 0] }),
    [arc, circumference],
  );
  const logoScale = useMemo(
    () => Animated.multiply(enter.interpolate({ inputRange: [0, 1], outputRange: [0.86, 1] }), press),
    [enter, press],
  );
  const glowOpacity = useMemo(
    () => breathe.interpolate({ inputRange: [0, 1], outputRange: [0.55, 1] }),
    [breathe],
  );
  const glowScale = useMemo(
    () => breathe.interpolate({ inputRange: [0, 1], outputRange: [0.96, 1.06] }),
    [breathe],
  );
  const rotate = useMemo(
    () => spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }),
    [spin],
  );
  const glowSize = stage * 1.7;

  const statusLine = busy
    ? status.length > 42
      ? `${status.slice(0, 41)}…`
      : status || 'Syncing…'
    : !settings.ringId
      ? 'Pair a ring to begin'
      : synced
        ? `Synced ${synced}`
        : 'Not synced yet';

  return (
    <View style={styles.screen}>
      <View pointerEvents="box-none" style={[styles.topBar, { paddingTop: insets.top + 8 }]}>
        <Pressable
          accessibilityLabel="Open menu"
          accessibilityRole="button"
          hitSlop={10}
          onPress={() => {
            tap();
            setMenuOpen(true);
          }}
          style={({ pressed }) => [styles.topButton, pressed && styles.topPressed]}
        >
          <MenuIcon color={colors.text} size={22} />
        </Pressable>
        <Pressable
          accessibilityLabel="Settings"
          accessibilityRole="button"
          hitSlop={10}
          onPress={() => {
            tap();
            router.push('/controls');
          }}
          style={({ pressed }) => [styles.topButton, pressed && styles.topPressed]}
        >
          <SlidersIcon color={colors.text} size={22} />
        </Pressable>
      </View>

      <View style={styles.center}>
        <View style={{ height: stage, width: stage }}>
          <Animated.View
            pointerEvents="none"
            style={[
              styles.glow,
              {
                height: glowSize,
                left: (stage - glowSize) / 2,
                opacity: glowOpacity,
                top: (stage - glowSize) / 2,
                transform: [{ scale: glowScale }],
                width: glowSize,
              },
            ]}
          >
            <Svg height={glowSize} width={glowSize}>
              <Defs>
                <RadialGradient cx="50%" cy="50%" id="hero-glow" r="50%">
                  <Stop offset="0.3" stopColor={tone} stopOpacity={0.26} />
                  <Stop offset="0.6" stopColor={tone} stopOpacity={0.07} />
                  <Stop offset="1" stopColor={tone} stopOpacity={0} />
                </RadialGradient>
              </Defs>
              <Rect fill="url(#hero-glow)" height={glowSize} width={glowSize} x={0} y={0} />
            </Svg>
          </Animated.View>

          <Svg height={stage} pointerEvents="none" style={styles.arc} width={stage}>
            <Circle
              cx={stage / 2}
              cy={stage / 2}
              fill="none"
              r={radius}
              stroke="rgba(255,255,255,0.08)"
              strokeWidth={ARC_STROKE}
            />
            <AnimatedCircle
              cx={stage / 2}
              cy={stage / 2}
              fill="none"
              r={radius}
              stroke={tone}
              strokeDasharray={`${circumference} ${circumference}`}
              strokeDashoffset={dashOffset as unknown as number}
              strokeLinecap="round"
              strokeWidth={ARC_STROKE}
            />
          </Svg>

          {busy ? (
            <Animated.View pointerEvents="none" style={[styles.arc, { transform: [{ rotate }] }]}>
              <Svg height={stage} width={stage}>
                <Circle
                  cx={stage / 2}
                  cy={stage / 2}
                  fill="none"
                  r={radius}
                  stroke={colors.text}
                  strokeDasharray={`${circumference * 0.16} ${circumference}`}
                  strokeLinecap="round"
                  strokeWidth={ARC_STROKE}
                />
              </Svg>
            </Animated.View>
          ) : null}

          <Pressable
            accessibilityHint="Opens your vitals. Hold to sync the ring."
            accessibilityLabel="S.RING"
            accessibilityRole="button"
            delayLongPress={550}
            onLongPress={syncNow}
            onPress={openVitals}
            onPressIn={() => squeeze(0.95)}
            onPressOut={() => squeeze(1)}
            style={styles.logoTouch}
          >
            <Animated.View
              style={[
                styles.logoShadow,
                { height: logoSize, opacity: enter, transform: [{ scale: logoScale }], width: logoSize },
              ]}
            >
              <Image resizeMode="contain" source={LOGO} style={{ height: logoSize, width: logoSize }} />
            </Animated.View>
          </Pressable>
        </View>

        <FadeIn delay={250} style={styles.readout}>
          {settings.ringId ? (
            <View style={styles.batteryRow}>
              <BatteryGlyph charging={charging} color={tone} level={level} />
              <Text style={[styles.batteryValue, level === null && styles.batteryUnknown]}>
                {level === null ? '—' : `${level}%`}
              </Text>
              {charging ? <BoltIcon color={colors.ok} size={18} /> : null}
            </View>
          ) : (
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                tap();
                router.push('/scan');
              }}
              style={({ pressed }) => [styles.pair, pressed && styles.topPressed]}
            >
              <Text style={styles.pairLabel}>Pair your ring</Text>
              <ChevronIcon color={colors.text} size={16} />
            </Pressable>
          )}
          {settings.ringId ? <Text style={styles.synced}>{statusLine}</Text> : null}
        </FadeIn>
      </View>

      <FadeIn delay={600} style={[styles.hint, { paddingBottom: Math.max(insets.bottom, 16) + 8 }]}>
        <Text style={styles.hintText}>Tap to view vitals  -  Press and hold to sync</Text>
      </FadeIn>

      <SideMenu onClose={() => setMenuOpen(false)} open={menuOpen} />
    </View>
  );
}

function BatteryGlyph({ level, color, charging }: { level: number | null; color: string; charging: boolean }) {
  const inner = 22;
  const fill = level === null ? 0 : Math.max(2, Math.round((inner * level) / 100));
  return (
    <Svg height={16} width={32}>
      <Rect fill="none" height={14} rx={4} stroke={charging ? colors.ok : colors.muted} strokeWidth={1.5} width={27} x={0.75} y={1} />
      <Rect fill={colors.muted} height={6} rx={1.5} width={3} x={28.5} y={5} />
      {level === null ? null : <Rect fill={color} height={9} rx={2} width={fill} x={3.5} y={3.5} />}
    </Svg>
  );
}

const styles = StyleSheet.create({
  screen: {
    backgroundColor: colors.bg,
    flex: 1,
  },
  topBar: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
    left: 0,
    paddingHorizontal: 18,
    position: 'absolute',
    right: 0,
    top: 0,
    zIndex: 3,
  },
  topButton: {
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderColor: colors.line,
    borderRadius: 22,
    borderWidth: 1,
    height: 44,
    justifyContent: 'center',
    width: 44,
  },
  topPressed: {
    opacity: 0.6,
  },
  center: {
    alignItems: 'center',
    flex: 1,
    gap: 22,
    justifyContent: 'center',
    paddingBottom: 36,
  },
  glow: {
    position: 'absolute',
  },
  arc: {
    left: 0,
    position: 'absolute',
    top: 0,
    transform: [{ rotate: '-90deg' }],
  },
  logoTouch: {
    alignItems: 'center',
    bottom: 0,
    justifyContent: 'center',
    left: 0,
    position: 'absolute',
    right: 0,
    top: 0,
  },
  logoShadow: {
    borderRadius: 999,
    elevation: 14,
    shadowColor: '#000',
    shadowOffset: { height: 14, width: 0 },
    shadowOpacity: 0.7,
    shadowRadius: 22,
  },
  readout: {
    alignItems: 'center',
    gap: 6,
  },
  batteryRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 10,
  },
  batteryValue: {
    color: colors.text,
    fontSize: 34,
    fontVariant: ['tabular-nums'],
    fontWeight: '700',
    letterSpacing: -0.5,
  },
  batteryUnknown: {
    color: colors.muted,
  },
  synced: {
    color: colors.muted,
    fontSize: 14,
    fontVariant: ['tabular-nums'],
    letterSpacing: 0.2,
  },
  pair: {
    alignItems: 'center',
    backgroundColor: colors.raised,
    borderColor: colors.line,
    borderRadius: 24,
    borderWidth: 1,
    flexDirection: 'row',
    gap: 6,
    paddingHorizontal: 20,
    paddingVertical: 12,
  },
  pairLabel: {
    color: colors.text,
    fontSize: 16,
    fontWeight: '700',
  },
  hint: {
    alignItems: 'center',
    bottom: 0,
    left: 0,
    position: 'absolute',
    right: 0,
  },
  hintText: {
    color: 'rgba(255,255,255,0.32)',
    fontSize: 12,
    letterSpacing: 0.4,
  },
});
