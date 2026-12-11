import assert from 'node:assert/strict';
import test from 'node:test';
import { createRequire } from 'node:module';

import { leaveOpenAppStateAction, LEAVE_OPEN_BODY, LEAVE_OPEN_TITLE } from './leaveOpen';

const require = createRequire(import.meta.url);
const { patchMainActivity } = require('../../plugins/withLeaveOpenNotice.js');

test('leave-open copy matches the keep-app-open tip', () => {
  assert.equal(LEAVE_OPEN_TITLE, 'Leave S.RING open');
  assert.equal(
    LEAVE_OPEN_BODY,
    'Leaving S.RING open will auto sync your ring with the app to keep all your data up to date.',
  );
});

test('force-quit from the switcher arms a notice, home cancels it', () => {
  assert.equal(leaveOpenAppStateAction('active', 'inactive'), 'arm');
  assert.equal(leaveOpenAppStateAction('inactive', 'background'), 'cancel');
  assert.equal(leaveOpenAppStateAction('inactive', 'active'), 'cancel');
  assert.equal(leaveOpenAppStateAction('background', 'active'), 'cancel');
  assert.equal(leaveOpenAppStateAction('background', 'inactive'), 'none');
  assert.equal(leaveOpenAppStateAction('active', 'background'), 'cancel');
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
