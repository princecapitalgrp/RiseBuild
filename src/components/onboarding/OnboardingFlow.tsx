/**
 * src/components/onboarding/OnboardingFlow.tsx
 *
 * Root coordinator for the onboarding experience (v2 — 17 questions, form order).
 * Mounts inside app/onboarding/index.tsx.
 *
 * - Detects/restores a mid-onboarding draft after app purge (synchronous fast-forward)
 * - Manages the XState machine, persists step index to MMKV on every transition
 * - Routes to the correct step by machine state; notifies parent on completion
 *
 * Most steps render through two generics: ScenarioStep (multiple choice) and TextStep
 * (free text, with the keyboard-dismiss fix). BedTime/WakeTime are dedicated time inputs.
 */

import React, { useEffect, useMemo, useState } from 'react';
import { View, StyleSheet } from 'react-native';
import { useMachine } from '@xstate/react';
import { createActor } from 'xstate';

import {
  onboardingMachine,
  ONBOARDING_STEP_INDEX,
  type OnboardingMachineContext,
  type OnboardingMachineEvent,
} from '../../machines/onboardingMachine';
import { ScenarioStep } from './steps/ScenarioStep';
import { SCENARIO_CONFIGS } from './steps/scenarioConfigs';
import { TextStep } from './steps/TextStep';
import { TEXT_CONFIGS } from './steps/textConfigs';
import { BedTimeStep } from './steps/BedTimeStep';
import { WakeTimeStep } from './steps/WakeTimeStep';
import { ArchetypeRevealScreen } from '../../screens/onboarding/ArchetypeRevealScreen';
import { AuthGateScreen } from '../../screens/onboarding/AuthGateScreen';
import { ResumeOnboardingScreen } from '../../screens/onboarding/ResumeOnboardingScreen';
import { sessionRepository } from '../../repositories/SessionRepository';
import type { OnboardingProfile } from '../../../domain/types';
import { PaletteB } from '../../design/tokens';

// ─── Step component props interface ───────────────────────────────────────────

export interface StepProps {
  context: OnboardingMachineContext;
  onNext: (payload: Partial<OnboardingProfile>) => void;
  onBack: () => void;
}

// ─── Fast-forward transition map ──────────────────────────────────────────────
// Index i = the event to advance FROM step[i] TO step[i+1]. Order MUST match
// ONBOARDING_STEP_INDEX in onboardingMachine.ts.

type ForwardEvent = OnboardingMachineEvent & { type: 'NEXT' | 'SKIP' };

const STEP_TRANSITIONS: ReadonlyArray<(ctx: Partial<OnboardingProfile>) => ForwardEvent> = [
  (ctx) => ({ type: 'NEXT', payload: { naturalTiredTime: ctx.naturalTiredTime } }),         // 0 naturalTiredTime → bedTime
  (ctx) => ({ type: 'NEXT', payload: { bedTime: ctx.bedTime ?? null } }),                    // 1 bedTime → wakeTime
  (ctx) => ({ type: 'NEXT', payload: { wakeTarget: ctx.wakeTarget } }),                      // 2 wakeTime → firstFifteen
  (ctx) => ({ type: 'NEXT', payload: { firstFifteen: ctx.firstFifteen } }),                  // 3
  (ctx) => ({ type: 'NEXT', payload: { workspaceShape: ctx.workspaceShape } }),              // 4
  (ctx) => ({ type: 'NEXT', payload: { complimentResponse: ctx.complimentResponse } }),      // 5
  (ctx) => ({ type: 'NEXT', payload: { disruptionResponse: ctx.disruptionResponse } }),      // 6
  (ctx) => ({ type: 'NEXT', payload: { highStakesResponse: ctx.highStakesResponse } }),      // 7
  (ctx) => ({ type: 'NEXT', payload: { aheadAction: ctx.aheadAction } }),                    // 8 aheadOfSchedule → theWeight
  (ctx) => ctx.theWeight === undefined || ctx.theWeight === ''                               // 9 theWeight → weightUrgency
    ? { type: 'SKIP' }
    : { type: 'NEXT', payload: { theWeight: ctx.theWeight } },
  (ctx) => ({ type: 'NEXT', payload: { weightUrgency: ctx.weightUrgency } }),                // 10
  (ctx) => ({ type: 'NEXT', payload: { goals90Days: ctx.goals90Days ?? null } }),            // 11
  (ctx) => ({ type: 'NEXT', payload: { desiredMorningFeelingText: ctx.desiredMorningFeelingText ?? null } }), // 12
  (ctx) => ({ type: 'NEXT', payload: { dreamMorningRoutine: ctx.dreamMorningRoutine ?? null } }), // 13
  (ctx) => ({ type: 'NEXT', payload: { availableMorningTime: ctx.availableMorningTime } }),  // 14 availableTime → existingRoutine
  (ctx) => ({ type: 'NEXT', payload: { existingRoutine: ctx.existingRoutine ?? null } }),    // 15
  (ctx) => ({ type: 'NEXT', payload: { hardestMorningMoment: ctx.hardestMorningMoment ?? null } }), // 16 hardestMoment → archetypeReveal
  (_ctx) => ({ type: 'NEXT', payload: {} }),                                                 // 17 archetypeReveal → authGate
];

// ─── Progress bar ───────────────────────────────────────────────────────────────

function ProgressBar({ current, total }: { current: number; total: number }) {
  const pct = Math.min(1, Math.max(0, current / total));
  return (
    <View style={progressStyles.track}>
      <View style={[progressStyles.fill, { flex: pct }]} />
      <View style={{ flex: 1 - pct }} />
    </View>
  );
}

