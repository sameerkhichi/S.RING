import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';

import { HEART_RATE_INTERVALS, hasPendingFirmware } from '../ble/ringSettings';
import { Button, colors } from '../components/ui';
import { shownChecks, shownGesture, type WakeNotice } from '../model';
import { LOW_BATTERY_MAX_PERCENT, LOW_BATTERY_MIN_PERCENT } from '../sync/batteryAlert';
import { reportBattery } from '../sync/notifyBattery';
import { CATCHUP_HOURS } from '../sync/schedule';
import { useAppState } from '../state/AppProvider';

const THUMB = 24;

export default function ControlsScreen() {
  const { busy, settings, lastPayload, saveAppSettings, readRingFirmware, writeRingField, applyRingChecks } = useAppState();
  const [autoSync, setAutoSync] = useState(settings.autoSync);
  const [wakeNotifications, setWakeNotifications] = useState(settings.wakeNotifications);
  const [lowBatteryPercent, setLowBatteryPercent] = useState(settings.lowBatteryPercent);
  const draggingBattery = useRef(false);
  const [liveRead, setLiveRead] = useState(false);
  const [checkNote, setCheckNote] = useState('');
  const [gestureNote, setGestureNote] = useState('');
  const checks = shownChecks(settings);
  const gesture = shownGesture(settings);
  const pending = hasPendingFirmware(settings.pendingFirmware);
  const hrvUnanswered = Boolean(settings.firmware.readAt) && !settings.firmware.hrv && settings.pendingFirmware.hrv === null;

  useEffect(() => {
    setAutoSync(settings.autoSync);
  }, [settings.autoSync]);

  useEffect(() => {
    setWakeNotifications(settings.wakeNotifications);
  }, [settings.wakeNotifications]);

  useEffect(() => {
    if (draggingBattery.current) return;
    setLowBatteryPercent(settings.lowBatteryPercent);
  }, [settings.lowBatteryPercent]);

  useEffect(() => {
    if (!settings.ringId) return;
    let cancelled = false;
    void readRingFirmware()
      .then((message) => {
        if (cancelled) return;
        setLiveRead(true);
        setCheckNote(message);
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setLiveRead(false);
        setCheckNote(error instanceof Error ? error.message : 'The ring did not answer.');
      });
    return () => {
      cancelled = true;
    };
  }, [readRingFirmware, settings.ringId]);

  const toggleAutoSync = (value: boolean) => {
    setAutoSync(value);
    void saveAppSettings({ ...settings, autoSync: value });
  };

  const toggleWakeNotifications = (value: boolean) => {
    setWakeNotifications(value);
    void saveAppSettings({ ...settings, wakeNotifications: value });
  };

  const commitLowBattery = (percent: number) => {
    setLowBatteryPercent(percent);
    if (percent === settings.lowBatteryPercent) return;
    void saveAppSettings({ ...settings, lowBatteryPercent: percent }).then(() =>
      reportBattery(lastPayload?.battery ?? null, percent),
    );
  };

  const noteWrite = (message: string) => {
    setCheckNote(message);
    if (!message.includes('Saved on the phone')) setLiveRead(true);
  };

  const changeCheck = (field: 'spo2' | 'stress' | 'hrv', enabled: boolean) => {
    void writeRingField(field, { enabled }).then(noteWrite);
  };

  const writeSaved = async () => {
    try {
      const message = pending ? await applyRingChecks() : await readRingFirmware();
      setLiveRead(true);
      setCheckNote(message);
      setGestureNote('');
    } catch (error) {
      setLiveRead(false);
      setCheckNote(error instanceof Error ? error.message : 'The ring settings were not updated.');
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.content} style={styles.screen}>
      <View style={styles.row}>
        <View style={styles.rowText}>
          <Text style={styles.label}>Automatic background sync</Text>
          <Text style={styles.body}>
            S.RING checks for ring data when iOS allows background activity. That depends on scheduling, settings, battery, and how the phone is used. A wake sends waiting readings, then downloads from the ring when it is nearby. Opening the app downloads when {CATCHUP_HOURS} hours have passed. Leaving the app open does not start extra sensor checks. Leaving it in the switcher does not promise a wake, and swiping it away can stop the next one until you open it again. The download does not wait for Wi-Fi. A download reads the stored record and does not change the ring's settings.
          </Text>
        </View>
        <Switch
          accessibilityLabel="Automatic background sync"
          onValueChange={(value) => toggleAutoSync(value)}
          thumbColor={colors.text}
          trackColor={{ false: colors.line, true: colors.accent }}
          value={autoSync}
        />
      </View>

      <View style={styles.row}>
        <View style={styles.rowText}>
          <Text style={styles.label}>Wake notifications</Text>
          <Text style={styles.body}>
            A notice is sent after a wake saves a download from the ring, after it sends waiting readings, or either. This switch turns those notices off. Battery and temperature alerts stay on.
          </Text>
        </View>
        <Switch
          accessibilityLabel="Wake notifications"
          onValueChange={(value) => toggleWakeNotifications(value)}
          thumbColor={colors.text}
          trackColor={{ false: colors.line, true: colors.accent }}
          value={wakeNotifications}
        />
      </View>
      <View style={styles.intervals}>
        {WAKE_NOTICES.map((choice) => {
          const selected = settings.wakeNotice === choice.value;
          return (
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected }}
              key={choice.value}
              onPress={() => void saveAppSettings({ ...settings, wakeNotice: choice.value })}
              style={[styles.interval, selected && styles.intervalSelected]}
            >
              <Text style={[styles.intervalLabel, selected && styles.intervalLabelSelected]}>{choice.label}</Text>
            </Pressable>
          );
        })}
      </View>
      <Text style={styles.body}>{wakeNoticeLine(settings.wakeNotice)}</Text>

      <Text style={styles.label}>Battery</Text>
      <Text style={styles.batteryValue}>{lowBatteryPercent}%</Text>
      <BatteryLevelSlider
        onChange={setLowBatteryPercent}
        onCommit={commitLowBattery}
        onDragging={(dragging) => {
          draggingBattery.current = dragging;
        }}
        value={lowBatteryPercent}
      />
      <View style={styles.sliderScale}>
        <Text style={styles.scaleLabel}>{LOW_BATTERY_MIN_PERCENT}%</Text>
        <Text style={styles.scaleLabel}>{LOW_BATTERY_MAX_PERCENT}%</Text>
      </View>
      <Text style={styles.body}>
        Warns when the ring battery crosses below {lowBatteryPercent}%. The slider sets that level, from {LOW_BATTERY_MIN_PERCENT}% to {LOW_BATTERY_MAX_PERCENT}%.
      </Text>

      <Text style={styles.label}>Factory gesture control</Text>
      {gesture === null ? (
        <Text style={styles.body}>
          {settings.firmware.readAt
            ? 'The ring did not answer. Gesture control was left as it is.'
            : 'Gesture control has not been read from the ring yet.'}
        </Text>
      ) : (
        <CheckRow
          disabled={busy}
          label="Factory gesture control"
          onValueChange={(value) => {
            void writeRingField('gesture', { enabled: value }).then((message) => {
            setGestureNote(message);
            if (!message.includes('Saved on the phone')) setLiveRead(true);
          });
          }}
          value={gesture}
        />
      )}
      <Text style={styles.body}>
        This switch is the on/off saved on the ring. If you need to change it, do it through QRing. That functionality is coming soon.
      </Text>
      {gestureNote ? <Text style={styles.body}>{gestureNote}</Text> : null}

      <Text style={styles.label}>Ring frequency checks</Text>
      <Text style={styles.body}>{firmwareLabel(settings.firmware.readAt, liveRead, pending)}</Text>
      <Text style={styles.body}>
        Heart rate, blood oxygen, stress, and HRV are stored on the ring.
      </Text>
      <CheckRow
        disabled={busy}
        label="Heart rate"
        onValueChange={(value) => {
          void writeRingField('heartRate', { enabled: value, minutes: checks.heartRateMinutes }).then(noteWrite);
        }}
        value={checks.heartRate}
      />
      <Text style={styles.body}>Heart rate interval</Text>
      <View style={styles.intervals}>
        {HEART_RATE_INTERVALS.map((minutes) => {
          const selected = checks.heartRateMinutes === minutes;
          return (
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ selected }}
              disabled={busy}
              key={minutes}
              onPress={() => {
                void writeRingField('heartRate', { enabled: checks.heartRate, minutes }).then(noteWrite);
              }}
              style={[styles.interval, selected && styles.intervalSelected]}
            >
              <Text style={[styles.intervalLabel, selected && styles.intervalLabelSelected]}>{minutes} min</Text>
            </Pressable>
          );
        })}
      </View>
      {HEART_RATE_INTERVALS.every((minutes) => minutes !== checks.heartRateMinutes) ? (
        <Text style={styles.body}>The ring last reported {checks.heartRateMinutes} minutes.</Text>
      ) : null}
      <Text style={styles.body}>
        Five minutes fills every stored heart-rate slot. Fifteen, thirty, and sixty are the other choices. Fifteen is the cadence often seen on an R09.
      </Text>
      <CheckRow disabled={busy} label="Blood oxygen" onValueChange={(value) => changeCheck('spo2', value)} value={checks.spo2} />
      <CheckRow disabled={busy} label="Stress" onValueChange={(value) => changeCheck('stress', value)} value={checks.stress} />
      {hrvUnanswered ? (
        <Text style={styles.body}>HRV did not answer. It was left as it is.</Text>
      ) : (
        <CheckRow disabled={busy} label="HRV" onValueChange={(value) => changeCheck('hrv', value)} value={checks.hrv} />
      )}
      <Text style={styles.body}>
        Blood oxygen, stress, and HRV have no interval here. The firmware picks the cadence. Stress is about every 30 minutes, HRV about every 60, blood oxygen about hourly, and skin temperature about every 30. Those are observed values, not settings.
      </Text>
      {checkNote ? <Text style={styles.body}>{checkNote}</Text> : null}
      <Button
        disabled={busy}
        label={pending ? 'Write changes to the ring' : 'Read from ring'}
        onPress={() => void writeSaved()}
        tone="secondary"
      />
    </ScrollView>
  );
}

