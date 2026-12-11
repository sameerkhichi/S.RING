import assert from 'node:assert/strict';
import test from 'node:test';

import {
  bluetoothConnectDeferred,
  bluetoothReady,
  bluetoothUnavailableMessage,
  firstConnectDecision,
  shouldRetryBluetoothConnect,
} from './bluetoothReady';

test('a connect waits while CoreBluetooth is restoring the central', () => {
  assert.equal(bluetoothReady('Unknown'), 'wait');
  assert.equal(bluetoothReady('Resetting'), 'wait');
  assert.equal(bluetoothReady('PoweredOn'), 'ready');
});

test('a radio that is off or blocked is not waited on', () => {
  assert.equal(bluetoothReady('PoweredOff'), 'unavailable');
  assert.equal(bluetoothReady('Unauthorized'), 'unavailable');
  assert.equal(bluetoothReady('Unsupported'), 'unavailable');
});

test('the first connect waits out a restore that has not arrived yet', () => {
  assert.equal(
    firstConnectDecision({ realRestore: false, radio: 'ready', quietElapsed: false, capElapsed: false }),
    'wait',
  );
  assert.equal(
    firstConnectDecision({ realRestore: true, radio: 'wait', quietElapsed: false, capElapsed: false }),
    'wait',
  );
  assert.equal(
    firstConnectDecision({ realRestore: true, radio: 'ready', quietElapsed: false, capElapsed: false }),
    'connect',
  );
  assert.equal(
    firstConnectDecision({ realRestore: false, radio: 'ready', quietElapsed: true, capElapsed: false }),
    'connect',
  );
  assert.equal(
    firstConnectDecision({ realRestore: false, radio: 'wait', quietElapsed: false, capElapsed: true }),
    'skip',
  );
  assert.equal(
    firstConnectDecision({ realRestore: false, radio: 'unavailable', quietElapsed: false, capElapsed: false }),
    'skip',
  );
});

test('a deferred connect is not stored as a failed sync', () => {
  assert.equal(bluetoothConnectDeferred(new Error('Bluetooth is not ready.')), true);
  assert.equal(bluetoothConnectDeferred(new Error('Bluetooth was still starting. Leaving the ring closed.')), true);
  assert.equal(bluetoothConnectDeferred(new Error('Bluetooth is powered off.')), false);
  assert.equal(bluetoothConnectDeferred(new Error('The ring did not answer in time.')), false);
});

test('an unready radio is not retried', () => {
  for (const state of ['PoweredOff', 'Unauthorized', 'Unsupported', 'Unknown']) {
    assert.equal(shouldRetryBluetoothConnect(bluetoothUnavailableMessage(state)), false);
  }
  assert.equal(shouldRetryBluetoothConnect('The ring did not answer in time.'), true);
});
