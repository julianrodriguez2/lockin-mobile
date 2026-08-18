const { spawnSync } = require('node:child_process');
const path = require('node:path');

if (process.platform !== 'darwin') {
  console.error(
    'test:ios requires macOS, Xcode, CocoaPods, and a booted simulator.',
  );
  process.exit(1);
}

const root = path.join(__dirname, '..');
const result = spawnSync(
  'xcodebuild',
  [
    '-workspace',
    'ios/LockInMobile.xcworkspace',
    '-scheme',
    'LockInMobile',
    '-destination',
    'platform=iOS Simulator,name=iPhone 16',
    'test',
  ],
  { cwd: root, stdio: 'inherit' },
);

if (result.error) {
  throw result.error;
}

process.exit(result.status ?? 1);
