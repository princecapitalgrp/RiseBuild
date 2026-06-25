# Rise by Solis — TestFlight v1 Engineering Package

**Audience:** Internal engineering, Claude Code, Codex

**Purpose:** Ship a TestFlight v1 that feels polished, behaves deterministically, respects privacy, and supports the minimum product loop: onboarding interview, deterministic archetype interpretation, daily check-in, morning operating plan, notifications, reflection, basic history/settings, and consent-recorded onboarding.

> **Scope-reconciliation note (revised against the codebase).**
> An earlier draft of this document assumed file paths and subsystems that do not exist in the repository. This version is rewritten to match the actual build:
> - There is **no analytics/telemetry pipeline** (`src/telemetry/*` does not exist and is **not** in v1 scope). The only network egress is Firebase Auth, the privacy-contracted AI protocol API route, and RevenueCat. "Consent-gated telemetry" is replaced by the real model below.
> - Interpretation lives in `src/domain/`, not `src/engine/InterpretationRulesEngine.ts`.
> - The flows are driven by **XState machines** (`src/machines/*`) with a **repository layer** (`src/repositories/*`) — neither was mentioned in the prior draft, and both are central.
> - Onboarding is a **7-step interview (10-state machine)** producing a 2×2 archetype — not a "14-question quiz".
> - There is **no `eas.json`**; the build is a local Xcode build via `run_build.sh` / `expo run:ios`.

**Non-negotiables:**
- Local storage privacy must never be violated. All persisted state lives in encrypted MMKV only.
- The only data that leaves the device is: Firebase auth credentials, the **categorized, raw-text-free** payload to the AI protocol API, and RevenueCat subscription calls. Nothing else.
- The interpretation layer must stay explainable and deterministic.
- The app must remain usable offline (the rule-based plan generator guarantees a plan with no network).
- Simulator dev build and TestFlight release build are both defined separately.

### Current release-readiness status — 2026-06-14
- **Privacy policy:** live at `https://github.com/princecapitalgrp/RiseBuild/blob/main/PRIVACY.md` and verified reachable with HTTP 200. In-app references are centralized through `src/constants/urls.ts`.
- **Learning loop:** reflection completion now persists `Reflection`, updates `MemorySummary`, updates `TrustSignal`, and keeps raw reflection text device-only. Morning plan generation consumes the latest `MemorySummary` instead of `null`.
- **Paywall stance:** RevenueCat/paywall code remains present, but paywall enforcement is explicitly disabled for Cohort A/internal testers in v1. This is intentional for TestFlight v1 unless commerce is made a launch requirement.
- **Apple Sign-In:** app config has `usesAppleSignIn: true`; native entitlements are wired through `ios/RisebySolis/RisebySolis.entitlements`; `CODE_SIGN_ENTITLEMENTS` is set for Debug and Release. Runtime proof still requires a signed device/TestFlight build.
- **Release simulator proof:** Release simulator build passed using `xcodebuild -workspace ios/risebysolis.xcworkspace -scheme RisebySolis -configuration Release -sdk iphonesimulator -destination 'platform=iOS Simulator,id=0C333F8A-4681-4475-855E-6FFD70F12533,arch=arm64' -derivedDataPath ios/DerivedDataReleaseActive ONLY_ACTIVE_ARCH=YES -jobs 1 build`. The resulting Release `.app` installed and launched on simulator, restoring to authenticated Today.
- **Device archive proof:** local iOS device archive currently stops at signing: `Signing for "RisebySolis" requires a development team.` No later compile/package blocker is proven until a development team/provisioning profile is configured.

---

## 1) TestFlight v1 definition

### 1.1 Product promise
A user can:
1. Install the app.
2. Complete onboarding (consent + 7-step interview).
3. Be classified by deterministic rules into an archetype (Architect / Alchemist / Sentinel / Tide) and, on each check-in, an operating state.
4. Receive a morning operating plan (AI-generated when reachable; deterministic rule-based fallback always available).
5. Complete a daily check-in in under 30 seconds.
6. Read and execute the generated plan.
7. Reflect at end of session.
8. Return tomorrow and see a history of their patterns.
9. Do all of the above with privacy-preserving encrypted local storage, with no raw text ever leaving the device.

