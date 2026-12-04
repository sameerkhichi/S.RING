import type { VitalSpot } from '../model';
import { bodyTemperatureCelsius, isPlausibleSpo2 } from './protocol';

const BIG_DATA_MAGIC = 0xbc;
export const STORED_SPO2 = 0x2a;
export const STORED_TEMPERATURE = 0x25;

const SLOTS_PER_DAY = 48;
const SLOT_MINUTES = 30;
const HOURS_PER_DAY = 24;
const DAY_HEADER = 2;
const PAIR_DAY_BYTES = DAY_HEADER + SLOTS_PER_DAY * 2;
const DAY_MS = 24 * 60 * 60 * 1000;

// Sleep and blood oxygen answer this. The last byte is not a day.
export function storedSeriesRequest(type: number): Uint8Array {
  return Uint8Array.of(BIG_DATA_MAGIC, type, 0x01, 0x00, 0xff, 0x00, 0xff);
}

// Temperature answers one day. The last byte is that day: 0 is today, 1 is yesterday.
// The checksum is CRC-16/MODBUS over that byte. BC 25 01 00 3E 81 02 asks for two days ago.
export function storedDayRequest(type: number, daysAgo: number): Uint8Array {
  const day = Math.min(Math.max(Math.trunc(daysAgo) || 0, 0), 255);
  const crc = crc16Modbus(day);
  return Uint8Array.of(BIG_DATA_MAGIC, type, 0x01, 0x00, crc & 0xff, (crc >> 8) & 0xff, day);
}

export function parseStoredSpo2(packet: Uint8Array, now: Date): VitalSpot[] {
  const payload = seriesPayload(packet, STORED_SPO2, 'Blood oxygen packet was not a stored record.');
  // A half-hour record carries the 30-minute marker. The ring's current record does not:
  // one days-ago byte and then 24 hourly min/max pairs, several days back to back.
  if (payload[1] === SLOT_MINUTES) {
    if (payload.length >= PAIR_DAY_BYTES && payload.length % PAIR_DAY_BYTES === 0) {
      return parsePairDays(payload, now);
    }
    return parseSingleDays(payload, now, (raw) => {
      if (!isPlausibleSpo2(raw)) return null;
      return { spo2: raw, bodyTemperatureC: null };
    });
  }
  return parseHourlySpo2(payload, now);
}

export function parseStoredTemperature(packet: Uint8Array, now: Date): VitalSpot[] {
  const payload = seriesPayload(packet, STORED_TEMPERATURE, 'Temperature packet was not a stored record.');
  return parseSingleDays(payload, now, (raw) => {
    const bodyTemperatureC = bodyTemperatureCelsius(raw);
    if (bodyTemperatureC === null) return null;
    return { spo2: null, bodyTemperatureC };
  });
}

function seriesPayload(packet: Uint8Array, type: number, mismatch: string): Uint8Array {
  if (packet.length < 6 || packet[0] !== BIG_DATA_MAGIC || packet[1] !== type) {
    throw new Error(mismatch);
  }
  const length = packet[2] | (packet[3] << 8);
  const end = Math.min(packet.length, 6 + length);
  return packet.subarray(6, end);
}

function parseSingleDays(
  payload: Uint8Array,
  now: Date,
  decode: (raw: number) => { spo2: number | null; bodyTemperatureC: number | null } | null,
): VitalSpot[] {
  const spots: VitalSpot[] = [];
  let offset = 0;
  while (offset + DAY_HEADER < payload.length) {
    const daysAgo = payload[offset] ?? 0;
    const midnight = utcMidnight(now) - daysAgo * 24 * 60 * 60 * 1000;
    const available = Math.min(SLOTS_PER_DAY, payload.length - offset - DAY_HEADER);
    for (let slot = 0; slot < available; slot += 1) {
      const reading = decode(payload[offset + DAY_HEADER + slot] ?? 0);
      if (!reading) continue;
      spots.push({
        timestamp: new Date(midnight + slot * SLOT_MINUTES * 60 * 1000).toISOString(),
        spo2: reading.spo2,
        bodyTemperatureC: reading.bodyTemperatureC,
      });
    }
    offset += DAY_HEADER + available;
    if (available < SLOTS_PER_DAY) break;
  }
  return spots;
}

function parsePairDays(payload: Uint8Array, now: Date): VitalSpot[] {
  const spots: VitalSpot[] = [];
  let offset = 0;
  while (offset + DAY_HEADER + 1 < payload.length) {
    const daysAgo = payload[offset] ?? 0;
    const midnight = utcMidnight(now) - daysAgo * 24 * 60 * 60 * 1000;
    const available = Math.min(SLOTS_PER_DAY, Math.floor((payload.length - offset - DAY_HEADER) / 2));
    if (available < 1) break;
    for (let slot = 0; slot < available; slot += 1) {
      const min = payload[offset + DAY_HEADER + slot * 2] ?? 0;
      const max = payload[offset + DAY_HEADER + slot * 2 + 1] ?? 0;
      const spo2 = isPlausibleSpo2(max) ? max : isPlausibleSpo2(min) ? min : null;
      if (spo2 === null) continue;
      spots.push({
        timestamp: new Date(midnight + slot * SLOT_MINUTES * 60 * 1000).toISOString(),
        spo2,
        bodyTemperatureC: null,
      });
    }
    offset += DAY_HEADER + available * 2;
    if (available < SLOTS_PER_DAY) break;
  }
  return spots;
}

function parseHourlySpo2(payload: Uint8Array, now: Date): VitalSpot[] {
  const spots: VitalSpot[] = [];
  let offset = 0;
  while (offset < payload.length) {
    const daysAgo = payload[offset] ?? 0;
    const midnight = utcMidnight(now) - daysAgo * DAY_MS;
    offset += 1;
    const hours = Math.min(HOURS_PER_DAY, Math.floor((payload.length - offset) / 2));
    if (hours < 1) break;
    for (let hour = 0; hour < hours; hour += 1) {
      const min = payload[offset + hour * 2] ?? 0;
      const max = payload[offset + hour * 2 + 1] ?? 0;
      const spo2 = isPlausibleSpo2(max) ? max : isPlausibleSpo2(min) ? min : null;
      if (spo2 === null) continue;
      spots.push({
        timestamp: new Date(midnight + hour * 60 * 60 * 1000).toISOString(),
        spo2,
        bodyTemperatureC: null,
      });
    }
    offset += hours * 2;
    if (hours < HOURS_PER_DAY) break;
  }
  return spots;
}

function crc16Modbus(byte: number): number {
  let crc = 0xffff;
  crc ^= byte & 0xff;
  for (let bit = 0; bit < 8; bit += 1) {
    const odd = crc & 1;
    crc >>>= 1;
    if (odd) crc ^= 0xa001;
  }
  return crc & 0xffff;
}

function utcMidnight(now: Date): number {
  return Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
}
