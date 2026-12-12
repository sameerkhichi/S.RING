import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { DebugLog } from '../components/debugLogView';
import { formatDuration, latestNight } from '../components/readings';
import { Card, colors } from '../components/ui';
import {
  clearTestFlightDiagnostics,
  getDiagnosticsSnapshot,
  type DiagnosticsSnapshot,
} from '../diagnostics/testFlightDiagnostics';
import { latestHeartRate, latestVital, type UploadPayload } from '../model';
import { getStorageSizes, type StorageSizes } from '../sync/storage';
import { useBackgroundWake } from '../sync/wakeLog';
import { useAppState } from '../state/AppProvider';

function totalSteps(payload: { steps: { steps: number }[] } | null): number {
  if (!payload) return 0;
  return payload.steps.reduce((sum, sample) => sum + sample.steps, 0);
}

function latestSample(payload: UploadPayload | null): string | null {
  const sample = payload?.heartRate.at(-1);
  if (!sample) return null;
  return `${sample.bpm} bpm at ${new Date(sample.timestamp).toLocaleString()}`;
}

function formatReading(value: number | null | undefined, suffix = ''): string {
  return typeof value === 'number' ? `${value}${suffix}` : '—';
}

export default function DebugScreen() {
  const lastWake = useBackgroundWake();
  const { busy, status, lastPayload } = useAppState();
  const newestHeartRate = latestSample(lastPayload);
  const motion = lastPayload?.accelerometer;
  const night = latestNight(lastPayload?.sleep ?? []);
  const storedHeart = latestHeartRate(lastPayload);
  const oxygen = latestVital(lastPayload?.vitalSpots, 'spo2');
  const temperature = latestVital(lastPayload?.vitalSpots, 'bodyTemperatureC');

  return (
    <ScrollView contentContainerStyle={styles.content} style={styles.screen}>
      <View style={styles.banner}>
        <Text style={styles.bannerText}>Debug information was left available for advanced users</Text>
      </View>

      <Card>
        <Text style={styles.label}>Last reading</Text>
        <View style={styles.metrics}>
          <Metric label="Heart rate" value={formatReading(storedHeart?.bpm)} />
          <Metric label="SpO2" value={formatReading(oxygen?.value, '%')} />
          <Metric
            label="Temp"
            value={typeof temperature?.value === 'number' ? `${temperature.value.toFixed(1)}°` : '—'}
          />
          <Metric label="HR samples" value={`${lastPayload?.heartRate.length ?? 0}`} />
          <Metric label="Steps" value={`${totalSteps(lastPayload)}`} />
          <Metric label="Asleep" value={night ? formatDuration(night.minutesAsleep) : '—'} />
        </View>
        {motion ? (
          <Text style={styles.meta}>
            Accelerometer {motion.x.toFixed(2)} x, {motion.y.toFixed(2)} y, {motion.z.toFixed(2)} z g
          </Text>
        ) : null}
        {newestHeartRate ? <Text style={styles.meta}>Newest stored heart rate {newestHeartRate}</Text> : null}
        {night ? (
          <Text style={styles.meta}>
            {`Latest sleep ${formatDuration(night.minutesAsleep)}, ${night.cycles.length} cycle${night.cycles.length === 1 ? '' : 's'}`}
          </Text>
        ) : null}
        {lastPayload?.warnings.map((warning) => (
          <Text key={warning} style={styles.warning}>
            {warning}
          </Text>
        ))}
        <Text style={styles.meta}>
          {lastPayload ? `Updated ${new Date(lastPayload.syncedAt).toLocaleString()}` : 'No reading yet.'}
        </Text>
        <Text style={styles.meta}>Stored samples use UTC.</Text>
      </Card>

      <Card>
        <Text style={styles.label}>Notes</Text>
        <View style={styles.notes}>
          <Text style={styles.body}>
            To ensure S.RING can download data from the ring, leave it open in the background.
          </Text>
          <Text style={styles.body}>
            Note the ring follows its own frequency clock and triggers sensor readings on its own and stores them directly on the ring.
          </Text>
          <Text style={styles.body}>
            Every time S.RING wakes to download data from the ring, it will also send waiting data packets to an endpoint if it is configured.
          </Text>
          <Text style={styles.body}>
            {lastWake
              ? `Last background wake: ${new Date(lastWake.startedAt).toLocaleString()}. ${wakeSavedLine(lastWake.note)}`
              : 'No background wake yet.'}
          </Text>
        </View>
      </Card>

      <Card>
        <Text style={styles.label}>Status</Text>
        <Text selectable style={styles.body}>
          {status}
        </Text>
        {busy ? <ActivityIndicator color={colors.accent} /> : null}
      </Card>

      <TestFlightDiagnosticsCard />

      <Card>
        <Text style={styles.label}>Debug</Text>
        <DebugLog empty="Scan or sync to fill this log. Earlier lines stay on this phone." />
      </Card>
    </ScrollView>
  );
}

