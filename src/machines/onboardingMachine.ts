/**
 * src/machines/onboardingMachine.ts
 *
 * XState v5 machine for the v2 onboarding flow — aligned verbatim to the recruitment
 * Google Form (17 questions, in form order).
 *
 * The six scenario questions (Q4–Q9) collect raw answers; on entry to archetypeReveal,
 * computeAndSaveArchetype derives the archetype 2×2 (weighted tally), classifies the
 * Q13 free text into DesiredCategory on-device, and derives the engine fields the form
 * no longer asks as enums (seasonalFocus, movementBaseline, preferredDuration).
 *
 * Form order:
 *   naturalTiredTime → bedTime → wakeTime
 *   → firstFifteen → workspaceShape → complimentResponse → disruptionResponse
 *   → highStakes → aheadOfSchedule
 *   → theWeight → weightUrgency → goals90Days → desiredFeeling → dreamMorningRoutine
 *   → availableTime → existingRoutine → hardestMoment
 *   → archetypeReveal → authGate → complete (final)
 *
 * Guards inspect the event PAYLOAD, not context. MMKV writes are synchronous assign actions.
 */

import { setup, assign } from 'xstate';
import type { SnapshotFrom } from 'xstate';
import type { OnboardingProfile } from '../../domain/types';
import { calculateArchetype } from '../domain/archetypes';
import {
  deriveAgency,
  derivePressure,
  deriveArchetypeConfidence,
  classifyDesiredState,
  deriveSeasonalFocus,
  deriveMovementBaseline,
  deriveAvailableMinutes,
  ONBOARDING_DEFAULTS,
} from '../domain/onboardingDerivation';
import { profileRepository } from '../repositories/ProfileRepository';
import { sessionRepository } from '../repositories/SessionRepository';

// ─── Types ────────────────────────────────────────────────────────────────────

export type OnboardingMachineContext = Partial<OnboardingProfile> & {
  authError?: string;
};

export type OnboardingMachineEvent =
  | { type: 'NEXT'; payload: Partial<OnboardingProfile> }
  | { type: 'BACK' }
  | { type: 'SKIP' }
  | { type: 'AUTH_COMPLETE'; uid: string }
  | { type: 'AUTH_FAILED'; error: string };

// ─── Step index map (form order) ────────────────────────────────────────────────

export const ONBOARDING_STEP_INDEX: Readonly<Record<string, number>> = {
  naturalTiredTime:    0,
  bedTime:             1,
  wakeTime:            2,
  firstFifteen:        3,
  workspaceShape:      4,
  complimentResponse:  5,
  disruptionResponse:  6,
  highStakes:          7,
  aheadOfSchedule:     8,
  theWeight:           9,
  weightUrgency:       10,
  goals90Days:         11,
  desiredFeeling:      12,
  dreamMorningRoutine: 13,
  availableTime:       14,
  existingRoutine:     15,
  hardestMoment:       16,
  archetypeReveal:     17,
  authGate:            18,
  complete:            19,
} as const;

const TIRED_TIMES = ['before_10pm', '10pm_midnight', 'midnight_2am', 'after_2am'];
const FIRST_FIFTEEN = ['jumps_ahead', 'needs_clear', 'steady', 'slow_heavy'];
const WORKSPACE = ['safe_mode', 'too_many_tabs', 'finish_then_next', 'buzz_refresh'];
const COMPLIMENT = ['as_planned', 'glad_noticed', 'know_better', 'got_lucky'];
const DISRUPTION = ['protect', 'find_later', 'wake_earlier', 'worth_it'];
const HIGH_STAKES = ['cram', 'step_away', 'reorganize', 'distract'];
const AHEAD = ['pull_forward', 'longer_break', 'redo', 'check_phone'];
const WEIGHT_URGENCY = ['48h_actionable', 'unresolvable', 'small_avoided', 'big_untouched'];
const AVAILABLE = ['under_30', '30_60', '60_90', 'over_90'];

const oneOf = (arr: string[], v: unknown): boolean => typeof v === 'string' && arr.includes(v);
const nullOrString = (v: unknown): boolean => v === null || typeof v === 'string';

// ─── Machine ──────────────────────────────────────────────────────────────────

