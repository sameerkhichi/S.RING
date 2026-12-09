import { useMemo, useRef, useState, type ElementRef } from 'react';
import * as Haptics from 'expo-haptics';
import { Modal, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { colors } from './ui';

export type ChartSample = { timestamp: string; value: number };

// 'day' lays samples out on a 24 hour axis. 'recent' spaces the latest samples evenly,
// for a live measurement where every beat lands within the same few seconds.
export type ChartMode = 'day' | 'recent';

export const CHART_HEIGHT = 148;
export const HEART_MIN = 40;
export const HEART_MAX = 200;
export const HEART_TICKS = [200, 160, 120, 80, 40];
export const STRESS_TICKS = [100, 75, 50, 25, 0];
export const OXYGEN_MIN = 80;
export const OXYGEN_MAX = 100;
export const OXYGEN_TICKS = [100, 95, 90, 85, 80];
export const TEMP_CHART_MIN = 32;
export const TEMP_CHART_MAX = 40;
export const TEMP_CHART_TICKS = [40, 38, 36, 34, 32];

export type TrendColors = { up: string; down: string };
export const COLD_BLUE = '#6ea8ff';

// Stress and heart rate: higher is worse.
const DEFAULT_TREND: TrendColors = { up: colors.danger, down: colors.ok };

const SLOT = 18;
const INSET_X = 6;
const INSET_Y = 8;
const DAY_MINUTES = 24 * 60;
const DAY_HOURS = [0, 6, 12, 18, 24];
const LABEL_WIDTH = 40;
const POPOVER_WIDTH = 136;
const POPOVER_HEIGHT = 58;
const SCREEN_MARGIN = 8;
const TOP_SAFE = 56;
const HIT_RADIUS = 28;

type Point = { x: number; y: number; sample: ChartSample; previous: ChartSample | null };

type Selection = { index: number; anchorX: number; anchorY: number };

export function formatClock24(timestamp: string): string {
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return '--:--';
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function TimeChart({
  samples,
  min,
  max,
  ticks,
  unit = '',
  mode = 'day',
  label,
  trend = DEFAULT_TREND,
  format = formatLevel,
  color = colors.accent,
}: {
  samples: ChartSample[];
  min: number;
  max: number;
  ticks: number[];
  unit?: string;
  mode?: ChartMode;
  label: string;
  trend?: TrendColors;
  format?: (value: number) => string;
  // The colour of the line and its points.
  color?: string;
}) {
  const { width: windowWidth } = useWindowDimensions();
  const plotRef = useRef<ElementRef<typeof View>>(null);
  const [plotWidth, setPlotWidth] = useState(0);
  const [selection, setSelection] = useState<Selection | null>(null);

  const ordered = useMemo(
    () =>
      samples
        .filter((sample) => Number.isFinite(sample.value) && !Number.isNaN(Date.parse(sample.timestamp)))
        .sort((left, right) => Date.parse(left.timestamp) - Date.parse(right.timestamp)),
    [samples],
  );

  const yFor = (value: number) => {
    const clamped = Math.max(min, Math.min(max, value));
    return INSET_Y + ((max - clamped) / (max - min)) * (CHART_HEIGHT - INSET_Y * 2);
  };
  const dayX = (minutes: number) => {
    if (plotWidth <= INSET_X * 2) return INSET_X;
    return INSET_X + (minutes / DAY_MINUTES) * (plotWidth - INSET_X * 2);
  };

  const points = useMemo<Point[]>(() => {
    if (plotWidth === 0) return [];
    const capacity = Math.max(1, Math.floor(plotWidth / SLOT));
    const first = mode === 'recent' ? Math.max(0, ordered.length - capacity) : 0;
    return ordered.slice(first).map((sample, offset) => {
      const index = first + offset;
      const x = mode === 'recent' ? offset * SLOT + SLOT / 2 : dayX(minutesOfDay(sample.timestamp));
      return {
        x,
        y: yFor(sample.value),
        sample,
        previous: index > 0 ? (ordered[index - 1] ?? null) : null,
      };
    });
    // yFor and dayX only depend on the values listed here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ordered, plotWidth, mode, min, max]);

  const nodeSize = points.length > 80 ? 4 : points.length > 40 ? 6 : 8;
  const selected = selection ? (points[selection.index] ?? null) : null;

  const axisLabels = useMemo(() => {
    if (plotWidth === 0) return [];
    if (mode === 'day') {
      return DAY_HOURS.map((hour) => ({ key: `h${hour}`, x: dayX(hour * 60), text: `${pad(hour)}:00` }));
    }
    if (points.length === 0) return [];
    const picks = new Set([0, Math.floor((points.length - 1) / 2), points.length - 1]);
    return [...picks].map((index) => ({
      key: `p${index}`,
      x: points[index]?.x ?? 0,
      text: formatClock24(points[index]?.sample.timestamp ?? ''),
    }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, plotWidth, points]);

  const dismiss = () => {
    if (selection) tap('dismiss');
    setSelection(null);
  };

  const choose = (locationX: number, locationY: number) => {
    let best = -1;
    let bestDistance = HIT_RADIUS;
    points.forEach((point, index) => {
      const distance = Math.hypot(point.x - locationX, point.y - locationY);
      if (distance <= bestDistance) {
        best = index;
        bestDistance = distance;
      }
    });
    if (best < 0) {
      dismiss();
      return;
    }
    const point = points[best];
    if (!point) return;
    tap('select');
    plotRef.current?.measureInWindow((originX, originY) => {
      setSelection({ index: best, anchorX: originX + point.x, anchorY: originY + point.y });
    });
  };

  return (
    <View style={styles.row}>
      <View style={styles.axis}>
        {ticks.map((tick) => (
          <Text key={tick} style={[styles.tick, { top: yFor(tick) - 7 }]}>
            {tick}
          </Text>
        ))}
      </View>
      <View style={styles.column}>
        <Pressable
          accessibilityHint="Tap a point to see its value and time"
          accessibilityLabel={label}
          collapsable={false}
          onLayout={(event) => setPlotWidth(event.nativeEvent.layout.width)}
          onPress={(event) => choose(event.nativeEvent.locationX, event.nativeEvent.locationY)}
          ref={plotRef}
          style={styles.plot}
        >
          <View pointerEvents="none" style={StyleSheet.absoluteFill}>
            {ticks.map((tick) => (
              <View key={tick} style={[styles.grid, { top: yFor(tick) }]} />
            ))}
            {mode === 'day' && plotWidth > 0
              ? DAY_HOURS.map((hour) => (
                  <View key={hour} style={[styles.vGrid, { left: Math.min(plotWidth - 1, dayX(hour * 60)) }]} />
                ))
              : null}
            {points.slice(1).map((point, index) => {
              const previous = points[index];
              if (!previous) return null;
              const dx = point.x - previous.x;
              const dy = point.y - previous.y;
              const length = Math.hypot(dx, dy);
              const angle = (Math.atan2(dy, dx) * 180) / Math.PI;
              return (
                <View
                  key={`line-${index}`}
                  style={[
                    styles.segment,
                    {
                      backgroundColor: color,
                      left: (previous.x + point.x) / 2 - length / 2,
                      top: (previous.y + point.y) / 2 - 1,
                      width: length,
                      transform: [{ rotate: `${angle}deg` }],
                    },
                  ]}
                />
              );
            })}
            {points.map((point, index) => {
              const latest = index === points.length - 1;
              const chosen = selection?.index === index;
              const size = chosen ? nodeSize + 6 : latest ? nodeSize + 4 : nodeSize;
              return (
                <View
                  key={`node-${index}`}
                  style={[
                    styles.node,
                    { borderColor: color },
                    nodeSize < 6 && styles.nodeThin,
                    (latest || chosen) && [styles.nodeLatest, { backgroundColor: color }],
                    { height: size, left: point.x - size / 2, top: point.y - size / 2, width: size },
                  ]}
                />
              );
            })}
          </View>
        </Pressable>
        <View style={styles.times}>
          {axisLabels.map((item) => (
            <Text
              key={item.key}
              style={[
                styles.time,
                { left: Math.max(0, Math.min(plotWidth - LABEL_WIDTH, item.x - LABEL_WIDTH / 2)) },
              ]}
            >
              {item.text}
            </Text>
          ))}
        </View>
      </View>
      {selected && selection ? (
        <Modal animationType="fade" onRequestClose={dismiss} statusBarTranslucent transparent visible>
          <Pressable
            accessibilityLabel="Dismiss reading"
            accessibilityRole="button"
            onPress={dismiss}
            style={StyleSheet.absoluteFill}
          >
            <Popover
              anchorX={selection.anchorX}
              anchorY={selection.anchorY}
              sample={selected.sample}
              previous={selected.previous}
              color={color}
              format={format}
              trend={trend}
              unit={unit}
              windowWidth={windowWidth}
            />
          </Pressable>
        </Modal>
      ) : null}
    </View>
  );
}

function Popover({
  anchorX,
  anchorY,
  sample,
  previous,
  unit,
  format,
  trend: colorsFor,
  color,
  windowWidth,
}: {
  color: string;
  anchorX: number;
  anchorY: number;
  sample: ChartSample;
  previous: ChartSample | null;
  unit: string;
  format: (value: number) => string;
  trend: TrendColors;
  windowWidth: number;
}) {
  const left = Math.max(
    SCREEN_MARGIN,
    Math.min(windowWidth - POPOVER_WIDTH - SCREEN_MARGIN, anchorX - POPOVER_WIDTH / 2),
  );
  const above = anchorY - POPOVER_HEIGHT - 16;
  const top = above >= TOP_SAFE ? above : anchorY + 16;
  const trend = previous ? Math.sign(sample.value - previous.value) : 0;
  const level = format(sample.value);
  const tight = unit.startsWith('%') || unit.startsWith('°');

  return (
    <View
      accessibilityLabel={`${level}${unit ? `${tight ? '' : ' '}${unit}` : ''} at ${formatClock24(sample.timestamp)}${
        trend > 0 ? ', up' : trend < 0 ? ', down' : ''
      }`}
      style={[styles.popover, { borderColor: color, left, top }]}
    >
      <View style={styles.popoverTop}>
        <Text style={styles.popoverValue}>
          {level}
          {unit ? <Text style={styles.popoverUnit}>{`${tight ? '' : ' '}${unit}`}</Text> : null}
        </Text>
        {trend !== 0 ? (
          <Text style={[styles.popoverArrow, { color: trend > 0 ? colorsFor.up : colorsFor.down }]}>
            {trend > 0 ? '▲' : '▼'}
          </Text>
        ) : null}
      </View>
      <Text style={styles.popoverTime}>{formatClock24(sample.timestamp)}</Text>
    </View>
  );
}

// A firmer tick when a point opens, a lighter one when the popover closes.
// Haptics are cosmetic, so a device without them (or a failure) is ignored.
function tap(kind: 'select' | 'dismiss'): void {
  const run =
    kind === 'select'
      ? Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
      : Haptics.selectionAsync();
  run.catch(() => undefined);
}

function formatLevel(value: number): string {
  return Number.isInteger(value) ? `${value}` : value.toFixed(1);
}

function minutesOfDay(timestamp: string): number {
  const date = new Date(timestamp);
  return date.getHours() * 60 + date.getMinutes() + date.getSeconds() / 60;
}

function pad(value: number): string {
  return value < 10 ? `0${value}` : `${value}`;
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: 8,
  },
  axis: {
    height: CHART_HEIGHT,
    width: 32,
  },
  tick: {
    color: colors.muted,
    fontSize: 11,
    position: 'absolute',
    right: 0,
    textAlign: 'right',
    width: 32,
  },
  column: {
    flex: 1,
    gap: 4,
  },
  plot: {
    height: CHART_HEIGHT,
  },
  grid: {
    backgroundColor: colors.line,
    height: 1,
    left: 0,
    position: 'absolute',
    right: 0,
  },
  vGrid: {
    backgroundColor: colors.line,
    bottom: 0,
    opacity: 0.5,
    position: 'absolute',
    top: 0,
    width: 1,
  },
  segment: {
    backgroundColor: colors.accent,
    height: 2,
    position: 'absolute',
  },
  node: {
    backgroundColor: colors.bg,
    borderColor: colors.accent,
    borderRadius: 99,
    borderWidth: 2,
    position: 'absolute',
  },
  nodeThin: {
    borderWidth: 1,
  },
  nodeLatest: {
    backgroundColor: colors.accent,
    borderColor: colors.text,
  },
  times: {
    height: 16,
  },
  time: {
    color: colors.muted,
    fontSize: 11,
    fontVariant: ['tabular-nums'],
    position: 'absolute',
    textAlign: 'center',
    top: 0,
    width: LABEL_WIDTH,
  },
  popover: {
    backgroundColor: colors.card,
    borderColor: colors.accent,
    borderRadius: 10,
    borderWidth: 1,
    elevation: 6,
    gap: 2,
    height: POPOVER_HEIGHT,
    justifyContent: 'center',
    paddingHorizontal: 12,
    position: 'absolute',
    width: POPOVER_WIDTH,
  },
  popoverTop: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  popoverValue: {
    color: colors.text,
    fontSize: 20,
    fontVariant: ['tabular-nums'],
    fontWeight: '700',
  },
  popoverUnit: {
    color: colors.muted,
    fontSize: 12,
    fontWeight: '400',
  },
  popoverArrow: {
    fontSize: 14,
  },
  popoverTime: {
    color: colors.muted,
    fontSize: 13,
    fontVariant: ['tabular-nums'],
  },
});
