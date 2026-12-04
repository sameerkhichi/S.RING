import { router } from 'expo-router';
import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { MonthHistory, type HistoryCell } from '../components/monthHistory';
import { colors } from '../components/ui';
import { stressBand, stressHistoryDays, stressMonthScore, type StressBand, type StressHistoryDay } from '../model';
import { useAppState } from '../state/AppProvider';

const bandColor: Record<StressBand, string> = {
  Relaxed: colors.ok,
  Low: '#8fd18a',
  Moderate: '#f0c36a',
  High: colors.danger,
};

export default function StressHistoryScreen() {
  const { lastPayload } = useAppState();
  const history = useMemo(
    () => stressHistoryDays(lastPayload?.stress ?? [], lastPayload?.sleep ?? []),
    [lastPayload?.sleep, lastPayload?.stress],
  );
  const days = useMemo<HistoryCell[]>(() => history.map(historyCell), [history]);

  return (
    <MonthHistory
      days={days}
      emptyMessage="No daytime stress saved for this month."
      footer={(month) => <MonthScore days={history} month={month.month} year={month.year} />}
      intro="Each day shows the daytime average, then the peak and the minimum. Days the phone never stored stay empty."
      onOpenDay={(key) => router.push({ pathname: '/stress-day', params: { day: key } })}
    />
  );
}

function historyCell(day: StressHistoryDay): HistoryCell {
  return {
    key: day.key,
    primary: `${day.average}`,
    secondary: `${day.peak}–${day.minimum}`,
    color: bandColor[stressBand(day.average)],
    detail: `average ${day.average}, peak ${day.peak}, minimum ${day.minimum}`,
  };
}

function MonthScore({ days, year, month }: { days: StressHistoryDay[]; year: number; month: number }) {
  const score = stressMonthScore(days, year, month);
  if (!score) return null;
  const color = bandColor[score.band];
  return (
    <View accessibilityLabel={`Month stress ${score.average}, ${score.band}`} style={styles.score}>
      <Text style={[styles.value, { color }]}>{score.average}</Text>
      <View>
        <Text style={[styles.band, { color }]}>{score.band}</Text>
        <Text style={styles.caption}>Month</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  score: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 12,
    justifyContent: 'center',
    paddingTop: 8,
  },
  value: {
    fontSize: 36,
    fontVariant: ['tabular-nums'],
    fontWeight: '700',
  },
  band: {
    fontSize: 16,
    fontWeight: '700',
  },
  caption: {
    color: colors.muted,
    fontSize: 13,
  },
});
