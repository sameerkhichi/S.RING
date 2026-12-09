import { useEffect, useMemo, useRef } from 'react';
import {
  Animated,
  StyleSheet,
  Text,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';

import { tick } from '../haptics';
import { colors } from './ui';

export const WHEEL_ROW = 44;
const VISIBLE_ROWS = 5;
const PAD = WHEEL_ROW * Math.floor(VISIBLE_ROWS / 2);

function nearestIndex(values: number[], value: number): number {
  let best = 0;
  let distance = Number.POSITIVE_INFINITY;
  values.forEach((candidate, index) => {
    const gap = Math.abs(candidate - value);
    if (gap < distance) {
      distance = gap;
      best = index;
    }
  });
  return best;
}

export function WheelPicker({
  values,
  value,
  onChange,
  label,
  format = (item) => item.toLocaleString(),
}: {
  values: number[];
  value: number;
  onChange: (value: number) => void;
  label: string;
  format?: (value: number) => string;
}) {
  const scrollY = useRef(new Animated.Value(0)).current;
  const scroller = useRef<{ scrollTo: (options: { y: number; animated: boolean }) => void } | null>(null);
  const startIndex = useMemo(() => nearestIndex(values, value), [values, value]);
  const lastIndex = useRef(startIndex);
  const placed = useRef(false);

  const indexAt = (offset: number) => Math.min(values.length - 1, Math.max(0, Math.round(offset / WHEEL_ROW)));

  useEffect(() => {
    // Keep the drum in step if the value changes from outside while it is idle.
    if (!placed.current) return;
    if (lastIndex.current === startIndex) return;
    lastIndex.current = startIndex;
    scroller.current?.scrollTo({ y: startIndex * WHEEL_ROW, animated: false });
  }, [startIndex]);

  const onScroll = Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], {
    useNativeDriver: true,
    listener: (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      const index = indexAt(event.nativeEvent.contentOffset.y);
      if (index === lastIndex.current) return;
      lastIndex.current = index;
      tick();
    },
  });

  const commit = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const index = indexAt(event.nativeEvent.contentOffset.y);
    const next = values[index];
    if (next !== undefined && next !== value) onChange(next);
  };

  const step = (delta: number) => {
    const index = Math.min(values.length - 1, Math.max(0, lastIndex.current + delta));
    if (index === lastIndex.current) return;
    lastIndex.current = index;
    tick();
    scroller.current?.scrollTo({ y: index * WHEEL_ROW, animated: true });
    onChange(values[index]);
  };

  return (
    <View
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      accessibilityLabel={label}
      accessibilityRole="adjustable"
      accessibilityValue={{ text: format(values[lastIndex.current] ?? value) }}
      onAccessibilityAction={(event) => {
        if (event.nativeEvent.actionName === 'increment') step(1);
        if (event.nativeEvent.actionName === 'decrement') step(-1);
      }}
      style={styles.wheel}
    >
      <View pointerEvents="none" style={styles.band} />
      <Animated.ScrollView
        contentContainerStyle={styles.content}
        decelerationRate="fast"
        nestedScrollEnabled
        onLayout={() => {
          if (placed.current) return;
          placed.current = true;
          scroller.current?.scrollTo({ y: startIndex * WHEEL_ROW, animated: false });
        }}
        onMomentumScrollEnd={commit}
        onScroll={onScroll}
        onScrollEndDrag={commit}
        ref={(node) => {
          scroller.current = node as unknown as typeof scroller.current;
        }}
        scrollEventThrottle={16}
        showsVerticalScrollIndicator={false}
        snapToInterval={WHEEL_ROW}
      >
        {values.map((item, index) => {
          const center = index * WHEEL_ROW;
          const range = [center - WHEEL_ROW * 2, center - WHEEL_ROW, center, center + WHEEL_ROW, center + WHEEL_ROW * 2];
          const opacity = scrollY.interpolate({
            inputRange: range,
            outputRange: [0.15, 0.45, 1, 0.45, 0.15],
            extrapolate: 'clamp',
          });
          const scale = scrollY.interpolate({
            inputRange: range,
            outputRange: [0.78, 0.9, 1, 0.9, 0.78],
            extrapolate: 'clamp',
          });
          return (
            <Animated.View key={item} style={[styles.row, { opacity, transform: [{ scale }] }]}>
              <Text style={styles.rowText}>{format(item)}</Text>
            </Animated.View>
          );
        })}
      </Animated.ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  wheel: {
    height: WHEEL_ROW * VISIBLE_ROWS,
    overflow: 'hidden',
  },
  band: {
    backgroundColor: 'rgba(255,42,42,0.1)',
    borderColor: colors.line,
    borderRadius: 12,
    borderWidth: 1,
    height: WHEEL_ROW,
    left: 0,
    position: 'absolute',
    right: 0,
    top: PAD,
  },
  content: {
    paddingVertical: PAD,
  },
  row: {
    alignItems: 'center',
    height: WHEEL_ROW,
    justifyContent: 'center',
  },
  rowText: {
    color: colors.text,
    fontSize: 24,
    fontVariant: ['tabular-nums'],
    fontWeight: '700',
  },
});
