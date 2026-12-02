import assert from 'node:assert/strict';
import test from 'node:test';

import { base64ToBytes, bytesToBase64 } from './base64';
import { checksum, isValidPacket, makePacket } from './packet';
import {
  CMD_BATTERY,
  CMD_READ_HEART_RATE,
  CMD_SET_TIME,
  HeartRateLogParser,
  SportDetailParser,
  UART_SERVICE_UUID,
  advertisesColmiService,
  isLikelyRing,
  bodyTemperatureCelsius,
  parseBattery,
  classifyWear,
  parseLiveHeartRate,
  parseLiveStress,
  parseRawSensor,
  recognizeHandGestures,
  recognizeRingGesture,
  ringTilt,
  startHeartRatePacket,
  continueHeartRatePacket,
  smoothHeartRate,
  parseRealtime,
  CMD_GESTURE,
  GESTURE_ARM,
  GESTURE_DISABLE,
  GESTURE_ENABLE,
  RAW_SENSOR_DISABLE,
  gesturePacket,
  rawSensorPacket,
  REALTIME_STRESS,
  REALTIME_TEMPERATURE,
  setTimePacket,
  startRealtimePacket,
  CMD_READ_STRESS,
  IntervalLogParser,
  readSeriesPacket,
} from './protocol';

test('battery request checksum is the command byte', () => {
  const packet = makePacket(CMD_BATTERY);
  assert.equal(packet[15], 3);
  assert.equal(isValidPacket(packet), true);
});

test('battery response reads level and charging', () => {
  const packet = new Uint8Array(16);
  packet[0] = CMD_BATTERY;
  packet[1] = 64;
  packet[2] = 1;
  packet[15] = checksum(packet);

  assert.deepEqual(parseBattery(packet), { level: 64, charging: true });
});

test('set time encodes UTC as BCD', () => {
  const packet = setTimePacket(new Date(Date.UTC(2026, 10, 6, 19, 45, 8)));
  assert.equal(packet[0], CMD_SET_TIME);
  assert.deepEqual(Array.from(packet.slice(1, 8)), [0x26, 0x11, 0x06, 0x19, 0x45, 0x08, 1]);
  assert.equal(isValidPacket(packet), true);
});

test('heart-rate log reassembles samples from multiple packets', () => {
  const parser = new HeartRateLogParser();
  const header = new Uint8Array(16);
  header[0] = CMD_READ_HEART_RATE;
  header[1] = 0;
  header[2] = 3;
  header[3] = 5;
  assert.equal(parser.parse(header), null);

  const stamp = Math.floor(Date.UTC(2024, 0, 1) / 1000);
  const first = new Uint8Array(16);
  first[0] = CMD_READ_HEART_RATE;
  first[1] = 1;
  first[2] = stamp & 0xff;
  first[3] = (stamp >> 8) & 0xff;
  first[4] = (stamp >> 16) & 0xff;
  first[5] = (stamp >> 24) & 0xff;
  first[6] = 70;
  assert.equal(parser.parse(first), null);

  const second = new Uint8Array(16);
  second[0] = CMD_READ_HEART_RATE;
  second[1] = 2;
  second[2] = 80;
  const log = parser.parse(second);

  assert.equal(log?.kind, 'log');
  if (log?.kind !== 'log') return;
  assert.deepEqual(log.samples, [
    { timestamp: '2024-01-01T00:00:00.000Z', bpm: 70 },
    { timestamp: '2024-01-01T00:45:00.000Z', bpm: 80 },
  ]);
});

test('steps parser returns no data and a finished interval', () => {
  const empty = new SportDetailParser();
  const none = new Uint8Array(16);
  none[0] = 67;
  none[1] = 255;
  assert.deepEqual(empty.parse(none), { kind: 'none' });

  const parser = new SportDetailParser();
  const header = new Uint8Array(16);
  header[0] = 67;
  header[1] = 240;
  header[3] = 1;
  assert.equal(parser.parse(header), null);

  const record = new Uint8Array(16);
  record[0] = 67;
  record[1] = 0x26;
  record[2] = 0x11;
  record[3] = 0x06;
  record[4] = 16;
  record[5] = 0;
  record[6] = 1;
  record[7] = 10;
  record[9] = 100;
  record[11] = 50;

  assert.deepEqual(parser.parse(record), [
    {
      timestamp: '2026-11-06T04:00:00.000Z',
      steps: 100,
      calories: 0.1,
      distanceMeters: 50,
    },
  ]);
});

