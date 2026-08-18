const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const androidDirectory = path.join(__dirname, '..', 'android');
const hasAndroidSdk =
  Boolean(process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT) ||
  fs.existsSync(path.join(androidDirectory, 'local.properties'));

if (!hasAndroidSdk) {
  console.error(
    'test:android requires Android Studio/SDK. Set ANDROID_HOME or ANDROID_SDK_ROOT, or add android/local.properties.',
  );
  process.exit(1);
}

const gradleCommand =
  process.platform === 'win32' ? 'gradlew.bat' : './gradlew';
const result = spawnSync(gradleCommand, ['testDebugUnitTest'], {
  cwd: androidDirectory,
  shell: process.platform === 'win32',
  stdio: 'inherit',
});

if (result.error) {
  throw result.error;
}

process.exit(result.status ?? 1);