const WAKE_NOTICES: { value: WakeNotice; label: string }[] = [
  { value: 'download', label: 'Downloaded' },
  { value: 'sent', label: 'Sent' },
  { value: 'either', label: 'Either' },
];

function wakeNoticeLine(choice: WakeNotice): string {
  if (choice === 'download') return 'Notifies when a wake saves a download from the ring.';
  if (choice === 'sent') return 'Notifies when a wake sends at least one waiting reading.';
  return 'Notifies when a wake saves a download, sends waiting readings, or both.';
}

function BatteryLevelSlider({
  value,
  onChange,
  onCommit,
  onDragging,
}: {
  value: number;
  onChange: (percent: number) => void;
  onCommit: (percent: number) => void;
  onDragging: (dragging: boolean) => void;
}) {
  const [trackWidth, setTrackWidth] = useState(0);
  const span = LOW_BATTERY_MAX_PERCENT - LOW_BATTERY_MIN_PERCENT;
  const fraction = (value - LOW_BATTERY_MIN_PERCENT) / span;
  const travel = Math.max(1, trackWidth - THUMB);

  const percentFromX = (locationX: number) => {
    if (trackWidth <= THUMB) return value;
    const x = Math.min(travel, Math.max(0, locationX - THUMB / 2));
    return LOW_BATTERY_MIN_PERCENT + Math.round((x / travel) * span);
  };

  const step = (delta: number) => {
    const next = Math.min(LOW_BATTERY_MAX_PERCENT, Math.max(LOW_BATTERY_MIN_PERCENT, value + delta));
    onChange(next);
    onCommit(next);
  };

  return (
    <View
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      accessibilityLabel="Battery warning level"
      accessibilityRole="adjustable"
      accessibilityValue={{
        min: LOW_BATTERY_MIN_PERCENT,
        max: LOW_BATTERY_MAX_PERCENT,
        now: value,
        text: `${value} percent`,
      }}
      onAccessibilityAction={(event) => {
        if (event.nativeEvent.actionName === 'increment') step(1);
        if (event.nativeEvent.actionName === 'decrement') step(-1);
      }}
      onLayout={(event) => setTrackWidth(event.nativeEvent.layout.width)}
      onMoveShouldSetResponder={() => true}
      onMoveShouldSetResponderCapture={() => true}
      onResponderGrant={() => onDragging(true)}
      onResponderMove={(event) => onChange(percentFromX(event.nativeEvent.locationX))}
      onResponderRelease={(event) => {
        onDragging(false);
        const next = percentFromX(event.nativeEvent.locationX);
        onChange(next);
        onCommit(next);
      }}
      onResponderTerminate={() => {
        onDragging(false);
        onCommit(value);
      }}
      onResponderTerminationRequest={() => false}
      onStartShouldSetResponder={() => true}
      onStartShouldSetResponderCapture={() => true}
      style={styles.slider}
    >
      <View style={styles.sliderTrack}>
        <View style={[styles.sliderFill, { width: trackWidth === 0 ? 0 : fraction * travel + THUMB / 2 }]} />
      </View>
      <View pointerEvents="none" style={[styles.sliderThumb, { left: fraction * travel }]} />
    </View>
  );
}

