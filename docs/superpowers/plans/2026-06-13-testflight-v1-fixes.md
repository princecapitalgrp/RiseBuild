# TestFlight V1 Fixes Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Finish the remaining TestFlight v1 blockers after verified Email/Password auth: protocol generation backend behavior, reflection/history polish, notifications verification, feedback wiring, and consent-aware local analytics.

**Architecture:** Keep Firebase Auth as-is and preserve the device-first privacy model. Make server-backed protocol generation explicit and observable while keeping the rule-based generator as a safe fallback. Store reflections, feedback, metrics, and notification preferences locally in MMKV unless a task explicitly says otherwise.

**Tech Stack:** Expo Router 4, React Native 0.76, RNFirebase Auth, MMKV, Zod, Expo Notifications, Expo API routes, TypeScript.

---

## Current Verified Baseline

- Email/password sign-up works against Firebase project `rise-by-solis-2026`.
- Email/password sign-in was previously verified for the same user, but the latest clean simulator smoke pass could not re-prove it because XcodeBuildMCP text entry dropped characters from the email field in sign-in mode before Firebase was called.
- Auth state persists after app relaunch.
- Onboarding completion state persists after relaunch.
- Check-in, protocol fallback generation, plan execution, History, and reflection can complete on simulator.
- TypeScript currently passes with `npx tsc --noEmit --pretty false`.

## 2026-06-13 Native Regression and First-5-Minute Smoke Update

- Native simulator build passed with:

```bash
xcodebuild \
  -workspace ios/risebysolis.xcworkspace \
  -scheme RisebySolis \
  -configuration Debug \
  -sdk iphonesimulator \
  -destination 'platform=iOS Simulator,id=0C333F8A-4681-4475-855E-6FFD70F12533,arch=arm64' \
  -derivedDataPath ios/DerivedData
```

- `build_run_sim` also launched `com.solis.rise` successfully on simulator `0C333F8A-4681-4475-855E-6FFD70F12533`.
- Fresh reinstall starts at consent, then onboarding. Auth does not appear before onboarding completion.
- New onboarding fix applied: question-step footers are pinned to the bottom and scroll content has bottom padding so Back/Continue controls remain visible.
- New onboarding accessibility/testability fix applied: selection cards now expose as tappable buttons with selected state instead of simulator-invisible radio targets.
- New dev-only fix applied: `LogBox.ignoreAllLogs(true)` is enabled only under `__DEV__` so the React Native warning overlay does not cover first-run controls during simulator smoke tests.
- Fresh sign-up succeeded against Firebase with `r1303@example.com`, then again with shorter account `r1313@e.co`.
- Sign-up routed to iOS notification permission, then to authenticated Today.
- Notification permission prompt appeared and Allow was accepted.
- Check-in completed, protocol generated, all three plan blocks completed, reflection submitted, and Today returned to Morning complete.
- History showed the completed `Saturday 13 June` session.
- Settings showed the signed-in account, notification switch, Privacy Policy row, and feedback row.
- Feedback saved locally and displayed the expected confirmation.
- Relaunch restored directly to authenticated completed Today, proving MMKV/session/onboarding persistence.
- Remaining blocker: sign-in could not be re-proven in the simulator because email text entry in sign-in mode produced invalid values (`r1303@example.`, `r1313.co`) before Firebase was called. The app-side error was `That email address isn't valid.` No Firebase sign-in error code was reached in this pass.

## 2026-06-14 Release Readiness Update

