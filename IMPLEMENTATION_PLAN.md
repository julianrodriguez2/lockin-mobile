# LockIn Mobile — Phased Implementation Plan

## Scope and repository assessment

This repository currently contains only [`docs/PRD.md`](docs/PRD.md); it has no React Native project, native targets, dependency manifest, lockfile, CI configuration, or existing implementation to preserve. The requested architecture is therefore practical, but V1 must begin by generating a **bare React Native TypeScript** application (not an Expo-managed-only application). A bare project gives the iOS target the required Screen Time extensions and entitlements, and gives Android a Kotlin `AccessibilityService`, native activities, receivers, and notification scheduling without leaking those concerns into React Native components.

The local workstation has Node.js 22.4.0, npm 10.8.1, and JDK 21. It does not have Xcode, Swift tooling, `adb`, or Android SDK tools available on PATH, so iOS builds require a macOS/Xcode machine and Android device/instrumented verification requires Android SDK/adb setup. This is an environment limitation, not an architectural blocker.

V1 remains strictly local-first. It excludes accounts, sync, a backend, web blocking, AI, social features, calendar integrations, scheduling, and other future work.

## Recommended architecture

### Dependency direction

```text
React Native screens/components
        │  call application use cases; render view models only
        ▼
Application layer (orchestrators, permission/status view models)
        ├───────────────► Domain layer (pure TypeScript state machine, stats)
        │                         │ depends only on ports and Clock
        ▼                         ▼
Infrastructure adapters ──► SQLite repositories / native bridges / notifications
                                  │
                                  ├── iOS Swift Screen Time implementation
                                  └── Android Kotlin restriction implementation
```

Use a single React Native app with this source layout (names may be adjusted during bootstrap, but the boundary must not):

```text
src/
  app/                 navigation, screens, presentational components, view-model hooks
  application/         use cases and composition root
  domain/              session state machine, entities, policies, ports, pure calculations
  data/                SQLite driver, migrations, repository implementations
  platform/            TypeScript bridge adapters; no UI imports
  test-support/        clocks, fakes, fixtures
ios/                   Swift bridge, Screen Time targets, App Group state
android/               Kotlin bridge, AccessibilityService, alarms/receivers
```

`domain/` must not import React, React Native, SQLite, a native module, or a timer API. React Native rendering may refresh once per second while visible, but refreshes are only display invalidations. Time remaining is always derived from persisted wall-clock timestamps and the injected `Clock`.

### Shared ports and restriction contract

Define platform-neutral TypeScript ports in `src/domain/ports`, then bind their real implementations once in `src/application/createRuntime.ts`. UI calls use cases such as `startSession` and `openAppSelection`; it never imports a platform native module itself.

The planned restriction port is intentionally capability-oriented and stores platform selection references rather than pretending every platform has a bundle ID:

```ts
type RestrictionAuthorization =
  | 'not-determined'
  | 'requestable'
  | 'authorized'
  | 'denied'
  | 'unavailable'
  | 'requires-settings';

type RestrictionCapability = {
  authorization: RestrictionAuthorization;
  canSelectApps: boolean;
  canEnforce: boolean;
  canRecover: boolean;
  limitations: string[];
};

type RestrictionSelectionRef = {
  id: string; // profile-owned opaque native selection key
  platform: 'ios' | 'android';
  appCount: number;
  displaySummary?: string; // non-authoritative, privacy-safe UI metadata
  version: 1;
};

interface AppRestrictionService {
  getCapability(): Promise<RestrictionCapability>;
  requestAuthorization(): Promise<RestrictionCapability>;
  selectApps(input: {
    profileId: string;
    existing?: RestrictionSelectionRef;
  }): Promise<RestrictionSelectionRef | null>;
  startRestrictions(input: {
    operationId: string;
    sessionId: string;
    selection: RestrictionSelectionRef;
    effectiveUntil: string;
  }): Promise<void>;
  stopRestrictions(input: {
    operationId: string;
    sessionId: string;
  }): Promise<void>;
  recoverRestrictionState(): Promise<NativeRestrictionSnapshot>;
  drainDistractionEvents(): Promise<NativeDistractionEvent[]>;
}
```

`operationId` makes start/stop idempotent across retries. The implementation may extend this contract only behind the port; shared screens and domain code remain unchanged if Android’s enforcement strategy must later be replaced.

Other ports are `SessionRepository`, `ProfileRepository`, `SettingsRepository`, `DistractionEventRepository`, `NotificationService`, `Clock`, and `TransactionRunner`. `NotificationService` schedules/cancels tagged local notifications but never becomes the source of session truth.

### Timer and recovery model

The authoritative state is a persisted finite-state machine, not the JavaScript runtime:

