/**
 * src/engine/PersonalizationEngine.ts
 *
 * Orchestrator for the morning personalization loop.
 * The single public entry point for generating a morning plan.
 *
 * Flow:
 *   1. InterpretationService.interpret() — RawCheckIn → DailyContext + OperatingState (on-device)
 *   2. Build compact agent request payload on-device
 *   3. Attempt AI plan generation via POST /api/generate-protocol
 *      - Zod-validated request — no raw user text ever sent
 *      - On success: validate response → stamp uid → write to PlanRepository
 *   4. On any failure: fallback to PlanGenerationService.generatePlan() (rule-based)
 *      - Fallback always succeeds — user always receives a plan
 *   5. Write plan to PlanRepository
 *   6. Return OperatingPlan to caller
 *
 * v1/TestFlight note: MemorySummary serialization is retained for the future
 * API contract, but callers pass null and no operating-mode distribution is
 * recorded in the v1 runtime path.
 *
 * Privacy contract (enforced at step 3):
 *   - Only sends compact enum/number fields shaped by buildAgentInputPayload()
 *   - Never sends: mood text, updatedWeight text, reflection notes,
 *     onboarding raw text, or any user-authored text
 *
 * Architecture constraints:
 *   - No React imports. No UI imports.
 *   - PlanRepository is the only write side effect.
 *   - Fallback path must always produce a valid OperatingPlan.
 */

import { interpret } from '../domain/InterpretationService';
import { AgentInputSchema } from '../agent/AgentInputSchema';
import {
  buildAgentInputPayload,
  generatePlan,
  type PlanGenerationInput,
} from './PlanGenerationService';
import { planRepository } from '../repositories/PlanRepository';
import { recordSession } from './MetricsEngine';
import {
  getLatestProtocolGenerationDiagnostic,
  recordProtocolGenerationDiagnostic,
} from '../services/ProtocolGenerationDiagnostics';
import { localAnalyticsService } from '../services/LocalAnalyticsService';
import { OperatingPlanSchema } from '../storage/validators';
import { todayKey } from '../storage/keys';
import type {
  RawCheckIn,
  OnboardingProfile,
  MemorySummary,
  OperatingPlan,
  DailyContext,
  OperatingState,
} from '../../domain/types';

// ─── Types ────────────────────────────────────────────────────────────────────

export interface MorningPlanResult {
  plan: OperatingPlan;
  context: DailyContext;
  state: OperatingState;
  source: 'ai' | 'rule-based';
}

// ─── API base URL ─────────────────────────────────────────────────────────────
// In Expo managed workflow the API route is served from the same origin.
// The EXPO_PUBLIC_ prefix is safe — this is a path, not a secret.

// The deployed Vercel→Anthropic generation measured 32–47s end-to-end (see RC verification).
// A 25s timeout aborted every real request, forcing a silent rule-based fallback on device.
// 60s gives headroom above measured latency. (Server-side latency reduction is the real
// long-term fix; this restores the AI path in the meantime.)
const AI_ROUTE_TIMEOUT_MS = 60000;

function getApiBase(): string {
  if (process.env.EXPO_PUBLIC_API_BASE_URL) {
    return process.env.EXPO_PUBLIC_API_BASE_URL;
  }
  if (!__DEV__) {
    // Release builds: hard-default to the live Vercel endpoint.
    return 'https://risebuild.vercel.app';
  }
  // Default for local dev (Expo Router default port).
  return 'http://localhost:8081';
}

function aiProtocolsEnabled(): boolean {
  return process.env.EXPO_PUBLIC_ENABLE_AI_PROTOCOLS === 'true';
}

export async function fetchAiRouteWithTimeout(
  url: string,
  requestBody: unknown,
  timeoutMs = AI_ROUTE_TIMEOUT_MS,
  fetchImpl: typeof fetch = fetch,
): Promise<Response> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    return await fetchImpl(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(requestBody),
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timeout);
  }
}

// ─── AI plan generation ───────────────────────────────────────────────────────

