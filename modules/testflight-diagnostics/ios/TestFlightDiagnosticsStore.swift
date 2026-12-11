import Darwin
import Darwin.Mach
import Foundation
import UIKit

private var sringDiagSignalPath: UnsafeMutablePointer<CChar>?
private var sringPreviousExceptionHandler: (@convention(c) (NSException) -> Void)?

private func sringHandleSignal(_ sig: Int32) {
  if let path = sringDiagSignalPath {
    let fd = creat(path, 0o644)
    if fd >= 0 {
      // Async-signal-safe write of "SIG <num>\n"
      var buf: [UInt8] = [83, 73, 71, 32, 0, 0, 0, 10]
      var n = sig
      if n < 0 { n = 0 }
      var len = 4
      if n >= 10 {
        buf[len] = UInt8(48 + (n / 10) % 10)
        len += 1
      }
      buf[len] = UInt8(48 + (n % 10))
      len += 1
      buf[len] = 10
      len += 1
      _ = buf.withUnsafeBytes { ptr in
        if let base = ptr.baseAddress {
          return write(fd, base, len)
        }
        return 0
      }
      close(fd)
    }
  }
  // Passing nil resets the signal to SIG_DFL (the C macro SIG_DFL is not imported into Swift).
  signal(sig, nil)
  raise(sig)
}

private func sringHandleException(_ exception: NSException) {
  TestFlightDiagnosticsStore.shared.recordUncaughtException(exception)
  sringPreviousExceptionHandler?(exception)
}

private struct SessionSnapshot: Codable {
  var startedAt: String
  var updatedAt: String
  var state: String
  var screen: String
  var lastMemoryMb: Double
  var peakMemoryMb: Double
  var memoryWarnings: Int
  var cleanExit: Bool
  var recentEvents: [String]
}

private struct PersistedReport: Codable {
  var lastCrash: String?
  var events: [String]
}

final class TestFlightDiagnosticsStore: @unchecked Sendable {
  static let shared = TestFlightDiagnosticsStore()

  private let lock = NSLock()
  private let maxEvents = 120
  private var started = false
  private var state = "launching"
  private var screen = "/"
  private var peakMemoryMb: Double = 0
  private var lastLoggedMemoryMb: Double = 0
  private var memoryWarnings = 0
  private var sessionStartedAt = ""
  private var lastCrash: String?
  private var events: [String] = []
  private var sampleTimer: DispatchSourceTimer?
  private var memoryWarningObserver: NSObjectProtocol?

  private init() {}

  static var buildKind: String? {
    #if DEBUG
    return "Debug"
    #else
    if Bundle.main.appStoreReceiptURL?.lastPathComponent == "sandboxReceipt" {
      return "TestFlight"
    }
    return nil
    #endif
  }

  static var isEnabled: Bool {
    return buildKind != nil
  }

  static func currentMemoryMb() -> Double {
    var info = task_vm_info_data_t()
    var count = mach_msg_type_number_t(
      MemoryLayout<task_vm_info_data_t>.stride / MemoryLayout<integer_t>.stride
    )
    let result = withUnsafeMutablePointer(to: &info) { ptr in
      ptr.withMemoryRebound(to: integer_t.self, capacity: Int(count)) { intPtr in
        task_info(mach_task_self_, task_flavor_t(TASK_VM_INFO), intPtr, &count)
      }
    }
    guard result == KERN_SUCCESS else { return 0 }
    return (Double(info.phys_footprint) / (1024.0 * 1024.0) * 10.0).rounded() / 10.0
  }