### 1.2 Must ship for v1
- Onboarding consent screen (records `consentTimestamp` into the profile).
- 7-step onboarding interview with correct deterministic archetype logic.
- Archetype + operating-state result (`ArchetypeRevealScreen`).
- Morning plan generation: AI via `/api/generate-protocol` with **rule-based fallback** (`PlanGenerationService`) that always succeeds.
- Daily morning notification at the user-set wake time (`NotificationService`, `expo-notifications` configured in `app.json`).
- Daily check-in flow (`checkInMachine` + `CheckInFlow`).
- End-of-day reflection flow (`ReflectionView`).
- Encrypted local storage (`src/storage/mmkv.ts`, Keychain-held key).
- Apple Sign-In, Google Sign-In, and Email/Password auth (`AuthService`, all three configured).
- Paywall present via RevenueCat (`PaywallScreen` + `SubscriptionService`), **not enforced for TestFlight Cohort A**.
- Basic history view (`HistoryView`).
- Settings view (`SettingsScreen`) including wake time, notification toggle, account controls, and GDPR data-erasure entry (`ErasureService`).
- Haptics (`expo-haptics`) and motion (`react-native-reanimated`) polish on key transitions.
- Cohort tagging at auth completion (`resolveCohortId` → A/B/C/internal).

### 1.3 Must not ship in v1
- Any analytics or behavioral-telemetry event pipeline (none is built; do not add one for v1).
- Persistent cross-session memory threading beyond `MemorySummary` (categorized labels only) needed for the loop.
- Advanced adaptive personalization beyond the deterministic rule engine + the single AI plan call.
- Music integration.
- Any raw user text leaving the device (mood, `theWeight`/`updatedWeight`, reflection notes, priorities).
- Raw quiz/answer export.
- Subscription enforcement for Cohort A.

---

## 2) Build definitions

## Build A — Simulator Dev Build
**Purpose:** Engineer verification.

**Environment:**
- Local Metro.
- iOS simulator.
- Dev client, not Expo Go (native modules: MMKV, Firebase, Apple/Google auth).
- Built via `./run_build.sh` (codegen + `xcodebuild` Debug, `iphonesimulator` sdk, workspace `ios/risebysolis.xcworkspace`, scheme `risebysolis`) or `npm run ios`.

**Success criteria:**
- App launches without red screen.
- Storage boots (encrypted MMKV opens or rotates cleanly).
- Onboarding renders (consent → interview steps).
- Interview can be completed and produces an archetype.
- Auth gate works (at least one provider; unstable providers may be hidden in sim).
- Morning plan can be generated (AI or fallback).
- Check-in can be completed.
- Reflection screen opens.
- History and settings screens render.
- Haptics do not crash on simulator.
- Notifications can be scheduled and debugged.

## Build B — TestFlight Release Build
**Purpose:** External validation and cohort testing.

**Environment:**
- Signed iOS release build (Release configuration, real device, `com.solis.rise`, buildNumber from `app.json`).
- Distributed through TestFlight.
- No developer-only UI.
- No debugging affordances that expose internal state to users.

**Success criteria:**
- Fresh install works.
- Consent flow records consent.
- Interview works end-to-end.
- Auth works end-to-end and session persists.
- Notifications schedule from user wake time.
- Morning plan appears (AI or fallback).
- Check-in saves.
- Reflection saves.
- History updates.
- Settings persist.
- AI protocol calls send no raw text (privacy contract holds).
- App survives relaunch with state intact, including mid-onboarding restoration.

---

## 3) Architectural decisions

### 3.1 Layer model
The app is built as separable layers. (This replaces the prior "Surface / Interpretation / Execution / Feedback / Delivery" model, whose "Feedback = telemetry/remote sync" layer does not exist in the codebase.)

#### A. Storage layer — `src/storage/`
- `mmkv.ts` — the single encrypted MMKV instance (Keychain-held key, recovery on unreadable data).
- `keys.ts` — every MMKV key, `solis.*` namespace, date-prefix helpers.
- `validators.ts` — strict Zod schemas for every persisted entity.

#### B. Domain layer — `src/domain/` and `domain/`
Pure, side-effect-free interpretation:
- `InterpretationService.ts` — `RawCheckIn` + profile → `DailyContext` + `OperatingState`.
- `archetypes.ts` — deterministic 2×2 archetype calculation (Author/Protagonist × Push/Pull).
- `domain/types.ts` — the shared type system. `domain/storage-classification.md` and `domain/onboarding-session.md` document data classification and session shape.