- Live privacy policy requirement is satisfied with `https://github.com/princecapitalgrp/RiseBuild/blob/main/PRIVACY.md` returning HTTP 200. App references are centralized in `src/constants/urls.ts`.
- Reflection completion now writes the local learning loop: `ReflectionRepository`, `MemoryEngine`, and `TrustEvaluator` run together, preserving raw reflection text on-device only.
- Morning protocol generation now passes `memoryRepository.getMemorySummary()` into `generateMorningPlan()` so deterministic plans can reflect prior sessions when categorized memory exists.
- Paywall stance for Cohort A is explicit: RevenueCat/paywall code stays present, but Cohort A/internal testers are exempt from enforcement for TestFlight v1.
- Apple Sign-In native wiring is present: `usesAppleSignIn` remains enabled, `ios/RisebySolis/RisebySolis.entitlements` contains the Apple Sign-In entitlement, and the app target points `CODE_SIGN_ENTITLEMENTS` at that file.
- `pod install` passes after the scoped RNFBAuth/FirebaseAuth compatibility-header Podfile fix.
- Release simulator build passed:

```bash
xcodebuild \
  -workspace ios/risebysolis.xcworkspace \
  -scheme RisebySolis \
  -configuration Release \
  -sdk iphonesimulator \
  -destination 'platform=iOS Simulator,id=0C333F8A-4681-4475-855E-6FFD70F12533,arch=arm64' \
  -derivedDataPath ios/DerivedDataReleaseActive \
  ONLY_ACTIVE_ARCH=YES \
  -jobs 1 \
  build
```

- The resulting Release simulator `.app` installed and launched as `com.solis.rise`, restoring to the authenticated Today tab.
- Local device archive is blocked at the first signing gate:

```text
Signing for "RisebySolis" requires a development team.
```

- Apple Sign-In runtime proof remains blocked until a signed device/TestFlight build is available.

## Fix Order

1. Protocol generation backend and fallback observability.
2. Reflection/history completion hardening.
3. Notifications scheduling and settings verification.
4. Feedback form wiring.
5. Consent-aware local analytics/event collection.
6. Full simulator regression pass.

---

## File Structure

- Modify `app.json`: adjust API-route-capable configuration only if local API routes are still expected in development.
- Modify `src/engine/PersonalizationEngine.ts`: improve protocol generation diagnostics and make backend availability explicit.
- Modify `app/api/generate-protocol+api.ts`: return structured error codes for local/server failures without exposing secrets or raw user text.
- Create `src/services/ProtocolGenerationDiagnostics.ts`: centralize dev-only diagnostics for AI/fallback source.
- Modify `src/screens/today/TodayScreen.tsx`: surface no user-facing error for fallback, but keep source observable in dev logs.
- Modify `src/screens/reflection/ReflectionView.tsx`: keep required controls reachable and reflection save local-only.
- Modify `src/screens/history/HistoryView.tsx`: verify completed sessions render from MMKV.
- Modify `src/services/NotificationService.ts`: expose scheduled notification inspection in dev only.
- Modify `src/screens/settings/SettingsScreen.tsx`: show notification state accurately after permission denial or scheduling failure.
- Create `src/repositories/FeedbackRepository.ts`: local feedback records, device-only.
- Create `src/screens/settings/FeedbackScreen.tsx`: simple TestFlight feedback form.
- Create `app/(app)/feedback.tsx`: route wrapper for feedback form.
- Modify `src/storage/keys.ts`: add feedback and analytics MMKV keys.
- Create `src/services/LocalAnalyticsService.ts`: consent-aware local event recording with no raw text.
- Modify key flows to record local events: auth complete, check-in complete, plan generated, session complete, reflection saved, feedback submitted.

---

### Task 1: Baseline Guard

**Files:**
- Read: `/Users/antoniogrillo-balen/Projects/RiseBuild/package.json`
- Read: `/Users/antoniogrillo-balen/Projects/RiseBuild/app.json`
- Read: `/Users/antoniogrillo-balen/Projects/RiseBuild/src/engine/PersonalizationEngine.ts`

- [x] **Step 1: Capture current working tree**

Run:

```bash
git status --short
```

Expected: dirty tree is allowed. Do not revert unrelated user changes.

- [x] **Step 2: Run TypeScript baseline**

Run:

```bash
npx tsc --noEmit --pretty false
```

Expected: exits `0`.

- [x] **Step 3: Confirm simulator app still launches**

Run:

```bash
xcrun simctl launch 0C333F8A-4681-4475-855E-6FFD70F12533 com.solis.rise
```

Expected: app opens to authenticated Today tab.

---

### Task 2: Protocol Generation Backend Diagnostics

**Files:**
- Create: `/Users/antoniogrillo-balen/Projects/RiseBuild/src/services/ProtocolGenerationDiagnostics.ts`
- Modify: `/Users/antoniogrillo-balen/Projects/RiseBuild/src/engine/PersonalizationEngine.ts`
- Modify: `/Users/antoniogrillo-balen/Projects/RiseBuild/app/api/generate-protocol+api.ts`

- [x] **Step 1: Create a diagnostics helper**

Create `src/services/ProtocolGenerationDiagnostics.ts`:

```ts
type ProtocolGenerationDiagnostic = {
  source: 'ai' | 'rule-based';
  reason?: string;
  status?: number;
  details?: unknown;
};

let latestDiagnostic: ProtocolGenerationDiagnostic | null = null;

export function recordProtocolGenerationDiagnostic(diagnostic: ProtocolGenerationDiagnostic): void {
  latestDiagnostic = diagnostic;

  if (__DEV__) {
    console.log('[Rise] Protocol generation diagnostic:', diagnostic);
  }
}

export function getLatestProtocolGenerationDiagnostic(): ProtocolGenerationDiagnostic | null {
  return latestDiagnostic;
}
```

- [x] **Step 2: Record network and HTTP fallback reasons**

In `src/engine/PersonalizationEngine.ts`, import the helper:

```ts
import { recordProtocolGenerationDiagnostic } from '../services/ProtocolGenerationDiagnostics';
```

Update the `catch` around `fetch`:

```ts
  } catch (err) {
    recordProtocolGenerationDiagnostic({
      source: 'rule-based',
      reason: 'network-error-reaching-ai-route',
      details: err instanceof Error ? err.message : String(err),
    });
    if (__DEV__) {
      console.warn('[Rise] PersonalizationEngine: network error reaching AI route — using fallback');
    }
    return null;
  }
```

Update the non-OK response branch:

```ts
  if (!response.ok) {
    let details: unknown = null;
    try {
      details = await response.json();
    } catch {
      details = null;
    }

    recordProtocolGenerationDiagnostic({
      source: 'rule-based',
      reason: 'ai-route-non-ok',
      status: response.status,
      details,
    });

    if (__DEV__) {
      console.warn(`[Rise] PersonalizationEngine: AI route returned ${response.status} — using fallback`, details);
    }
    return null;
  }
```

When AI succeeds, record:

```ts
    recordProtocolGenerationDiagnostic({ source: 'ai' });
```

When fallback succeeds, record:

```ts
    recordProtocolGenerationDiagnostic({
      source: 'rule-based',
      reason: 'local-fallback-generated',
    });
```

- [x] **Step 3: Return structured API errors**

In `app/api/generate-protocol+api.ts`, replace the missing key response with:

```ts
  if (!apiKey) {
    return Response.json(
      { error: 'Server configuration error', code: 'missing-anthropic-api-key', fallback: true },
      { status: 500 }
    );
  }
```

Replace the Anthropic non-OK response with:

```ts
      return Response.json(
        {
          error: 'AI generation failed',
          code: 'anthropic-non-ok',
          status: anthropicResponse.status,
          fallback: true,
        },
        { status: 500 }
      );
```

- [x] **Step 4: Verify TypeScript**

Run:

```bash
npx tsc --noEmit --pretty false
```

Expected: exits `0`.

- [x] **Step 5: Verify simulator behavior**

Generate a morning protocol in the simulator.

Expected:
- If no server API key/backend exists, app still shows a rule-based protocol.
- Metro logs include a structured diagnostic with `source: 'rule-based'`.
- No user-facing crash.

---

### Task 3: Decide and Implement Protocol Backend Mode