  private var cachesDir: URL {
    FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask).first
      ?? URL(fileURLWithPath: NSTemporaryDirectory(), isDirectory: true)
  }

  private var sessionURL: URL { cachesDir.appendingPathComponent("sring-diag-session.json") }
  private var reportURL: URL { cachesDir.appendingPathComponent("sring-diag-report.json") }
  private var crashURL: URL { cachesDir.appendingPathComponent("sring-diag-crash.txt") }
  private var signalURL: URL { cachesDir.appendingPathComponent("sring-diag-signal.txt") }

  func startIfEnabled() {
    guard Self.isEnabled else { return }
    lock.lock()
    if started {
      lock.unlock()
      return
    }
    started = true
    sessionStartedAt = Self.isoNow()
    loadPreviousStateLocked()
    let mem = Self.currentMemoryMb()
    peakMemoryMb = mem
    lastLoggedMemoryMb = mem
    appendEventLocked("launch (\(Self.buildKind ?? "TestFlight")) · \(Self.formatMb(mem))")
    saveSessionLocked(cleanExit: false)
    saveReportLocked()
    lock.unlock()

    installHandlers()
    observeMemoryWarnings()
    startMemoryTimer()
  }

  func noteLifecycle(_ nextState: String, cleanExit: Bool = false) {
    guard Self.isEnabled else { return }
    let mem = Self.currentMemoryMb()
    lock.lock()
    state = nextState
    if mem > peakMemoryMb { peakMemoryMb = mem }
    lastLoggedMemoryMb = mem
    appendEventLocked("state \(nextState) [\(screen)] · \(Self.formatMb(mem))")
    saveSessionLocked(cleanExit: cleanExit)
    saveReportLocked()
    lock.unlock()

    if nextState == "active" {
      startMemoryTimer()
    } else if nextState == "background" || nextState == "terminate" {
      stopMemoryTimer()
    }
  }

  func noteScreen(_ path: String) {
    guard Self.isEnabled else { return }
    let clean = path.isEmpty ? "/" : path
    let mem = Self.currentMemoryMb()
    lock.lock()
    let changed = clean != screen
    screen = clean
    if mem > peakMemoryMb { peakMemoryMb = mem }
    if changed {
      lastLoggedMemoryMb = mem
      appendEventLocked("nav \(clean) · \(Self.formatMb(mem))")
      saveSessionLocked(cleanExit: false)
      saveReportLocked()
    }
    lock.unlock()
  }

  func noteEvent(_ kind: String, detail: String) {
    guard Self.isEnabled else { return }
    let mem = Self.currentMemoryMb()
    lock.lock()
    if mem > peakMemoryMb { peakMemoryMb = mem }
    let line = detail.isEmpty
      ? "\(kind) [\(screen)] · \(Self.formatMb(mem))"
      : "\(kind): \(detail) [\(screen)] · \(Self.formatMb(mem))"
    appendEventLocked(line)
    if kind == "js-fatal" {
      lastCrash = "JS fatal error at \(Self.stamp()) on \(screen) (\(Self.formatMb(mem))):\n\(detail)"
    }
    saveSessionLocked(cleanExit: false)
    saveReportLocked()
    lock.unlock()
  }

  func recordUncaughtException(_ exception: NSException) {
    guard Self.isEnabled else { return }
    let mem = Self.currentMemoryMb()
    let stack = exception.callStackSymbols.prefix(20).joined(separator: "\n")
    let text = "NSException \(exception.name.rawValue): \(exception.reason ?? "(no reason)")\nScreen: \(screen) · State: \(state) · RAM: \(Self.formatMb(mem))\n\(stack)"
    try? text.write(to: crashURL, atomically: true, encoding: .utf8)
  }

  func snapshot() -> [String: Any] {
    guard let kind = Self.buildKind else {
      return ["enabled": false]
    }
    let mem = Self.currentMemoryMb()
    lock.lock()
    if mem > peakMemoryMb { peakMemoryMb = mem }
    var result: [String: Any] = [
      "enabled": true,
      "buildKind": kind,
      "currentMemoryMb": mem,
      "peakMemoryMb": peakMemoryMb,
      "memoryWarnings": memoryWarnings,
      "screen": screen,
      "state": state,
      "events": events,
    ]
    if let crash = lastCrash {
      result["lastCrash"] = crash
    }
    lock.unlock()
    return result
  }

  func clear() {
    guard Self.isEnabled else { return }
    lock.lock()
    lastCrash = nil
    events = []
    memoryWarnings = 0
    let mem = Self.currentMemoryMb()
    peakMemoryMb = mem
    lastLoggedMemoryMb = mem
    appendEventLocked("cleared · \(Self.formatMb(mem))")
    try? FileManager.default.removeItem(at: crashURL)
    try? FileManager.default.removeItem(at: signalURL)
    saveSessionLocked(cleanExit: false)
    saveReportLocked()
    lock.unlock()
  }

  // MARK: - Private

  private func loadPreviousStateLocked() {
    if let data = try? Data(contentsOf: reportURL),
       let saved = try? JSONDecoder().decode(PersistedReport.self, from: data) {
      lastCrash = saved.lastCrash
      events = Array(saved.events.prefix(maxEvents))
    }

    var crashParts: [String] = []
    if let exc = try? String(contentsOf: crashURL, encoding: .utf8), !exc.isEmpty {
      crashParts.append(exc)
      try? FileManager.default.removeItem(at: crashURL)
    }
    if let sig = try? String(contentsOf: signalURL, encoding: .utf8), !sig.isEmpty {
      crashParts.append("Native crash signal: \(sig.trimmingCharacters(in: .whitespacesAndNewlines))")
      try? FileManager.default.removeItem(at: signalURL)
    }

    if let data = try? Data(contentsOf: sessionURL),
       let prev = try? JSONDecoder().decode(SessionSnapshot.self, from: data),
       !prev.cleanExit {
      let summary =
        "Previous session ended unexpectedly (likely Jetsam/crash)\n" +
        "Last state: \(prev.state) · Screen: \(prev.screen)\n" +
        "Last RAM: \(Self.formatMb(prev.lastMemoryMb)) (peak \(Self.formatMb(prev.peakMemoryMb))) · Memory warnings: \(prev.memoryWarnings)\n" +
        "Updated: \(prev.updatedAt)"
      crashParts.append(summary)
      if !prev.recentEvents.isEmpty {
        crashParts.append("Last events before exit:\n" + prev.recentEvents.prefix(8).joined(separator: "\n"))
      }
    }

    if !crashParts.isEmpty {
      let combined = crashParts.joined(separator: "\n\n")
      lastCrash = combined
      appendEventLocked("DETECTED previous crash/kill")
    }
  }

  private func installHandlers() {
    sringDiagSignalPath = strdup(signalURL.path)
    sringPreviousExceptionHandler = NSGetUncaughtExceptionHandler()
    NSSetUncaughtExceptionHandler(sringHandleException)
    for sig in [SIGABRT, SIGSEGV, SIGBUS, SIGILL, SIGTRAP, SIGFPE] {
      signal(sig, sringHandleSignal)
    }
  }

  private func observeMemoryWarnings() {
    memoryWarningObserver = NotificationCenter.default.addObserver(
      forName: UIApplication.didReceiveMemoryWarningNotification,
      object: nil,
      queue: .main
    ) { [weak self] _ in
      guard let self = self else { return }
      let mem = Self.currentMemoryMb()
      self.lock.lock()
      self.memoryWarnings += 1
      if mem > self.peakMemoryMb { self.peakMemoryMb = mem }
      self.lastLoggedMemoryMb = mem
      self.appendEventLocked("MEMORY WARNING #\(self.memoryWarnings) [\(self.screen)] · \(Self.formatMb(mem))")
      self.saveSessionLocked(cleanExit: false)
      self.saveReportLocked()
      self.lock.unlock()
    }
  }

  private func startMemoryTimer() {
    lock.lock()
    if sampleTimer != nil {
      lock.unlock()
      return
    }
    let timer = DispatchSource.makeTimerSource(queue: DispatchQueue.global(qos: .utility))
    timer.schedule(deadline: .now() + 5.0, repeating: 5.0)
    timer.setEventHandler { [weak self] in
      self?.sampleMemory()
    }
    sampleTimer = timer
    lock.unlock()
    timer.resume()
  }

  private func stopMemoryTimer() {
    lock.lock()
    let timer = sampleTimer
    sampleTimer = nil
    lock.unlock()
    timer?.cancel()
  }

  private func sampleMemory() {
    let mem = Self.currentMemoryMb()
    lock.lock()
    if mem > peakMemoryMb { peakMemoryMb = mem }
    let delta = abs(mem - lastLoggedMemoryMb)
    // Log every >= 15 MB jump (or above 250 MB) so we catch climbs without spamming.
    if delta >= 15.0 || mem >= 250.0 {
      lastLoggedMemoryMb = mem
      appendEventLocked("ram [\(screen)] · \(Self.formatMb(mem)) (peak \(Self.formatMb(peakMemoryMb)))")
      saveSessionLocked(cleanExit: false)
      saveReportLocked()
    } else {
      saveSessionLocked(cleanExit: false)
    }
    lock.unlock()
  }

  private func appendEventLocked(_ message: String) {
    let entry = "\(Self.stamp())  \(message)"
    events.insert(entry, at: 0)
    if events.count > maxEvents {
      events = Array(events.prefix(maxEvents))
    }
  }

  private func saveSessionLocked(cleanExit: Bool) {
    let snap = SessionSnapshot(
      startedAt: sessionStartedAt,
      updatedAt: Self.isoNow(),
      state: state,
      screen: screen,
      lastMemoryMb: Self.currentMemoryMb(),
      peakMemoryMb: peakMemoryMb,
      memoryWarnings: memoryWarnings,
      cleanExit: cleanExit,
      recentEvents: Array(events.prefix(12))
    )
    if let data = try? JSONEncoder().encode(snap) {
      try? data.write(to: sessionURL, options: .atomic)
    }
  }

  private func saveReportLocked() {
    let report = PersistedReport(lastCrash: lastCrash, events: events)
    if let data = try? JSONEncoder().encode(report) {
      try? data.write(to: reportURL, options: .atomic)
    }
  }

  private static func formatMb(_ mb: Double) -> String {
    String(format: "%.1f MB", mb)
  }

  private static func stamp() -> String {
    let formatter = DateFormatter()
    formatter.dateFormat = "HH:mm:ss"
    return formatter.string(from: Date())
  }

  private static func isoNow() -> String {
    ISO8601DateFormatter().string(from: Date())
  }
}