#### C. Repository layer — `src/repositories/`
Persistence boundary over MMKV (Profile, CheckIn, Plan, Execution, Reflection, Memory, Session). All reads/writes to local state go through repositories.

#### D. Engine layer — `src/engine/`
Orchestration over domain + repositories:
- `PersonalizationEngine.ts` — single entry point for morning plan generation (AI-first via the API route, deterministic fallback).
- `PlanGenerationService.ts` — rule-based fallback plan generator (always succeeds).
- `MetricsEngine.ts` — rolling operating-mode log and shift detection.
- `MemoryEngine.ts` — updates `MemorySummary` from reflection + execution (categorized labels only, 730-day cap).
- `ExecutionTracker.ts` — per-session block execution tracking → `ExecutionRecord`.
- `TrustEvaluator.ts` — computes `TrustSignal` from weighted session components.

#### E. Flow layer — `src/machines/`
XState v5 machines that drive multi-step flows:
- `onboardingMachine.ts` — 10-state onboarding graph (with mid-flow restoration).
- `checkInMachine.ts` — linear 5-step check-in.

#### F. Services layer — `src/services/`
External-boundary side effects: `AuthService` (Firebase: Apple/Google/Email), `NotificationService` (Expo Notifications), `SubscriptionService` (RevenueCat), `ErasureService` (GDPR Article 17 wipe).

#### G. Presentation layer — `app/` (Expo Router) + `src/screens/` + `src/components/` + `src/design/`
File-based routing in `app/`, screen bodies in `src/screens/`, interview/check-in step components in `src/components/`, design tokens in `src/design/`.

### 3.2 Core principles
- Deterministic first, AI second. The fallback plan generator makes AI optional for v1.
- Local truth first. MMKV is the source of truth; there is no remote state store for user data.
- Consent recorded before the interview; no raw text ever leaves the device.
- Minimal egress. Only auth, the categorized AI payload, and RevenueCat cross the network.
- Explain every state transition (archetype translations, plan rationale, uncertainty are user-facing).
- Never make the app depend on network availability for launch or for producing a plan.

### 3.3 Privacy model
- All app state lives in encrypted MMKV only; the encryption key lives in the iOS Keychain (`WHEN_UNLOCKED_THIS_DEVICE_ONLY`) and is never logged or included in error payloads.
- No analytics/telemetry is collected. There is no event pipeline.
- The AI protocol API route (`app/api/generate-protocol+api.ts`) is the one user-data egress point and is governed by an enforced privacy contract: it accepts only categorized/derived fields (archetype, operating mode, pulse state, capacity, window, categorized labels) and **rejects any payload containing raw text** with a 400.
- `domain/storage-classification.md` defines, per field, what is local-only vs. aggregate-syncable. `cohortId` (from `resolveCohortId`) is aggregate-syncable; raw answers and free text are local-only.
- Pseudonymous identity only (Firebase `uid` + cohort tag). No device identifiers collected.
- GDPR erasure (`ErasureService.deleteAll()`) wipes all MMKV personal data on explicit user request. It does not auto-delete on consent changes; it does not remove the Keychain key.

---

## 4) Data model and storage decisions

### 4.1 Encrypted local store
`src/storage/mmkv.ts` exposes the single encrypted `encryptedStorage` MMKV instance and `initializeStorage()` (awaited once in `app/_layout.tsx` before any render). It is the local source of truth for:
- onboarding draft + completed `OnboardingProfile`
- consent timestamp
- check-in (latest + date-keyed history)
- plan (latest + date-keyed history)
- execution records (latest + history)
- reflection entries (date-keyed)
- `MemorySummary`, `MetricsModeLog`, `TrustSignal`
- notification permission state
- subscription cache + paywall clock
- inferred wake state, cohort source

### 4.2 Storage rules
- Every persisted shape has a strict Zod validator in `validators.ts` (unknown fields fail at read time — this enforces explicit schema versioning).
- Every key is declared once in `keys.ts` (`solis.[domain].[field]`); no magic strings in business logic.
- Date-keyed history uses `dateKey(prefix, 'YYYY-MM-DD')` / `todayKey()`.
- Never store secrets in plaintext; the MMKV key never leaves `mmkv.ts`.
- Never mirror sensitive state into AsyncStorage or any unencrypted store.

