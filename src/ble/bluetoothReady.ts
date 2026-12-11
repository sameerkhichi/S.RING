export type BluetoothDecision = 'ready' | 'wait' | 'unavailable';
export type FirstConnectDecision = 'wait' | 'connect' | 'skip';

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

// A real restore payload means willRestoreState has been delivered. A null
// payload is also sent when the radio simply changes state, and that can win
// the race before willRestoreState. The first connect waits out that race
// unless the payload was real. A radio that stays on and never restores is a
// normal launch and connects after the quiet period.
export function firstConnectDecision(input: {
  realRestore: boolean;
  radio: BluetoothDecision;
  quietElapsed: boolean;
  capElapsed: boolean;
}): FirstConnectDecision {
  if (input.radio === 'unavailable') return 'skip';
  if (input.radio === 'ready' && (input.realRestore || input.quietElapsed)) return 'connect';
  if (input.capElapsed) return input.radio === 'ready' ? 'connect' : 'skip';
  return 'wait';
}

export function bluetoothConnectDeferred(error: unknown): boolean {
  const message = error instanceof Error ? error.message : '';
  return /not ready|still starting/i.test(message);
}
