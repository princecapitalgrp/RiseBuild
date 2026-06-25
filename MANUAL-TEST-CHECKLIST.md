# Rise by Solis — Manual Test Checklist (TestFlight Smoke Pass)

**Purpose:** Walk one full session from fresh install to settings, on a real device or simulator, confirming the personalization loop holds and no personal data escapes the device.

**Before you start:**
- Use a **fresh install** (delete the app first, or wipe the simulator: Device → Erase All Content and Settings).
- Have the **Firebase console** open in a browser, on the Firestore tab, for the test user. You will check it at the end of Step 11.
- If you can, have a way to inspect MMKV keys (a debug screen, React Native Debugger, or a temporary log). Steps 5.2 and 11 depend on it. If you can't inspect MMKV directly, note that and rely on behavior instead.

**Reference screens:** `src/screens/onboarding/` · `src/screens/today/TodayScreen.tsx` · `src/screens/execution/PlanView.tsx` · `src/screens/reflection/ReflectionView.tsx`

---

## Failure signals that apply to EVERY step

Watch for these throughout the whole run, not just at one step:

- [ ] 🚩 **Auth before onboarding done** — any screen that routes to the auth gate (or any "create account / sign in" screen) *before* onboarding is fully complete. The contract is onboard-first.
- [ ] 🚩 **Plan with no visible PlanRationale** — any generated plan that shows up without a PlanRationale section visible (noticed / planLogic / protecting / creating).
- [ ] 🚩 **Empty or missing `uncertainty[]`** — any plan whose uncertainty section is missing, or is present but empty, after you expand it. (PlanView collapses uncertainty by default — expand it before judging.)
- [ ] 🚩 **Personal data in Firestore** — any check-in text, the named weight, mood, reflection notes, plan content, or memory appearing in the Firebase console. All personal data must be MMKV-only.
- [ ] 🚩 **State not surviving background-and-return** — app loses your place or your data when backgrounded and reopened (specifically tested between Steps 6 and 7).

---

## 1. Fresh install & first launch

- [ ] **Action:** Install the app fresh and open it for the first time.
- [ ] **Expected UI:** App boots to the first onboarding/consent surface (not a blank screen, not a login). No crash, no white flash that sticks.
- [ ] **Failure signal:** App opens straight to the auth gate or a sign-in screen → 🚩 auth-before-onboarding. Also: indefinite splash/white screen (storage failed to initialize) → boot failure.

## 2. Consent screen

- [ ] **Action:** Read and accept the consent / privacy screen (`ConsentScreen.tsx`).
- [ ] **Expected UI:** A consent surface that states the privacy promise (personal data stays on device). Accepting advances *forward into onboarding*, not into auth.
- [ ] **Failure signal:** Accepting consent jumps to account creation → 🚩 auth-before-onboarding. Consent missing entirely, or no way to proceed.

## 3. Onboarding completion

- [ ] **Action:** Answer every onboarding question to the end (expect ~10 questions, including the named weight).
- [ ] **Expected UI:** Each question advances to the next; progress moves forward; the final question leads to the archetype reveal. Your answers persist if you back up a step (drafts are saved under `solis.onboarding.draft.*`).
- [ ] **Failure signal:** Flow ends early (fewer than the full question set), a question dead-ends, or progress resets mid-flow. Any jump to auth before the archetype reveal → 🚩 auth-before-onboarding.

## 4. Archetype reveal

- [ ] **Action:** Reach the archetype reveal screen (`ArchetypeRevealScreen.tsx`).
- [ ] **Expected UI:** Exactly one of the four archetypes is shown — **Architect, Alchemist, Sentinel, or Tide** — with language matching that archetype. Palette is warm (amber/stone/charcoal), not startup-blue or flat white.
- [ ] **Failure signal:** No archetype shown, a fifth/unknown archetype, generic copy with no archetype identity, or a hard route to auth that skips the reveal.

## 5. Auth gate (session survival contract)

- [ ] **Action:** Arrive at the auth gate (`AuthGateScreen.tsx`) *after* the archetype reveal.
- [ ] **Expected UI:** Account-creation options (Apple, Google, Email). This is the **first** time auth appears in the whole flow.
- [ ] **Failure signal:** This screen appeared at any earlier step → 🚩 auth-before-onboarding.