function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${bytes} B`;
}

function TestFlightDiagnosticsCard() {
  const [snap, setSnap] = useState<DiagnosticsSnapshot>(() => getDiagnosticsSnapshot());
  const [storage, setStorage] = useState<StorageSizes | null>(null);

  useEffect(() => {
    const initial = getDiagnosticsSnapshot();
    setSnap(initial);
    if (!initial.enabled) return;
    let active = true;
    const refreshStorage = () => {
      void getStorageSizes()
        .then((sizes) => {
          if (active) setStorage(sizes);
        })
        .catch(() => undefined);
    };
    refreshStorage();
    const timer = setInterval(() => {
      setSnap(getDiagnosticsSnapshot());
    }, 2000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);

  if (!snap.enabled) return null;

  const currentMb = typeof snap.currentMemoryMb === 'number' ? `${snap.currentMemoryMb.toFixed(1)} MB` : '—';
  const peakMb = typeof snap.peakMemoryMb === 'number' ? `${snap.peakMemoryMb.toFixed(1)} MB` : '—';
  const warnings = snap.memoryWarnings ?? 0;
  const events = snap.events ?? [];

  return (
    <Card>
      <View style={styles.diagHeader}>
        <Text style={styles.label}>{`${snap.buildKind ?? 'TestFlight'} Diagnostics`}</Text>
        <Pressable
          accessibilityRole="button"
          onPress={() => {
            clearTestFlightDiagnostics();
            setSnap(getDiagnosticsSnapshot());
          }}
          style={styles.clearButton}
        >
          <Text style={styles.clearButtonText}>Clear</Text>
        </Pressable>
      </View>
      <View style={styles.metrics}>
        <Metric label="Current RAM" value={currentMb} />
        <Metric label="Peak RAM" value={peakMb} />
        <Metric label="Mem warnings" value={`${warnings}`} />
        {storage ? (
          <>
            <Metric label="Queue size" value={formatBytes(storage.queueBytes)} />
            <Metric label="History size" value={formatBytes(storage.lastPayloadBytes)} />
          </>
        ) : null}
      </View>
      {snap.lastCrash ? (
        <View style={styles.crashBox}>
          <Text style={styles.crashTitle}>Previous crash / unexpected exit</Text>
          <Text selectable style={styles.crashText}>
            {snap.lastCrash}
          </Text>
        </View>
      ) : (
        <Text style={styles.meta}>No unexpected exit or crash recorded.</Text>
      )}
      <Text selectable style={styles.diagLog}>
        {events.length > 0 ? events.slice(0, 40).join('\n') : 'No diagnostic events yet.'}
      </Text>
    </Card>
  );
}

function wakeSavedLine(note: string): string {
  if (note === 'Saved and sent.' || note === 'Saved on Phone.') return note;
  if (/\bSent \d|\bSynced and sent\b/i.test(note)) return 'Saved and sent.';
  if (/saved on the phone|downloaded the ring|nothing new to send|nothing waiting|already saved/i.test(note)) {
    return 'Saved on Phone.';
  }
  return note;
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.metric}>
      <Text style={styles.metricValue}>{value}</Text>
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
  banner: {
    backgroundColor: colors.raised,
    borderColor: colors.line,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  bannerText: {
    color: colors.muted,
    fontSize: 14,
    lineHeight: 20,
  },
  label: {
    color: colors.muted,
    fontSize: 13,
    fontWeight: '700',
    textTransform: 'uppercase',
  },
  notes: {
    gap: 10,
  },
  body: {
    color: colors.text,
    fontSize: 16,
    lineHeight: 22,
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
  metrics: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  metric: {
    flexGrow: 1,
    gap: 2,
    minWidth: '28%',
  },
  metricValue: {
    color: colors.text,
    fontSize: 22,
    fontWeight: '700',
  },
  diagHeader: {
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  clearButton: {
    borderColor: colors.line,
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  clearButtonText: {
    color: colors.muted,
    fontSize: 12,
    fontWeight: '600',
  },
  crashBox: {
    backgroundColor: 'rgba(255, 107, 107, 0.12)',
    borderColor: colors.danger,
    borderRadius: 10,
    borderWidth: 1,
    gap: 6,
    padding: 10,
  },
  crashTitle: {
    color: colors.danger,
    fontSize: 13,
    fontWeight: '700',
    textTransform: 'uppercase',
  },
  crashText: {
    color: colors.text,
    fontSize: 12,
    lineHeight: 17,
  },
  diagLog: {
    color: colors.muted,
    fontSize: 12,
    lineHeight: 17,
  },
});
