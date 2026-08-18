# LockIn Mobile

LockIn Mobile is a local-first iOS and Android focus application. This repository currently implements **Phase 0 only**: a bare React Native + TypeScript foundation with navigation and native project scaffolding. It intentionally contains no timer, profiles, database schema, Screen Time integration, Android accessibility service, notifications, or app blocking.

## Technology and platform baseline

- React Native 0.86.0 with the New Architecture and Kotlin/Swift app entry points.
- TypeScript in strict mode.
- iOS 16.0 minimum. React Native supports a lower iOS baseline, but iOS 16+ is selected for the planned individual Screen Time authorization flow.
- Android minSdk 24 (Android 7.0), compileSdk/targetSdk 36. This is the React Native baseline; Android restriction work is not configured yet.
- Node.js 20.19.4+, 22.13.0+, 24.3.0+, or 25+ is required by React Native 0.86. The repository records this requirement in `package.json`.

The current React Native [environment setup](https://reactnative.dev/docs/set-up-your-environment) requires Xcode for iOS builds and Android Studio/SDK tooling for Android builds. React Native 0.76 raised its platform baseline to iOS 15.1 and Android SDK 24; iOS 16 is an intentional LockIn product choice.

## Project layout

```text
src/
  app/            React Native screens, navigation, theme, and error boundary
  application/    Composition root and application-facing ports
  domain/         Framework-free domain abstractions (currently Clock)
  persistence/    SQLite driver abstraction only; no schema or migrations yet
  platform/       Temporary in-memory native integration adapters
```

React Native UI imports application-facing code only. The temporary adapters in `src/platform` report `unavailable`; later phases replace them with native iOS and Android implementations without placing platform APIs in components.

## Setup

Install JavaScript dependencies:

```sh
npm install
```

### Android setup and run

Install Android Studio, Android SDK Platform 36, Build-Tools 36.0.0, command-line tools, and an emulator image. Configure `ANDROID_HOME` and put the emulator/platform-tools directories on `PATH` as described in React Native’s environment guide.

With an emulator running or a physical Android device connected:

```sh
npm run start
npm run android
```

Build or run Android native unit tests directly:

```sh
npm run test:android
```

### iOS setup and run (macOS only)

Install Xcode 16.1 or newer, Xcode command-line tools, Ruby Bundler, and CocoaPods. From the repository root:

```sh
bundle install
cd ios
bundle exec pod install
cd ..
npm run start
npm run ios
```

Run iOS XCTest checks after pods are installed and a simulator named `iPhone 16` is available:

```sh
npm run test:ios
```

The iOS target is Swift-based and supports physical-device development. No Screen Time entitlement, capability, App Group, extension, or restriction code has been added in this phase.

## Quality commands

```sh
npm run lint
npm run format:check
npm run format
npm run typecheck
npm test
```

`npm test` runs the Phase 0 smoke test against the composition root and temporary adapters. `test:android` and `test:ios` are native test commands; they require their respective platform toolchains.

## Current placeholder UI

The app has a two-screen React Navigation shell:

- **Home** — describes the native-capable foundation.
- **Foundation** — lists the boundaries prepared in this phase.

This is deliberately not a partial focus product. Later phases add the session domain state machine, persistence schema, profiles, notifications, and platform restriction adapters in the sequence documented in [`IMPLEMENTATION_PLAN.md`](IMPLEMENTATION_PLAN.md).

## Native development notes

- Android has the standard Kotlin React Native application and debug signing configuration. It has no accessibility service, receiver, special permission, or foreground service.
- iOS uses the generated Swift `AppDelegate` and has an iOS 16 deployment target for Debug and Release. Test Screen Time behavior later on physical entitled devices; a simulator cannot validate it.