### 4.3 Remote boundaries (there is no telemetry pipeline)
The only outbound calls are:
- **Firebase Auth** (`AuthService`) — credential exchange only.
- **AI protocol** (`POST /api/generate-protocol`) — categorized, raw-text-free request; Zod-validated on both request and AI response; returns `{ plan }` or `{ fallback: true }`. `ANTHROPIC_API_KEY` is server-side only, never `EXPO_PUBLIC_`.
- **RevenueCat** (`SubscriptionService`) — entitlement check / purchase / restore.

Never sent anywhere: raw passwords (handled by Firebase SDK, never persisted by us), auth tokens in our storage, raw quiz answers, raw mood/`theWeight`/`updatedWeight`, free-text reflection content, plain device identifiers.

---

## 5) File-by-file implementation plan

Execution map. Work file by file, in this order. Paths below are the **actual** repository paths.

### 5.1 Root config and native build files

#### `app.json`
**Purpose:** app identity, plugins, runtime flags.

**State:** Bundle `com.solis.rise`, `newArchEnabled: true`, `usesAppleSignIn: true`, Google URL scheme present, `googleServicesFile` wired, `expo-notifications` plugin configured.

**Changes / checks:**
- Confirm bundle identifier matches the native iOS project (`risebysolis` workspace/scheme).
- Confirm required plugins present: `@react-native-firebase/app`, `expo-apple-authentication`, `@react-native-google-signin/google-signin`, `expo-router`, `expo-secure-store`, `expo-splash-screen`, `expo-font`, `expo-notifications`.
- **Gap:** `react-native-purchases` is in `package.json` but has no config plugin entry here. Add it before the paywall is functional on device (see `SubscriptionService` note).
- Keep new-arch flags aligned with `ios/Podfile.properties.json`.

**Acceptance:** native build resolves the correct bundle ID; no accidental native-project regeneration.

#### Build profiles — `run_build.sh` (no `eas.json`)
**Purpose:** define how dev/release builds are produced.

**State:** There is **no `eas.json`**. Simulator builds run via `./run_build.sh` (codegen → `xcodebuild` Debug → simulator). `npm run ios` / `npm run android` use `expo run:*`.

**Changes / decision:**
- Decide whether TestFlight submission goes through EAS or a local archive/Xcode Organizer flow. If EAS is chosen, **create `eas.json`** with development/preview/production profiles; otherwise document the local Release archive + upload steps here.
- Keep `run_build.sh` as the canonical simulator build.

**Acceptance:** dev build runs on simulator; a documented, repeatable path produces a signed Release build for TestFlight.

#### `ios/Podfile`
**Purpose:** native dependency integration.

**Changes:**
- Keep Firebase/RNFBAuth integration stable.
- Preserve any existing fmt / modular-header workarounds.
- Avoid broad global Podfile changes unless required by a new blocker.

**Acceptance:** `pod install` succeeds; build reaches app launch.

#### `ios/Podfile.properties.json`
**Purpose:** native runtime flags consumed by Podfile.

**Changes:** keep aligned with `newArchEnabled: true`; JS and native must agree on architecture mode.

**Acceptance:** no mismatch between JS flags and native flags.

#### `GoogleService-Info.plist`
**Purpose:** Firebase project binding.

**Changes:**
- Confirm it belongs to the correct Firebase project used for TestFlight.
- Confirm Apple / Google / Email-Password providers are enabled there.

**Acceptance:** the three auth providers work as configured; the app does not point to an old Firebase project.

---

### 5.2 Storage and schema files

#### `src/storage/mmkv.ts`
**Purpose:** encrypted local store singleton.

**State (already implemented):** single MMKV instance, Keychain-held key, recovery via key+instance rotation when local data is unreadable, never falls back to plaintext. Exposes `encryptedStorage`, `initializeStorage()`, `isStorageReady()`, `StorageInitError`.

**Changes:** keep boot resilient; preserve the no-plaintext guarantee and the recovery path.

**Acceptance:** app boots with encrypted local storage; corrupted local state does not crash the app.

#### `src/storage/keys.ts`
**Purpose:** centralize every key name.

**State:** `MMKV_KEYS` object + named exports + `dateKey`/`todayKey` helpers covering onboarding draft, consent, profile, check-in, plan, execution, reflection, memory, metrics, trust, subscription, notification, session, cohort.

