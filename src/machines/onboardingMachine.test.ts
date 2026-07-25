jest.mock('../repositories/ProfileRepository', () => ({
  profileRepository: {
    getOnboardingProfile: jest.fn(),
    saveOnboardingProfile: jest.fn(),
  },
}));

jest.mock('../repositories/SessionRepository', () => ({
  sessionRepository: {
    saveDraftSession: jest.fn(),
    clearDraftSession: jest.fn(),
    recordFirstSessionIfNeeded: jest.fn(),
    getConsentTimestamp: jest.fn(() => '2026-01-01T00:00:00.000Z'),
  },
}));

import { createActor } from 'xstate';
import { onboardingMachine } from './onboardingMachine';

const { profileRepository } = require('../repositories/ProfileRepository');
const { sessionRepository } = require('../repositories/SessionRepository');

/**
 * Drives a fresh actor from its initial state through every question to
 * 'authGate', using the same guard-satisfying payload shapes as
 * OnboardingFlow.tsx's own fast-forward restore logic (STEP_TRANSITIONS).
 * Not imported from there directly — that array isn't exported, and this
 * test intentionally exercises the machine's real transitions/guards rather
 * than a shortcut.
 */
function driveToAuthGate() {
  const actor = createActor(onboardingMachine, { input: {} });
  actor.start();

  actor.send({ type: 'NEXT', payload: { naturalTiredTime: 'before_10pm' } });
  actor.send({ type: 'NEXT', payload: { bedTime: '22:30' } });
  actor.send({ type: 'NEXT', payload: { wakeTarget: '06:30' } });
  actor.send({ type: 'NEXT', payload: { firstFifteen: 'jumps_ahead' } });
  actor.send({ type: 'NEXT', payload: { workspaceShape: 'safe_mode' } });
  actor.send({ type: 'NEXT', payload: { complimentResponse: 'as_planned' } });
  actor.send({ type: 'NEXT', payload: { disruptionResponse: 'protect' } });
  actor.send({ type: 'NEXT', payload: { highStakesResponse: 'step_away' } });
  actor.send({ type: 'NEXT', payload: { aheadAction: 'pull_forward' } });
  actor.send({ type: 'SKIP' }); // theWeight
  actor.send({ type: 'NEXT', payload: { weightUrgency: '48h_actionable' } });
  actor.send({ type: 'NEXT', payload: { goals90Days: null } });
  actor.send({ type: 'NEXT', payload: { desiredMorningFeelingText: null } });
  actor.send({ type: 'NEXT', payload: { dreamMorningRoutine: null } });
  actor.send({ type: 'NEXT', payload: { availableMorningTime: 'under_30' } });
  actor.send({ type: 'NEXT', payload: { existingRoutine: null } });
  actor.send({ type: 'NEXT', payload: { hardestMorningMoment: null } }); // → archetypeReveal
  actor.send({ type: 'NEXT', payload: {} }); // archetypeReveal → authGate

  expect(actor.getSnapshot().value).toBe('authGate');
  return actor;
}

describe('onboardingMachine — saveOnboardingComplete', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('no existing OnboardingProfile: writes a full fresh profile (unchanged behavior)', () => {
    profileRepository.getOnboardingProfile.mockReturnValue(null);
    const actor = driveToAuthGate();

    actor.send({ type: 'AUTH_COMPLETE', uid: 'uid-new' });

    expect(profileRepository.saveOnboardingProfile).toHaveBeenCalledTimes(1);
    const saved = profileRepository.saveOnboardingProfile.mock.calls[0][0];
    expect(saved.uid).toBe('uid-new');
    expect(saved.archetype).toBeTruthy();
    expect(sessionRepository.clearDraftSession).toHaveBeenCalledTimes(1);
    expect(sessionRepository.recordFirstSessionIfNeeded).toHaveBeenCalledTimes(1);
    expect(actor.getSnapshot().value).toBe('complete');
  });

  it('existing OnboardingProfile present: leaves it completely unchanged, regardless of this session\'s context', () => {
    const existing = {
      schemaVersion: '2.0',
      uid: 'uid-returning',
      createdAt: '2024-01-01T00:00:00.000Z',
      updatedAt: '2024-01-01T00:00:00.000Z',
      consentTimestamp: '2024-01-01T00:00:00.000Z',
      wakeTarget: '05:00',
      preferredDuration: 45,
      movementBaseline: 'high',
      agencyStructure: 'Author',
      pressureResponse: 'Push',
      archetype: 'Architect',
      archetypeTranslation: 'original translation',
      archetypeConfidence: 0.9,
      complexityTolerance: 'layered',
      needsRationale: true,
      overwhelmStyle: 'contain',
      sensoryStyle: 'quiet',
      theWeight: 'original weight text',
      weightProfile: null,
      seasonalFocus: 'Building',
      naturalTiredTime: 'before_10pm',
      bedTime: '21:00',
      postWorkWorkoutMinutes: null,
      hardestMorningMoment: null,
      sleepMinimumHours: null,
      existingRoutine: null,
      desiredState: null,
      firstFifteen: 'jumps_ahead',
      workspaceShape: 'safe_mode',
      complimentResponse: 'as_planned',
      disruptionResponse: 'protect',
      highStakesResponse: 'step_away',
      aheadAction: 'pull_forward',
      weightUrgency: '48h_actionable',
      goals90Days: null,
      desiredMorningFeelingText: null,
      dreamMorningRoutine: null,
      availableMorningTime: 'under_30',
    };
    profileRepository.getOnboardingProfile.mockReturnValue(existing);

    // Drive an entirely fresh session with DIFFERENT answers than `existing`,
    // to prove the old record survives regardless of this session's context.
    const actor = driveToAuthGate();
    actor.send({ type: 'AUTH_COMPLETE', uid: 'uid-returning' });

    expect(profileRepository.saveOnboardingProfile).not.toHaveBeenCalled();
    // Session bookkeeping must still run even when the write is skipped.
    expect(sessionRepository.clearDraftSession).toHaveBeenCalledTimes(1);
    expect(sessionRepository.recordFirstSessionIfNeeded).toHaveBeenCalledTimes(1);
    expect(actor.getSnapshot().value).toBe('complete');
  });
});

export {};
