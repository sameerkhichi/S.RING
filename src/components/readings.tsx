import { useEffect, useRef } from 'react';
import { Animated, Easing, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Rect } from 'react-native-svg';

import { success, tap } from '../haptics';
import {
  activityForLocalDay,
  latestMetricForLocalDay,
  stressBand,
  type MetricSample,
  type StressBand,
  type SleepNight,
  type SleepStageName,
  type StepSample,
  type StressSummary,
} from '../model';
import {
  type ResilienceLevel,
  type ResilienceOverview,
  type ResilienceWeekPoint,
} from '../resilience';
import {
  FEVER_C,
  MILD_HYPOTHERMIA_C,
  MODERATE_HYPOTHERMIA_C,
  SEVERE_HYPOTHERMIA_C,
  fahrenheit,
  temperatureZone,
  type TemperatureTone,
} from '../sync/temperatureAlert';
import { ageOn, todayEnergy, type BodyProfile } from '../profile';
import { debtForNight, scoreSleepNight, sleepDebtLabel } from '../sleepScore';
import { goalProgress, type GoalKind } from '../sync/goalAlert';
import { HeartIcon } from './icons';
import { HEART_MAX, HEART_MIN, HEART_TICKS, STRESS_TICKS, TimeChart } from './timeChart';
import { colors } from './ui';

const WARN = '#f0c36a';
const TEMP_MIN = 24;
const TEMP_MAX = 40;
const TEMP_TICKS = [40, FEVER_C, MILD_HYPOTHERMIA_C, MODERATE_HYPOTHERMIA_C, SEVERE_HYPOTHERMIA_C];
const TEMP_BANDS = [
  { high: TEMP_MAX, low: FEVER_C, color: 'rgba(255,139,120,0.45)' },
  { high: FEVER_C, low: MILD_HYPOTHERMIA_C, color: 'rgba(155,231,176,0.35)' },
  { high: MILD_HYPOTHERMIA_C, low: MODERATE_HYPOTHERMIA_C, color: 'rgba(240,195,106,0.4)' },
  { high: MODERATE_HYPOTHERMIA_C, low: SEVERE_HYPOTHERMIA_C, color: 'rgba(255,159,110,0.45)' },
  { high: SEVERE_HYPOTHERMIA_C, low: TEMP_MIN, color: 'rgba(255,107,107,0.5)' },
];

const stageColor: Record<SleepStageName, string> = {
  light: '#7fbf8a',
  deep: '#6ea8ff',
  rem: WARN,
  awake: colors.danger,
  unknown: colors.muted,
};

const stageHeight: Record<SleepStageName, number> = {
  awake: 16,
  rem: 30,
  unknown: 22,
  light: 44,
  deep: 58,
};

export const stageLabel: Record<SleepStageName, string> = {
  light: 'Light',
  deep: 'Deep',
  rem: 'REM',
  awake: 'Awake',
  unknown: 'Unknown',
};

export function formatDuration(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0) return `${rest}m`;
  if (rest === 0) return `${hours}h`;
  return `${hours}h ${rest}m`;
}