**Changes:** add new keys here only; keep names stable and human-readable.

**Acceptance:** no magic strings in business logic.

#### `src/storage/validators.ts`
**Purpose:** validate every persisted shape (Zod, strict).

**State:** strict schemas per entity; `OperatingPlanSchema` is shared with the API route.

**Changes:** add/extend validators alongside any `domain/types.ts` change (strict schemas fail closed on unknown fields).

**Acceptance:** invalid local data is safely rejected; parse failures do not crash boot.

#### Privacy / classification (no `src/storage/privacy.ts`)
**Reality:** there is no `privacy.ts`. Consent and data classification are handled by:
- `domain/storage-classification.md` — per-field local-only vs. aggregate-syncable classification.
- consent timestamp captured on `ConsentScreen`, migrated into `OnboardingProfile.consentTimestamp`.
- the API route privacy contract (raw-text rejection).
- `src/services/ErasureService.ts` — GDPR erasure.

**Changes:** if a single consent-gating module is wanted, introduce it explicitly and reconcile with the classification doc — do not assume it exists.

**Acceptance:** no raw text leaves the device; local state works fully without any remote consent.

---

### 5.3 Interpretation, engines, flows, and repositories

#### `src/domain/InterpretationService.ts` (replaces the assumed `InterpretationRulesEngine.ts`)
**Purpose:** deterministic, pure mapping of check-in + profile → `DailyContext` + `OperatingState`. No MMKV, no repositories, no React.

**Public surface:** `interpret(input: InterpretationInput)` and the pure derivation helpers. Same inputs always produce the same output.

**Acceptance:** unit-testable without UI; deterministic.

#### `src/domain/archetypes.ts`
**Purpose:** deterministic 2×2 archetype (Author/Protagonist × Push/Pull → Architect/Alchemist/Sentinel/Tide), confidence score, approved verbatim translation copy.

**Changes:** do not paraphrase translation strings; keep non-essentialising ("tends to").

**Acceptance:** every axis combination resolves to a defined archetype + approved copy.

#### `src/engine/PersonalizationEngine.ts`
**Purpose:** single entry point for morning plan generation.

**State:** interpret → build `MemorySummary` payload → attempt AI (`POST /api/generate-protocol`, Zod-validated, no raw text) → on any failure fall back to `PlanGenerationService.generatePlan()` (always succeeds) → write to `PlanRepository`.

**Changes:** preserve the privacy contract at the API call site; keep the fallback total.

**Acceptance:** user always receives a plan, online or offline; plan is written once per success path.

#### `src/engine/PlanGenerationService.ts`
**Purpose:** rule-based fallback plan for every Archetype × OperatingMode, calibrated to `availableWindow` with circuit breakers and minimum block duration.

**Acceptance:** produces a valid `OperatingPlan` for all combinations; never throws.

#### `src/engine/MetricsEngine.ts`
**Purpose:** rolling operating-mode log + mode-shift classification.

**Acceptance:** trend data persists; reads are safe on empty/corrupted storage.

#### `src/engine/MemoryEngine.ts`
**Purpose:** update `MemorySummary` from reflection + execution — **categorized labels only**, raw text never written, 730-day retention cap.

**Acceptance:** no raw text in `MemorySummary`; updates are best-effort and never throw.

#### `src/engine/ExecutionTracker.ts`
**Purpose:** per-session (not singleton) block execution tracking → assembles and writes `ExecutionRecord` once on completion/abandonment.

**Acceptance:** synchronous, append-only event log; record written exactly once.

#### `src/engine/TrustEvaluator.ts`
**Purpose:** compute `TrustSignal` from five weighted components; classify `TrustTrend` (BUILDING/STABLE/ERODING).

**Acceptance:** pure core; reads last-7 reflections; caller persists the signal.

#### `src/machines/checkInMachine.ts` + `src/components/checkin/CheckInFlow.tsx` + `src/repositories/CheckInRepository.ts` (replaces the assumed `CheckInEngine.ts`)
**Purpose:** model and drive the daily check-in.

**State:** linear 5-step machine (energy → stress → sleepQuality → theWeight → availableMinutes → complete); every field has a default so NEXT always advances; assembles `RawCheckIn` and saves via `CheckInRepository` on completion.

**Changes:** keep the form under 30 seconds; keep `theWeight` raw-text protections.