export const onboardingMachine = setup({
  types: {
    context: {} as OnboardingMachineContext,
    events: {} as OnboardingMachineEvent,
    input: {} as Partial<OnboardingProfile> | undefined,
  },

  actions: {
    mergeAndSavePayload: assign(({ context, event }) => {
      if (event.type !== 'NEXT') return {};
      const updates = event.payload ?? {};
      sessionRepository.saveDraftSession({ ...context, ...updates });
      return updates;
    }),

    skipTheWeightAndSave: assign(({ context }) => {
      const updates = { theWeight: '' };
      sessionRepository.saveDraftSession({ ...context, ...updates });
      return updates;
    }),

    /**
     * On entry to archetypeReveal: derive the archetype 2×2 from the six scenario answers
     * (weighted tally), classify Q13 into DesiredCategory on-device, and derive the engine
     * fields the form no longer asks as enums.
     */
    computeAndSaveArchetype: assign(({ context }) => {
      const agencyStructure = deriveAgency(context);
      const pressureResponse = derivePressure(context);
      const { archetype, translation } = calculateArchetype({ agencyStructure, pressureResponse });
      const now = new Date().toISOString();
      const updates = {
        agencyStructure,
        pressureResponse,
        archetype,
        archetypeTranslation: translation,
        archetypeConfidence: deriveArchetypeConfidence(context),
        desiredState: classifyDesiredState(context.desiredMorningFeelingText),
        seasonalFocus: deriveSeasonalFocus(archetype),
        movementBaseline: deriveMovementBaseline(context.existingRoutine),
        preferredDuration: deriveAvailableMinutes(context.availableMorningTime),
        ...ONBOARDING_DEFAULTS,
        schemaVersion: '2.0' as const,
        createdAt: context.createdAt ?? now,
        updatedAt: now,
      };
      sessionRepository.saveDraftSession({ ...context, ...updates });
      return updates;
    }),

    saveOnboardingComplete: assign(({ context, event }) => {
      if (event.type !== 'AUTH_COMPLETE') return {};
      const now = new Date().toISOString();

      // A committed OnboardingProfile may already exist for this uid — e.g.
      // the user signed out and re-ran onboarding with the same email, then
      // hit auth/email-already-in-use and signed back into their existing
      // account (accountIsolationService.enforceForUid in handlePostAuth has
      // already switched the active namespace to this uid by the time this
      // action runs). Preserve that record as-is rather than overwriting it
      // with this session's fresh answers — no merge, no recompute. Session
      // bookkeeping (draft cleanup, first-session stamp) still needs to run
      // either way.
      const existingProfile = profileRepository.getOnboardingProfile();
      if (existingProfile) {
        sessionRepository.clearDraftSession();
        sessionRepository.recordFirstSessionIfNeeded();
        return { uid: event.uid, updatedAt: now };
      }

      const profile: OnboardingProfile = {
        schemaVersion: '2.0',
        uid: event.uid,
        createdAt: context.createdAt ?? now,
        updatedAt: now,
        consentTimestamp: sessionRepository.getConsentTimestamp() ?? now,
        wakeTarget: context.wakeTarget!,
        preferredDuration: context.preferredDuration!,
        movementBaseline: context.movementBaseline!,
        agencyStructure: context.agencyStructure!,
        pressureResponse: context.pressureResponse!,
        archetype: context.archetype!,
        archetypeTranslation: context.archetypeTranslation!,
        archetypeConfidence: context.archetypeConfidence!,
        complexityTolerance: context.complexityTolerance!,
        needsRationale: context.needsRationale!,
        overwhelmStyle: context.overwhelmStyle!,
        sensoryStyle: context.sensoryStyle!,
        theWeight: context.theWeight ?? '',
        weightProfile: context.weightProfile ?? null,
        seasonalFocus: context.seasonalFocus!,
        naturalTiredTime: context.naturalTiredTime ?? null,
        bedTime: context.bedTime ?? null,
        postWorkWorkoutMinutes: context.postWorkWorkoutMinutes ?? null,
        hardestMorningMoment: context.hardestMorningMoment ?? null,
        sleepMinimumHours: context.sleepMinimumHours ?? null,
        existingRoutine: context.existingRoutine ?? null,
        desiredState: context.desiredState ?? null,
        // v2 form-aligned raw answers
        firstFifteen: context.firstFifteen ?? null,
        workspaceShape: context.workspaceShape ?? null,
        complimentResponse: context.complimentResponse ?? null,
        disruptionResponse: context.disruptionResponse ?? null,
        highStakesResponse: context.highStakesResponse ?? null,
        aheadAction: context.aheadAction ?? null,
        weightUrgency: context.weightUrgency ?? null,
        goals90Days: context.goals90Days ?? null,
        desiredMorningFeelingText: context.desiredMorningFeelingText ?? null,
        dreamMorningRoutine: context.dreamMorningRoutine ?? null,
        availableMorningTime: context.availableMorningTime ?? null,
        wakeState: context.wakeState,
      };
      profileRepository.saveOnboardingProfile(profile);
      sessionRepository.clearDraftSession();
      sessionRepository.recordFirstSessionIfNeeded();
      return { uid: event.uid, updatedAt: now };
    }),

    recordAuthError: assign(({ event }) => {
      if (event.type !== 'AUTH_FAILED') return {};
      return { authError: event.error };
    }),

    clearAuthError: assign(() => ({ authError: undefined as string | undefined })),
  },

  guards: {
    hasTiredTime: ({ event }) => event.type === 'NEXT' && oneOf(TIRED_TIMES, event.payload?.naturalTiredTime),
    hasBedTime: ({ event }) =>
      event.type === 'NEXT' && typeof event.payload?.bedTime === 'string' && event.payload.bedTime.trim().length > 0,
    hasWakeTarget: ({ event }) =>
      event.type === 'NEXT' && typeof event.payload?.wakeTarget === 'string' && event.payload.wakeTarget.trim().length > 0,
    hasFirstFifteen: ({ event }) => event.type === 'NEXT' && oneOf(FIRST_FIFTEEN, event.payload?.firstFifteen),
    hasWorkspaceShape: ({ event }) => event.type === 'NEXT' && oneOf(WORKSPACE, event.payload?.workspaceShape),
    hasComplimentResponse: ({ event }) => event.type === 'NEXT' && oneOf(COMPLIMENT, event.payload?.complimentResponse),
    hasDisruptionResponse: ({ event }) => event.type === 'NEXT' && oneOf(DISRUPTION, event.payload?.disruptionResponse),
    hasHighStakes: ({ event }) => event.type === 'NEXT' && oneOf(HIGH_STAKES, event.payload?.highStakesResponse),
    hasAheadAction: ({ event }) => event.type === 'NEXT' && oneOf(AHEAD, event.payload?.aheadAction),
    hasWeightUrgency: ({ event }) => event.type === 'NEXT' && oneOf(WEIGHT_URGENCY, event.payload?.weightUrgency),
    hasAvailableTime: ({ event }) => event.type === 'NEXT' && oneOf(AVAILABLE, event.payload?.availableMorningTime),
    hasGoals90Days: ({ event }) => event.type === 'NEXT' && nullOrString(event.payload?.goals90Days),
    hasDesiredFeeling: ({ event }) => event.type === 'NEXT' && nullOrString(event.payload?.desiredMorningFeelingText),
    hasDreamMorningRoutine: ({ event }) => event.type === 'NEXT' && nullOrString(event.payload?.dreamMorningRoutine),
    hasExistingRoutine: ({ event }) => event.type === 'NEXT' && nullOrString(event.payload?.existingRoutine),
    hasHardestMoment: ({ event }) => event.type === 'NEXT' && nullOrString(event.payload?.hardestMorningMoment),
  },
}).createMachine({
  id: 'onboarding',
  initial: 'naturalTiredTime',

  context: ({ input }) => ({
    naturalTiredTime: null,
    bedTime: null,
    postWorkWorkoutMinutes: null,
    hardestMorningMoment: null,
    sleepMinimumHours: null,
    existingRoutine: null,
    desiredState: null,
    firstFifteen: null,
    workspaceShape: null,
    complimentResponse: null,
    disruptionResponse: null,
    highStakesResponse: null,
    aheadAction: null,
    weightUrgency: null,
    goals90Days: null,
    desiredMorningFeelingText: null,
    dreamMorningRoutine: null,
    availableMorningTime: null,
    ...(input ?? {}),
  }),

  states: {
    naturalTiredTime: {
      on: { NEXT: { guard: 'hasTiredTime', actions: 'mergeAndSavePayload', target: 'bedTime' } },
    },
    bedTime: {
      on: {
        NEXT: { guard: 'hasBedTime', actions: 'mergeAndSavePayload', target: 'wakeTime' },
        BACK: { target: 'naturalTiredTime' },
      },
    },
    wakeTime: {
      on: {
        NEXT: { guard: 'hasWakeTarget', actions: 'mergeAndSavePayload', target: 'firstFifteen' },
        BACK: { target: 'bedTime' },
      },
    },

    // ── Scenarios (derive archetype) ────────────────────────────────────────
    firstFifteen: {
      on: {
        NEXT: { guard: 'hasFirstFifteen', actions: 'mergeAndSavePayload', target: 'workspaceShape' },
        BACK: { target: 'wakeTime' },
      },
    },
    workspaceShape: {
      on: {
        NEXT: { guard: 'hasWorkspaceShape', actions: 'mergeAndSavePayload', target: 'complimentResponse' },
        BACK: { target: 'firstFifteen' },
      },
    },
    complimentResponse: {
      on: {
        NEXT: { guard: 'hasComplimentResponse', actions: 'mergeAndSavePayload', target: 'disruptionResponse' },
        BACK: { target: 'workspaceShape' },
      },
    },
    disruptionResponse: {
      on: {
        NEXT: { guard: 'hasDisruptionResponse', actions: 'mergeAndSavePayload', target: 'highStakes' },
        BACK: { target: 'complimentResponse' },
      },
    },
    highStakes: {
      on: {
        NEXT: { guard: 'hasHighStakes', actions: 'mergeAndSavePayload', target: 'aheadOfSchedule' },
        BACK: { target: 'disruptionResponse' },
      },
    },
    aheadOfSchedule: {
      on: {
        NEXT: { guard: 'hasAheadAction', actions: 'mergeAndSavePayload', target: 'theWeight' },
        BACK: { target: 'highStakes' },
      },
    },

    // ── Weight + direction ──────────────────────────────────────────────────
    theWeight: {
      on: {
        NEXT: { actions: 'mergeAndSavePayload', target: 'weightUrgency' },
        SKIP: { actions: 'skipTheWeightAndSave', target: 'weightUrgency' },
        BACK: { target: 'aheadOfSchedule' },
      },
    },
    weightUrgency: {
      on: {
        NEXT: { guard: 'hasWeightUrgency', actions: 'mergeAndSavePayload', target: 'goals90Days' },
        BACK: { target: 'theWeight' },
      },
    },
    goals90Days: {
      on: {
        NEXT: { guard: 'hasGoals90Days', actions: 'mergeAndSavePayload', target: 'desiredFeeling' },
        BACK: { target: 'weightUrgency' },
      },
    },
    desiredFeeling: {
      on: {
        NEXT: { guard: 'hasDesiredFeeling', actions: 'mergeAndSavePayload', target: 'dreamMorningRoutine' },
        BACK: { target: 'goals90Days' },
      },
    },
    dreamMorningRoutine: {
      on: {
        NEXT: { guard: 'hasDreamMorningRoutine', actions: 'mergeAndSavePayload', target: 'availableTime' },
        BACK: { target: 'desiredFeeling' },
      },
    },

    // ── Existing morning ────────────────────────────────────────────────────
    availableTime: {
      on: {
        NEXT: { guard: 'hasAvailableTime', actions: 'mergeAndSavePayload', target: 'existingRoutine' },
        BACK: { target: 'dreamMorningRoutine' },
      },
    },
    existingRoutine: {
      on: {
        NEXT: { guard: 'hasExistingRoutine', actions: 'mergeAndSavePayload', target: 'hardestMoment' },
        BACK: { target: 'availableTime' },
      },
    },
    hardestMoment: {
      on: {
        NEXT: { guard: 'hasHardestMoment', actions: 'mergeAndSavePayload', target: 'archetypeReveal' },
        BACK: { target: 'existingRoutine' },
      },
    },

    // ── Result screens ──────────────────────────────────────────────────────
    archetypeReveal: {
      entry: 'computeAndSaveArchetype',
      on: { NEXT: { target: 'authGate' } },
    },
    authGate: {
      on: {
        AUTH_COMPLETE: { actions: 'saveOnboardingComplete', target: 'complete' },
        AUTH_FAILED: { actions: 'recordAuthError' },
        NEXT: { actions: 'clearAuthError' },
      },
    },
    complete: { type: 'final' },
  },
});

export type OnboardingSnapshot = SnapshotFrom<typeof onboardingMachine>;