async function generatePlanViaAI(
  profile: OnboardingProfile,
  context: DailyContext,
  state: OperatingState,
  memory: MemorySummary | null,
  uid: string,
): Promise<OperatingPlan | null> {
  if (!aiProtocolsEnabled()) {
    recordProtocolGenerationDiagnostic({
      source: 'rule-based',
      reason: 'ai-protocols-disabled',
    });
    return null;
  }

  const requestBody = AgentInputSchema.parse(
    buildAgentInputPayload(profile, context, state, memory),
  );

  let response: Response;
  try {
    response = await fetchAiRouteWithTimeout(`${getApiBase()}/api/generate-protocol`, requestBody);
  } catch (err) {
    const errorName = err instanceof Error ? err.name : 'unknown';
    const errorMessage = err instanceof Error ? err.message : String(err);
    const isAbort = err instanceof Error && err.name === 'AbortError';
    const urlUsed = `${getApiBase()}/api/generate-protocol`;

    recordProtocolGenerationDiagnostic({
      source: 'rule-based',
      reason: isAbort ? 'ai-route-timeout' : 'network-error-reaching-ai-route',
      details: { errorName, errorMessage, urlUsed },
    });
    console.error(
      '[Rise] PersonalizationEngine: fetch failed',
      JSON.stringify({ url: urlUsed, errorName, errorMessage, isAbort }),
    );
    return null;
  }

  if (!response.ok) {
    let details: unknown = null;
    try {
      details = await response.json();
    } catch {
      details = null;
    }

    const urlUsed = `${getApiBase()}/api/generate-protocol`;

    recordProtocolGenerationDiagnostic({
      source: 'rule-based',
      reason: 'ai-route-non-ok',
      status: response.status,
      details,
    });
    console.error(
      '[Rise] PersonalizationEngine: AI route returned non-OK',
      JSON.stringify({ url: urlUsed, status: response.status, details }),
    );
    return null;
  }

  let json: unknown;
  try {
    json = await response.json();
  } catch (err) {
    recordProtocolGenerationDiagnostic({
      source: 'rule-based',
      reason: 'ai-route-invalid-json',
    });
    console.error(
      '[Rise] PersonalizationEngine: AI route response was not valid JSON — using fallback',
      err instanceof Error ? err.message : String(err),
    );
    return null;
  }

  // Extract plan from { plan: ... } envelope
  const envelope = json as { plan?: unknown };
  if (!envelope?.plan) {
    recordProtocolGenerationDiagnostic({
      source: 'rule-based',
      reason: 'ai-route-missing-plan',
    });
    console.error('[Rise] PersonalizationEngine: AI route response missing plan field — using fallback', JSON.stringify(envelope));
    return null;
  }

  const planCandidate = envelope.plan && typeof envelope.plan === 'object'
    ? { ...envelope.plan }
    : envelope.plan;
  if (planCandidate && typeof planCandidate === 'object') {
    delete (planCandidate as { uid?: unknown }).uid;
  }

  // Validate and stamp uid (device owns uid — never trusted from server)
  const validated = OperatingPlanSchema.omit({ uid: true }).safeParse(planCandidate);
  if (!validated.success) {
    recordProtocolGenerationDiagnostic({
      source: 'rule-based',
      reason: 'ai-plan-schema-validation-failed',
      details: validated.error.flatten(),
    });
    console.error(
      '[Rise] PersonalizationEngine: AI plan failed schema validation — using fallback:',
      JSON.stringify(validated.error.flatten()),
    );
    return null;
  }

  recordProtocolGenerationDiagnostic({ source: 'ai' });
  return { ...validated.data, uid };
}

// ─── Public entry point ───────────────────────────────────────────────────────

/**
 * Generates a morning plan for the given profile and check-in.
 *
 * Attempts AI generation first. Falls back to rule-based if the AI call
 * fails for any reason. Always returns a valid OperatingPlan.
 *
 * Writes the plan to PlanRepository before returning.
 */
export async function generateMorningPlan(
  profile: OnboardingProfile,
  checkIn: RawCheckIn,
  memory: MemorySummary | null = null,
): Promise<MorningPlanResult> {
  // Step 1 — interpret on-device (synchronous, no side effects)
  const { context, state } = interpret({
    checkIn,
    profile,
    memorySummary: memory,
    previousPlan: null,
  });

  const uid = checkIn.uid;

  // Step 2 — attempt AI generation
  let plan = await generatePlanViaAI(profile, context, state, memory, uid);
  let source: 'ai' | 'rule-based' = 'ai';

  // Step 3 — fallback to rule-based if AI failed
  if (!plan) {
    source = 'rule-based';
    const fallbackInput: PlanGenerationInput = { context, state, profile, memorySummary: memory };
    plan = generatePlan(fallbackInput);
    recordProtocolGenerationDiagnostic({
      source: 'rule-based',
      reason: 'local-fallback-generated',
      details: getLatestProtocolGenerationDiagnostic(),
    });

    if (__DEV__) {
      console.log('[Rise] PersonalizationEngine: using rule-based fallback plan');
    }
  } else {
    recordProtocolGenerationDiagnostic({ source: 'ai' });
    if (__DEV__) {
      console.log('[Rise] PersonalizationEngine: AI plan generated successfully');
    }
  }

  // Step 4 — persist to MMKV
  planRepository.savePlan(plan);
  localAnalyticsService.record('plan_generated', {
    source,
    operatingMode: plan.operatingMode,
    blockCount: plan.mainSequence.length,
  });

  // Step 5 — record the operating mode for on-device metrics (post-write)
  recordSession(state.mode);

  return { plan, context, state, source };
}

/**
 * Returns an existing plan for today from MMKV, or null.
 * Used by TodayScreen to avoid re-generating a plan that already exists.
 */
export function getTodayPlan(): OperatingPlan | null {
  return planRepository.getPlan(todayKey());
}

/**
 * Returns true if a plan has already been generated for today.
 * Used by TodayScreen routing logic.
 */
export function hasPlanForToday(): boolean {
  return planRepository.hasPlanForToday();
}
