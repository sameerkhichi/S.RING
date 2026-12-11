import { router } from 'expo-router';
import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { MonthHistory, type HistoryCell } from '../components/monthHistory';
import { resilienceColor } from '../components/readings';
import { colors } from '../components/ui';
import {
  resilienceHistory,
  resilienceMonthScore,
  shortLevel,
  type ResilienceReading,
} from '../resilience';
import { useAppState } from '../state/AppProvider';

export default function ResilienceHistoryScreen() {
  const { resilience } = useAppState();
  const history = useMemo(() => resilienceHistory(resilience), [resilience]);
  const days = useMemo<HistoryCell[]>(() => history.map(historyCell), [history]);

  return (
    <MonthHistory
      days={days}
      emptyMessage="No resilience reading for this month yet."
      footer={(month) => <MonthScore days={history} month={month.month} year={month.year} />}
      onOpenDay={(key) => router.push({ pathname: '/resilience-day', params: { day: key } })}
    />
  );
}

function historyCell(day: { key: string; reading: ResilienceReading }): HistoryCell {
  return {
    key: day.key,
    primary: `${day.reading.score}`,
    secondary: shortLevel(day.reading.level),
    color: resilienceColor(day.reading.level),
    detail: `${day.reading.level}, ${day.reading.score}`,
  };
}

function MonthScore({
  days,
  year,
  month,
}: {
  days: { key: string; reading: ResilienceReading }[];
  year: number;
  month: number;
}) {
  const score = resilienceMonthScore(days, year, month);
  if (!score) return null;
  const color = resilienceColor(score.level);
  return (
    <View accessibilityLabel={`Month resilience ${score.level}, ${score.days} days`} style={styles.score}>
      <Text style={[styles.value, { color }]}>{score.level}</Text>
      <View>
        <Text style={[styles.band, { color }]}>Month</Text>
        <Text style={styles.caption}>{`${score.days} day${score.days === 1 ? '' : 's'}`}</Text>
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
    fontSize: 28,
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
