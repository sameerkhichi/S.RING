import { router, useLocalSearchParams, useNavigation } from 'expo-router';
import { useEffect, useMemo } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import {
  heartRateHistoryDays,
  spo2HistoryDays,
  temperatureHistoryDays,
  type ReadingHistoryDay,
  type UploadPayload,
} from '../model';
import { temperatureZone } from '../sync/temperatureAlert';
import { useAppState } from '../state/AppProvider';
import { firstHistoryParam, historyDateTitle, MonthHistory, type HistoryCell } from './monthHistory';
import { oxygenBand } from './readings';
import {
  COLD_BLUE,
  HEART_MAX,
  HEART_MIN,
  HEART_TICKS,
  OXYGEN_MAX,
  OXYGEN_MIN,
  OXYGEN_TICKS,
  TEMP_CHART_MAX,
  TEMP_CHART_MIN,
  TEMP_CHART_TICKS,
  TimeChart,
  type TrendColors,
} from './timeChart';
import { colors } from './ui';

export type VitalKind = 'heart' | 'oxygen' | 'temperature';

const VITALS: Record<
  VitalKind,
  {
    title: string;
    emptyMonth: string;
    emptyDay: string;
    dayPath: '/heart-day' | '/oxygen-day' | '/temperature-day';
    formatPrimary: (value: number) => string;
    formatExtreme: (value: number) => string;
    chart: {
      min: number;
      max: number;
      ticks: number[];
      unit: string;
      trend: TrendColors;
      format?: (value: number) => string;
    };
    color: (average: number) => string;
    // The line colour on the day chart.
    line: string;
  }
> = {
  heart: {
    title: 'Heart rate',
    emptyMonth: 'No heart rate saved for this month.',
    emptyDay: 'No heart rate for this day.',
    dayPath: '/heart-day',
    formatPrimary: (value) => `${value}`,
    formatExtreme: (value) => `${value}`,
    chart: {
      min: HEART_MIN,
      max: HEART_MAX,
      ticks: HEART_TICKS,
      unit: 'bpm',
      trend: { up: colors.danger, down: colors.ok },
    },
    color: () => colors.heart,
    line: colors.heart,
  },
  oxygen: {
    title: 'Blood oxygen',
    emptyMonth: 'No blood oxygen saved for this month.',
    emptyDay: 'No blood oxygen for this day.',
    dayPath: '/oxygen-day',
    formatPrimary: (value) => `${value}`,
    formatExtreme: (value) => `${value}`,
    // Higher oxygen is the good direction.
    chart: {
      min: OXYGEN_MIN,
      max: OXYGEN_MAX,
      ticks: OXYGEN_TICKS,
      unit: '%',
      trend: { up: colors.ok, down: colors.danger },
    },
    color: (average) => oxygenBand(average).color,
    line: colors.oxygen,
  },
  temperature: {
    title: 'Body temperature',
    emptyMonth: 'No body temperature saved for this month.',
    emptyDay: 'No body temperature for this day.',
    dayPath: '/temperature-day',
    formatPrimary: (value) => value.toFixed(1),
    formatExtreme: (value) => value.toFixed(1),
    // Colder is not automatically good, so down is blue rather than green.
    chart: {
      min: TEMP_CHART_MIN,
      max: TEMP_CHART_MAX,
      ticks: TEMP_CHART_TICKS,
      unit: '°C',
      trend: { up: colors.danger, down: COLD_BLUE },
      format: (value) => value.toFixed(1),
    },
    color: (average) => temperatureColor(average),
    line: colors.temperature,
  },
};

export function VitalHistory({ kind }: { kind: VitalKind }) {
  const { lastPayload } = useAppState();
  const copy = VITALS[kind];
  const days = useMemo(() => historyCells(kind, lastPayload), [kind, lastPayload]);

  return (
    <MonthHistory
      days={days}
      emptyMessage={copy.emptyMonth}
      onOpenDay={(key) => router.push({ pathname: copy.dayPath, params: { day: key } })}
    />
  );
}

export function VitalDay({ kind }: { kind: VitalKind }) {
  const { day } = useLocalSearchParams<{ day?: string | string[] }>();
  const key = firstHistoryParam(day);
  const navigation = useNavigation();
  const { lastPayload } = useAppState();
  const copy = VITALS[kind];
  const record = useMemo(() => {
    return readingsFor(kind, lastPayload).find((item) => item.key === key) ?? null;
  }, [key, kind, lastPayload]);
  const title = historyDateTitle(key, copy.title);

  useEffect(() => {
    navigation.setOptions({ title });
  }, [navigation, title]);

  return (
    <ScrollView contentContainerStyle={styles.content} style={styles.screen}>
      <Text style={styles.date}>{title}</Text>
      {record ? (
        <DayDetail copy={copy} record={record} />
      ) : (
        <Text style={styles.meta}>{copy.emptyDay}</Text>
      )}
    </ScrollView>
  );
}

function DayDetail({
  copy,
  record,
}: {
  copy: (typeof VITALS)[VitalKind];
  record: ReadingHistoryDay;
}) {
  return (
    <>
      <View style={styles.summaryRow}>
        <Stat label="Average" value={copy.formatPrimary(record.average)} />
        <Stat label="Peak" value={copy.formatExtreme(record.peak)} />
        <Stat label="Minimum" value={copy.formatExtreme(record.minimum)} />
      </View>
      <TimeChart
        color={copy.line}
        format={copy.chart.format}
        label={`${copy.title} over the day`}
        max={copy.chart.max}
        min={copy.chart.min}
        samples={record.samples}
        ticks={copy.chart.ticks}
        trend={copy.chart.trend}
        unit={copy.chart.unit}
      />
    </>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.value}>{value}</Text>
      <Text style={styles.meta}>{label}</Text>
    </View>
  );
}

function historyCells(kind: VitalKind, payload: UploadPayload | null): HistoryCell[] {
  const copy = VITALS[kind];
  return readingsFor(kind, payload).map((day) => ({
    key: day.key,
    primary: copy.formatPrimary(day.average),
    secondary: `${copy.formatExtreme(day.peak)}–${copy.formatExtreme(day.minimum)}`,
    color: copy.color(day.average),
    detail: `average ${copy.formatPrimary(day.average)}, peak ${copy.formatExtreme(day.peak)}, minimum ${copy.formatExtreme(day.minimum)}`,
  }));
}

function readingsFor(kind: VitalKind, payload: UploadPayload | null): ReadingHistoryDay[] {
  if (kind === 'heart') return heartRateHistoryDays(payload?.heartRate ?? []);
  if (kind === 'oxygen') return spo2HistoryDays(payload?.vitalSpots ?? []);
  return temperatureHistoryDays(payload?.vitalSpots ?? []);
}

function temperatureColor(celsius: number): string {
  const tone = temperatureZone(celsius).tone;
  if (tone === 'ok') return colors.ok;
  if (tone === 'warn') return '#f0c36a';
  return colors.danger;
}

const styles = StyleSheet.create({
  screen: {
    backgroundColor: colors.bg,
    flex: 1,
  },
  content: {
    gap: 14,
    padding: 20,
    paddingBottom: 40,
  },
  date: {
    color: colors.text,
    fontSize: 22,
    fontWeight: '700',
  },
  summaryRow: {
    flexDirection: 'row',
    gap: 12,
  },
  stat: {
    flex: 1,
    gap: 2,
  },
  value: {
    color: colors.text,
    fontSize: 28,
    fontVariant: ['tabular-nums'],
    fontWeight: '700',
  },
  meta: {
    color: colors.muted,
    fontSize: 14,
    lineHeight: 20,
  },
});