```text
IDLE → STARTING → FOCUS_ACTIVE ⇄ FOCUS_PAUSED → BREAK_ACTIVE → COMPLETED
                  │                  │                │
                  └──────────────────┴────────────────┴→ CANCELLING → CANCELLED
```

`STARTING` and `CANCELLING` are durable saga states. They make the database and a native restriction service recoverable even though those two systems cannot participate in one transaction. A profile with selected apps cannot enter `FOCUS_ACTIVE` until the restriction adapter reports success. Conversely, a completed/cancelled record is not finalized until the app has issued an idempotent removal request; cleanup failures remain visible as `restriction_cleanup_pending` and are retried on every launch/recovery.

Persist, at minimum, `phase_started_at`, `phase_ends_at`, `remaining_ms_when_paused`, `paused_at`, `completed_at`, `cancelled_at`, and a transition/event journal. On resume, calculate from `now` and apply every elapsed transition in one database transaction. Pausing freezes an explicit remaining duration; resuming writes a new absolute end timestamp. A foreground UI interval may update a clock label, but cannot advance a session or determine completion.

Focus time and break time are distinct. Restrictions run only for an active focus phase, are removed for break/paused/cancelled/completed states, and dashboard focus totals use completed or elapsed **focus** time only.

### Platform data boundaries

- The shared SQLite database owns profiles, session history, settings, normalized statistics inputs, durable workflow state, and imported distraction events.
- iOS Screen Time selection tokens and extension coordination cannot live solely in the host app SQLite database, because an app extension has a separate container. The Swift implementation owns an App Group restriction ledger: encoded `FamilyActivitySelection` data keyed by `profileId`, plus the active session/operation/schedule acknowledgement. It contains no React Native data model or ordinary app bundle identifiers. The host reconciles it through `recoverRestrictionState()`.
- Android stores user-selected launchable package identifiers in the profile selection data and keeps a small native `DataStore` active-enforcement snapshot/event queue. The AccessibilityService can function while the React Native process is absent and the host drains events into SQLite when it next runs.
- Both native stores are implementation details. SQLite stores only `RestrictionSelectionRef` plus safe UI metadata. No selection is uploaded or synced.

## Data model planned for V1

Use explicit, forward-only numbered SQLite migrations and enable foreign keys. Store timestamps as UTC ISO-8601 strings or integer milliseconds consistently (choose one convention at bootstrap; integer UTC milliseconds is recommended). Never derive history from a volatile timer.

| Table                    | Purpose and key fields                                                                                                                                                                                                                                                      |
| ------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `schema_migrations`      | Applied migration version and time.                                                                                                                                                                                                                                         |
| `settings`               | Singleton local settings: notification preferences, default durations, onboarding/permission education completion.                                                                                                                                                          |
| `profiles`               | `id`, name, focus/break duration, `hard_focus_enabled`, `selection_ref_json`, timestamps, archive flag.                                                                                                                                                                     |
| `sessions`               | `id`, profile snapshot/name, task description, planned focus/break duration, state, phase, all authoritative timestamps, actual focus duration, completion/cancellation reason, restriction status. Preserve profile values at start so later edits do not rewrite history. |
| `session_transitions`    | Append-only transition journal with from/to state, effective time, command/operation ID, and recovery source.                                                                                                                                                               |
| `restriction_operations` | Idempotency/saga record for start/stop/recover commands, native acknowledgement, retry/error metadata.                                                                                                                                                                      |
| `distraction_events`     | `id`, session ID, detected time, platform, opaque/native app reference or local display label where permissible, event type. This is best-effort only.                                                                                                                      |

Indexes: active-state/session-end queries, sessions by completed/start time, session profile ID, and distraction events by session/time. A query layer computes today, streak, seven-day daily totals, and recent history from these durable records; it does not persist a redundant dashboard cache in V1.

## Phased work

### Phase 0 — Bootstrap the native-capable project

**Goal:** Establish a reproducible bare React Native + TypeScript foundation that can host Swift extensions and Kotlin services.

**Features:** Generate the application at the repository root; add navigation, a minimal local-only shell, code formatting, linting, strict TypeScript, test runners, and documented development environment setup. Set an explicit minimum OS policy after validating the then-current React Native support matrix; plan for iOS 16+ so individual Screen Time authorization is available and a modern Android API baseline supported by the chosen React Native release.

**Shared components/modules:** Create the folder boundaries above, module-import rules, a composition root, `Clock` interface, design tokens, a simple root navigator, error boundary, and fake in-memory adapters used before native work exists. Add scripts for `start`, `ios`, `android`, `lint`, `typecheck`, `test`, `test:ios`, and `test:android`.

**iOS-specific work:** Generate/configure the iOS app target with Swift interoperability, CocoaPods/Ruby tooling, development-team configuration placeholders, and a physical-device build configuration. Do not add Screen Time capabilities or extensions yet.

