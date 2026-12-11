import { useNavigation, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { firstHistoryParam, historyDateTitle } from '../components/monthHistory';
import { resilienceColor } from '../components/readings';
import { colors } from '../components/ui';
import {
  addDays,
  levelRank,
  resilienceLevel,
  resilienceStatus,
  type ResilienceStatus,
} from '../resilience';
import { useAppState } from '../state/AppProvider';

export default function ResilienceDayScreen() {
  const { day } = useLocalSearchParams<{ day?: string | string[] }>();
  const key = firstHistoryParam(day);
  const navigation = useNavigation();
  const { resilience } = useAppState();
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
      {status ? <DayDetail previous={previous} status={status} /> : <Text style={styles.meta}>No day selected.</Text>}
    </ScrollView>
  );
}

function DayDetail({
  status,
  previous,
}: {
  status: ResilienceStatus;
  previous: ResilienceStatus | null;
}) {
  const reading = status.reading;
  if (!reading) {
    return (
      <>
        <Text style={styles.vital}>Not enough data</Text>
        <Text style={styles.meta}>
          {`${status.completeDays} of 5 complete days · ${status.wearDays} of 10 days of wear`}
        </Text>
        <MeaningBox />
      </>
    );
  }

  const was = previous?.reading;
  const changeLine = was
    ? levelRank(reading.level) > levelRank(was.level)
      ? `up from yesterday: ${was.level}`
      : levelRank(reading.level) < levelRank(was.level)
        ? `down from yesterday: ${was.level}`
        : `same as yesterday: ${was.level}`
    : 'No reading yesterday';

  const recoveryChange = was
    ? levelRank(reading.recovery.level) > levelRank(was.recovery.level)
      ? 'up'
      : levelRank(reading.recovery.level) < levelRank(was.recovery.level)
        ? 'down'
        : 'same'
    : null;
  const recoveryLine =
    was && recoveryChange
      ? recoveryChange === 'same'
        ? `Recovery is ${reading.recovery.level} · same as yesterday: ${was.recovery.level}`
        : `Recovery is ${reading.recovery.level} · ${recoveryChange} from yesterday: ${was.recovery.level}`
      : `Recovery is ${reading.recovery.level}`;
  const stress = resilienceLevel(reading.components.stress);
  const sleep = resilienceLevel(reading.components.nightRecovery);

  return (
    <>
      <Text style={[styles.vital, { color: resilienceColor(reading.level) }]}>{reading.level}</Text>
      <Text style={styles.change}>{changeLine}</Text>
      <View style={styles.metrics}>
        <Text style={[styles.metric, { color: resilienceColor(reading.recovery.level) }]}>{recoveryLine}</Text>
        <Text style={[styles.metric, { color: resilienceColor(stress) }]}>
          {`Stress management: ${stress}`}
        </Text>
        <Text style={[styles.metric, { color: resilienceColor(sleep) }]}>
          {`Sleep recovery: ${sleep}`}
        </Text>
      </View>
      <MeaningBox />
    </>
  );
}

function MeaningBox() {
  return (
    <View style={styles.meaning}>
      <Text style={styles.meaningTitle}>What do these mean?</Text>
      <Text style={styles.meaningBody}>
        Recovery is how well you are recovering from mental or physical stress
      </Text>
      <Text style={styles.meaningBody}>
        Stress management is how well your stress seemed to stay under control rather than variate.
      </Text>
      <Text style={styles.meaningBody}>
        Sleep recovery is how well you managed to restore and recover during sleep.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    backgroundColor: colors.bg,
    flex: 1,
  },
  content: {
    gap: 16,
    padding: 20,
    paddingBottom: 40,
  },
  date: {
    color: colors.text,
    fontSize: 24,
    fontWeight: '700',
  },
  vital: {
    color: colors.text,
    fontSize: 44,
    fontWeight: '700',
  },
  change: {
    color: colors.muted,
    fontSize: 17,
    lineHeight: 24,
  },
  metrics: {
    gap: 10,
  },
  metric: {
    color: colors.text,
    fontSize: 19,
    fontWeight: '600',
    lineHeight: 26,
  },
  meta: {
    color: colors.muted,
    fontSize: 16,
    lineHeight: 22,
  },
  meaning: {
    backgroundColor: colors.card,
    borderColor: colors.line,
    borderRadius: 12,
    borderWidth: 1,
    gap: 10,
    marginTop: 8,
    padding: 16,
  },
  meaningTitle: {
    color: colors.text,
    fontSize: 17,
    fontWeight: '700',
  },
  meaningBody: {
    color: colors.muted,
    fontSize: 15,
    lineHeight: 22,
  },
});
