# LockIn Mobile — Product Requirements Document

## 1. Overview

LockIn Mobile is a local-first iOS and Android productivity app combining a Pomodoro focus timer with configurable distraction blocking.

Users select distracting apps, start a focus session, and LockIn restricts access to those apps until the session ends.

The app should function without an account or backend.

## 2. Technology

- React Native
- TypeScript
- SQLite
- Swift for iOS-specific functionality
- Kotlin for Android-specific functionality

Platform-specific blocking must be hidden behind a shared application interface rather than implemented directly in React Native UI code.

## 3. Core Features

### Focus Timer

Users can:

- Start, pause, resume, cancel, and complete sessions.
- Select 25/5, 50/10, and 90/20 presets.
- Configure custom focus and break durations.
- Add an optional task or session description.
- Continue a session correctly if the app is backgrounded.

Timer correctness must use timestamps and persisted state instead of relying on UI countdown ticks.

### App Blocking

Users can select applications to restrict during focus sessions.

#### iOS

Use supported Screen Time APIs such as:

- FamilyControls
- FamilyActivityPicker
- ManagedSettings
- DeviceActivity

Selected applications should receive the system-supported shield while focus mode is active.

#### Android

Provide an Android restriction service that detects attempts to enter configured distracting apps and redirects or blocks access using supported device capabilities.

Do not attempt to terminate arbitrary third-party processes.

The Android implementation must be isolated behind a platform interface so blocking strategy can change without affecting the rest of the app.

### Focus Profiles

Users can create profiles such as:

- Coding
- Studying
- Job Search
- Deep Work

Each profile stores:

- Name
- Focus duration
- Break duration
- Selected blocked apps
- Hard Focus setting

### Session History

Store:

- Start/end timestamps
- Planned duration
- Actual duration
- Profile
- Task description
- Completed/cancelled status
- Distraction attempts where detectable

### Dashboard

Show:

- Focus time today
- Sessions completed
- Current streak
- Distraction attempts
- Recent sessions
- Basic seven-day focus statistics

### Hard Focus Mode

Optional Hard Focus Mode adds friction to quitting early.

Possible behavior:

- Confirmation screen
- Short countdown before quitting
- Typed confirmation phrase

It should discourage impulsive quitting without pretending to be impossible to bypass.

### Notifications

Provide local notifications for:

- Focus session completion
- Break completion
- Upcoming transition between focus and break

## 4. Local Data

SQLite should persist:

- Settings
- Profiles
- Sessions
- Block configurations
- Distraction events

No cloud account or backend is required for V1.

## 5. Architecture

Separate:

- React Native UI
- Focus/session domain logic
- Persistence
- iOS restriction implementation
- Android restriction implementation
- Notifications

Define a platform abstraction similar to an `AppRestrictionService` with operations for authorization, selecting apps, starting restrictions, stopping restrictions, and checking current capability state.

## 6. Reliability

- Backgrounding the app must not reset the timer.
- Restrictions must be removed when a session legitimately completes.
- Restarting the app must recover an interrupted active session.
- Failure of the restriction service must not corrupt session history.
- Permissions and authorization states must be clearly displayed.

## 7. Testing

Test:

- Timer calculations
- Pause/resume
- Session recovery
- Profiles
- Persistence
- Hard Focus state
- Restriction-service orchestration
- Platform adapters using mocks/fakes where possible

Native blocking behavior should also have targeted device-level integration tests.

## 8. V1 Definition of Done

V1 is complete when the user can:

1. Create a focus profile.
2. Select distracting apps.
3. Start a Pomodoro session.
4. Have selected apps restricted during that session.
5. Background and reopen LockIn without losing the session.
6. Complete or cancel the session.
7. View focus history and basic statistics.
8. Use the app entirely without an account or cloud backend.

Website blocking, social features, cloud sync, AI coaching, cross-device synchronization, calendar integrations, and advanced scheduling are outside V1.