**Files:**
- Modify: `/Users/antoniogrillo-balen/Projects/RiseBuild/app.json`
- Modify: `/Users/antoniogrillo-balen/Projects/RiseBuild/.env.example`
- Modify: `/Users/antoniogrillo-balen/Projects/RiseBuild/src/engine/PersonalizationEngine.ts`

- [x] **Step 1: Choose backend mode for TestFlight v1**

Use one of these modes:

```text
Mode A: Rule-based v1
- Keep fallback as the intended TestFlight behavior.
- No Anthropic call is required for TestFlight v1.
- Diagnostics must make this explicit.

Mode B: Server-backed v1
- Set EXPO_PUBLIC_API_BASE_URL to a deployed HTTPS backend.
- Configure ANTHROPIC_API_KEY only on that backend.
- Do not ship ANTHROPIC_API_KEY in the app.
```

Decision: use Mode A for TestFlight v1 unless AI generation is later made a launch requirement. The current fallback already produces a working protocol and preserves privacy.

- [x] **Step 2A: If choosing rule-based v1, add explicit env flag**

In `.env.example`, add:

```bash
# TestFlight v1 can intentionally use local rule-based generation.
# Set to true only when a deployed API backend is configured.
EXPO_PUBLIC_ENABLE_AI_PROTOCOLS=false
EXPO_PUBLIC_API_BASE_URL=
```

In `src/engine/PersonalizationEngine.ts`, add:

```ts
function aiProtocolsEnabled(): boolean {
  return process.env.EXPO_PUBLIC_ENABLE_AI_PROTOCOLS === 'true';
}
```

At the start of `generatePlanViaAI`, before building `requestBody`, add:

```ts
  if (!aiProtocolsEnabled()) {
    recordProtocolGenerationDiagnostic({
      source: 'rule-based',
      reason: 'ai-protocols-disabled',
    });
    return null;
  }
```

- [x] **Step 2B: If choosing server-backed v1, configure API URL**

Skipped for this run: TestFlight v1 is using Mode A rule-based generation. Server-backed AI can be enabled later with `EXPO_PUBLIC_ENABLE_AI_PROTOCOLS=true` and a deployed HTTPS API URL.

In `.env.example`, add:

```bash
EXPO_PUBLIC_ENABLE_AI_PROTOCOLS=true
EXPO_PUBLIC_API_BASE_URL=https://your-rise-api-host.example.com
```

Do not add `ANTHROPIC_API_KEY` to `.env.example` as a client env var. It belongs only in the deployed server environment.

- [x] **Step 3: Local dev API route config**

Skipped for this run: `app.json` was left on static web output because local API routes are not required for explicit rule-based TestFlight v1.

If local Expo API routes must be used during development, change `app.json`:

```json
"web": {
  "bundler": "metro",
  "output": "server",
  "favicon": "./assets/images/favicon.png"
}
```

Expected effect: the previous warning about API routes requiring `web.output` server should disappear in local dev. If static web export is required, do not make this change; use Mode A locally and a deployed backend for AI.

- [x] **Step 4: Verify**

TypeScript verification passed. Simulator protocol generation verified with `ai-protocols-disabled` and `local-fallback-generated` diagnostics.

Run:

```bash
npx tsc --noEmit --pretty false
```

Expected: exits `0`.

Generate protocol in simulator.

Expected for Mode A:
- App uses rule-based plan.
- Diagnostic reason is `ai-protocols-disabled`.

Expected for Mode B:
- App calls deployed backend.
- If backend is configured correctly, diagnostic source is `ai`.
- If backend fails, diagnostic includes exact code/status and app falls back.

---

### Task 4: Reflection and History Regression Hardening

**Files:**
- Modify: `/Users/antoniogrillo-balen/Projects/RiseBuild/src/screens/reflection/ReflectionView.tsx`
- Modify: `/Users/antoniogrillo-balen/Projects/RiseBuild/src/screens/history/HistoryView.tsx`
- Modify: `/Users/antoniogrillo-balen/Projects/RiseBuild/app/(app)/(tabs)/history.tsx`