**Android-specific work:** Generate/configure Kotlin Android targets, a debug signing setup, and a device/emulator build configuration. Do not add permissions, services, or receivers yet.

**Persistence/database changes:** Add the SQLite driver abstraction only; no product migrations yet.

**Tests:** Verify lint, TypeScript compilation, a smoke unit test, and platform compilation in CI once runners are available.

**Manual device verification:** Launch the placeholder app on an iOS simulator/device and Android emulator/device; confirm Fast Refresh and debug builds work. The Screen Time flow later requires physical iPhone/iPad verification.

**Definition of done:** A clean checkout installs dependencies and executes the baseline commands documented below; no screen imports native restriction APIs.

**Dependencies:** macOS with current Xcode/CocoaPods for iOS; Android Studio/SDK and an emulator or hardware device for Android. This phase precedes all others.

**Completion notes (2026-08-17):** Implemented at the repository root with React Native 0.86.0, strict TypeScript, React Navigation, a minimal two-screen placeholder shell, design tokens, an error boundary, a `Clock` port, a composition root, and temporary in-memory SQLite/restriction/notification adapters. There are no product tables, migrations, timer/profile features, Screen Time capabilities/extensions, Android services/receivers, or special Android permissions. iOS Debug and Release deployment targets are 16.0; Android uses the generated Kotlin target with minSdk 24, compileSdk 36, targetSdk 36, and debug signing.

Automated verification passed on this workstation: Prettier check, ESLint, strict TypeScript, and the Jest smoke test. The React Native 0.86 test preset was added explicitly because this release moved it to `@react-native/jest-preset`. Native verification remains pending: this Windows workstation has neither Android SDK/adb nor a device/emulator configured, so `test:android` now reports that prerequisite before invoking Gradle. `test:ios` correctly reports that macOS, Xcode, CocoaPods, and a simulator are required. Node 22.4.0 is below React Native 0.86's supported Node range; upgrade to Node 22.13.0+ (or another range recorded in `package.json`) before native development or CI.

### Phase 1 — Shared application contracts and composition

**Goal:** Lock down the boundaries that prevent platform functionality from spreading into UI or domain code.

**Features:** Implement the shared port definitions, typed result/error taxonomy, `RestrictionCapability` presentation model, `RestrictionSelectionRef`, `NotificationService`, repository interfaces, clock, dependency injection/composition root, and a fake restriction adapter for development. Add permission/status screens driven by view models rather than platform conditionals in components.

**Shared components/modules:** `src/domain/ports`, `src/application/use-cases`, native bridge façade modules in `src/platform`, fake adapters, capability/status cards, and architectural lint rules/tests that disallow imports from `ios/` or `android/` in `src/app` and `src/domain`.

**iOS-specific work:** Define the Swift bridge surface and response serialization only; do not invoke FamilyControls yet.

**Android-specific work:** Define the Kotlin bridge surface and response serialization only; do not add an AccessibilityService yet.

**Persistence/database changes:** Add a capability-independent selection reference shape to the planned profile schema; no native selection payload enters shared SQLite.

**Tests:** Contract tests run each adapter (initially fake) against the same scenarios: unavailable, authorization denied, selection cancelled, idempotent start/stop, stale recovery, and event draining.

**Manual device verification:** Navigate a temporary capability/status view using the fake adapter on both platforms and verify that unavailable/denied copy is understandable.

**Definition of done:** The timer and profile UI can be built entirely against shared interfaces, and a code search confirms components do not reference FamilyControls, ManagedSettings, DeviceActivity, `AccessibilityService`, or native package APIs.

**Dependencies:** Phase 0.

### Phase 2 — SQLite foundation and session state machine

**Goal:** Make focus state correct and recoverable before adding visual polish or blocking.

**Features:** Implement migrations and repositories; build the timestamp-based focus/break session state machine; support create/start, pause, resume, cancel, finish, hydration, multi-transition catch-up, and restriction-operation saga states. Support preset values (25/5, 50/10, 90/20) and validated custom durations in the application layer.

**Shared components/modules:** Domain entities, transition reducer/policy, `SessionEngine`, `SessionRecoveryUseCase`, `StartSessionUseCase`, `PauseSessionUseCase`, `ResumeSessionUseCase`, `EndSessionUseCase`, repository implementations, transaction runner, deterministic `FakeClock`, and formatters that derive remaining time from `phase_ends_at`.

**iOS-specific work:** None beyond compiling the generic bridge façade. Do not use iOS background execution to advance time.

**Android-specific work:** None beyond compiling the generic bridge façade. Do not start a foreground service for a JavaScript timer.

**Persistence/database changes:** Create all tables and indexes in the data model above. Seed no cloud/user data. Store profile snapshots in a session at start and use `restriction_operations` for retryable cross-boundary effects.

