import { BleManager, type BleRestoredState } from '@sfourdrinier/react-native-ble-plx';
import { Platform } from 'react-native';

import { bluetoothReady, firstConnectDecision } from './bluetoothReady';
import { debugLog, flushDebugLog } from './debugLog';

// Keep this identical to iosRestorationIdentifier in app.json.
export const BLE_RESTORE_ID = 'com.sameer.blescraper.ble';
const RESTORE_WAIT_MS = 300;
const POWER_WAIT_MS = 5000;
// willRestoreState is delivered on the main queue and can trail the PoweredOn reading.
const FIRST_CONNECT_QUIET_MS = 2000;
const FIRST_CONNECT_CAP_MS = 8000;

let manager: BleManager | null = null;
let restoredOnce: Promise<void> | null = null;
let firstConnectGate: Promise<'connect' | 'skip'> | null = null;

export function getBleManager(): BleManager {
  if (!manager) {
    manager = new BleManager({ restoreStateIdentifier: BLE_RESTORE_ID });
  }
  return manager;
}

// A normal launch never emits a restore event, and getRestoredState waits until one arrives.
function restoredOrTimeout(ble: BleManager): Promise<BleRestoredState | null> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(null), RESTORE_WAIT_MS);
    ble.getRestoredState().then(
      (state) => {
        clearTimeout(timer);
        resolve(state);
      },
      () => {
        clearTimeout(timer);
        resolve(null);
      },
    );
  });
}

// Read once, before a foreground timer or a background wake connects.
export function prepareRestoredRing(ringId: string | null): Promise<void> {
  if (Platform.OS !== 'ios' || !ringId) return Promise.resolve();
  if (!restoredOnce) restoredOnce = readRestoredRing(ringId);
  return restoredOnce;
}

async function readRestoredRing(ringId: string): Promise<void> {
  try {
    const ble = getBleManager();
    const restored = await restoredOrTimeout(ble);
    const listed = restored?.connectedPeripherals.some((device) => device.id === ringId) ?? false;
    if (!restored) return;
    if (!listed) {
      debugLog('No restored ring connection. The restored list did not include the ring.');
      void flushDebugLog();
      return;
    }
    const connected = await ble.isDeviceConnected(ringId);
    debugLog(
      connected
        ? `Restored ring ${ringId} is already connected.`
        : `Restored ring ${ringId} needs a reconnect.`,
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Could not read restored Bluetooth state.';
    debugLog(message);
  }
}

// Connects are refused until the central leaves Unknown and Resetting. Those are
// the states iOS reports while it restores Bluetooth after killing the app.
export function waitForBluetoothPoweredOn(timeoutMs = POWER_WAIT_MS): Promise<string> {
  const ble = getBleManager();
  return new Promise((resolve) => {
    let settled = false;
    let last = 'Unknown';
    let subscription: { remove: () => void } | null = null;
    const finish = (state: string) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      subscription?.remove();
      resolve(state);
    };
    const timer = setTimeout(() => finish(last), timeoutMs);
    subscription = ble.onStateChange((state) => {
      last = state;
      if (bluetoothReady(state) === 'wait') return;
      finish(state);
    }, true);
  });
}

// One gate per process. A skip is not remembered, so the next attempt can proceed
// once the radio has actually settled. A connect is remembered.
export function waitForFirstBluetoothUse(): Promise<'connect' | 'skip'> {
  if (Platform.OS !== 'ios') return Promise.resolve('connect');
  if (!firstConnectGate) {
    const run = settleFirstBluetoothUse();
    firstConnectGate = run.then((result) => {
      if (result === 'skip') firstConnectGate = null;
      return result;
    });
  }
  return firstConnectGate;
}

function settleFirstBluetoothUse(): Promise<'connect' | 'skip'> {
  const ble = getBleManager();
  return new Promise((resolve) => {
    let settled = false;
    let realRestore = false;
    let quietElapsed = false;
    let capElapsed = false;
    let radio = bluetoothReady('Unknown');
    let quiet: ReturnType<typeof setTimeout> | null = null;
    let subscription: { remove: () => void } | null = null;

    const finish = () => {
      const decision = firstConnectDecision({ realRestore, radio, quietElapsed, capElapsed });
      if (decision === 'wait' || settled) return;
      settled = true;
      if (quiet) clearTimeout(quiet);
      clearTimeout(cap);
      subscription?.remove();
      debugLog(
        decision === 'connect'
          ? realRestore
            ? 'Bluetooth restore settled.'
            : 'Bluetooth stayed on.'
          : 'Bluetooth was still starting. Leaving the ring closed.',
      );
      void flushDebugLog();
      resolve(decision);
    };

    const cap = setTimeout(() => {
      capElapsed = true;
      finish();
    }, FIRST_CONNECT_CAP_MS);

    ble.getRestoredState().then(
      (state) => {
        // Null is also sent for a plain state change. Only a payload means
        // willRestoreState has actually been delivered.
        realRestore = state !== null;
        finish();
      },
      () => {
        finish();
      },
    );

    subscription = ble.onStateChange((state) => {
      radio = bluetoothReady(state);
      if (radio !== 'ready') {
        quietElapsed = false;
        if (quiet) {
          clearTimeout(quiet);
          quiet = null;
        }
        finish();
        return;
      }
      if (realRestore) {
        finish();
        return;
      }
      if (!quiet && !quietElapsed) {
        quiet = setTimeout(() => {
          quiet = null;
          quietElapsed = true;
          finish();
        }, FIRST_CONNECT_QUIET_MS);
      }
    }, true);
  });
}