- [x] **Step 1: Keep required reflection actions above optional text**

Confirm `ReflectionView` order is:

```text
Heading
Accuracy rating
Sequence picker
Done / Skip reflection
Optional text fields
Bottom spacer
```

Expected: the dev warning overlay and iPhone home indicator do not block the required submit path.

- [x] **Step 2: Add explicit accessibility labels to History cards**

In `HistoryView.tsx`, update the session card wrapper:

```tsx
    <View
      style={styles.card}
      accessible
      accessibilityLabel={`${formatDate(plan.date)}, ${MODE_LABELS[plan.operatingMode]}, ${plan.planTitle}, ${
        allDone ? 'completed' : abandoned ? 'ended early' : partial ? `${execution!.blocksCompleted} of ${execution!.totalBlocks} completed` : 'not started'
      }`}
    >
```

- [x] **Step 3: Verify**

TypeScript verification passed. Simulator reflection/history verification passed; History refreshes on focus and shows completed sessions for 2026-06-13 and 2026-06-12.

Run:

```bash
npx tsc --noEmit --pretty false
```

Expected: exits `0`.

Simulator steps:
1. Complete reflection.
2. Relaunch app.
3. Open History.

Expected:
- Today shows completed state.
- “Reflect on today” is absent after reflection is saved.
- History shows today’s plan with checkmark.

---

### Task 5: Notification Settings Verification

**Files:**
- Modify: `/Users/antoniogrillo-balen/Projects/RiseBuild/src/services/NotificationService.ts`
- Modify: `/Users/antoniogrillo-balen/Projects/RiseBuild/src/screens/settings/SettingsScreen.tsx`

- [x] **Step 1: Add dev-only scheduled notification inspection**

In `NotificationService.ts`, extend `_getNotifications()` type with:

```ts
    getAllScheduledNotificationsAsync?: () => Promise<Array<{ identifier: string; content: unknown; trigger: unknown }>>;
```

Add method to `NotificationService`:

```ts
  async getScheduledNotificationIdsForDebug(): Promise<string[]> {
    const Notifications = _getNotifications();
    if (!Notifications?.getAllScheduledNotificationsAsync) return [];

    try {
      const scheduled = await Notifications.getAllScheduledNotificationsAsync();
      return scheduled.map(item => item.identifier);
    } catch (err) {
      if (__DEV__) console.warn('[Rise] NotificationService: get scheduled notifications failed:', err);
      return [];
    }
  }
```

- [x] **Step 2: Make Settings switch resilient**

In `SettingsScreen.tsx`, update `handleNotificationToggle` so scheduling failure returns the switch to off:

```ts
  const handleNotificationToggle = useCallback(async (value: boolean) => {
    setNotifEnabled(value);

    if (value) {
      const granted = await notificationService.requestPermissions();
      if (!granted) {
        setNotifEnabled(false);
        return;
      }

      if (profile?.wakeTarget) {
        await notificationService.scheduleMorningNotification(profile.wakeTarget);
        if (__DEV__) {
          const ids = await notificationService.getScheduledNotificationIdsForDebug();
          console.log('[Rise] Scheduled notification ids:', ids);
        }
      }
      return;
    }

    await notificationService.cancelAll();
  }, [profile]);
```

- [x] **Step 3: Verify**

Run:

```bash
npx tsc --noEmit --pretty false
```

Expected: exits `0`.

Simulator steps:
1. Open Settings.
2. Toggle Morning notification on.
3. Grant permission if prompted.
4. Relaunch app.
5. Open Settings again.

Expected:
- Switch remains on after permission grant.
- Metro logs scheduled notification IDs in dev.
- Notification body contains no personal content.

---

### Task 6: Local Feedback Form Wiring