**Tests:** Unit-test time calculation at exact boundaries, pause/resume, clock changes handled according to the selected wall-clock policy, process recreation, recovery after one or more elapsed phases, duplicate start/stop commands, and restriction start/stop failures. Add migration and repository integration tests on a real temporary SQLite database.

**Manual device verification:** Start a no-blocking test session, background the app, force-stop/relaunch the React Native process, sleep/lock the device, and reopen after focus and break boundaries. Verify the displayed state and persisted history are timestamp-correct rather than tick-count-correct.

**Definition of done:** No active-session outcome depends on `setInterval`; rehydration produces the same state as a continuously running instance given the same persisted record and current time.

**Dependencies:** Phase 1.

### Phase 3 — Profiles, app selection UX, and settings

**Goal:** Deliver local profile management and permission-aware selection flows while keeping selected-app representation native-owned.

**Features:** Build profile list/create/edit/archive flows; choose presets or custom focus/break durations; toggle Hard Focus; attach an optional task when launching a session; show per-platform restriction capability/status, selection count/summary, and an explicit “enable restrictions” guidance path. Profiles may run without blocked apps; profiles with selections must pass capability checks before starting an enforced focus phase.

**Shared components/modules:** Profile use cases, profile form validation, duration picker, profile cards, selection status component, settings screen, and `openAppSelection` use case. The common UI works only with `RestrictionSelectionRef`/summary/count.

**iOS-specific work:** Keep the selection button wired to a placeholder bridge until Phase 6. Define no bundle-ID picker in JavaScript.

**Android-specific work:** Keep the selection button wired to a placeholder bridge until Phase 7. Define no Android package-management code in JavaScript.

**Persistence/database changes:** Implement `settings` and `profiles`, including `selection_ref_json`; profile edits are transactional and profile deletion is an archive/soft-delete while referenced session history remains intact.

**Tests:** Validate names, duration bounds, preset/custom mapping, hard-focus persistence, selection cancellation, selection reference replacement, archive behavior, and a profile snapshot retained by an existing session.

**Manual device verification:** Create Coding, Studying, Job Search, and Deep Work profiles; edit/archiving them must not change previously recorded sessions. Verify that the UI gives an actionable status if blocking is unavailable.

**Definition of done:** A user can create and manage all PRD profile fields locally, and the selection UI is platform-neutral at the React Native layer.

**Dependencies:** Phases 1–2.

### Phase 4 — Focus-session UI and Hard Focus behavior

**Goal:** Expose the durable session engine as a clear Pomodoro experience without introducing bypass claims.

**Features:** Build dashboard-active-session card, start sheet, timer screen, pause/resume/cancel/complete actions, focus-to-break transition UI, optional task/description, and session-ending feedback. Implement optional Hard Focus cancellation friction: confirmation screen, short persisted countdown, and typed phrase. Clearly state that it discourages interruption but is not impossible to bypass.

**Shared components/modules:** Session view models, `useDerivedSessionNow` display hook, timer presentation components, hard-focus policy/use case, accessible progress indicators, and operation/error UI. The UI refresh scheduler is disposed while backgrounded and rehydrates state on foreground.

**iOS-specific work:** None beyond displaying adapter-reported enforcement status.

**Android-specific work:** None beyond displaying adapter-reported enforcement status.

**Persistence/database changes:** Persist hard-focus confirmation/countdown state in the session transition journal so relaunching cannot bypass or erroneously reset the friction. Record task text, planned durations, actual focus duration, and final cancellation/completion state.

**Tests:** Screen/unit tests for all controls; reducer tests for hard-focus countdown across app background/recreation; accessibility labels; a test proving a one-second UI tick cannot mutate session time.

**Manual device verification:** Start, pause, resume, cancel, and complete each preset and a custom session; repeat with Hard Focus on and force-close during its confirmation countdown. Verify task/profile snapshots in the resulting record.

**Definition of done:** The complete no-blocking Pomodoro workflow functions locally and survives app/background lifecycle events with explicit, honest Hard Focus behavior.

**Dependencies:** Phases 2–3.

### Phase 5 — Notifications and background/recovery orchestration

**Goal:** Provide local transition notifications and reconcile durable session/native state safely on launch, resume, and relevant system events.

**Features:** Request notification consent contextually; schedule tagged focus-completion, break-completion, and upcoming-transition notifications; cancel/recreate them whenever a session changes; add startup/app-foreground recovery orchestration; surface pending restriction cleanup and retry it. Notifications are reminders, never authoritative transitions.

**Shared components/modules:** `NotificationService`, `RecoveryCoordinator`, native-state reconciliation mapping, tagged notification payloads (`sessionId`, expected phase/version), and a settings toggle. Suppress stale notifications by checking the current native/session snapshot before delivery where the OS callback permits it.

