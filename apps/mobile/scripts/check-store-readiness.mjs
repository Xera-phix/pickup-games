import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import sharp from 'sharp';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const config = JSON.parse(await fs.readFile(path.join(root, 'app.json'), 'utf8')).expo;

assert.equal(config.name, 'Pickup Games');
assert.ok(config.description.length >= 30);
assert.equal(config.ios.bundleIdentifier, 'com.xeraphix.pickupgames');
assert.equal(config.ios.supportsTablet, false);
assert.equal(config.ios.config.usesNonExemptEncryption, false);
assert.equal(config.ios.privacyManifests.NSPrivacyTracking, false);
assert.deepEqual(config.ios.privacyManifests.NSPrivacyTrackingDomains, []);
assert.equal(config.ios.icon, './assets/images/icon.png');
assert.equal(config.android.allowBackup, false);
assert.deepEqual(new Set(config.android.blockedPermissions), new Set([
  'android.permission.READ_CALENDAR',
  'android.permission.WRITE_CALENDAR',
]));

const privacyCategories = new Map(config.ios.privacyManifests.NSPrivacyAccessedAPITypes.map((entry) => [
  entry.NSPrivacyAccessedAPIType,
  new Set(entry.NSPrivacyAccessedAPITypeReasons),
]));
for (const [category, reasons] of [
  ['NSPrivacyAccessedAPICategoryUserDefaults', ['CA92.1']],
  ['NSPrivacyAccessedAPICategoryFileTimestamp', ['0A2A.1', '3B52.1', 'C617.1']],
  ['NSPrivacyAccessedAPICategoryDiskSpace', ['85F4.1', 'E174.1']],
  ['NSPrivacyAccessedAPICategorySystemBootTime', ['35F9.1']],
]) {
  assert.deepEqual(privacyCategories.get(category), new Set(reasons));
}

async function inspectImage(name, { width, height, alpha }) {
  const image = sharp(path.join(root, 'assets', 'images', name));
  const metadata = await image.metadata();
  const stats = await image.stats();
  assert.equal(metadata.width, width, `${name} width`);
  assert.equal(metadata.height, height, `${name} height`);
  const alphaChannel = stats.channels[3];
  if (alpha === 'opaque') assert.ok(!alphaChannel || alphaChannel.min === 255, `${name} must be opaque`);
  if (alpha === 'transparent') assert.ok(alphaChannel && alphaChannel.min === 0 && alphaChannel.max === 255, `${name} must contain transparency`);
}

await inspectImage('icon.png', { width: 1024, height: 1024, alpha: 'opaque' });
await inspectImage('android-icon-foreground.png', { width: 1024, height: 1024, alpha: 'transparent' });
await inspectImage('android-icon-monochrome.png', { width: 1024, height: 1024, alpha: 'transparent' });
await inspectImage('splash-icon.png', { width: 512, height: 512, alpha: 'transparent' });
await inspectImage('favicon.png', { width: 64, height: 64, alpha: 'opaque' });

const expoCli = path.join(root, 'node_modules', 'expo', 'bin', 'cli');
const nativeConfig = JSON.parse(execFileSync(process.execPath, [expoCli, 'config', '--type', 'introspect', '--json'], {
  cwd: root,
  encoding: 'utf8',
}));
const infoPlist = nativeConfig._internal.modResults.ios.infoPlist;
assert.equal(infoPlist.ITSAppUsesNonExemptEncryption, false);
assert.equal(Object.keys(infoPlist).some((key) => key.startsWith('NSCalendars') || key.startsWith('NSReminders')), false);

const permissions = nativeConfig._internal.modResults.android.manifest.manifest['uses-permission'] ?? [];
const calendarPermissions = permissions.filter((entry) => ['android.permission.READ_CALENDAR', 'android.permission.WRITE_CALENDAR'].includes(entry.$?.['android:name']));
assert.equal(calendarPermissions.length, 2);
assert.ok(calendarPermissions.every((entry) => entry.$?.['tools:node'] === 'remove'));

console.log('Store configuration and artwork preflight passed.');