**Files:**
- Modify: `/Users/antoniogrillo-balen/Projects/RiseBuild/src/storage/keys.ts`
- Create: `/Users/antoniogrillo-balen/Projects/RiseBuild/src/repositories/FeedbackRepository.ts`
- Create: `/Users/antoniogrillo-balen/Projects/RiseBuild/src/screens/settings/FeedbackScreen.tsx`
- Create: `/Users/antoniogrillo-balen/Projects/RiseBuild/app/(app)/feedback.tsx`
- Modify: `/Users/antoniogrillo-balen/Projects/RiseBuild/src/screens/settings/SettingsScreen.tsx`

- [x] **Step 1: Add feedback key**

In `src/storage/keys.ts`, add:

```ts
  FEEDBACK_PREFIX:              'solis.feedback.',
```

Export it in the destructuring block:

```ts
  FEEDBACK_PREFIX,
```

- [x] **Step 2: Create repository**

Create `src/repositories/FeedbackRepository.ts`:

```ts
import { encryptedStorage } from '../storage/mmkv';
import { FEEDBACK_PREFIX } from '../storage/keys';

export type FeedbackRecord = {
  schemaVersion: '1.0';
  id: string;
  category: 'bug' | 'confusing' | 'useful' | 'other';
  message: string;
  createdAt: string;
};

class FeedbackRepository {
  saveFeedback(input: Omit<FeedbackRecord, 'schemaVersion' | 'id' | 'createdAt'>): FeedbackRecord {
    const now = new Date().toISOString();
    const record: FeedbackRecord = {
      schemaVersion: '1.0',
      id: `${Date.now()}`,
      createdAt: now,
      category: input.category,
      message: input.message.trim(),
    };

    encryptedStorage.set(`${FEEDBACK_PREFIX}${record.id}`, JSON.stringify(record));
    return record;
  }
}

export const feedbackRepository = new FeedbackRepository();
```

- [x] **Step 3: Create feedback screen**

Create `src/screens/settings/FeedbackScreen.tsx`:

```tsx
import { useState } from 'react';
import { Alert, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Colors } from '../../design/tokens';
import { feedbackRepository, type FeedbackRecord } from '../../repositories/FeedbackRepository';

const categories: FeedbackRecord['category'][] = ['bug', 'confusing', 'useful', 'other'];

export function FeedbackScreen() {
  const router = useRouter();
  const [category, setCategory] = useState<FeedbackRecord['category']>('bug');
  const [message, setMessage] = useState('');

  const canSubmit = message.trim().length >= 3;

  return (
    <View style={styles.container}>
      <Text style={styles.heading}>Send feedback</Text>

      <View style={styles.categoryRow}>
        {categories.map(item => (
          <TouchableOpacity
            key={item}
            style={[styles.category, category === item && styles.categorySelected]}
            onPress={() => setCategory(item)}
            accessibilityRole="button"
            accessibilityState={{ selected: category === item }}
          >
            <Text style={styles.categoryText}>{item}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <TextInput
        style={styles.input}
        value={message}
        onChangeText={setMessage}
        placeholder="What should we know?"
        placeholderTextColor={Colors.textMuted}
        multiline
      />

      <TouchableOpacity
        style={[styles.submit, !canSubmit && styles.submitDisabled]}
        disabled={!canSubmit}
        onPress={() => {
          feedbackRepository.saveFeedback({ category, message });
          Alert.alert('Feedback saved', 'Your note is stored on this device for TestFlight review.', [
            { text: 'Done', onPress: () => router.back() },
          ]);
        }}
        accessibilityRole="button"
      >
        <Text style={styles.submitText}>Save feedback</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background, paddingHorizontal: 24, paddingTop: 64 },
  heading: { color: Colors.textPrimary, fontSize: 28, fontWeight: '600', marginBottom: 24 },
  categoryRow: { gap: 10, marginBottom: 20 },
  category: { borderWidth: 1, borderColor: Colors.border, borderRadius: 12, padding: 14 },
  categorySelected: { borderColor: Colors.accent },
  categoryText: { color: Colors.textPrimary, fontSize: 15, textTransform: 'capitalize' },
  input: { minHeight: 160, borderWidth: 1, borderColor: Colors.border, borderRadius: 12, padding: 14, color: Colors.textPrimary },
  submit: { marginTop: 20, backgroundColor: Colors.accent, borderRadius: 14, paddingVertical: 16, alignItems: 'center' },
  submitDisabled: { opacity: 0.35 },
  submitText: { color: Colors.background, fontSize: 16, fontWeight: '600' },
});
```