**iOS-specific work:** Implement a Swift `UNUserNotificationCenter` adapter with notification authorization/state checks and locally scheduled notifications. The app schedules notifications before suspension; a Device Activity extension added later handles restriction cleanup independently of notification delivery.

**Android-specific work:** Implement a Kotlin notification channel and `POST_NOTIFICATIONS` handling for Android 13+. Use `AlarmManager` receivers for persisted local reminders and reschedule on boot/package replacement. Prefer a user-granted `SCHEDULE_EXACT_ALARM` request only when precise Pomodoro reminders are enabled and justified; otherwise use an inexact `setAndAllowWhileIdle` fallback and state that reminders may be delayed. Do not rely on a foreground service or alarm to establish session truth.

**Persistence/database changes:** Persist notification preference and the latest scheduled notification version/operation so stale alarms can be ignored. Add recovery sources to transition records.

**Tests:** Fake notification contract tests; cancellation/replacement tests; recovery with a missing, stale, or late notification; Android receiver tests; iOS adapter tests where possible.

**Manual device verification:** Grant, deny, then re-enable notification permissions. Background/terminate the app across each transition and reboot Android. Verify notifications are useful, duplicates are absent, and reopening always computes the correct session state even if a reminder was delayed or suppressed.

**Definition of done:** Transition reminders work with permission-aware fallbacks, and relaunch/recovery is deterministic without any continuously running JavaScript timer.

**Dependencies:** Phases 2 and 4. Android alarms also require Android target configuration from Phase 0.

### Phase 6 — iOS Screen Time restriction adapter

**Goal:** Implement supported iOS app shielding behind `AppRestrictionService` using privacy-preserving Screen Time data.

**Features:** Request and observe `AuthorizationCenter` authorization for `FamilyControlsMember.individual`; present a SwiftUI-hosted `FamilyActivityPicker` from the native bridge; shield the selected application tokens during an active focus phase with `ManagedSettingsStore`; remove shielding for pause, break, cancel, completion, and recovery. Limit V1 to selected applications—do not implement website restriction or broad category blocking.

**Shared components/modules:** Implement only the TypeScript `IosAppRestrictionService` adapter and shared capability/error mapping. React Native receives an opaque selection reference and safe summary/count, never a list of iOS bundle IDs or raw Screen Time tokens.

**iOS-specific work:**

- Request Apple’s Family Controls distribution entitlement for the main app **and every Screen Time app extension** before distribution; configure provisioning only after approval.
- Add the Family Controls capability to the main app and Screen Time targets. Use the individual authorization flow. Do not request the extra App-and-Website-Usage entitlement because V1 does not need real bundle identifiers or usage reporting.
- Add an App Group entitlement to the host app and the `DeviceActivityMonitor` extension. Store encoded `FamilyActivitySelection` (`Codable`) keyed by profile ID and a compact active restriction ledger in the shared container. The extension cannot access the host app container directly; synchronize shared state with a small atomic journal/lock rather than sharing the regular React Native SQLite database.
- Add a non-repeating `DeviceActivity` schedule per active focus interval. Its monitor extension reads the App Group ledger and clears the appropriate `ManagedSettingsStore` shields in `intervalDidEnd`; the host also clears them synchronously for explicit pause/cancel/completion. Reconcile a stale ledger on next app launch.
- Use default system shielding in V1. Add `ShieldConfiguration` and `ShieldAction` extensions only if a later approved design requires custom shield appearance/actions; they are not necessary for the specified behavior and add entitlement/test surface.
- Treat `FamilyActivitySelection` values as opaque and revocable. If authorization changes, invalidate/reselect safely; never serialize selections as ordinary bundle IDs. If the system picker includes category or web-domain values, accept only application-token selections for V1 and explain/re-prompt rather than enabling category/website restrictions.

**Android-specific work:** None; preserve the same port contract/fake for cross-platform tests.

**Persistence/database changes:** Shared SQLite continues to store only `RestrictionSelectionRef`, app count/summary, session saga state, and imported adapter status. The App Group ledger owns token data, active schedule identity, acknowledgements, and cleanup intent; its schema/version is native and separate.

**Tests:** XCTest tests for authorization/status mapping, encoded selection ledger read/write, idempotent shield application/removal, stale/revoked-token handling, monitor-extension cleanup logic, and App Group synchronization. Run shared contract tests against the iOS adapter with a fake Screen Time façade where framework calls cannot be unit-tested.

**Manual device verification:** On physical supported iPhones/iPads with an entitled development build: authorize, pick several apps, start/pause/resume/cancel/complete sessions, lock/unlock the device, force-quit/relaunch LockIn, revoke authorization in Settings, and cross a focus boundary while the app is not foregrounded. Verify the selected apps receive the system shield only during focus, no websites/categories are inadvertently blocked, and stale shields are removed on recovery. Test distribution signing separately after entitlement approval.