const progressStyles = StyleSheet.create({
  track: {
    height: 2,
    flexDirection: 'row',
    backgroundColor: PaletteB.dustyLinen,
    marginHorizontal: 24,
    marginTop: 12,
  },
  fill: { backgroundColor: PaletteB.dawnGold },
});

// ─── Component ────────────────────────────────────────────────────────────────

interface OnboardingFlowProps {
  onComplete?: () => void;
}

type ResumeDecision = 'continue' | 'fresh';

/**
 * Root of OnboardingFlow. Resolves whether a pending draft should be silently
 * treated as fresh (none present, or stale >24h — see isDraftStale()), or
 * needs an explicit user decision via ResumeOnboardingScreen before anything
 * touches the saved draft/step index. Only once a decision is known does the
 * real question flow (OnboardingQuestionsFlow) mount — this avoids ever
 * creating the xstate machine with draft-derived input before the user has
 * actually agreed to resume it.
 */
export function OnboardingFlow({ onComplete }: OnboardingFlowProps) {
  const [decision, setDecision] = useState<ResumeDecision | null>(() => {
    const hasPending = sessionRepository.hasPendingOnboarding();
    if (!hasPending) return 'fresh';

    if (sessionRepository.isDraftStale()) {
      // Abandoned — clear silently, no interstitial, treat as brand new.
      sessionRepository.clearDraftSession();
      return 'fresh';
    }

    return null; // pending and not stale — ask the user
  });

  if (decision === null) {
    return (
      <ResumeOnboardingScreen
        savedAt={sessionRepository.getDraftSavedAt()}
        onContinue={() => setDecision('continue')}
        onStartFresh={() => {
          sessionRepository.clearDraftSession();
          setDecision('fresh');
        }}
      />
    );
  }

  return <OnboardingQuestionsFlow decision={decision} onComplete={onComplete} />;
}

interface OnboardingQuestionsFlowProps {
  decision: ResumeDecision;
  onComplete?: () => void;
}

function OnboardingQuestionsFlow({ decision, onComplete }: OnboardingQuestionsFlowProps) {

  const { restoredSnapshot, initialInput } = useMemo(() => {
    if (decision !== 'continue') {
      return { restoredSnapshot: undefined, initialInput: {} as Partial<OnboardingProfile> };
    }

    const savedDraft = sessionRepository.getDraftSession() ?? {};
    const savedStepIndex = sessionRepository.getCurrentOnboardingStep();

    if (savedStepIndex === 0) {
      return { restoredSnapshot: undefined, initialInput: savedDraft };
    }

    const tempActor = createActor(onboardingMachine, { input: savedDraft });
    tempActor.start();

    const transitionCount = Math.min(savedStepIndex, STEP_TRANSITIONS.length);
    for (let i = 0; i < transitionCount; i++) {
      tempActor.send(STEP_TRANSITIONS[i](savedDraft));
    }

    const snapshot = tempActor.getSnapshot();
    tempActor.stop();

    return { restoredSnapshot: snapshot, initialInput: savedDraft };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps — intentionally mount-only; this component only mounts once `decision` is already resolved

  const [state, send] = useMachine(onboardingMachine, {
    input: initialInput,
    ...(restoredSnapshot ? { snapshot: restoredSnapshot } : {}),
  });

  useEffect(() => {
    const stateName = typeof state.value === 'string' ? state.value : String(state.value);
    const index = ONBOARDING_STEP_INDEX[stateName];
    if (index !== undefined) {
      sessionRepository.setCurrentOnboardingStep(index);
    }
  }, [state.value]);

  useEffect(() => {
    if (state.matches('complete')) {
      onComplete?.();
    }
  }, [state, onComplete]);

  const stateValue = typeof state.value === 'string' ? state.value : '';

  if (stateValue === 'archetypeReveal') {
    return (
      <ArchetypeRevealScreen
        context={state.context}
        onContinue={() => send({ type: 'NEXT', payload: {} })}
      />
    );
  }

  if (stateValue === 'authGate') {
    return (
      <AuthGateScreen
        context={state.context}
        authError={state.context.authError}
        onAuthComplete={(uid: string) => send({ type: 'AUTH_COMPLETE', uid })}
        onAuthFailed={(error: string) => send({ type: 'AUTH_FAILED', error })}
      />
    );
  }

  if (stateValue === 'complete') {
    return null;
  }

  const TOTAL_QUESTION_STEPS = 17;
  const currentStepIndex = ONBOARDING_STEP_INDEX[stateValue] ?? 0;

  const stepProps: StepProps = {
    context: state.context,
    onNext: (payload) => send({ type: 'NEXT', payload }),
    onBack: () => send({ type: 'BACK' }),
  };

  const scenarioConfig = SCENARIO_CONFIGS[stateValue];
  const textConfig = TEXT_CONFIGS[stateValue];

  return (
    <View style={styles.root}>
      <ProgressBar current={currentStepIndex + 1} total={TOTAL_QUESTION_STEPS} />
      <View style={styles.stepContainer}>
        {/* key={stateValue} remounts per question, so each step has isolated input state
            initialised from its OWN field — no bleed between questions. */}
        {stateValue === 'bedTime' && <BedTimeStep key={stateValue} {...stepProps} />}
        {stateValue === 'wakeTime' && <WakeTimeStep key={stateValue} {...stepProps} />}
        {scenarioConfig && <ScenarioStep key={stateValue} {...stepProps} config={scenarioConfig} />}
        {textConfig && (
          <TextStep
            key={stateValue}
            {...stepProps}
            config={textConfig}
            onSkip={stateValue === 'theWeight' ? () => send({ type: 'SKIP' }) : undefined}
          />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: PaletteB.warmCream },
  stepContainer: { flex: 1 },
});