function firmwareLabel(readAt: string | null, live: boolean, pending: boolean): string {
  if (!readAt) return 'Not read from the ring yet.';
  const when = new Date(readAt).toLocaleString();
  if (pending) return `Last read from the ring ${when}. A change is saved on the phone until you write it.`;
  if (live) return `Read from the ring ${when}.`;
  return `Last read from the ring ${when}.`;
}

function CheckRow({
  label,
  value,
  disabled,
  onValueChange,
}: {
  label: string;
  value: boolean;
  disabled?: boolean;
  onValueChange: (value: boolean) => void;
}) {
  return (
    <View style={styles.row}>
      <Text style={[styles.body, styles.rowText]}>{label}</Text>
      <Switch
        accessibilityLabel={label}
        disabled={disabled}
        onValueChange={onValueChange}
        thumbColor={colors.text}
        trackColor={{ false: colors.line, true: colors.accent }}
        value={value}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    backgroundColor: colors.bg,
    flex: 1,
  },
  content: {
    gap: 12,
    padding: 20,
    paddingBottom: 40,
  },
  body: {
    color: colors.text,
    fontSize: 16,
    lineHeight: 22,
  },
  row: {
    alignItems: 'flex-start',
    flexDirection: 'row',
    gap: 12,
  },
  rowText: {
    flex: 1,
    gap: 6,
  },
  label: {
    color: colors.muted,
    fontSize: 13,
    fontWeight: '700',
    marginTop: 8,
    textTransform: 'uppercase',
  },
  intervals: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  interval: {
    borderColor: colors.line,
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  intervalSelected: {
    backgroundColor: colors.accent,
    borderColor: colors.accent,
  },
  intervalLabel: {
    color: colors.text,
    fontSize: 16,
  },
  intervalLabelSelected: {
    color: colors.accentText,
  },
  batteryValue: {
    color: colors.text,
    fontSize: 22,
    fontWeight: '700',
  },
  slider: {
    height: 44,
    justifyContent: 'center',
  },
  sliderTrack: {
    backgroundColor: colors.line,
    borderRadius: 999,
    height: 6,
    overflow: 'hidden',
  },
  sliderFill: {
    backgroundColor: colors.accent,
    height: 6,
  },
  sliderThumb: {
    backgroundColor: colors.text,
    borderRadius: THUMB / 2,
    height: THUMB,
    position: 'absolute',
    top: 10,
    width: THUMB,
  },
  sliderScale: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  scaleLabel: {
    color: colors.muted,
    fontSize: 13,
  },
});