**Definition of done:** An authorized user can select apps through the system picker and the app shields/unshields those opaque selections correctly through focus lifecycle and recovery, with no Screen Time framework import in React Native UI/domain code.

**Dependencies:** Phases 1–5; Apple Developer Program access, approved Family Controls entitlement, physical test device, App Group/provisioning setup.

### Phase 7 — Android restriction adapter

**Goal:** Implement a replaceable, consented Android focus barrier without terminating third-party apps.

**Features:** Provide a native selected-app picker of user-launchable applications; ask for a standalone prominent disclosure and affirmative consent; route the user to Accessibility settings; when the enabled service observes an attempt to foreground a selected app during an active focus interval, show a native focus-block accessibility overlay/return-to-home flow and append a best-effort distraction attempt. Expire or remove the local enforcement snapshot at the persisted end time and on stop/recovery.

**Shared components/modules:** Implement `AndroidAppRestrictionService` behind the same TypeScript port, including capability states such as service disabled, disclosure not accepted, selection unsupported, and settings required. The shared layer only consumes app count/label summary, operation acknowledgement, and drained event records.

**iOS-specific work:** None. Verify that iOS adapter contract behavior remains unchanged.

**Android-specific work:**

- Build the selection activity in Kotlin using `PackageManager` discovery limited to launchable `ACTION_MAIN`/`CATEGORY_LAUNCHER` activities, exclude LockIn/system entries, and store the chosen package IDs in native/private profile selection storage. This avoids `QUERY_ALL_PACKAGES` and avoids claiming visibility into non-launchable apps.
- Declare a private `AccessibilityService` with `BIND_ACCESSIBILITY_SERVICE`; have the user enable it in system Accessibility settings. Request only foreground/window-state events needed to compare the active package against the selected set. Do not retrieve window contents, key events, screenshots, text, or unrelated UI data.
- Persist active enforcement state (`sessionId`, selected packages, phase, effective end time, operation/version) in Kotlin `DataStore`, independent of the React Native process. Configure the service dynamically for the selected packages where feasible, perform the comparison locally, and discard stale state before taking action.
- Use an accessibility overlay/native blocking surface with a clear “return home” action; do not kill processes, disable other apps, manipulate device settings, or claim unbypassable enforcement. Do not use a continuously running foreground service merely for the timer or blocking.
- Add boot/package-replaced and exact-alarm-permission-change handling only to reconcile/reschedule session reminders and discard expired snapshots. The AccessibilityService remains user-controlled and must report its disabled state promptly.
- Before Play distribution, complete the AccessibilityService declaration, show the required in-app prominent disclosure immediately before settings navigation, obtain affirmative consent, document the behavior in the listing, provide required review video, complete Data Safety, and set `isAccessibilityTool=false` unless the product is genuinely redesigned as an accessibility tool. Keep all observed package/event data on device.

**Persistence/database changes:** The shared database stores Android `RestrictionSelectionRef`/safe summary and imports queued `distraction_events` transactionally. Kotlin `DataStore` owns active enforcement and a bounded, deduplicated event queue so it can work after React Native process recreation.

**Tests:** Kotlin unit/Robolectric tests for package filtering, expiry, service enable/disable status, idempotent start/stop, event deduplication, and no action for unselected packages. Shared adapter contract tests; instrumented tests for overlay/service behavior where Android permits it; data migration tests for both SQLite and DataStore snapshots.

**Manual device verification:** On several real Android versions/OEMs, enable/disable the service, choose apps, launch selected/unselected apps during focus, background/kill/reopen LockIn, let a session expire while locked, reboot, deny notifications/alarms, and revoke accessibility permission mid-session. Confirm enforcement is a transparent redirect/overlay, logs only detectable attempts, ends at expiry/recovery, and does not kill or alter third-party apps.

**Definition of done:** With explicit consent and AccessibilityService enablement, selected launchable apps are intercepted only during an active focus phase; all failures degrade to a clear status and safe session recovery; shared code requires no Android-specific change to support it.

**Dependencies:** Phases 1–5; current Google Play policy review, Android SDK/device lab, and final distribution/privacy review. This phase can proceed in parallel in calendar time with Phase 6 after Phase 5, but its integration gate follows Phase 6 so both adapters receive the same contract verification.

### Phase 8 — History, dashboard, and seven-day statistics

**Goal:** Complete the PRD’s local history and insights from durable session data.

**Features:** Build dashboard cards for focus time today, sessions completed, current streak, detected distraction attempts, recent sessions, and basic seven-day statistics. Add a session-history list/detail view that clearly distinguishes completed, cancelled, and interruption/cleanup status. Do not add cloud/social analytics.