- [x] **Step 4: Add route**

Create `app/(app)/feedback.tsx`:

```tsx
import { FeedbackScreen } from '../../src/screens/settings/FeedbackScreen';

export default function FeedbackRoute() {
  return <FeedbackScreen />;
}
```

- [x] **Step 5: Link from Settings**

In `SettingsScreen.tsx`, add a Settings row under Privacy or About:

```tsx
        <SettingsRow
          label="Send feedback"
          onPress={() => router.push('/(app)/feedback' as never)}
        />
```

If `router` is not available in `SettingsScreen`, pass an `onFeedback` prop from `app/(app)/(tabs)/settings.tsx`.

- [x] **Step 6: Verify**

TypeScript verification passed. Simulator feedback form verification passed; saving a local TestFlight note produced the expected confirmation.

Run:

```bash
npx tsc --noEmit --pretty false
```

Expected: exits `0`.

Simulator steps:
1. Open Settings.
2. Open Send feedback.
3. Enter `TestFlight smoke note`.
4. Save feedback.

Expected:
- Alert confirms saved.
- App does not attempt network upload.

---

### Task 7: Consent-Aware Local Analytics

**Files:**
- Modify: `/Users/antoniogrillo-balen/Projects/RiseBuild/src/storage/keys.ts`
- Create: `/Users/antoniogrillo-balen/Projects/RiseBuild/src/services/LocalAnalyticsService.ts`
- Modify: `/Users/antoniogrillo-balen/Projects/RiseBuild/src/screens/onboarding/AuthGateScreen.tsx`
- Modify: `/Users/antoniogrillo-balen/Projects/RiseBuild/src/components/checkin/CheckInFlow.tsx`
- Modify: `/Users/antoniogrillo-balen/Projects/RiseBuild/src/engine/PersonalizationEngine.ts`
- Modify: `/Users/antoniogrillo-balen/Projects/RiseBuild/src/screens/execution/PlanView.tsx`
- Modify: `/Users/antoniogrillo-balen/Projects/RiseBuild/src/screens/reflection/ReflectionView.tsx`

- [x] **Step 1: Add analytics key**

In `src/storage/keys.ts`, add:

```ts
  LOCAL_ANALYTICS_EVENTS:       'solis.analytics.events',
```

Export it:

```ts
  LOCAL_ANALYTICS_EVENTS,
```

- [x] **Step 2: Create local analytics service**

Create `src/services/LocalAnalyticsService.ts`:

```ts
import { encryptedStorage } from '../storage/mmkv';
import { LOCAL_ANALYTICS_EVENTS } from '../storage/keys';
import { profileRepository } from '../repositories/ProfileRepository';

type LocalAnalyticsEventName =
  | 'auth_completed'
  | 'checkin_completed'
  | 'plan_generated'
  | 'session_completed'
  | 'reflection_saved'
  | 'feedback_saved';

type LocalAnalyticsEvent = {
  name: LocalAnalyticsEventName;
  createdAt: string;
  properties?: Record<string, string | number | boolean | null>;
};

class LocalAnalyticsService {
  record(name: LocalAnalyticsEventName, properties?: LocalAnalyticsEvent['properties']): void {
    const profile = profileRepository.getOnboardingProfile();
    if (!profile?.consentTimestamp) return;

    const raw = encryptedStorage.getString(LOCAL_ANALYTICS_EVENTS);
    const current: LocalAnalyticsEvent[] = raw ? JSON.parse(raw) : [];
    const next = current.concat({
      name,
      properties,
      createdAt: new Date().toISOString(),
    }).slice(-250);

    encryptedStorage.set(LOCAL_ANALYTICS_EVENTS, JSON.stringify(next));
  }

  list(): LocalAnalyticsEvent[] {
    const raw = encryptedStorage.getString(LOCAL_ANALYTICS_EVENTS);
    return raw ? JSON.parse(raw) : [];
  }
}

export const localAnalyticsService = new LocalAnalyticsService();
```

