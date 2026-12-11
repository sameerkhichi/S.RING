import { requireOptionalNativeModule } from 'expo';
import { Platform } from 'react-native';

export type DiagnosticsSnapshot = {
  enabled: boolean;
  buildKind?: string;
  currentMemoryMb?: number;
  peakMemoryMb?: number;
  memoryWarnings?: number;
  screen?: string;
  state?: string;
  lastCrash?: string | null;
  events?: string[];
};

type NativeDiagnostics = {
  isEnabled: () => boolean;
  getSnapshot: () => DiagnosticsSnapshot;
  recordScreen: (path: string) => void;
  recordEvent: (kind: string, detail: string) => void;
  clear: () => void;
};

type GlobalErrorHandler = (error: unknown, isFatal?: boolean) => void;
type GlobalErrorUtils = {
  getGlobalHandler?: () => GlobalErrorHandler;
  setGlobalHandler?: (handler: GlobalErrorHandler) => void;
};

const nativeModule =
  Platform.OS === 'ios' ? requireOptionalNativeModule<NativeDiagnostics>('SRingDiagnostics') : null;

let jsHandlerInstalled = false;

export function isTestFlightDiagnosticsEnabled(): boolean {
  if (!nativeModule) return false;
  try {
    return nativeModule.isEnabled() === true;
  } catch {
    return false;
  }
}

export function installTestFlightErrorHandler(): void {
  if (jsHandlerInstalled || !isTestFlightDiagnosticsEnabled()) return;
  jsHandlerInstalled = true;
  const errorUtils = (globalThis as { ErrorUtils?: GlobalErrorUtils }).ErrorUtils;
  if (!errorUtils?.getGlobalHandler || !errorUtils.setGlobalHandler) return;
  const previous = errorUtils.getGlobalHandler();
  errorUtils.setGlobalHandler((error: unknown, isFatal?: boolean) => {
    try {
      const detail =
        error instanceof Error
          ? `${error.name}: ${error.message}${error.stack ? `\n${error.stack.split('\n').slice(0, 8).join('\n')}` : ''}`
          : String(error);
      nativeModule?.recordEvent(isFatal ? 'js-fatal' : 'js-error', detail);
    } catch {
      // Never interfere with the default error handler.
    }
    previous?.(error, isFatal);
  });
}

export function recordDiagnosticScreen(path: string): void {
  if (!isTestFlightDiagnosticsEnabled()) return;
  try {
    nativeModule?.recordScreen(path);
  } catch {
    // Best-effort breadcrumb only.
  }
}

export function recordDiagnosticEvent(kind: string, detail = ''): void {
  if (!isTestFlightDiagnosticsEnabled()) return;
  try {
    nativeModule?.recordEvent(kind, detail);
  } catch {
    // Best-effort breadcrumb only.
  }
}

export function getDiagnosticsSnapshot(): DiagnosticsSnapshot {
  if (!nativeModule) return { enabled: false };
  try {
    const snap = nativeModule.getSnapshot();
    if (!snap || snap.enabled !== true) return { enabled: false };
    return snap;
  } catch {
    return { enabled: false };
  }
}

export function clearTestFlightDiagnostics(): void {
  if (!isTestFlightDiagnosticsEnabled()) return;
  try {
    nativeModule?.clear();
  } catch {
    // Ignore clear failures.
  }
}