**Acceptance:** completion writes to storage; check-in completes offline.

#### Repositories — `src/repositories/*`
**Purpose:** the persistence boundary (Profile, CheckIn, Plan, Execution, Reflection, Memory, Session). Engines and screens never touch MMKV directly.

**Changes:** keep reads defensive (validate via `validators.ts`); keep history keying via the prefix helpers.

**Acceptance:** reads are safe on empty/corrupted storage; writes are validated.

> **Note:** there is no `FeedbackEngine.ts`. The "feedback" concept in this product is the Reflection → `MemoryEngine` → `TrustEvaluator` loop, not a telemetry feedback engine. Do not create `FeedbackEngine.ts`.

---

### 5.4 Onboarding and auth

#### `app/_layout.tsx`
**Purpose:** root navigation and boot ordering.

**Changes:** await `initializeStorage()` before route decisions; provide `StorageBootContext`; keep auth/onboarding from racing; keep notification/haptic bootstrap off the UI-blocking path.

**Acceptance:** correct initial route; no flash of the wrong screen.

#### `app/index.tsx`
**Purpose:** bootstrap route selection.

**Changes:** route to onboarding if profile incomplete, to today if complete; use synchronous MMKV reads where appropriate.

**Acceptance:** fresh install → onboarding; returning user → main app.

#### `app/onboarding/_layout.tsx`, `app/onboarding/index.tsx`, `src/components/onboarding/OnboardingFlow.tsx` + `src/machines/onboardingMachine.ts` (replaces the assumed `QuizScreen.tsx`)
**Purpose:** the 7-step onboarding interview (10-state machine).

**State:** states — `sleepWindow → agencyStructure → pressureResponse → complexity → sensoryRegulation → theWeight → seasonalFocus → archetypeReveal → authGate → complete`. Step components live in `src/components/onboarding/steps/*`. Draft session + step index are persisted via `SessionRepository`; the flow restores mid-onboarding after an app purge.

**Changes:** keep step count/order consistent with the machine; persist draft answers; prevent accidental data loss. **Do not describe this as a "14-question quiz."**

**Acceptance:** interview completes; answers survive app interruption and restore to the correct step.

#### `src/screens/onboarding/ConsentScreen.tsx`
**Purpose:** consent gate.

**Changes:** explain encrypted local storage and the single AI-call egress in plain language; record `CONSENT_TIMESTAMP` on agree (migrated into the profile). Distinguish required local functionality from anything optional.

**Acceptance:** user understands what is local-only; core flow works regardless.

#### `src/screens/onboarding/AuthGateScreen.tsx` + `src/services/AuthService.ts` + `src/context/AuthContext.tsx`
**Purpose:** auth provider selection and Firebase integration.

**State:** Apple (nonce-verified), Google, Email/Password all implemented in `AuthService`. Phone/Passkey intentionally not implemented. `resolveCohortId()` runs once at auth completion.

**Changes:** never break the onboarding path if a third-party provider fails; a provider may be hidden in simulator if unstable.

**Acceptance:** authentication completes; session persists; cohort resolved.

#### `src/screens/onboarding/ArchetypeRevealScreen.tsx`
**Purpose:** show the interpreted result as a payoff moment.

**Changes:** strong visual hierarchy; user-facing explanation using approved translation copy.

**Acceptance:** meaningful result shown immediately after the interview.

---

### 5.5 Daily flow screens

#### `app/(app)/(tabs)/today.tsx` → `src/screens/today/TodayScreen.tsx`
**Purpose:** daily entry point / home.

**Changes:** greeting; quiet trend/status line when enough data exists; current morning action; correct CTA by state; calm and readable.

**Acceptance:** Today is the clear home screen; the user knows what to do next.

#### `app/(app)/plan.tsx` → `src/screens/execution/PlanView.tsx`
**Purpose:** the generated morning plan.

**Changes:** render AI or fallback plan as a clear action sequence; allow completion acknowledgement (wired to `ExecutionTracker`).

**Acceptance:** plan visible and actionable.

#### `app/(app)/reflection.tsx` → `src/screens/reflection/ReflectionView.tsx`
**Purpose:** end-of-session reflection.

**Changes:** short focused fields; save draft locally; final submission persisted via `ReflectionRepository`; triggers `MemoryEngine` + `TrustEvaluator`.