**Shared components/modules:** Read-model/query service for day boundaries/time zones, streak policy, seven-day buckets, session-history presenters, basic chart/list components, and empty/error states. Counts must label Android distraction detection as best-effort.

**iOS-specific work:** No additional Screen Time usage reporting or app-identification access. Import any future adapter events only through the shared event port; V1 can show no iOS attempt count if the platform cannot detect it.

**Android-specific work:** Drain and delete/acknowledge the bounded native event queue transactionally after SQLite import; show the Android best-effort attempt count without retaining UI content or unrelated package data.

**Persistence/database changes:** Add/verify aggregate-query indexes, session detail retrieval, and imported event acknowledgement. Do not introduce a separate analytics database.

**Tests:** Deterministic tests for local-day calculations, daylight-saving boundaries, seven-day range inclusion, streak breaks, cancellations, profile snapshots, event import idempotency, and empty history.

**Manual device verification:** Seed/create sessions across seven local days, including cancelled and cross-midnight sessions; change time zone only according to the documented wall-clock policy; verify totals/streak/recent history reconcile after relaunch.

**Definition of done:** All dashboard/history fields in the PRD render from local SQLite records accurately and do not require a network connection or an account.

**Dependencies:** Phases 2–5; Phase 7 for Android distraction-attempt integration. It must not require iOS usage-reporting features outside V1.

### Phase 9 — End-to-end reliability, accessibility, and release readiness

**Goal:** Prove V1 works on supported devices, is policy-ready, and has no scope creep.

**Features:** Complete onboarding, permission education, offline/error states, data reset/export decision limited to local app data if required by product policy, accessibility labels/dynamic text/dark mode, crash/error reporting limited to local development tooling (no V1 backend), CI build/test lanes, versioning, privacy disclosures, and store assets. Audit that excluded features remain excluded.

**Shared components/modules:** End-to-end test helpers, deterministic clocks, native adapter fakes, recovery test matrix, accessibility review, release checklist, and architecture/scope audit.

**iOS-specific work:** Validate entitlements/provisioning on release builds; test App Group migration/recovery, Screen Time authorization changes, extension lifecycle, and App Store submission materials. Ensure optional unused Screen Time extensions are absent.

**Android-specific work:** Validate target SDK/foreground-service declarations (there should be no timer FGS), AccessibilityService disclosure/declaration/video, notification and exact-alarm fallback, package visibility minimization, Data Safety form, and Play pre-launch/device testing.

**Persistence/database changes:** Migration-from-empty and upgrade-path test suite; backup/restore and corrupted/partial native-ledger recovery behavior; no destructive automatic reset of user history.

**Tests:** Full CI matrix: lint, typecheck, domain/repository tests, iOS XCTest, Android unit tests, React Native component tests, and targeted Detox/Maestro end-to-end tests on both platforms. Add fault injection for app termination between every restriction saga step.

**Manual device verification:** Execute the release matrix below on physical devices and perform an offline-only audit. Test permissions denied/revoked, process recreation, device sleep, reboot, active-session cleanup, accessibility services disabled, and Screen Time entitlement/authorization edge cases.

**Definition of done:** The eight PRD V1 outcomes work on supported iOS and Android devices without an account/backend, policy/disclosure requirements are satisfied, all critical recovery scenarios pass, and excluded future features are absent.

**Dependencies:** All previous phases; successful entitlement approval and distribution-policy review.

## Build, run, lint, and test commands

These commands are the target project scripts/configuration to create in Phase 0. They are not runnable in the current documentation-only repository yet.

```powershell
# One-time dependency install after bootstrap
npm install

# Start Metro (run in its own terminal)
npm run start

# Run a debug app on an Android emulator/device (Windows or macOS with SDK configured)
npm run android

# Run a debug app on a booted iOS simulator/device (macOS only; first install pods)
cd ios
bundle exec pod install
cd ..
npm run ios

# Static and JavaScript/TypeScript checks
npm run lint
npm run typecheck
npm test

# Native build/test checks
cd android
.\gradlew.bat assembleDebug
.\gradlew.bat testDebugUnitTest
.\gradlew.bat connectedDebugAndroidTest
cd ..

# macOS only: native iOS build and XCTest lane (scheme/device destination set in CI)
xcodebuild -workspace ios/LockInMobile.xcworkspace -scheme LockInMobile \
  -configuration Debug -destination 'platform=iOS Simulator,name=iPhone 16' build
xcodebuild -workspace ios/LockInMobile.xcworkspace -scheme LockInMobile \
  -destination 'platform=iOS Simulator,name=iPhone 16' test

# Optional end-to-end scripts added in Phase 9
npm run test:e2e:android
npm run test:e2e:ios
```

On macOS, use `./gradlew` rather than `./gradlew.bat`; choose an installed simulator/device name for `xcodebuild`. Screen Time and AccessibilityService acceptance remain physical-device checks even when normal app UI tests run on simulators/emulators.