test('new calorie protocol stores hundredths of a kilocalorie', () => {
  const parser = new SportDetailParser();
  const header = Uint8Array.from([67, 0xf0, 5, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  assert.equal(parser.parse(header), null);

  // Captured block: 48 steps, 27 m, raw calorie field 200.
  const record = Uint8Array.from([
    67, 0x23, 0x08, 0x13, 0x10, 0, 1, 0xc8, 0x00, 0x30, 0x00, 0x1b, 0, 0, 0, 0,
  ]);
  assert.deepEqual(parser.parse(record), [
    {
      timestamp: '2023-08-13T04:00:00.000Z',
      steps: 48,
      calories: 2,
      distanceMeters: 27,
    },
  ]);
});

test('realtime packet distinguishes a reading from an error', () => {
  assert.deepEqual(parseRealtime(Uint8Array.of(105, 1, 0, 72)), {
    kind: 'reading',
    reading: 1,
    value: 72,
  });
  assert.deepEqual(parseRealtime(Uint8Array.of(105, 1, 2, 0)), {
    kind: 'error',
    reading: 1,
    code: 2,
  });
});

test('live heart rate accepts the BPM wherever this ring places it', () => {
  assert.equal(parseLiveHeartRate(Uint8Array.of(105, 1, 0, 72)), 72);
  assert.equal(parseLiveHeartRate(Uint8Array.of(105, 1, 1, 72)), 72);
  assert.equal(parseLiveHeartRate(Uint8Array.of(105, 1, 72, 0)), 72);
  assert.equal(parseLiveHeartRate(Uint8Array.of(105, 6, 0, 68)), 68);
  assert.equal(parseLiveHeartRate(Uint8Array.of(105, 1, 2, 0)), null);
  assert.equal(parseLiveHeartRate(Uint8Array.of(105, 3, 0, 98)), null);
});

test('manual heart rate uses the QRing start packet', () => {
  const packet = startHeartRatePacket();
  assert.deepEqual(Array.from(packet.slice(0, 3)), [105, 1, 0]);
  assert.equal(isValidPacket(packet), true);
  const next = continueHeartRatePacket();
  assert.deepEqual(Array.from(next.slice(0, 3)), [105, 1, 3]);
  assert.equal(isValidPacket(next), true);
});

test('a few heart-rate samples settle on the middle value', () => {
  assert.equal(smoothHeartRate([]), null);
  assert.equal(smoothHeartRate([80]), 80);
  assert.equal(smoothHeartRate([70, 110, 72]), 72);
  assert.equal(smoothHeartRate([68, 70, 71, 90]), 71);
});

test('a heart-rate packet says whether the ring is being worn', () => {
  assert.equal(classifyWear(Uint8Array.of(105, 1, 0, 72)), 'worn');
  assert.equal(classifyWear(Uint8Array.of(105, 1, 1, 72)), 'worn');
  assert.equal(classifyWear(Uint8Array.of(105, 1, 72, 0)), 'worn');
  assert.equal(classifyWear(Uint8Array.of(105, 1, 1, 0)), 'off');
  assert.equal(classifyWear(Uint8Array.of(105, 1, 5, 0)), 'off');
  assert.equal(classifyWear(Uint8Array.of(105, 1, 0, 0)), 'pending');
  assert.equal(classifyWear(Uint8Array.of(105, 1, 2, 0)), 'pending');
  assert.equal(classifyWear(Uint8Array.of(105, 3, 1, 0)), 'pending');
});

test('live stress accepts the score in the value byte or on its own', () => {
  assert.equal(parseLiveStress(Uint8Array.of(105, REALTIME_STRESS, 0, 42)), 42);
  assert.equal(parseLiveStress(Uint8Array.of(105, REALTIME_STRESS, 1, 42)), 42);
  assert.equal(parseLiveStress(Uint8Array.of(105, REALTIME_STRESS, 55, 0)), 55);
  assert.equal(parseLiveStress(Uint8Array.of(105, REALTIME_STRESS, 1, 0)), null);
  assert.equal(parseLiveStress(Uint8Array.of(105, REALTIME_STRESS, 2, 0)), null);
  assert.equal(parseLiveStress(Uint8Array.of(105, 1, 0, 60)), null);
});

test('temperature and blood oxygen use their own realtime types', () => {
  const packet = startRealtimePacket(REALTIME_TEMPERATURE);
  assert.deepEqual(Array.from(packet.slice(0, 3)), [105, 0x0b, 1]);
  assert.equal(packet[15], 0x75);
  assert.equal(bodyTemperatureCelsius(0), null);
  assert.equal(bodyTemperatureCelsius(10), null);
  assert.equal(bodyTemperatureCelsius(79), 27.9);
  assert.equal(bodyTemperatureCelsius(80), 28);
  assert.equal(bodyTemperatureCelsius(154), 35.4);
  assert.equal(bodyTemperatureCelsius(255), null);
});

test('raw accelerometer packet decodes 12-bit axes in g', () => {
  const packet = Uint8Array.of(161, 3, 0, 12, 31, 6, 251, 3, 0, 0, 0, 0, 0, 0, 0, 211);
  assert.equal(isValidPacket(packet), true);
  const frame = parseRawSensor(packet);
  assert.equal(frame?.kind, 'accelerometer');
  if (frame?.kind !== 'accelerometer') return;
  assert.ok(Math.abs(frame.reading.y - 12 / 512) < 1e-9);
  assert.ok(Math.abs(frame.reading.z - 502 / 512) < 1e-9);
  assert.ok(Math.abs(frame.reading.x - -77 / 512) < 1e-9);

  const ppg = parseRawSensor(Uint8Array.of(161, 2, 50, 94, 50, 118, 49, 30, 1, 88, 1, 0, 0, 0, 0, 132));
  assert.deepEqual(ppg, { kind: 'ppg', value: 12894, max: 12918, min: 12574, diff: 344 });
  assert.equal(rawSensorPacket(0x04)[1], 0x04);
  assert.equal(rawSensorPacket(RAW_SENSOR_DISABLE)[1], 0x05);
});

test('wave detector packets arm and disarm the ring without touching phone poses', () => {
  assert.equal(gesturePacket(GESTURE_ENABLE)[0], CMD_GESTURE);
  assert.equal(gesturePacket(GESTURE_ENABLE)[1], GESTURE_ENABLE);
  assert.equal(gesturePacket(GESTURE_ARM)[1], GESTURE_ARM);
  assert.equal(gesturePacket(GESTURE_DISABLE)[1], GESTURE_DISABLE);
  assert.equal(isValidPacket(gesturePacket(GESTURE_DISABLE)), true);
});

test('tilt follows the finger and stays put when the ring is turned over', () => {
  assert.deepEqual(ringTilt({ x: 0, y: 0, z: 1 }), { alongDeg: 0, acrossDeg: 0 });
  assert.deepEqual(ringTilt({ x: 0, y: 0, z: -1 }), { alongDeg: 0, acrossDeg: 0 });
  assert.deepEqual(ringTilt({ x: 0.5, y: 0, z: Math.sqrt(3) / 2 }), { alongDeg: 30, acrossDeg: 0 });
  assert.deepEqual(ringTilt({ x: 0, y: -1, z: 0 }), { alongDeg: 0, acrossDeg: -90 });
});

test('ring gestures light up the matching pose and a hard move wins', () => {
  assert.equal(recognizeRingGesture({ x: 0, y: 0, z: 1 }, null), 'level');
  assert.equal(recognizeRingGesture({ x: 0.5, y: 0, z: Math.sqrt(3) / 2 }, null), 'fingertip-up');
  assert.equal(recognizeRingGesture({ x: -0.7, y: 0, z: 0.7 }, null), 'fingertip-down');
  assert.equal(recognizeRingGesture({ x: 0, y: -1, z: 0 }, null), 'tilt-left');
  assert.equal(recognizeRingGesture({ x: 0, y: 0.7, z: 0.7 }, null), 'tilt-right');
  assert.equal(recognizeRingGesture({ x: 0, y: 0, z: -1 }, null), 'flip');
  assert.equal(recognizeRingGesture({ x: 0, y: 0, z: 1.8 }, { x: 0, y: 0, z: 1 }), 'shake');
  assert.equal(recognizeRingGesture({ x: 0.32, y: 0, z: 0.95 }, null), null);
});

test('hand gestures match a wave, a beckon, a held thumb, and a V', () => {
  const wave = [0.6, -0.6, 0.6, -0.6].map((y) => ({ x: 0, y, z: 0.8 }));
  assert.deepEqual(recognizeHandGestures(wave), ['wave']);

  const beckon = [0.45, -0.45, 0.5, -0.5].map((x) => ({ x, y: 0.05, z: 0.8 }));
  assert.deepEqual(recognizeHandGestures(beckon), ['come-here']);

  const thumb = { x: 0.05, y: 0.9, z: 0.35 };
  assert.deepEqual(recognizeHandGestures([thumb, thumb]), ['thumbs-up']);
  const down = { x: 0.05, y: -0.9, z: 0.35 };
  assert.deepEqual(recognizeHandGestures([down, down]), ['thumbs-down']);

  const peace = [
    { x: 0.7, y: -0.45, z: 0.5 },
    { x: 0.75, y: 0.05, z: 0.5 },
    { x: 0.7, y: 0.45, z: 0.5 },
  ];
  assert.deepEqual(recognizeHandGestures(peace), ['peace']);
});

test('QRing names such as COLMI_CA02 count as the ring', () => {
  assert.equal(isLikelyRing('COLMI_CA02'), true);
  assert.equal(isLikelyRing('COLMI_R09'), true);
  assert.equal(isLikelyRing('CA02'), true);
  assert.equal(isLikelyRing('R09'), true);
  assert.equal(isLikelyRing('iPhone'), false);
  assert.equal(isLikelyRing('Galaxy Buds'), false);
  assert.equal(isLikelyRing('  '), false);
});

test('Colmi service matching ignores case and dashes', () => {
  assert.equal(advertisesColmiService([UART_SERVICE_UUID.toLowerCase()]), true);
  assert.equal(advertisesColmiService(['6e40fff0b5a3f393e0a9e50e24dcca9e']), true);
  assert.equal(advertisesColmiService(['0000180a-0000-1000-8000-00805f9b34fb']), false);
});

function stressPacket(subType: number, values: number[]): Uint8Array {
  const packet = new Uint8Array(16);
  packet[0] = CMD_READ_STRESS;
  packet[1] = subType;
  values.forEach((value, index) => {
    packet[2 + index] = value;
  });
  return packet;
}

test('stress request names the day by offset, not by a timestamp', () => {
  const today = readSeriesPacket(CMD_READ_STRESS, 0);
  assert.equal(today[0], CMD_READ_STRESS);
  assert.equal(today[1], 0);
  assert.equal(readSeriesPacket(CMD_READ_STRESS, 3)[1], 3);
  assert.equal(readSeriesPacket(CMD_READ_STRESS, -2)[1], 0);
  assert.equal(readSeriesPacket(CMD_READ_STRESS, 900)[1], 255);
});

test('stress log dates each slot from the requested day', () => {
  // The ring clock is UTC. Two days ago from 2026-11-08 is 2026-11-06.
  const parser = new IntervalLogParser(2, new Date(Date.UTC(2026, 10, 8, 15, 0, 0)));
  // Four packets counting the header: three data packets of 13 slots each.
  assert.equal(parser.parse(stressPacket(0, [4, 30])), null);

  // The first data packet starts with a stress value. Bytes 2 to 5 are not a timestamp.
  const first = stressPacket(1, [20, 22, 24, 64, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  assert.equal(parser.parse(first), null);

  const second = stressPacket(2, [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 41]);
  assert.equal(parser.parse(second), null);

  const third = stressPacket(3, [50]);
  const log = parser.parse(third);
  assert.equal(log?.kind, 'log');
  if (log?.kind !== 'log') return;
  assert.deepEqual(log.samples, [
    { timestamp: '2026-11-06T00:00:00.000Z', value: 20 },
    { timestamp: '2026-11-06T00:30:00.000Z', value: 22 },
    { timestamp: '2026-11-06T01:00:00.000Z', value: 24 },
    { timestamp: '2026-11-06T01:30:00.000Z', value: 64 },
    { timestamp: '2026-11-06T12:30:00.000Z', value: 41 },
    { timestamp: '2026-11-06T13:00:00.000Z', value: 50 },
  ]);
});

test("stress log for today drops the slots the ring has not reached", () => {
  const parser = new IntervalLogParser(0, new Date(Date.UTC(2026, 10, 8, 1, 10, 0)));
  parser.parse(stressPacket(0, [2, 30]));
  const log = parser.parse(stressPacket(1, [30, 31, 32, 33, 34, 35, 36, 37, 38, 39, 40, 41, 42]));
  assert.equal(log?.kind, 'log');
  if (log?.kind !== 'log') return;
  // 01:10 is inside slot 2, so slots 0 and 1 are finished and the rest are still empty.
  assert.deepEqual(log.samples, [
    { timestamp: '2026-11-08T00:00:00.000Z', value: 30 },
    { timestamp: '2026-11-08T00:30:00.000Z', value: 31 },
  ]);
});

test('stress log ignores a data packet that arrives without its header', () => {
  const parser = new IntervalLogParser(0, new Date(Date.UTC(2026, 10, 8, 15, 0, 0)));
  assert.equal(parser.parse(stressPacket(2, [40])), null);
  assert.deepEqual(parser.parse(stressPacket(255, [])), { kind: 'none' });
});

test('base64 round-trips a 16-byte packet', () => {
  const packet = makePacket(CMD_BATTERY, [4, 5, 6]);
  assert.deepEqual(Array.from(base64ToBytes(bytesToBase64(packet))), Array.from(packet));
});
