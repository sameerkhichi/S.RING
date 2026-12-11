const { withAppDelegate, withMainActivity } = require('@expo/config-plugins');

const MARKER = '// BLESCRAPER_LEAVE_OPEN_NOTICE';

const REQUIRED_IMPORTS = [
  'import android.app.NotificationChannel',
  'import android.app.NotificationManager',
  'import android.app.PendingIntent',
  'import android.content.Context',
  'import android.content.Intent',
  'import android.os.Build',
  'import androidx.core.app.NotificationCompat',
];

const METHOD = `
  ${MARKER}
  override fun onTaskRemoved(rootIntent: Intent?) {
    try {
      val channelId = "ring-leave-open"
      val manager = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        val channel = NotificationChannel(
          channelId,
          "Keep S.RING open",
          NotificationManager.IMPORTANCE_HIGH,
        )
        manager.createNotificationChannel(channel)
      }
      val launch = packageManager.getLaunchIntentForPackage(packageName) ?: Intent(this, this::class.java)
      launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
      val pending = PendingIntent.getActivity(
        this,
        0,
        launch,
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
      )
      val notification = NotificationCompat.Builder(this, channelId)
        .setSmallIcon(R.mipmap.ic_launcher)
        .setContentTitle("Leave S.RING open")
        .setContentText("Leaving S.RING open will auto sync your ring with the app to keep all your data up to date.")
        .setStyle(
          NotificationCompat.BigTextStyle()
            .bigText("Leaving S.RING open will auto sync your ring with the app to keep all your data up to date."),
        )
        .setContentIntent(pending)
        .setAutoCancel(true)
        .setPriority(NotificationCompat.PRIORITY_HIGH)
        .build()
      manager.notify(0x52494e47, notification)
    } catch (_: Exception) {
      // Best-effort tip after a swipe-away; never block teardown.
    }
    super.onTaskRemoved(rootIntent)
  }
`;

function iosLifecycleMethods(isPublic) {
  const prefix = isPublic ? 'public override func' : 'override func';
  return `
  ${MARKER}
  private var leaveOpenCancelWork: DispatchWorkItem?
  private var leaveOpenBackgroundTask: UIBackgroundTaskIdentifier = .invalid

  private func endLeaveOpenBackgroundTask(_ application: UIApplication) {
    if leaveOpenBackgroundTask != .invalid {
      let task = leaveOpenBackgroundTask
      leaveOpenBackgroundTask = .invalid
      application.endBackgroundTask(task)
    }
  }

  private func makeLeaveOpenContent() -> UNMutableNotificationContent {
    let content = UNMutableNotificationContent()
    content.title = "Leave S.RING open"
    content.body = "Leaving S.RING open will auto sync your ring with the app to keep all your data up to date."
    content.sound = .default
    if #available(iOS 15.0, *) {
      content.interruptionLevel = .active
    }
    content.userInfo = ["kind": "leave-open"]
    return content
  }

  ${prefix} applicationDidBecomeActive(_ application: UIApplication) {
    leaveOpenCancelWork?.cancel()
    leaveOpenCancelWork = nil
    endLeaveOpenBackgroundTask(application)
    let center = UNUserNotificationCenter.current()
    center.removePendingNotificationRequests(withIdentifiers: ["ring-leave-open"])
    center.removeDeliveredNotifications(withIdentifiers: ["ring-leave-open"])
    super.applicationDidBecomeActive(application)
  }

  ${prefix} applicationDidEnterBackground(_ application: UIApplication) {
    super.applicationDidEnterBackground(application)
    leaveOpenCancelWork?.cancel()
    leaveOpenCancelWork = nil
    endLeaveOpenBackgroundTask(application)
    guard UserDefaults.standard.bool(forKey: "blescraper.backgroundTaskRegistered") else {
      return
    }
    let center = UNUserNotificationCenter.current()
    center.removePendingNotificationRequests(withIdentifiers: ["ring-leave-open"])
    let trigger = UNTimeIntervalNotificationTrigger(timeInterval: 2.0, repeats: false)
    let request = UNNotificationRequest(
      identifier: "ring-leave-open",
      content: makeLeaveOpenContent(),
      trigger: trigger
    )
    center.add(request, withCompletionHandler: nil)

    // Keep the process awake briefly so the 1.2s cancel wins when the user presses Home or
    // switches apps. If they swipe the app away first, the process dies and the 2s notice fires.
    leaveOpenBackgroundTask = application.beginBackgroundTask(withName: "blescraper-leave-open") { [weak self] in
      DispatchQueue.main.async {
        guard let self = self else { return }
        self.leaveOpenCancelWork?.cancel()
        self.leaveOpenCancelWork = nil
        UNUserNotificationCenter.current().removePendingNotificationRequests(withIdentifiers: ["ring-leave-open"])
        self.endLeaveOpenBackgroundTask(UIApplication.shared)
      }
    }
    let work = DispatchWorkItem { [weak self] in
      guard let self = self else { return }
      self.leaveOpenCancelWork = nil
      UNUserNotificationCenter.current().removePendingNotificationRequests(withIdentifiers: ["ring-leave-open"])
      self.endLeaveOpenBackgroundTask(UIApplication.shared)
    }
    leaveOpenCancelWork = work
    DispatchQueue.main.asyncAfter(deadline: .now() + 1.2, execute: work)
  }

  ${prefix} applicationWillTerminate(_ application: UIApplication) {
    leaveOpenCancelWork?.cancel()
    leaveOpenCancelWork = nil
    endLeaveOpenBackgroundTask(application)
    if UserDefaults.standard.bool(forKey: "blescraper.backgroundTaskRegistered") {
      let request = UNNotificationRequest(
        identifier: "ring-leave-open",
        content: makeLeaveOpenContent(),
        trigger: nil
      )
      let semaphore = DispatchSemaphore(value: 0)
      UNUserNotificationCenter.current().add(request) { _ in
        semaphore.signal()
      }
      _ = semaphore.wait(timeout: .now() + 0.5)
    }
    super.applicationWillTerminate(application)
  }
`;
}

