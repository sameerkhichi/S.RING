import { router, useLocalSearchParams, useNavigation } from 'expo-router';
import { useEffect, useMemo } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { activityHistoryDays, type ActivityHistoryDay } from '../model';
import { blockEnergy, energyForDay, type BodyProfile } from '../profile';
import { useAppState } from '../state/AppProvider';
import { firstHistoryParam, historyDateTitle, MonthHistory, type HistoryCell } from './monthHistory';
import { formatClock, formatCount, formatDistance } from './readings';
import { colors } from './ui';

export function ActivityHistory() {
  const { lastPayload, settings } = useAppState();
  const profile = settings.profile;
  const days = useMemo<HistoryCell[]>(() => {
    return activityHistoryDays(lastPayload?.steps ?? []).map((day) => {
      const energy = energyForDay(day.samples, day.key, profile);
      const steps = formatCount(day.steps);
      const distance = formatDistance(energy.distanceMeters);
      const calories = formatCount(energy.activeCalories);
      return {
        key: day.key,
        primary: steps,
        secondary: `${distance} · ${calories} cal`,
        color: colors.activity,
        detail: `${steps} steps, ${distance}, ${calories} calories`,
      };
    });
  }, [lastPayload?.steps, profile]);

  return (
    <MonthHistory
      days={days}
      emptyMessage="No steps saved for this month."
      onOpenDay={(key) => router.push({ pathname: '/activity-day', params: { day: key } })}
    />
  );
}

export function ActivityDay() {
  const { day } = useLocalSearchParams<{ day?: string | string[] }>();
  const key = firstHistoryParam(day);
  const navigation = useNavigation();
  const { lastPayload, settings } = useAppState();
  const record = useMemo(() => {
    return activityHistoryDays(lastPayload?.steps ?? []).find((item) => item.key === key) ?? null;
  }, [key, lastPayload?.steps]);
  const title = historyDateTitle(key, 'Activity');

  useEffect(() => {
    navigation.setOptions({ title });
  }, [navigation, title]);

  return (
    <ScrollView contentContainerStyle={styles.content} style={styles.screen}>
      <Text style={styles.date}>{title}</Text>
      {record ? <DayDetail profile={settings.profile} record={record} /> : <Text style={styles.meta}>No steps for this day.</Text>}
    </ScrollView>
  );
}

function DayDetail({ record, profile }: { record: ActivityHistoryDay; profile: BodyProfile }) {
  const energy = energyForDay(record.samples, record.key, profile);
  return (
    <>
      <View style={styles.summaryRow}>
        <Stat label="Steps" value={formatCount(record.steps)} />
        <Stat label="Distance" value={formatDistance(energy.distanceMeters)} />
        <Stat label="Active cal" value={formatCount(energy.activeCalories)} />
      </View>
      {energy.totalCalories === null ? (
        <Text style={styles.meta}>Add your birthday, weight and height in Config to see total calories.</Text>
      ) : (
        <View style={styles.summaryRow}>
          <Stat label="Total cal" value={formatCount(energy.totalCalories)} />
          <Stat label="Resting cal" value={formatCount(energy.restingCalories ?? 0)} />
        </View>
      )}
      {record.samples.map((sample, index) => {
        const block = blockEnergy(sample, profile);
        return (
          <View key={`${sample.timestamp}-${index}`} style={styles.row}>
            <Text style={styles.time}>{formatClock(sample.timestamp)}</Text>
            <Text style={styles.reading}>
              {`${formatCount(sample.steps)} steps · ${formatDistance(block.distanceMeters)} · ${formatCount(block.activeCalories)} cal`}
            </Text>
          </View>
        );
      })}
    </>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.stat}>
      <Text adjustsFontSizeToFit numberOfLines={1} style={styles.value}>
        {value}
      </Text>
      <Text style={styles.meta}>{label}</Text>
    </View>
  );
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
  row: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 12,
    justifyContent: 'space-between',
  },
  time: {
    color: colors.muted,
    fontSize: 16,
    fontVariant: ['tabular-nums'],
  },
  reading: {
    color: colors.text,
    flexShrink: 1,
    fontSize: 16,
    fontVariant: ['tabular-nums'],
    fontWeight: '700',
    textAlign: 'right',
  },
  meta: {
    color: colors.muted,
    fontSize: 14,
    lineHeight: 20,
  },
});
