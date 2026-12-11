export type BluetoothDecision = 'ready' | 'wait' | 'unavailable';

// CoreBluetooth reports Unknown, then Resetting, while it restores a central.
// The BLE library's own contract is that every call waits until PoweredOn.
export function bluetoothReady(state: string): BluetoothDecision {
  if (state === 'PoweredOn') return 'ready';
  if (state === 'Unknown' || state === 'Resetting') return 'wait';
  return 'unavailable';
}

export function bluetoothUnavailableMessage(state: string): string {
  if (state === 'Unauthorized') return 'Bluetooth is unauthorized.';
  if (state === 'Unsupported') return 'Bluetooth is unsupported.';
  if (state === 'PoweredOff') return 'Bluetooth is powered off.';
  return 'Bluetooth is not ready.';
}

// A second connect attempt repeats the same failure while the radio is still settling.
export function shouldRetryBluetoothConnect(message: string): boolean {
  return !/powered off|unauthorized|not authorized|permission|unsupported|not ready/i.test(message);
}
