import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { openRing } from '../ble/ringClient';
import {
  ActivityChart,
  formatTaken,
  formatUpdated,
  HeartRateChart,
  latestNight,
  OxygenMeter,
  ResiliencePanel,
  SleepNightSummary,
  StressPanel,
  Thermometer,
} from '../components/readings';
import { GoalEditor } from '../components/goalEditor';
import {
  CubeIcon,
  DropIcon,
  FlameIcon,
  HeartIcon,
  MoonIcon,
  PlayIcon,
  PulseIcon,
  RegenIcon,
  StopIcon,
  ThermometerIcon,
} from '../components/icons';
import { colors, FadeIn, MetricCard, RoundButton } from '../components/ui';
import {
  latestHeartRate,
  latestMetric,
  latestVital,
  stressDayKey,
  stressSummary,
  type MetricSample,
} from '../model';
import { ageOn } from '../profile';
import { resilienceOverview } from '../resilience';
import type { GoalKind } from '../sync/goalAlert';
import { pauseAutoSync } from '../sync/ringGate';
import { useAppState } from '../state/AppProvider';

const BEAT_POINTS = 40;

function latestToday(samples: { timestamp: string }[]): string | null {
  const now = new Date();
  let latest: string | null = null;
  for (const sample of samples) {
    const date = new Date(sample.timestamp);
    if (Number.isNaN(date.getTime())) continue;
    if (
      date.getFullYear() !== now.getFullYear() ||
      date.getMonth() !== now.getMonth() ||
      date.getDate() !== now.getDate()
    ) {
      continue;
    }
    if (!latest || sample.timestamp > latest) latest = sample.timestamp;
  }
  return latest;
}

function plotToday<T extends { timestamp: string }>(
  samples: T[] | undefined,
  read: (sample: T) => number,
): MetricSample[] {
  const today = stressDayKey(new Date());
  return [...(samples ?? [])]
    .filter((sample) => {
      const date = new Date(sample.timestamp);
      return stressDayKey(date) === today && Number.isFinite(read(sample));
    })
    .sort((left, right) => left.timestamp.localeCompare(right.timestamp))
    .map((sample) => ({ timestamp: sample.timestamp, value: read(sample) }));
}

