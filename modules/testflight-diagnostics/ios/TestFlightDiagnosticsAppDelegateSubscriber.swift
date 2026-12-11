import ExpoModulesCore
import UIKit

public class TestFlightDiagnosticsAppDelegateSubscriber: ExpoAppDelegateSubscriber {
  public func application(
    _ application: UIApplication,
    didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil
  ) -> Bool {
    TestFlightDiagnosticsStore.shared.startIfEnabled()
    return true
  }

  public func applicationDidBecomeActive(_ application: UIApplication) {
    TestFlightDiagnosticsStore.shared.noteLifecycle("active")
  }

  public func applicationWillResignActive(_ application: UIApplication) {
    TestFlightDiagnosticsStore.shared.noteLifecycle("inactive")
  }

  public func applicationDidEnterBackground(_ application: UIApplication) {
    TestFlightDiagnosticsStore.shared.noteLifecycle("background")
  }

  public func applicationWillTerminate(_ application: UIApplication) {
    TestFlightDiagnosticsStore.shared.noteLifecycle("terminate", cleanExit: true)
  }
}
