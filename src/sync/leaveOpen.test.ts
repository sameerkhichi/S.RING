import assert from 'node:assert/strict';
import test from 'node:test';
import { createRequire } from 'node:module';

import {
  LEAVE_OPEN_ARM_DELAY_SECONDS,
  LEAVE_OPEN_BODY,
  LEAVE_OPEN_CANCEL_DELAY_MS,
  LEAVE_OPEN_TITLE,
  leaveOpenAppStateAction,
} from './leaveOpen';

const require = createRequire(import.meta.url);
const { patchAppDelegate, patchMainActivity } = require('../../plugins/withLeaveOpenNotice.js');

test('leave-open copy matches the keep-app-open tip', () => {
  assert.equal(LEAVE_OPEN_TITLE, 'Leave S.RING open');
  assert.equal(
    LEAVE_OPEN_BODY,
    'Leaving S.RING open will auto sync your ring with the app to keep all your data up to date.',
  );
  assert.equal(LEAVE_OPEN_ARM_DELAY_SECONDS, 2);
  assert.equal(LEAVE_OPEN_CANCEL_DELAY_MS, 1200);
});

test('inactive is ignored, background arms the notice, active cancels it', () => {
  assert.equal(leaveOpenAppStateAction('active', 'inactive'), 'none');
  assert.equal(leaveOpenAppStateAction('inactive', 'background'), 'arm');
  assert.equal(leaveOpenAppStateAction('active', 'background'), 'arm');
  assert.equal(leaveOpenAppStateAction('background', 'background'), 'none');
  assert.equal(leaveOpenAppStateAction('inactive', 'active'), 'cancel');
  assert.equal(leaveOpenAppStateAction('background', 'active'), 'cancel');
  assert.equal(leaveOpenAppStateAction('background', 'inactive'), 'none');
});

test('the Android leave-open patch posts from onTaskRemoved', () => {
  const source = `package com.sameer.blescraper

import expo.modules.ReactActivity
import expo.modules.ReactActivityDelegate

class MainActivity : ReactActivity() {
  override fun getMainComponentName(): String = "main"
}
`;
  const patched = patchMainActivity(source);
  assert.equal(patched.includes('BLESCRAPER_LEAVE_OPEN_NOTICE'), true);
  assert.equal(patched.includes('override fun onTaskRemoved'), true);
  assert.equal(patched.includes('Leave S.RING open'), true);
  assert.equal(patched.includes('auto sync your ring'), true);
  assert.equal(patched.includes('import androidx.core.app.NotificationCompat'), true);
  assert.equal(patchMainActivity(patched), patched);
});

test('the iOS leave-open patch arms in background, cancels after 1.2s, clears on active, and posts on terminate', () => {
  const source = `import Expo
import React

@UIApplicationMain
public class AppDelegate: ExpoAppDelegate {
  public override func application(
    _ application: UIApplication,
    didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil
  ) -> Bool {
    return super.application(application, didFinishLaunchingWithOptions: launchOptions)
  }
}

class ReactNativeDelegate: ExpoReactNativeFactoryDelegate {
  override func bundleURL() -> URL? {
    return nil
  }
}
`;
  const patched = patchAppDelegate(source);
  assert.equal(patched.includes('import UserNotifications'), true);
  assert.equal(patched.includes('BLESCRAPER_LEAVE_OPEN_NOTICE'), true);
  assert.equal(patched.includes('public override func applicationDidBecomeActive'), true);
  assert.equal(patched.includes('public override func applicationDidEnterBackground'), true);
  assert.equal(patched.includes('public override func applicationWillTerminate'), true);
  assert.equal(patched.includes('beginBackgroundTask'), true);
  assert.equal(patched.includes('timeInterval: 2.0, repeats: false'), true);
  assert.equal(patched.includes('.now() + 1.2'), true);
  assert.equal(patched.includes('identifier: "ring-leave-open"'), true);
  assert.equal(patched.includes('trigger: nil'), true);
  assert.equal(patched.includes('Leave S.RING open'), true);
  assert.equal(patched.includes('auto sync your ring'), true);
  assert.equal(patched.indexOf('applicationWillTerminate') < patched.indexOf('class ReactNativeDelegate'), true);
  assert.equal(patchAppDelegate(patched), patched);
});
