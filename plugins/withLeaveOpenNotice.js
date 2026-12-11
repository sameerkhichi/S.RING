const { withMainActivity } = require('@expo/config-plugins');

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

function withLeaveOpenNotice(config) {
  return withMainActivity(config, (config) => {
    if (config.modResults.language !== 'kt') {
      throw new Error('Leave-open notice expects Kotlin MainActivity.');
    }
    config.modResults.contents = patchMainActivity(config.modResults.contents);
    return config;
  });
}

module.exports = withLeaveOpenNotice;
module.exports.patchMainActivity = patchMainActivity;