## Release verification matrix

Before release, execute each row on at least one supported OS version and representative current hardware; repeat Android behavior on multiple OEMs.

| Scenario                                              | Expected result                                                                                                               |
| ----------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Start selected-app focus session                      | Session is durably `FOCUS_ACTIVE`; restriction start is acknowledged and notification plan is current.                        |
| Background, suspend, or recreate React Native process | Reopen derives the correct remaining/transition state from timestamps, not prior UI ticks.                                    |
| Device sleep across focus end                         | On wake/reopen, the session is reconciled and enforcement is cleared/reconciled; no stale session becomes history corruption. |
| Pause, break, cancel, complete                        | Restrictions are absent outside active focus; cleanup retry is visible and idempotent if a native call fails.                 |
| iOS authorization revoked                             | UI reports it; opaque selection is treated as invalid and stale shields are reconciled.                                       |
| Android service disabled/revoked                      | UI reports it; no process killing occurs; selected-app focus cannot silently claim enforcement.                               |
| Notification denied/delayed                           | Timer/history remains correct; only reminder delivery is reduced.                                                             |
| Reboot / timezone / DST boundary                      | Native reminders are rescheduled/reconciled as supported; stored records and statistics remain coherent.                      |

## Major technical and platform risks

1. **Apple entitlement approval and extension behavior — high.** Family Controls distribution access is Apple-approved and required for the app plus Screen Time extensions. Build a small entitlement proof-of-concept early in Phase 6 and do not promise App Store timing until approval. `DeviceActivityMonitor.intervalDidEnd` is invoked when the device is first used outside its interval, so exact cleanup while a device stays asleep is system-scheduled rather than an arbitrary background-timer guarantee; recovery and idempotent shield removal are mandatory.
2. **iOS privacy model — high.** `FamilyActivityPicker` returns opaque, revocable tokens, not normal bundle IDs. Any architecture that puts iOS selected app IDs in React Native/SQLite would be incorrect. Keep token archives in the App Group-native ledger and test revoked authorization.
3. **Android enforcement and Play policy — high.** Android offers no general third-party-app kill/block API for a personal focus app. The AccessibilityService approach is a transparent, best-effort interception mechanism, subject to Google Play declaration, prominent disclosure/consent, and ongoing policy review. OEM event timing and overlay behavior vary; enforcement is not unbypassable.
4. **Cross-process durability — medium/high.** Host SQLite, iOS extension App Group state, and Android service DataStore cannot share an atomic transaction. The durable operation journal, idempotency keys, reconciliation on start/resume/boot, and fault-injection tests are required to prevent stuck shields or corrupt history.
5. **Notification timing/permissions — medium.** Notifications are permission-gated. Android exact alarms are special access and may be denied; inexact alarms can be delayed. Session truth must remain timestamp-derived, with a clearly communicated reminder fallback.
6. **Time changes and day boundaries — medium.** Manual clock/time-zone/DST changes can affect wall-clock schedules. Persist UTC instants, define a documented local-day aggregation policy, and use recovery logic rather than assuming monotonic JavaScript ticks across sleep.
7. **Native build/release environment — medium.** Current workspace tooling cannot build iOS and lacks Android SDK/adb. Establish macOS signing/entitlement CI and Android physical-device coverage before scheduling a release.

## Research basis

- Apple’s [Screen Time Technology Frameworks](https://developer.apple.com/documentation/screentimeapidocumentation) and [Family Controls entitlement process](https://developer.apple.com/documentation/familycontrols/requesting-the-family-controls-entitlement) require the capability for the app and Screen Time extensions.
- [AuthorizationCenter](https://developer.apple.com/documentation/familycontrols/authorizationcenter) supports individual authorization, and [FamilyActivitySelection](https://developer.apple.com/documentation/familycontrols/familyactivityselection) documents the opaque, revocable selection tokens.
- [DeviceActivityMonitor interval end behavior](<https://developer.apple.com/documentation/deviceactivity/deviceactivitymonitor/intervaldidend(for:)>) and [App Groups](https://developer.apple.com/documentation/xcode/configuring-app-groups) inform the extension/recovery ledger design.
- Android’s [AccessibilityService reference](https://developer.android.com/reference/android/accessibilityservice/AccessibilityService), [package visibility guidance](https://developer.android.com/training/package-visibility), [alarm guidance](https://developer.android.com/develop/background-work/services/alarms), and [notification permission guidance](https://developer.android.com/develop/ui/compose/notifications/notification-permission) inform the Android adapter and fallbacks.
- Google Play’s [AccessibilityService policy](https://support.google.com/googleplay/android-developer/answer/10964491) governs disclosure, consent, and declaration requirements for the Android strategy.
