import assert from 'node:assert/strict';
import test from 'node:test';

import {
  bluetoothReady,
  bluetoothUnavailableMessage,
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

test('an unready radio is not retried', () => {
  for (const state of ['PoweredOff', 'Unauthorized', 'Unsupported', 'Unknown']) {
    assert.equal(shouldRetryBluetoothConnect(bluetoothUnavailableMessage(state)), false);
  }
  assert.equal(shouldRetryBluetoothConnect('The ring did not answer in time.'), true);
});