**Acceptance:** reflection completes under a minute and persists; raw text stays local.

#### `app/(app)/(tabs)/history.tsx` → `src/screens/history/HistoryView.tsx` (note: `HistoryView`, not `HistoryScreen`)
**Purpose:** prior days and patterns.

**Changes:** show recent sessions, check-ins, and mood/mode summaries; useful without becoming a dashboard.

**Acceptance:** user can see yesterday and the day before.

#### `app/(app)/(tabs)/settings.tsx` → `src/screens/settings/SettingsScreen.tsx`
**Purpose:** user controls.

**Changes:** wake time; notification toggle; account controls (sign-out via `AuthContext`); **data delete via `ErasureService`**; consent/info as applicable.

**Acceptance:** user can control the app without support, including erasing their data.

---

### 5.6 Notifications, haptics, motion

#### `src/services/NotificationService.ts`
**Purpose:** schedule daily morning + adaptive reset notifications via `expo-notifications`.

**State:** plugin configured in `app.json`. Idempotent scheduling; reconciles on wake-time change; privacy choice — morning notification body intentionally empty (lock screen is a shared surface), title only.

**Changes:** handle permission-denied gracefully; keep `intentionText` out of notification content.

**Acceptance:** notification fires at the right time; permission flow is clear.

#### Haptics — `expo-haptics` (no `src/services/HapticsService.ts`)
**Reality:** there is no `HapticsService.ts`. Haptics use `expo-haptics` directly at call sites.

**Changes:** define a small, consistent set of haptic moments (interview submit, plan generation, check-in complete, reflection complete, key toggles); keep subtle. If a wrapper is desired, create it explicitly — do not assume it exists.

**Acceptance:** haptics reinforce the flow; no crashes in simulator or release.

#### Motion — `react-native-reanimated` + `src/design/*` (no `src/services/AnimationService.ts`)
**Reality:** there is no `AnimationService.ts`. Motion uses `react-native-reanimated` with tokens in `src/design/` (`tokens.ts`, `typography.ts`, `shadows.ts`).

**Changes:** restrained entry/completion/reveal motion; never obscure content.

**Acceptance:** the app feels deliberate; animation never blocks readability.

---

### 5.7 Remote boundary (this replaces the assumed telemetry section)

There is **no `src/telemetry/*`** directory and **no analytics pipeline** in v1. The remote boundary consists of exactly three integrations:

#### `app/api/generate-protocol+api.ts`
**Purpose:** server boundary between device and Anthropic for AI plan generation.

**State:** Zod-validates the request — any payload containing raw text fields is rejected with 400. `ANTHROPIC_API_KEY` is server-side only. Validates the AI response against `OperatingPlanSchema`; returns `{ plan }` on success or `{ fallback: true }` so the client falls back to the rule-based generator.

**Acceptance:** no raw user text reaches this file, the request body, or the system prompt; invalid in/out is rejected; the client always ends up with a plan.

#### `src/services/AuthService.ts` + `src/context/AuthContext.tsx`
**Purpose:** Firebase auth (Apple/Google/Email). Credential exchange only; we persist only session-derived state and `uid`.

**Acceptance:** auth completes; no tokens stored in our MMKV.

#### `src/services/SubscriptionService.ts` + `src/screens/paywall/PaywallScreen.tsx`
**Purpose:** RevenueCat entitlement check / purchase / restore; paywall UI; subscription cache + paywall clock in MMKV. **Not enforced for Cohort A.**

**Gap:** add the `react-native-purchases` config plugin to `app.json` before the paywall is functional on device.

**Acceptance:** paywall renders; no enforcement for Cohort A; safe no-op until the plugin is added.

#### `src/auth/resolveCohortId.ts`
**Purpose:** read `COHORT_SOURCE` (set externally before onboarding) and resolve `CohortId` (A=ESCP/university, B=default organic, C=referral, internal=team). The only aggregate-syncable identity tag.

**Acceptance:** cohort resolved once at auth completion; no personal content involved.

---

## 6) Build and verification plan

### 6.1 Simulator build acceptance criteria
Healthy only if:
- app launches to a valid screen
- encrypted storage boots (or rotates) cleanly
- onboarding (consent → interview) works
- no runtime crash
- auth flow renders
- notifications permission flow does not crash
- haptics do not crash
- the first real screen matches current user state

