const { interpret } = require('./InterpretationService');

function makeCheckIn(overrides = {}) {
  return {
    schemaVersion: '1.0',
    sessionType: 'morning',
    uid: 'uid-123',
    date: '2026-06-30',
    energy: 3,
    stress: 3,
    sleepQuality: 3,
    availableMinutes: 45,
    mood: '',
    firstCommitment: {
      time: '09:00',
      type: 'SOLO_DEEP_WORK',
      leadTimeMinutes: 60,
    },
    updatedWeight: '',
    voiceTranscriptPresent: false,
    createdAt: '2026-06-30T07:00:00.000Z',
    ...overrides,
  };
}

function makeProfile(overrides = {}) {
  return {
    schemaVersion: '2.0',
    uid: 'uid-123',
    createdAt: '2026-06-30T06:00:00.000Z',
    updatedAt: '2026-06-30T06:00:00.000Z',
    consentTimestamp: '2026-06-30T06:00:00.000Z',
    wakeTarget: '07:00',
    preferredDuration: 15,
    movementBaseline: 'occasional',
    agencyStructure: 'Author',
    pressureResponse: 'Push',
    archetype: 'Architect',
    archetypeTranslation: 'Architect',
    archetypeConfidence: 0.8,
    complexityTolerance: 'simple',
    needsRationale: true,
    overwhelmStyle: 'reduction',
    sensoryStyle: 'quiet',
    theWeight: '',
    weightProfile: null,
    seasonalFocus: 'Building',
    naturalTiredTime: null,
    bedTime: null,
    postWorkWorkoutMinutes: null,
    hardestMorningMoment: null,
    sleepMinimumHours: null,
    existingRoutine: null,
    desiredState: 'CLARITY',
    firstFifteen: 'jumps_ahead',
    workspaceShape: 'safe_mode',
    complimentResponse: 'as_planned',
    disruptionResponse: 'protect',
    highStakesResponse: 'cram',
    aheadAction: 'pull_forward',
    weightUrgency: null,
    goals90Days: null,
    desiredMorningFeelingText: null,
    dreamMorningRoutine: null,
    availableMorningTime: '30_60',
    ...overrides,
  };
}

describe('interpret', () => {
  it('uses the current check-in window even when it exceeds the onboarding preference', () => {
    const { state } = interpret({
      checkIn: makeCheckIn({ availableMinutes: 60 }),
      profile: makeProfile({ preferredDuration: 15 }),
      memorySummary: null,
      previousPlan: null,
    });

    expect(state.availableWindow).toBe(60);
  });

  it('falls back to the onboarding preference when the check-in window is absent', () => {
    const { state } = interpret({
      checkIn: makeCheckIn({ availableMinutes: 0 }),
      profile: makeProfile({ preferredDuration: 45 }),
      memorySummary: null,
      previousPlan: null,
    });

    expect(state.availableWindow).toBe(45);
  });
});