function ensureImports(source) {
  let next = source;
  const missing = REQUIRED_IMPORTS.filter((line) => !next.includes(line));
  if (missing.length === 0) return next;
  const packageMatch = next.match(/^package .+$/m);
  if (!packageMatch || packageMatch.index == null) {
    throw new Error('Leave-open notice could not find the MainActivity package line.');
  }
  const at = packageMatch.index + packageMatch[0].length;
  return `${next.slice(0, at)}\n\n${missing.join('\n')}${next.slice(at)}`;
}

function patchMainActivity(source) {
  if (source.includes(MARKER)) return source;
  let next = ensureImports(source);
  if (next.includes('override fun onTaskRemoved')) return next;
  const closing = next.lastIndexOf('\n}');
  if (closing < 0) {
    throw new Error('Leave-open notice could not find the end of MainActivity.');
  }
  return `${next.slice(0, closing)}\n${METHOD}${next.slice(closing)}`;
}

function ensureSwiftImport(source, name) {
  const line = `import ${name}`;
  if (source.includes(line)) return source;
  const match = source.match(/^import .+$/m);
  if (!match || match.index == null) {
    return `${line}\n${source}`;
  }
  const at = match.index + match[0].length;
  return `${source.slice(0, at)}\n${line}${source.slice(at)}`;
}

function findClassClosingBrace(source, openBraceIndex) {
  let depth = 0;
  for (let i = openBraceIndex; i < source.length; i += 1) {
    const ch = source[i];
    if (ch === '{') depth += 1;
    else if (ch === '}') {
      depth -= 1;
      if (depth === 0) return i;
    }
  }
  return -1;
}

function patchAppDelegate(source) {
  if (source.includes(MARKER)) return source;
  if (source.includes('func applicationWillTerminate')) return source;
  let next = ensureSwiftImport(source, 'UIKit');
  next = ensureSwiftImport(next, 'UserNotifications');
  const classMatch = next.match(/(public\s+|open\s+)?class\s+AppDelegate\b[^{]*\{/);
  if (!classMatch || classMatch.index == null) {
    throw new Error('Leave-open notice could not find class AppDelegate.');
  }
  const openBrace = classMatch.index + classMatch[0].length - 1;
  const closeBrace = findClassClosingBrace(next, openBrace);
  if (closeBrace < 0) {
    throw new Error('Leave-open notice could not find the end of AppDelegate.');
  }
  const isPublic = Boolean(classMatch[1] && /public|open/.test(classMatch[1]));
  return `${next.slice(0, closeBrace)}${iosLifecycleMethods(isPublic)}${next.slice(closeBrace)}`;
}

function withLeaveOpenNotice(config) {
  config = withMainActivity(config, (mod) => {
    if (mod.modResults.language !== 'kt') {
      throw new Error('Leave-open notice expects Kotlin MainActivity.');
    }
    mod.modResults.contents = patchMainActivity(mod.modResults.contents);
    return mod;
  });
  config = withAppDelegate(config, (mod) => {
    if (mod.modResults.language !== 'swift') {
      throw new Error('Leave-open notice expects Swift AppDelegate.');
    }
    mod.modResults.contents = patchAppDelegate(mod.modResults.contents);
    return mod;
  });
  return config;
}

module.exports = withLeaveOpenNotice;
module.exports.patchMainActivity = patchMainActivity;
module.exports.patchAppDelegate = patchAppDelegate;