### 6.2 TestFlight release acceptance criteria
Shippable only if:
- fresh install works
- onboarding completion persists (and mid-onboarding restore works)
- wake-time notification schedules correctly
- plan generation completes (AI or fallback)
- check-in completion persists
- reflection completion persists
- settings persist across relaunch
- AI calls send no raw text
- data erasure (`ErasureService`) works from Settings
- privacy policy is reachable
- no debug-only UI is visible

### 6.3 QA checklist
Run in order:
1. Fresh install.
2. Consent screen (consent recorded).
3. Onboarding interview completion (7 steps).
4. Archetype reveal.
5. Auth completion (Apple / Google / Email) + cohort resolved.
6. Notification permission.
7. Morning plan generation (force offline to verify fallback).
8. Check-in.
9. Reflection (→ memory + trust update).
10. History tab.
11. Settings tab.
12. Relaunch persistence.
13. Mid-onboarding kill + restore.
14. Offline behavior (plan still generated).
15. Data erasure from Settings.

---

## 7) Agent operating rules

### 7.1 Claude Code
Owns:
- native build stabilization
- iOS pod/build fixes, Podfile changes
- Firebase header resolution
- simulator launch recovery (`run_build.sh`)
- Release build / TestFlight submission path (decide EAS vs. local archive)
- production build gating

Should:
- make the smallest durable fix
- rerun the relevant build after each meaningful batch
- continue through adjacent blockers in the same path
- stop only for a true product decision or an explicitly requested checkpoint

### 7.2 Codex
Owns:
- deterministic domain logic (`src/domain/*`)
- engines (`src/engine/*`), machines (`src/machines/*`), repositories (`src/repositories/*`)
- storage schemas/validators (`src/storage/*`)
- onboarding and daily flow implementation (`app/*`, `src/screens/*`, `src/components/*`)

Should:
- avoid rewriting working systems unless the target spec requires it
- keep schema migrations explicit (strict Zod fails closed)
- preserve privacy constraints (no raw text egress; categorized labels only)
- treat MMKV (via repositories) as the source of truth

### 7.3 Handoff rules
Each handoff includes: exact file paths, exact objective, what not to change, success criteria, and the first fatal error to stop on if a build fails.
Each agent reports: what changed, why, what was verified, what still blocks progress.

---

## 8) Suggested execution order

### Phase 1 — Stabilize the build
- native build, pod integration, simulator launch (`run_build.sh`)

### Phase 2 — Lock the core flow
- consent, onboarding interview, deterministic interpretation/archetype, onboarding completion + restore

### Phase 3 — Ship daily behavior loop
- morning notification, plan generation (AI + fallback), check-in, reflection, history

### Phase 4 — Add polish
- motion, haptics, microcopy, visual hierarchy

### Phase 5 — Harden the remote boundary
- verify AI privacy contract end-to-end, finalize auth providers, wire RevenueCat plugin (paywall present, unenforced for Cohort A)

### Phase 6 — TestFlight readiness
- privacy policy live, Release build path verified, no simulator-only assumptions, final QA pass

---

## 9) Launch gates

### Gate A — Simulator ready
- build succeeds, app opens, onboarding works, auth works, local storage persists

### Gate B — Internal QA ready
- daily loop works end-to-end, AI privacy contract verified (no raw text), notification scheduling works, history and settings work, erasure works

### Gate C — TestFlight ready
- privacy policy live
- Release build signed (EAS or local archive path decided and documented)
- `react-native-purchases` plugin added if paywall must render on device
- no critical UI polish issues remain
- no broken auth paths, no broken storage paths
- no hidden crash on cold start

**Current Gate C blocker (2026-06-14):** the Release simulator artifact builds and launches, but the local device archive cannot proceed until the iOS app target has a valid Apple development team/signing setup. Apple Sign-In runtime proof is also blocked by this signed-device/TestFlight path.

---

## 10) Final rule set

- Never violate local storage privacy; encrypted MMKV is the only store.
- Never let raw user text leave the device; the AI route accepts categorized fields only.
- Do not build an analytics/telemetry pipeline for v1.
- Never rebuild native iOS wholesale unless explicitly instructed.
- Never rewrite a working schema without an explicit migration (strict Zod fails closed).
- Never ship a flow that cannot recover from interruption (storage rotation + onboarding restore exist for this reason).
- Never let polish outrun the privacy and determinism guarantees.