### 5.1 — Force-quit survival

- [ ] **Action:** With onboarding complete but **before** signing in, force-quit the app (swipe it away). Relaunch.
- [ ] **Expected UI:** App returns to the **auth gate**, with onboarding already complete behind it.
- [ ] **Failure signal:** App returns to onboarding start (progress lost), or to a blank/first-launch state → session survival contract broken.

### 5.2 — Onboarding-complete flag present in MMKV

- [ ] **Action:** After onboarding completes (before sign-in), inspect MMKV keys.
- [ ] **Expected UI:** A persisted marker that onboarding finished is present, so a purged relaunch can resume at the auth gate.
- [ ] ⚠️ **Spec vs. code:** The spec calls this `session:pending_onboarding`. That exact key is **not in the current codebase** — what exists is `solis.onboarding.draft.session` / `solis.onboarding.draft.the_weight` / `solis.onboarding.draft.step_index` and `solis.profile.onboarding`. Confirm *some* persisted onboarding state is present that supports 5.1. If the literal `session:pending_onboarding` key is required, its absence is a finding to report.
- [ ] **Failure signal:** No onboarding-state key present after completion → 5.1 cannot be guaranteed; report it.

### 5.3 — Primary CTA wording

- [ ] **Action:** Read the primary call-to-action on the auth gate.
- [ ] **Expected UI (per spec):** CTA reads exactly **"Save your protocol"** — not "Create account" or any variation.
- [ ] ⚠️ **Spec vs. code:** Current code shows the title **"Create your account"** (`AuthGateScreen.tsx:249`); "Save your protocol" was not found in the screen. As written, this sub-check **fails against current code** — record the exact on-screen string and flag the mismatch.
- [ ] **Failure signal:** Anything other than "Save your protocol" → copy/positioning failure (report the literal text seen).

## 6. Check-in flow

- [ ] **Action:** Sign in to pass the gate, then start the morning check-in.
- [ ] **Expected UI:** The check-in surface accepts the day's inputs (voice and/or text, mood/energy, the named weight). Voice transcript, if used, is for the session only.
- [ ] **Failure signal:** Check-in won't submit; transcript appears to be saved verbatim anywhere; any check-in text written to Firestore (verify at Step 11).

### 6→7 — Background-and-return between check-in and plan

- [ ] **Action:** After completing the check-in but before/while the plan generates, background the app (Home), wait ~10s, reopen.
- [ ] **Expected UI:** App returns exactly where you left off — check-in answers intact, plan generation resumes or the plan is present. Nothing re-asked, nothing lost.
- [ ] **Failure signal:** Returns to a reset state, re-asks the check-in, or loses entered data → 🚩 state-not-surviving-background.

## 7. Plan generation — run TWICE with different inputs

> Run this step **two separate times** (two full check-ins) and compare the outputs. If you need to re-run, you may have to advance the date or clear the day's plan depending on how the app gates one-plan-per-day.

### Run A — RECOVERY profile

- [ ] **Action:** Submit a check-in with answers reflecting **low energy, high stress, mental fog, inability to start**.
- [ ] **Expected UI:** A plan is produced (AI or rule-based fallback — either is acceptable, it must never fail to produce a plan). The plan should lean toward **containment / minimum-viable morning** (RECOVERY mode), with a small, protective first move.
- [ ] **Expected:** PlanRationale present, including a non-empty `uncertainty[]` (see Step 8 to verify).
- [ ] **Failure signal:** No plan at all → fallback contract broken. A heavy, high-demand plan for a clearly depleted check-in → mode mis-assessment.

### Run B — STEADY_EXECUTION profile

- [ ] **Action:** Submit a check-in with answers reflecting **normal capacity, a moderate number of tabs open, no acute pressure**.
- [ ] **Expected UI:** A plan that leans toward a **standard, archetype-aligned execution sequence** (STEADY_EXECUTION mode) — fuller / more forward-leaning than Run A.
- [ ] **Expected:** PlanRationale present, including a non-empty `uncertainty[]`.
- [ ] **Failure signal:** Plan looks **substantially the same as Run A** (same blocks, same framing, same first move) → 🚩 **personalization failure**. Missing rationale or empty uncertainty on either run → 🚩 rationale/uncertainty failure.