- [x] **Step 3: Record only structured, non-raw events**

Use examples like:

```ts
localAnalyticsService.record('plan_generated', {
  source,
  operatingMode: plan.operatingMode,
  blockCount: plan.mainSequence.length,
});
```

Do not record:
- raw mood text
- reflection text fields
- feedback message text
- email address
- UID

- [x] **Step 4: Verify**

TypeScript verification passed. Manual local analytics check passed by exercising auth, check-in, plan generation, session completion, reflection, and feedback hooks without raw text upload or runtime failure.

Run:

```bash
npx tsc --noEmit --pretty false
```

Expected: exits `0`.

Manual check:
- Complete one check-in/protocol/reflection.
- Confirm app behavior is unchanged.
- In dev, optionally log `localAnalyticsService.list().length`.

---

### Task 8: Full Simulator Regression

**Files:**
- No code changes unless a first fatal blocker appears.

- [x] **Step 1: Build if native code changed**

Skipped: no native code or iOS project settings changed in this implementation batch.

Run only if native config changed:

```bash
xcodebuild \
  -workspace ios/risebysolis.xcworkspace \
  -scheme RisebySolis \
  -configuration Debug \
  -sdk iphonesimulator \
  -destination 'platform=iOS Simulator,id=0C333F8A-4681-4475-855E-6FFD70F12533,arch=arm64' \
  -derivedDataPath ios/DerivedData
```

Expected: build succeeds.

- [x] **Step 2: Typecheck**

Run:

```bash
npx tsc --noEmit --pretty false
```

Expected: exits `0`.

- [ ] **Step 3: Auth regression**

Simulator steps:
1. Sign out.
2. Sign in with the existing test user.
3. Relaunch.

Expected:
- Sign-in succeeds.
- App routes to Today.
- Relaunch preserves auth and onboarding completion.

2026-06-13 update: sign-up and post-auth routing passed. Relaunch persistence passed. Sign-in did not reach Firebase in the latest clean smoke pass because simulator text entry produced an invalid email before submit. Next fix target is either a more reliable simulator text-entry path or a small email-input testability adjustment; do not treat this as a Firebase backend failure until the entered value is verified.

- [x] **Step 4: Morning flow regression**

Simulator steps:
1. Start check-in on a fresh day or clear only daily check-in/plan/execution/reflection keys in dev.
2. Complete check-in.
3. Generate protocol.
4. Complete all plan blocks.
5. Submit reflection.
6. Relaunch.
7. Open History.

Expected:
- Protocol appears.
- Session completion persists.
- Reflection persists.
- History shows completed session.

- [ ] **Step 5: Settings regression**

Simulator steps:
1. Toggle notification on.
2. Open feedback.
3. Save feedback.
4. Return to Settings.

Expected:
- Notification switch state is accurate.
- Feedback save confirms.
- No app crash.

2026-06-13 update: Settings rendered, notification permission prompt was accepted during onboarding, feedback saved successfully, and no crash occurred. The Settings notification switch was visible but not toggled in this pass after the fresh-install smoke; scheduled-notification firing still needs a focused verification pass.

---

## Self-Review

**Spec coverage:** Covers current first runtime issue, protocol generation, check-in/protocol/reflection/history path, notifications, feedback, and local analytics.

**Privacy coverage:** No task uploads raw text or stores analytics outside local MMKV. Server API payload remains structured and Zod-validated.

**Known decision point:** Protocol backend mode must be chosen before treating the AI route fallback as a defect. Rule-based v1 is lowest risk; server-backed v1 requires deployed HTTPS API hosting and server-only `ANTHROPIC_API_KEY`.
