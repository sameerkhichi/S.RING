import ExpoModulesCore

public class TestFlightDiagnosticsModule: Module {
  public func definition() -> ModuleDefinition {
    Name("SRingDiagnostics")

    Function("isEnabled") { () -> Bool in
      return TestFlightDiagnosticsStore.isEnabled
    }

    Function("getSnapshot") { () -> [String: Any] in
      return TestFlightDiagnosticsStore.shared.snapshot()
    }

    Function("recordScreen") { (path: String) in
      TestFlightDiagnosticsStore.shared.noteScreen(path)
    }

    Function("recordEvent") { (kind: String, detail: String) in
      TestFlightDiagnosticsStore.shared.noteEvent(kind, detail: detail)
    }

    Function("clear") {
      TestFlightDiagnosticsStore.shared.clear()
    }
  }
}