export default function DashboardScreen() {
  const {
    busy,
    settings,
    lastPayload,
    resilience,
    scan,
    recordHeartRate,
    recordStress,
    withRing,
    saveAppSettings,
  } = useAppState();
  const [editingGoal, setEditingGoal] = useState<GoalKind | null>(null);
  const [heartPhase, setHeartPhase] = useState<'idle' | 'connecting' | 'live'>('idle');
  const [liveBpm, setLiveBpm] = useState<number | null>(null);
  const [beats, setBeats] = useState<MetricSample[]>([]);
  const [heartAt, setHeartAt] = useState<number | null>(null);
  const [heartError, setHeartError] = useState<string | null>(null);
  const [stressPhase, setStressPhase] = useState<'idle' | 'measuring'>('idle');
  const [liveStress, setLiveStress] = useState<number | null>(null);
  const [stressError, setStressError] = useState<string | null>(null);
  const heartStop = useRef<(() => void) | null>(null);
  const heartMounted = useRef(true);
  const bpmRef = useRef<number | null>(null);
  const night = latestNight(lastPayload?.sleep ?? []);
  const dayStress = stressSummary(lastPayload?.stress ?? [], lastPayload?.sleep ?? []);
  const resilienceCard = resilienceOverview(resilience);
  const storedHeart = latestHeartRate(lastPayload);
  const oxygen = latestVital(lastPayload?.vitalSpots, 'spo2');
  const temperature = latestVital(lastPayload?.vitalSpots, 'bodyTemperatureC');
  const storedStress = latestMetric(lastPayload?.stress);
  const measuringHeart = heartPhase === 'live';
  const heartTaken = measuringHeart && heartAt != null ? new Date(heartAt).toISOString() : storedHeart?.timestamp ?? null;

  const requireRing = (action: () => void) => {
    if (!settings.ringId) {
      router.push('/scan');
      return;
    }
    action();
  };

  useEffect(() => {
    heartMounted.current = true;
    return () => {
      heartMounted.current = false;
      heartStop.current?.();
    };
  }, []);

  const startHeart = async () => {
    if (!settings.ringId) {
      router.push('/scan');
      return;
    }
    const ringId = settings.ringId;
    setHeartError(null);
    setBeats([]);
    setLiveBpm(null);
    setHeartAt(null);
    setHeartPhase('connecting');
    bpmRef.current = null;
    const session = { cancel: false, stop: null as (() => void) | null };
    heartStop.current = () => {
      session.cancel = true;
      session.stop?.();
    };
    const resume = pauseAutoSync();
    try {
      await withRing(async () => {
        const client = await openRing(ringId);
        session.stop = () => client.stopHeartRate();
        if (session.cancel) return;
        if (heartMounted.current) setHeartPhase('live');
        await client.watchHeartRate((frame) => {
          if (!heartMounted.current) return;
          if (frame.kind !== 'bpm') return;
          bpmRef.current = frame.bpm;
          setLiveBpm(frame.bpm);
          const now = Date.now();
          setHeartAt(now);
          setBeats((current) =>
            [...current, { timestamp: new Date(now).toISOString(), value: frame.bpm }].slice(-BEAT_POINTS),
          );
        });
      });
    } catch (caught) {
      if (heartMounted.current && !session.cancel) {
        setHeartError(caught instanceof Error ? caught.message : 'The heart-rate monitor stopped.');
      }
    } finally {
      resume();
      heartStop.current = null;
      if (heartMounted.current) {
        setHeartPhase('idle');
        setBeats([]);
      }
      const bpm = bpmRef.current;
      if (bpm !== null) void recordHeartRate(bpm);
    }
  };

  const measureStressReading = async () => {
    if (!settings.ringId) {
      router.push('/scan');
      return;
    }
    const ringId = settings.ringId;
    setStressError(null);
    setLiveStress(null);
    setStressPhase('measuring');
    const resume = pauseAutoSync();
    try {
      const value = await withRing(async () => {
        const client = await openRing(ringId);
        return client.measureStress();
      });
      if (value === null) {
        setStressError('The ring did not return a stress reading.');
        return;
      }
      setLiveStress(value);
      await recordStress(value);
    } catch (caught) {
      setStressError(caught instanceof Error ? caught.message : 'The stress reading stopped.');
    } finally {
      resume();
      setStressPhase('idle');
    }
  };

  const heartAction =
    heartPhase === 'idle' ? (
      <RoundButton
        color={colors.heart}
        disabled={busy}
        icon={PlayIcon}
        label="Measure heart rate"
        onPress={() => void startHeart()}
      />
    ) : (
      <RoundButton
        busy={heartPhase === 'connecting'}
        color={colors.heart}
        icon={StopIcon}
        label={heartPhase === 'connecting' ? 'Cancel' : 'Stop'}
        onPress={() => heartStop.current?.()}
      />
    );

  return (
    <View style={styles.screen}>
      <ScrollView
        contentContainerStyle={styles.content}
        contentInsetAdjustmentBehavior="automatic"
        showsVerticalScrollIndicator={false}
        style={styles.screen}
      >
        <FadeIn>
          <MetricCard
            caption={formatUpdated(latestToday(lastPayload?.steps ?? [])) ?? 'Not updated today'}
            color={colors.activity}
            icon={FlameIcon}
            onPress={() => router.push('/activity')}
            title="Today"
          >
            <ActivityChart
              calorieGoal={settings.calorieGoal}
              onEditGoal={setEditingGoal}
              profile={settings.profile}
              onOpenSleep={() => router.push('/sleep')}
              onOpenStress={() => router.push('/stress')}
              sleep={lastPayload?.sleep ?? []}
              stepGoal={settings.stepGoal}
              steps={lastPayload?.steps ?? []}
              stress={lastPayload?.stress ?? []}
            />
          </MetricCard>
        </FadeIn>

        <FadeIn delay={70}>
          <MetricCard
            action={heartAction}
            color={colors.heart}
            icon={HeartIcon}
            onPress={() => router.push('/heart')}
            title="Heart rate"
          >
            <HeartRateChart
              bpm={measuringHeart ? liveBpm : storedHeart?.bpm ?? null}
              live={measuringHeart}
              samples={measuringHeart ? beats : plotToday(lastPayload?.heartRate, (sample) => sample.bpm)}
            />
            <TakenLine timestamp={heartTaken} />
            {heartError ? <Text style={styles.warning}>{heartError}</Text> : null}
          </MetricCard>
        </FadeIn>

        <FadeIn delay={140}>
          <MetricCard
            action={
              <RoundButton
                color={colors.oxygen}
                disabled={busy}
                icon={PlayIcon}
                label="Measure blood oxygen"
                onPress={() => requireRing(() => void scan('spo2'))}
              />
            }
            color={colors.oxygen}
            icon={DropIcon}
            onPress={() => router.push('/oxygen')}
            title="Blood oxygen"
          >
            <OxygenMeter spo2={oxygen?.value ?? null} />
            <TakenLine timestamp={oxygen?.timestamp ?? null} />
          </MetricCard>
        </FadeIn>

        <FadeIn delay={210}>
          <MetricCard
            action={
              <RoundButton
                color={colors.temperature}
                disabled={busy}
                icon={PlayIcon}
                label="Measure body temperature"
                onPress={() => requireRing(() => void scan('temperature'))}
              />
            }
            color={colors.temperature}
            icon={ThermometerIcon}
            onPress={() => router.push('/temperature')}
            title="Body temperature"
          >
            <Thermometer celsius={temperature?.value ?? null} />
            <TakenLine timestamp={temperature?.timestamp ?? null} />
          </MetricCard>
        </FadeIn>

        <FadeIn delay={280}>
          <MetricCard
            action={
              <RoundButton
                busy={stressPhase === 'measuring'}
                color={colors.stress}
                disabled={busy && stressPhase !== 'measuring'}
                icon={PlayIcon}
                label="Measure stress"
                onPress={() => {
                  if (stressPhase === 'idle') void measureStressReading();
                }}
              />
            }
            color={colors.stress}
            icon={PulseIcon}
            onPress={() => router.push('/stress')}
            title="Stress"
          >
            <StressPanel
              live={stressPhase === 'measuring' ? liveStress : null}
              points={plotToday(lastPayload?.stress, (sample) => sample.value)}
              reading={storedStress}
              summary={dayStress}
            />
            <TakenLine timestamp={storedStress?.timestamp ?? null} />
            {stressError ? <Text style={styles.warning}>{stressError}</Text> : null}
          </MetricCard>
        </FadeIn>

        <FadeIn delay={350}>
          <MetricCard
            color={colors.resilience}
            icon={RegenIcon}
            onPress={() => router.push('/resilience')}
            title="Resilience"
          >
            <ResiliencePanel overview={resilienceCard} />
          </MetricCard>
        </FadeIn>

        <FadeIn delay={420}>
          <MetricCard color={colors.sleep} icon={MoonIcon} onPress={() => router.push('/sleep')} title="Sleep">
            {night ? (
              <SleepNightSummary
                age={ageOn(settings.profile.birthday)}
                debtResetAt={settings.sleepDebtResetAt}
                night={night}
                nights={lastPayload?.sleep ?? []}
              />
            ) : (
              <Text style={styles.meta}>No night stored yet. Sync while the ring is nearby.</Text>
            )}
          </MetricCard>
        </FadeIn>

        <FadeIn delay={490}>
          <MetricCard
            caption="Live motion from the ring"
            color={colors.accent}
            icon={CubeIcon}
            onPress={() => {
              if (!busy) requireRing(() => router.push('/motion'));
            }}
            title="Accelerometer"
          />
        </FadeIn>
      </ScrollView>
      <GoalEditor
        current={editingGoal === 'calories' ? settings.calorieGoal : settings.stepGoal}
        kind={editingGoal}
        onAddDetails={() => {
          setEditingGoal(null);
          router.push('/config');
        }}
        onClose={() => setEditingGoal(null)}
        profile={settings.profile}
        onSave={(kind, value) => {
          setEditingGoal(null);
          void saveAppSettings(
            kind === 'steps' ? { ...settings, stepGoal: value } : { ...settings, calorieGoal: value },
          );
        }}
      />
    </View>
  );
}

function TakenLine({ timestamp }: { timestamp: string | null }) {
  const label = formatTaken(timestamp);
  if (!label) return null;
  return <Text style={styles.meta}>{label}</Text>;
}

const styles = StyleSheet.create({
  screen: {
    backgroundColor: colors.bg,
    flex: 1,
  },
  content: {
    gap: 14,
    padding: 20,
    paddingBottom: 48,
  },
  meta: {
    color: colors.muted,
    fontSize: 14,
    lineHeight: 20,
  },
  warning: {
    color: colors.danger,
    fontSize: 14,
    lineHeight: 20,
  },
});