export function formatClock(timestamp: string): string {
  return new Date(timestamp).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

function stampText(timestamp: string | null | undefined): string | null {
  if (!timestamp) return null;
  const date = new Date(timestamp);
  if (Number.isNaN(date.getTime())) return null;
  const now = new Date();
  const time = date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  const sameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();
  if (sameDay) return time;
  const day = date.toLocaleDateString([], { month: 'short', day: 'numeric' });
  return `${day}, ${time}`;
}

export function formatTaken(timestamp: string | null | undefined): string | null {
  const stamp = stampText(timestamp);
  return stamp ? `Taken ${stamp}` : null;
}

export function formatUpdated(timestamp: string | null | undefined): string | null {
  const stamp = stampText(timestamp);
  return stamp ? `Updated ${stamp}` : null;
}

export function latestNight(nights: SleepNight[]): SleepNight | null {
  if (nights.length === 0) return null;
  return nights.reduce((latest, night) => (night.startedAt > latest.startedAt ? night : latest));
}


export function ActivityChart({
  steps,
  stress = [],
  sleep = [],
  stepGoal,
  calorieGoal,
  profile,
  onEditGoal,
  onOpenSleep,
  onOpenStress,
}: {
  steps: StepSample[];
  stress?: MetricSample[];
  sleep?: SleepNight[];
  stepGoal: number;
  calorieGoal: number;
  profile: BodyProfile;
  onEditGoal: (kind: GoalKind) => void;
  onOpenSleep: () => void;
  onOpenStress: () => void;
}) {
  const today = activityForLocalDay(steps);
  const energy = todayEnergy(steps, profile);
  const latestStress = latestMetricForLocalDay(stress);
  const night = latestNight(sleep);
  const quality = night ? scoreSleepNight(night, ageOn(profile.birthday)) : null;
  const band = latestStress ? stressBand(latestStress.value) : null;
  const calories = Math.round(energy.active);
  const calorieDetail =
    energy.total === null ? 'kcal active' : `kcal active\n${formatCount(energy.total)} kcal total`;

  return (
    <View style={styles.activityBlock}>
      <View style={styles.activityRow}>
        <GoalRing
          color={colors.activity}
          detail={formatDistance(energy.distanceMeters)}
          goal={stepGoal}
          label="Steps"
          onPress={() => onEditGoal('steps')}
          value={Math.round(today.steps)}
        />
        <GoalRing
          color={colors.calories}
          detail={calorieDetail}
          goal={calorieGoal}
          label="Calories"
          onPress={() => onEditGoal('calories')}
          value={calories}
        />
      </View>
      <View style={styles.tileRow}>
        <StatTile
          caption={quality ? quality.label : 'No night yet'}
          color={quality ? qualityColor(quality.label) : colors.muted}
          label="Sleep"
          onPress={onOpenSleep}
          value={quality ? `${quality.score}` : '—'}
        />
        <StatTile
          caption={band ?? 'No reading yet'}
          color={band ? stressColor(band) : colors.muted}
          label="Stress"
          onPress={onOpenStress}
          value={latestStress ? `${latestStress.value}` : '—'}
        />
      </View>
    </View>
  );
}

const RING_SIZE = 132;
const RING_STROKE = 12;
const RING_RADIUS = (RING_SIZE - RING_STROKE) / 2;
const RING_LENGTH = 2 * Math.PI * RING_RADIUS;
const AnimatedCircle = Animated.createAnimatedComponent(Circle);

function GoalRing({
  value,
  goal,
  label,
  detail,
  color: baseColor,
  onPress,
}: {
  value: number;
  goal: number;
  label: string;
  detail: string;
  color: string;
  onPress: () => void;
}) {
  const progress = goalProgress(value, goal);
  const done = progress >= 1;
  const color = done ? colors.ok : baseColor;
  const animated = useRef(new Animated.Value(progress)).current;
  const previous = useRef(progress);

  useEffect(() => {
    Animated.timing(animated, {
      toValue: progress,
      duration: 700,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start();
    // The ring fills while the app is open: one success tap. Opening the app already full stays quiet.
    if (previous.current < 1 && progress >= 1) success();
    previous.current = progress;
  }, [animated, progress]);

  const offset = animated.interpolate({ inputRange: [0, 1], outputRange: [RING_LENGTH, 0] });
  const percent = Math.floor(progress * 100);

  return (
    <Pressable
      accessibilityHint="Opens the goal picker"
      accessibilityLabel={`${label} ${formatCount(value)} of ${formatCount(goal)}`}
      accessibilityRole="button"
      onPress={() => {
        tap();
        onPress();
      }}
      style={({ pressed }) => [styles.goalRing, pressed && styles.pressed]}
    >
      <View style={styles.ringBox}>
        <Svg height={RING_SIZE} style={styles.ringSvg} width={RING_SIZE}>
          <Circle
            cx={RING_SIZE / 2}
            cy={RING_SIZE / 2}
            fill="none"
            r={RING_RADIUS}
            stroke={colors.line}
            strokeWidth={RING_STROKE}
          />
          <AnimatedCircle
            cx={RING_SIZE / 2}
            cy={RING_SIZE / 2}
            fill="none"
            r={RING_RADIUS}
            stroke={color}
            strokeDasharray={`${RING_LENGTH} ${RING_LENGTH}`}
            strokeDashoffset={offset as unknown as number}
            strokeLinecap="round"
            strokeWidth={RING_STROKE}
          />
        </Svg>
        <View pointerEvents="none" style={styles.ringCenter}>
          <Text adjustsFontSizeToFit numberOfLines={1} style={styles.ringValue}>
            {formatCount(value)}
          </Text>
          <Text style={[styles.ringLabel, done && { color: colors.ok }]}>{done ? `✓ ${label}` : label}</Text>
        </View>
      </View>
      <Text style={styles.ringGoal}>{`${percent}% of ${formatCount(goal)}`}</Text>
      <Text style={styles.ringDetail}>{detail}</Text>
    </Pressable>
  );
}

function StatTile({
  label,
  value,
  caption,
  color,
  onPress,
}: {
  label: string;
  value: string;
  caption: string;
  color: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityLabel={`${label} ${value}, ${caption}`}
      accessibilityRole="button"
      onPress={() => {
        tap();
        onPress();
      }}
      style={({ pressed }) => [styles.tile, pressed && styles.pressed]}
    >
      <Text style={styles.tileLabel}>{label}</Text>
      <Text style={[styles.tileValue, { color }]}>{value}</Text>
      <View style={styles.tileCaptionRow}>
        <View style={[styles.tileDot, { backgroundColor: color }]} />
        <Text style={styles.tileCaption}>{caption}</Text>
      </View>
    </Pressable>
  );
}

function stressColor(band: StressBand): string {
  if (band === 'Relaxed' || band === 'Low') return colors.ok;
  if (band === 'Moderate') return WARN;
  return colors.danger;
}

export function StressPanel({
  summary,
  live,
  points,
  reading,
}: {
  summary: StressSummary;
  live: number | null;
  points?: MetricSample[];
  reading?: MetricSample | null;
}) {
  const series = points ?? summary.today;
  const value = live ?? reading?.value ?? summary.current?.value ?? null;
  const band =
    live !== null ? stressBand(live) : reading ? stressBand(reading.value) : (summary.current?.band ?? null);

  return (
    <View style={styles.block}>
      <View style={styles.heartReadout}>
        <View>
          <Text style={styles.vitalValue}>{value === null ? '—' : `${value}`}</Text>
          <Text style={styles.meta}>{band ?? '0–99'}</Text>
        </View>
      </View>
      {series.length === 0 ? (
        <Text style={styles.meta}>{points ? 'No stress yet today.' : 'No daytime stress yet.'}</Text>
      ) : (
        <TimeChart color={colors.stress} label="Stress" max={100} min={0} samples={series} ticks={STRESS_TICKS} />
      )}
      <View style={styles.summaryRow}>
        <View style={styles.summaryStat}>
          <Text style={styles.summaryValue}>{summary.average ?? '—'}</Text>
          <Text style={styles.meta}>Today</Text>
        </View>
        <View style={styles.summaryStat}>
          <Text style={styles.summaryValue}>{summary.peak ?? '—'}</Text>
          <Text style={styles.meta}>Peak</Text>
        </View>
        <View style={styles.summaryStat}>
          <Text style={styles.summaryValue}>{summary.today.length === 0 ? '—' : formatDuration(summary.highMinutes)}</Text>
          <Text style={styles.meta}>High</Text>
        </View>
        <View style={styles.summaryStat}>
          <Text adjustsFontSizeToFit numberOfLines={1} style={styles.summaryValue}>
            {summary.trend ?? '—'}
          </Text>
          <Text style={styles.meta}>Trend</Text>
        </View>
      </View>
      {summary.today.length === 0 ? null : (
        <Text style={styles.meta}>
          {`Relaxed ${summary.distribution.Relaxed}% · Low ${summary.distribution.Low}% · Moderate ${summary.distribution.Moderate}% · High ${summary.distribution.High}%`}
        </Text>
      )}
      <Text style={styles.meta}>
        {summary.overnight === null ? 'No overnight reading.' : `Overnight ${summary.overnight}`}
      </Text>
    </View>
  );
}

export function StressDayPlot({ samples }: { samples: MetricSample[] }) {
  return (
    <TimeChart
      color={colors.stress}
      label="Stress over the day"
      max={100}
      min={0}
      samples={samples}
      ticks={STRESS_TICKS}
    />
  );
}

export function resilienceColor(level: ResilienceLevel): string {
  if (level === 'Limited') return colors.danger;
  if (level === 'Adequate') return WARN;
  if (level === 'Solid') return '#8fd18a';
  return colors.resilience;
}

export function ResiliencePanel({ overview }: { overview: ResilienceOverview }) {
  const reading = overview.current.reading;
  if (!reading) {
    return (
      <View style={styles.block}>
        <Text style={styles.vitalValue}>Not enough data</Text>
        <Text style={styles.meta}>
          {`${overview.current.completeDays} of 5 complete days · ${overview.current.wearDays} of 10 days of wear`}
        </Text>
      </View>
    );
  }

  const was = overview.previous.reading;
  const wasLine = was
    ? overview.change === 'up'
      ? `Was ${was.level} yesterday ↑`
      : overview.change === 'down'
        ? `Was ${was.level} yesterday ↓`
        : `Was ${was.level} yesterday`
    : 'No reading yesterday';

  return (
    <View style={styles.block}>
      <View style={styles.heartReadout}>
        <View>
          <Text style={[styles.vitalValue, { color: resilienceColor(reading.level) }]}>{reading.level}</Text>
          <Text style={styles.meta}>{`${reading.score} · ${wasLine}`}</Text>
        </View>
      </View>
      <Text style={[styles.meta, { color: colors.resilience }]}>
        {`Recovery ${reading.recovery.level} · ${reading.recovery.score}`}
      </Text>
      <WeekBars points={overview.week} />
      <View style={styles.summaryRow}>
        <View style={styles.summaryStat}>
          <Text style={styles.summaryValue}>{reading.components.stress}</Text>
          <Text style={styles.meta}>Stress</Text>
        </View>
        <View style={styles.summaryStat}>
          <Text style={styles.summaryValue}>{reading.components.daytimeRecovery}</Text>
          <Text style={styles.meta}>Daytime</Text>
        </View>
        <View style={styles.summaryStat}>
          <Text style={styles.summaryValue}>{reading.components.nightRecovery}</Text>
          <Text style={styles.meta}>Night</Text>
        </View>
      </View>
    </View>
  );
}

const WEEK_HEIGHT = 88;
const WEEK_BAR_MAX = 64;

function WeekBars({ points }: { points: ResilienceWeekPoint[] }) {
  const width = 280;
  const gap = 8;
  const barWidth = (width - gap * (points.length - 1)) / Math.max(points.length, 1);

  return (
    <View accessibilityLabel="Resilience over the last seven days" style={styles.weekBlock}>
      <Svg height={WEEK_HEIGHT} width="100%" viewBox={`0 0 ${width} ${WEEK_HEIGHT}`}>
        {points.map((point, index) => {
          const x = index * (barWidth + gap);
          if (point.value === null || point.level === null) {
            return (
              <Rect
                key={point.key}
                x={x}
                y={WEEK_BAR_MAX - 4}
                width={barWidth}
                height={4}
                rx={2}
                fill={colors.line}
              />
            );
          }
          const height = Math.max(4, (point.value / 100) * WEEK_BAR_MAX);
          return (
            <Rect
              key={point.key}
              x={x}
              y={WEEK_BAR_MAX - height}
              width={barWidth}
              height={height}
              rx={3}
              fill={resilienceColor(point.level)}
              opacity={point.today ? 1 : 0.75}
            />
          );
        })}
      </Svg>
      <View style={styles.weekLabels}>
        {points.map((point) => (
          <Text key={point.key} style={[styles.weekLabel, point.today && styles.weekToday]}>
            {weekdayLetter(point.key)}
          </Text>
        ))}
      </View>
    </View>
  );
}

function weekdayLetter(key: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key);
  if (!match) return '—';
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return date.toLocaleDateString(undefined, { weekday: 'narrow' });
}

export function HeartRateChart({
  bpm,
  samples,
  live,
}: {
  bpm: number | null;
  samples: MetricSample[];
  live: boolean;
}) {
  return (
    <View style={styles.heartBlock}>
      <View style={styles.heartReadout}>
        <PulsingHeart bpm={live ? bpm : null} />
        <View>
          <Text style={styles.vitalValue}>{bpm == null ? '—' : `${bpm}`}</Text>
          <Text style={styles.meta}>bpm</Text>
        </View>
      </View>
      {samples.length === 0 ? (
        <Text style={styles.meta}>{live ? 'Measuring. The first beat takes a few seconds.' : 'No heart rate yet today.'}</Text>
      ) : (
        <TimeChart
          color={colors.heart}
          label="Heart rate"
          max={HEART_MAX}
          min={HEART_MIN}
          mode={live ? 'recent' : 'day'}
          samples={samples}
          ticks={HEART_TICKS}
          unit="bpm"
        />
      )}
    </View>
  );
}

function PulsingHeart({ bpm }: { bpm: number | null }) {
  const scale = useRef(new Animated.Value(1)).current;
  const bpmRef = useRef(bpm);
  bpmRef.current = bpm;
  const beating = bpm !== null && bpm >= 30;

  useEffect(() => {
    if (!beating) {
      scale.setValue(1);
      return;
    }
    let stopped = false;
    const beat = () => {
      if (stopped) return;
      const rate = bpmRef.current;
      if (rate === null || rate < 30) return;
      const beatMs = Math.round(60000 / rate);
      const rise = Math.max(80, Math.round(beatMs * 0.22));
      const fall = Math.max(120, beatMs - rise);
      Animated.sequence([
        Animated.timing(scale, {
          toValue: 1.28,
          duration: rise,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(scale, {
          toValue: 1,
          duration: fall,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
      ]).start(({ finished }) => {
        if (finished && !stopped) beat();
      });
    };
    beat();
    return () => {
      stopped = true;
      scale.stopAnimation();
    };
  }, [beating, scale]);

  return (
    <Animated.View style={[styles.heartGlyph, { transform: [{ scale }] }]}>
      <HeartIcon color={colors.heart} size={34} />
    </Animated.View>
  );
}

export function OxygenMeter({ spo2 }: { spo2: number | null }) {
  const band = spo2 == null ? null : oxygenBand(spo2);
  return (
    <View style={styles.block}>
      <Text style={styles.vitalValue}>{spo2 == null ? '—' : `${spo2}%`}</Text>
      <Text style={[styles.meta, band ? { color: band.color } : null]}>
        {band?.label ?? 'Measure to fill this in.'}
      </Text>
      <View style={styles.meter}>
        <View style={styles.track}>
          <View style={[styles.segment, { backgroundColor: 'rgba(255,139,120,0.9)' }]} />
          <View style={[styles.segment, { backgroundColor: 'rgba(240,195,106,0.95)' }]} />
          <View style={[styles.segment, { backgroundColor: 'rgba(155,231,176,0.95)' }]} />
        </View>
        {spo2 == null ? null : <View style={[styles.needle, { left: `${markerPercent(spo2)}%` }]} />}
      </View>
      <View style={styles.scaleRow}>
        <Text style={styles.scaleLabel}>85</Text>
        <Text style={styles.scaleLabel}>90</Text>
        <Text style={styles.scaleLabel}>95</Text>
        <Text style={styles.scaleLabel}>100</Text>
      </View>
    </View>
  );
}

export function Thermometer({ celsius }: { celsius: number | null }) {
  const zone = celsius == null ? null : temperatureZone(celsius);
  const mercuryColor = zone == null ? colors.line : toneColor(zone.tone);
  return (
    <View style={styles.thermoRow}>
      <View style={styles.ticks}>
        {TEMP_TICKS.map((mark) => {
          const top = (TEMP_MAX - mark) / (TEMP_MAX - TEMP_MIN);
          return (
            <Text key={mark} style={[styles.tick, { top: `${top * 100}%`, marginTop: top === 0 ? 0 : -7 }]}>
              {Number.isInteger(mark) ? `${mark}°` : `${mark.toFixed(1)}°`}
            </Text>
          );
        })}
      </View>
      <View style={styles.thermoColumn}>
        <View style={styles.tube}>
          {TEMP_BANDS.map((band) => (
            <View
              key={band.low}
              style={[
                styles.zone,
                {
                  backgroundColor: band.color,
                  top: temperatureTop(band.high),
                  height: temperatureHeight(band.low, band.high),
                },
              ]}
            />
          ))}
          <View style={styles.stem} />
          {celsius == null ? null : (
            <View
              style={[
                styles.mercury,
                { backgroundColor: mercuryColor, height: `${temperatureFraction(celsius) * 100}%` },
              ]}
            />
          )}
        </View>
        <View style={[styles.bulb, { backgroundColor: celsius == null ? colors.line : mercuryColor }]} />
      </View>
      <View style={styles.thermoReading}>
        <Text style={styles.vitalValue}>{celsius == null ? '—' : `${celsius.toFixed(1)}°`}</Text>
        <Text style={[styles.meta, zone ? { color: toneColor(zone.tone) } : null]}>
          {celsius == null || !zone ? 'Measure to fill this in.' : `${fahrenheit(celsius).toFixed(1)}°F · ${zone.label}`}
        </Text>
      </View>
    </View>
  );
}

export function SleepNightSummary({
  night,
  nights,
  age = null,
  debtResetAt = null,
}: {
  night: SleepNight;
  nights?: SleepNight[];
  age?: number | null;
  debtResetAt?: string | null;
}) {
  const quality = scoreSleepNight(night, age);
  const debtMinutes = debtForNight(nights ?? [night], night, age, debtResetAt);
  const legend: SleepStageName[] = ['deep', 'light', 'rem', 'awake'];
  if (night.minutesUnknown > 0) legend.push('unknown');

  return (
    <View style={styles.block}>
      <Text style={styles.nightDate}>{nightDateLabel(night)}</Text>
      <Text style={styles.nightRange}>
        {formatClock(night.startedAt)} – {formatClock(night.endedAt)}
      </Text>
      <View style={styles.summaryRow}>
        <View style={styles.summaryStat}>
          <Text style={styles.summaryValue}>{formatDuration(night.minutesAsleep)}</Text>
          <Text style={styles.meta}>Asleep</Text>
        </View>
        <View style={styles.summaryStat}>
          <Text style={[styles.summaryValue, { color: qualityColor(quality.label) }]}>{quality.score}</Text>
          <Text style={styles.meta}>{`${quality.label} · estimated`}</Text>
          <Text style={styles.meta}>{sleepDebtLabel(debtMinutes)}</Text>
        </View>
      </View>
      {quality.endedInDeepSleep ? <Text style={styles.meta}>Ended in deep sleep</Text> : null}
      <View style={styles.stageRow}>
        <StageTime label="Deep" minutes={night.minutesDeep} />
        <StageTime label="Light" minutes={night.minutesLight} />
        <StageTime label="REM" minutes={night.minutesRem} />
        <StageTime label="Awake" minutes={night.minutesAwake} />
      </View>
      {night.stages.length === 0 ? (
        <Text style={styles.meta}>No stage breakdown for this night.</Text>
      ) : (
        <>
          <View style={styles.hypnogram}>
            {night.stages.map((stage, index) => (
              <View
                key={`${stage.startedAt}-${index}`}
                style={[
                  styles.stageBar,
                  {
                    backgroundColor: stageColor[stage.stage],
                    flexGrow: stage.minutes,
                    height: stageHeight[stage.stage],
                  },
                ]}
              />
            ))}
          </View>
          <View style={styles.legend}>
            {legend.map((stage) => (
              <View key={stage} style={styles.legendItem}>
                <View style={[styles.swatch, { backgroundColor: stageColor[stage] }]} />
                <Text style={styles.meta}>{stageLabel[stage]}</Text>
              </View>
            ))}
          </View>
        </>
      )}
    </View>
  );
}

function StageTime({ label, minutes }: { label: string; minutes: number }) {
  return (
    <View style={styles.stageStat}>
      <Text style={styles.stageValue}>{formatDuration(minutes)}</Text>
      <Text style={styles.meta}>{label}</Text>
    </View>
  );
}

function nightDateLabel(night: SleepNight): string {
  const start = new Date(night.startedAt);
  const end = new Date(night.endedAt);
  const options: Intl.DateTimeFormatOptions = { weekday: 'short', month: 'short', day: 'numeric' };
  const startLabel = start.toLocaleDateString(undefined, options);
  const endLabel = end.toLocaleDateString(undefined, options);
  if (start.toDateString() === end.toDateString()) return startLabel;
  return `${startLabel} – ${endLabel}`;
}

function qualityColor(label: string): string {
  if (label === 'Excellent' || label === 'Good') return colors.ok;
  if (label === 'Fair') return WARN;
  return colors.danger;
}

export function formatCount(value: number): string {
  return Math.round(value).toLocaleString();
}

export function formatDistance(meters: number): string {
  if (meters >= 1000) return `${(meters / 1000).toFixed(1)} km`;
  return `${Math.round(meters)} m`;
}

export function oxygenBand(spo2: number): { label: string; color: string } {
  if (spo2 < 90) return { label: 'Low', color: colors.danger };
  if (spo2 < 95) return { label: 'Borderline', color: WARN };
  return { label: 'Fine', color: colors.ok };
}

function markerPercent(spo2: number): number {
  const clamped = Math.max(85, Math.min(100, spo2));
  return ((clamped - 85) / 15) * 100;
}

function toneColor(tone: TemperatureTone): string {
  if (tone === 'ok') return colors.ok;
  if (tone === 'warn') return WARN;
  return colors.danger;
}

function temperatureTop(celsius: number): `${number}%` {
  return `${((TEMP_MAX - celsius) / (TEMP_MAX - TEMP_MIN)) * 100}%`;
}

function temperatureHeight(low: number, high: number): `${number}%` {
  return `${((high - low) / (TEMP_MAX - TEMP_MIN)) * 100}%`;
}

function temperatureFraction(celsius: number): number {
  return Math.max(0, Math.min(1, (celsius - TEMP_MIN) / (TEMP_MAX - TEMP_MIN)));
}

const styles = StyleSheet.create({
  block: {
    gap: 8,
  },
  label: {
    color: colors.muted,
    fontSize: 13,
    fontWeight: '700',
    textTransform: 'uppercase',
  },
  meta: {
    color: colors.muted,
    fontSize: 14,
    lineHeight: 20,
  },
  updated: {
    color: colors.muted,
    fontSize: 12,
    lineHeight: 16,
  },
  pressed: {
    opacity: 0.7,
  },
  activityBlock: {
    gap: 14,
  },
  activityHeader: {
    alignItems: 'baseline',
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  activityRow: {
    flexDirection: 'row',
    gap: 10,
    justifyContent: 'space-evenly',
  },
  goalRing: {
    alignItems: 'center',
    flex: 1,
    gap: 2,
  },
  ringBox: {
    alignItems: 'center',
    height: RING_SIZE,
    justifyContent: 'center',
    marginBottom: 6,
    width: RING_SIZE,
  },
  ringSvg: {
    position: 'absolute',
    transform: [{ rotate: '-90deg' }],
  },
  ringCenter: {
    alignItems: 'center',
    gap: 2,
    justifyContent: 'center',
    maxWidth: RING_SIZE - RING_STROKE * 2 - 16,
  },
  ringValue: {
    color: colors.text,
    fontSize: 28,
    fontVariant: ['tabular-nums'],
    fontWeight: '700',
    textAlign: 'center',
  },
  ringLabel: {
    color: colors.muted,
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
  },
  ringGoal: {
    color: colors.text,
    fontSize: 13,
    fontVariant: ['tabular-nums'],
    fontWeight: '600',
    textAlign: 'center',
  },
  ringDetail: {
    color: colors.muted,
    fontSize: 12,
    lineHeight: 16,
    textAlign: 'center',
  },
  tileRow: {
    flexDirection: 'row',
    gap: 10,
  },
  tile: {
    backgroundColor: 'rgba(255,255,255,0.03)',
    borderColor: colors.line,
    borderRadius: 14,
    borderWidth: 1,
    flex: 1,
    gap: 2,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  tileLabel: {
    color: colors.muted,
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
  },
  tileValue: {
    fontSize: 32,
    fontVariant: ['tabular-nums'],
    fontWeight: '700',
  },
  tileCaptionRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 6,
  },
  tileDot: {
    borderRadius: 4,
    height: 8,
    width: 8,
  },
  tileCaption: {
    color: colors.muted,
    fontSize: 13,
    lineHeight: 18,
  },
  scaleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  scaleLabel: {
    color: colors.muted,
    fontSize: 11,
  },
  vitalValue: {
    color: colors.text,
    fontSize: 40,
    fontVariant: ['tabular-nums'],
    fontWeight: '700',
  },
  heartBlock: {
    gap: 12,
  },
  weekBlock: {
    gap: 6,
    marginTop: 4,
  },
  weekLabels: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  weekLabel: {
    color: colors.muted,
    flex: 1,
    fontSize: 11,
    fontWeight: '600',
    textAlign: 'center',
  },
  weekToday: {
    color: colors.text,
  },
  heartReadout: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 12,
  },
  heartGlyph: {
    alignItems: 'center',
    height: 42,
    justifyContent: 'center',
    width: 42,
  },
  meter: {
    height: 22,
    justifyContent: 'center',
    marginTop: 4,
  },
  track: {
    borderRadius: 999,
    flexDirection: 'row',
    height: 14,
    overflow: 'hidden',
  },
  segment: {
    flex: 1,
  },
  needle: {
    backgroundColor: colors.text,
    borderRadius: 2,
    height: 22,
    marginLeft: -2,
    position: 'absolute',
    top: 0,
    width: 4,
  },
  thermoRow: {
    alignItems: 'flex-start',
    flexDirection: 'row',
    gap: 10,
  },
  ticks: {
    height: 168,
    width: 48,
  },
  tick: {
    color: colors.muted,
    fontSize: 11,
    position: 'absolute',
    right: 0,
  },
  thermoColumn: {
    alignItems: 'center',
    width: 36,
  },
  tube: {
    backgroundColor: colors.bg,
    borderColor: colors.line,
    borderRadius: 18,
    borderWidth: 1,
    height: 168,
    overflow: 'hidden',
    width: 36,
  },
  zone: {
    left: 0,
    position: 'absolute',
    right: 0,
  },
  stem: {
    backgroundColor: '#000000',
    borderRadius: 6,
    bottom: 8,
    left: 12,
    position: 'absolute',
    top: 8,
    width: 12,
    zIndex: 1,
  },
  mercury: {
    borderTopLeftRadius: 5,
    borderTopRightRadius: 5,
    bottom: 0,
    left: 13,
    position: 'absolute',
    width: 10,
    zIndex: 2,
  },
  bulb: {
    borderColor: colors.line,
    borderRadius: 14,
    borderWidth: 1,
    height: 28,
    marginTop: -12,
    width: 28,
  },
  thermoReading: {
    flex: 1,
    gap: 2,
    justifyContent: 'center',
    minHeight: 168,
  },
  nightDate: {
    color: colors.text,
    fontSize: 20,
    fontWeight: '700',
  },
  nightRange: {
    color: colors.text,
    fontSize: 16,
  },
  summaryRow: {
    flexDirection: 'row',
    gap: 12,
  },
  summaryStat: {
    flex: 1,
    gap: 2,
  },
  summaryValue: {
    color: colors.text,
    fontSize: 28,
    fontVariant: ['tabular-nums'],
    fontWeight: '700',
  },
  stageRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  stageStat: {
    flexGrow: 1,
    gap: 2,
    minWidth: '40%',
  },
  stageValue: {
    color: colors.text,
    fontSize: 18,
    fontVariant: ['tabular-nums'],
    fontWeight: '700',
  },
  hypnogram: {
    alignItems: 'flex-end',
    flexDirection: 'row',
    gap: 2,
    height: 64,
    marginTop: 4,
  },
  stageBar: {
    borderRadius: 3,
    flexBasis: 0,
    minWidth: 3,
  },
  legend: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  legendItem: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 6,
  },
  swatch: {
    borderRadius: 4,
    height: 10,
    width: 10,
  },
});