### Compare A vs. B

- [ ] **Action:** Put the two plans side by side.
- [ ] **Expected:** Visibly **distinct** plans — different first move, different shape, different rationale language. The RECOVERY plan should feel lighter/protective; the STEADY plan fuller.
- [ ] **Failure signal:** Near-identical output for two clearly different states → 🚩 **personalization failure** (the core product claim is not being earned). Report both plans verbatim.

## 8. Plan view (`PlanView.tsx`)

- [ ] **Action:** Open the generated plan and scroll the whole screen. Find the **PlanRationale** section and **expand the uncertainty section** (it is collapsed by default).
- [ ] **Expected UI:** Plan blocks render in order. A visible **PlanRationale** section shows `noticed`, `planLogic`, `protecting`, `creating`. Expanding uncertainty reveals **one or more** uncertainty items.
- [ ] **Failure signal:**
  - No PlanRationale section visible → 🚩 (note: PlanView only renders it when `needsRationale === true`; if it's hidden, confirm whether the plan set that flag — a plan that *should* explain itself but doesn't is the failure).
  - Uncertainty section absent, or expands to nothing → 🚩 empty/missing `uncertainty[]`.
  - Plan shows fake certainty (no acknowledgment of what it couldn't interpret) → trust-architecture violation.

## 9. Reflection (`ReflectionView.tsx`)

- [ ] **Action:** Complete the plan (or end the session) to reach reflection, and submit a reflection — including some free-text note.
- [ ] **Expected UI:** Reflection prompts accept input and submit cleanly; you're returned to the day/home surface afterward. The app acknowledges the reflection (e.g., updates state for next time).
- [ ] **Failure signal:** Reflection won't submit or crashes. Your free-text reflection note appearing in Firestore at Step 11 → 🚩 personal-data-in-Firestore (reflection text is MMKV-only).

## 10. History tab (`HistoryView.tsx`)

- [ ] **Action:** Open the History tab.
- [ ] **Expected UI:** Heading **"Your mornings"** with **"Last 30 days"**. Today's completed session(s) appear in the list. (On a truly empty history you'd see "Your first morning is waiting." — but after Steps 6–9 you should have entries.)
- [ ] **Failure signal:** Completed sessions missing from history, sessions you didn't do appearing, or a permanent empty state despite finished sessions.

## 11. Settings tab + Firestore privacy audit (`SettingsScreen.tsx`)

- [ ] **Action:** Open Settings, review the options (notifications, account, privacy, subscription state). Then switch to the **Firebase console → Firestore** and inspect this test user's documents.
- [ ] **Expected UI (app):** Settings render and are interactive; privacy promise is reflected; no crash.
- [ ] **Expected (Firestore):** Only **subscription/entitlement state**, opt-in sync manifest (no personal content), and/or anonymized aggregate analytics. **Nothing else.**
- [ ] **Failure signal — 🚩 personal-data-in-Firestore — if you see ANY of:**
  - check-in text or transcript
  - the named weight
  - mood / energy free text
  - reflection notes
  - generated plan content or PlanRationale
  - MemorySummary content
  - any verbatim user-authored text

  Any of these in Firestore is a hard privacy-boundary violation. Record the document path and field, and stop shipping until resolved.

---

## Result summary (fill in after the run)

- Personalization (Step 7 A vs B distinct): ☐ Pass ☐ **FAIL**
- PlanRationale present both runs: ☐ Pass ☐ **FAIL**
- `uncertainty[]` non-empty both runs: ☐ Pass ☐ **FAIL**
- Session survival (5.1): ☐ Pass ☐ **FAIL**
- CTA reads "Save your protocol" (5.3): ☐ Pass ☐ **FAIL** (current code: "Create your account")
- No auth before onboarding complete: ☐ Pass ☐ **FAIL**
- State survives background 6→7: ☐ Pass ☐ **FAIL**
- Firestore clean of personal data: ☐ Pass ☐ **FAIL**

**Notes / findings:**
_(record exact on-screen strings, plan text for both runs, and any Firestore paths here)_
