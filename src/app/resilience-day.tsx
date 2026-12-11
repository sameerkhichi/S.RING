import { useNavigation, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { firstHistoryParam, historyDateTitle } from '../components/monthHistory';
import { resilienceColor } from '../components/readings';
import { colors } from '../components/ui';
import {
  addDays,
  levelRank,
  resilienceStatus,
  type ResilienceRecord,
  type ResilienceStatus,
} from '../resilience';
import { useAppState } from '../state/AppProvider';

export default function ResilienceDayScreen() {
  const { day } = useLocalSearchParams<{ day?: string | string[] }>();
  const key = firstHistoryParam(day);
  const navigation = useNavigation();
  const { resilience } = useAppState();
  const record = useMemo(() => resilience.find((item) => item.key === key) ?? null, [key, resilience]);
  const status = useMemo(() => (key ? resilienceStatus(resilience, key) : null), [key, resilience]);
  const previous = useMemo(() => {
    const before = addDays(key, -1);
    return before ? resilienceStatus(resilience, before) : null;
  }, [key, resilience]);
  const title = historyDateTitle(key, 'Resilience');

  useEffect(() => {
    navigation.setOptions({ title });
  }, [navigation, title]);

  return (
    <ScrollView contentContainerStyle={styles.content} style={styles.screen}>
      <Text style={styles.date}>{title}</Text>
      {status ? <DayDetail previous={previous} record={record} status={status} /> : <Text style={styles.meta}>No day selected.</Text>}
    </ScrollView>
  );
}

function DayDetail({
  status,
  previous,
  record,
}: {
  status: ResilienceStatus;
  previous: ResilienceStatus | null;
  record: ResilienceRecord | null;
}) {
  const reading = status.reading;
  if (!reading) {
    return (
      <>
        <Text style={styles.vital}>Not enough data</Text>
        <Text style={styles.meta}>
          {`${status.completeDays} of 5 complete days · ${status.wearDays} of 10 days of wear`}
        </Text>
        {record ? <ContributorBlock record={record} /> : null}
      </>
    );
  }

  const was = previous?.reading;
  let wasLine = 'No reading the day before';
  if (was) {
    const rank = levelRank(reading.level);
    const before = levelRank(was.level);
    const arrow = rank > before ? ' ↑' : rank < before ? ' ↓' : '';
    wasLine = `Was ${was.level}${arrow}`;
  }

  return (
    <>
      <Text style={[styles.vital, { color: resilienceColor(reading.level) }]}>{reading.level}</Text>
      <Text style={styles.meta}>{`${reading.score} · ${wasLine}`}</Text>
      <Text style={[styles.meta, { color: colors.resilience }]}>
        {`Recovery ${reading.recovery.level} · ${reading.recovery.score}`}
      </Text>
      <View style={styles.summaryRow}>
        <Stat label="Stress" value={`${reading.components.stress}`} />
        <Stat label="Daytime" value={`${reading.components.daytimeRecovery}`} />
        <Stat label="Night" value={`${reading.components.nightRecovery}`} />
      </View>
      {record ? <ContributorBlock record={record} /> : null}
    </>
  );
}

function ContributorBlock({ record }: { record: ResilienceRecord }) {
  const night = record.night;
  return (
    <View style={styles.block}>
      <Text style={styles.section}>This day</Text>
      <Row
        label="Stress load"
        note={
          record.stressScore === null
            ? 'Needs at least six daytime stress samples.'
            : `Average ${formatMaybe(record.stressAverage)} · load ${formatMaybe(record.stressLoad)}`
        }
        value={formatMaybe(record.stressScore)}
      />
      <Row
        label="Restorative time"
        note={
          record.daytimeRecovery === null
            ? 'Needs daytime stress samples.'
            : `${record.restorativeMinutes} of ${record.coveredMinutes} quiet minutes`
        }
        value={formatMaybe(record.daytimeRecovery)}
      />
      <Row
        label="Sleep score"
        note={night ? 'Estimated from the stages that ended this day.' : 'No night ending this day.'}
        value={night ? `${night.sleepScore}` : '—'}
      />
      <Row
        label="Resting heart rate"
        note={
          !night
            ? 'No night ending this day.'
            : night.restingHrScore === null
              ? 'Needs a personal baseline from earlier nights.'
              : night.restingHr !== null
                ? `${formatMaybe(night.restingHr)} bpm vs earlier nights`
                : 'No overnight heart rate.'
        }
        value={formatMaybe(night?.restingHrScore ?? null)}
      />
      <Row
        label="HRV balance"
        note={
          !night
            ? 'No night ending this day.'
            : night.hrvScore === null
              ? 'Needs overnight HRV and a personal baseline.'
              : night.hrvAverage !== null
                ? `Average ${formatMaybe(night.hrvAverage)} vs earlier nights`
                : 'No overnight HRV.'
        }
        value={formatMaybe(night?.hrvScore ?? null)}
      />
      <Row
        label="Recovery index"
        note={
          !night
            ? 'No night ending this day.'
            : night.recoveryIndexScore === null
              ? 'Needs enough overnight heart-rate samples.'
              : night.recoveryIndexPosition !== null
                ? `Lowest heart rate at ${Math.round(night.recoveryIndexPosition * 100)}% through the night`
                : 'No overnight heart rate.'
        }
        value={formatMaybe(night?.recoveryIndexScore ?? null)}
      />
    </View>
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

function Row({ label, value, note }: { label: string; value: string; note: string }) {
  return (
    <View style={styles.row}>
      <View style={styles.rowHead}>
        <Text style={styles.rowLabel}>{label}</Text>
        <Text style={styles.rowValue}>{value}</Text>
      </View>
      <Text style={styles.meta}>{note}</Text>
    </View>
  );
}

function formatMaybe(value: number | null | undefined): string {
  if (value === null || value === undefined) return '—';
  return Number.isInteger(value) ? `${value}` : value.toFixed(1);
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
  vital: {
    color: colors.text,
    fontSize: 40,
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
  block: {
    gap: 12,
    marginTop: 4,
  },
  section: {
    color: colors.text,
    fontSize: 16,
    fontWeight: '700',
  },
  row: {
    gap: 2,
  },
  rowHead: {
    alignItems: 'baseline',
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  rowLabel: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '600',
  },
  rowValue: {
    color: colors.text,
    fontSize: 18,
    fontVariant: ['tabular-nums'],
    fontWeight: '700',
  },
});
