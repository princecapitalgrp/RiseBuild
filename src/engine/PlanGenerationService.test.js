const { AgentInputSchema } = require('../agent/AgentInputSchema');
const { buildAgentInputPayload, generatePlan } = require('./PlanGenerationService');

function collectStringValues(value, acc = []) {
  if (typeof value === 'string') {
    acc.push(value);
    return acc;
  }
  if (Array.isArray(value)) {
    value.forEach(item => collectStringValues(item, acc));
    return acc;
  }
  if (value && typeof value === 'object') {
    Object.values(value).forEach(item => collectStringValues(item, acc));
  }
  return acc;
}

describe('buildAgentInputPayload', () => {
  it('maps stored onboarding answers to compact agent input without raw text leaks', () => {
    const profile = {
      archetype: 'Architect',
      seasonalFocus: 'Building',
      preferredDuration: 20,
      wakeTarget: '07:00',
      complexityTolerance: 'simple',
      needsRationale: true,
      pressureResponse: 'Push',
      theWeight: 'This raw named weight text is intentionally much longer than forty characters.',
      hardestMorningMoment: 'Getting out of bed before messages take over the morning.',
      existingRoutine: 'I scroll in bed, make coffee slowly, and lose the first hour.',
      dreamMorningRoutine: 'A raw aspirational morning text that should never leave device.',
      firstFifteen: 'orient',
      workspaceShape: 'designed',
      complimentResponse: 'hold',
      disruptionResponse: 'regrip',
      highStakesResponse: 'tighten',
      aheadAction: 'build',
      desiredState: 'MOMENTUM',
    };
    const context = {
      weightCategory: 'PROFESSIONAL',
      flags: ['HAS_TIME_SPECIFIC_WEIGHT'],
    };
    const state = {
      mode: 'HIGH_STAKES_DAY',
      pulseState: 'RUSHED',
      capacity: 0.6,
      availableWindow: 15,
    };

    const memorySummary = {
      stabilizers: ['category-label-that-is-way-too-long-and-must-be-truncated'],
      derailers: ['short_label'],
      tractionBuilders: [],
      reliableFirstMoves: [],
      highAccuracyPatterns: [],
      lowAccuracyPatterns: [],
      averageFollowThrough: 0.75,
      averageExecutionDepth: 0.5,
    };

    const payload = buildAgentInputPayload(profile, context, state, memorySummary);

    expect(payload).toEqual(expect.objectContaining({
      q3_first_15min: 'jumps_ahead',
      q4_workspace_10am: 'safe_mode',
      q5_compliment_response: 'as_planned',
      q6_disruption_response: 'protect',
      q7_high_stakes_response: 'cram',
      q8_ahead_action: 'pull_forward',
      weight_category: 'PROFESSIONAL',
      desired_state: 'MOMENTUM',
    }));

    const json = JSON.stringify(payload);
    expect(json).not.toContain('theWeight');
    expect(json).not.toContain('hardestMorningMoment');
    expect(json).not.toContain('existingRoutine');
    expect(json).not.toContain('This raw named weight');
    expect(json).not.toContain('Getting out of bed');
    expect(json).not.toContain('I scroll in bed');

    expect(collectStringValues(payload).filter(value => value.length > 40)).toEqual([]);
    expect(AgentInputSchema.safeParse(payload).success).toBe(true);
  });
});

describe('generatePlan differentiation', () => {
  const baseContext = {
    schemaVersion: '1.0',
    modelVersion: '1.0',
    sessionType: 'morning',
    interpretedAt: '2026-07-01T07:00:00.000Z',
    physiologicalState: {
      energy: 'MODERATE',
      stress: 'MODERATE',
      sleepQuality: 'ADEQUATE',
      overallReadiness: 'MODERATE',
    },
    emotionalTone: 'CALM',
    cognitiveLoad: 'MODERATE',
    commitmentProfile: {
      time: '09:00',
      type: 'SOLO_DEEP_WORK',
      leadTime: 60,
      stakes: 'LOW',
    },
    weightCategory: 'PROFESSIONAL',
    availableMinutes: 45,
    flags: [],
  };

  const baseState = {
    schemaVersion: '1.0',
    modelVersion: '1.0',
    sessionType: 'morning',
    mode: 'STEADY_EXECUTION',
    urgency: 'LOW',
    capacity: 0.7,
    confidence: 0.8,
    pulseState: 'NORMAL',
    availableWindow: 45,
    firstBlockOverride: 'ground',
    producedAt: '2026-07-01T07:00:00.000Z',
  };

  const baseProfile = {
    uid: 'uid-1',
    archetype: 'Architect',
    wakeTarget: '07:00',
    preferredDuration: 45,
    complexityTolerance: 'simple',
    pressureResponse: 'Push',
    needsRationale: true,
  };

  it('produces meaningfully different plans for different archetype and operating-state inputs', () => {
    const architectPlan = generatePlan({
      context: baseContext,
      state: baseState,
      profile: baseProfile,
      memorySummary: null,
    });

    const tideRecoveryPlan = generatePlan({
      context: {
        ...baseContext,
        physiologicalState: {
          energy: 'LOW',
          stress: 'HIGH',
          sleepQuality: 'POOR',
          overallReadiness: 'CHALLENGED',
        },
        flags: ['LOW_ENERGY', 'POOR_SLEEP'],
      },
      state: {
        ...baseState,
        mode: 'RECOVERY',
        urgency: 'MODERATE',
        capacity: 0.25,
        pulseState: 'HEAVY',
        firstBlockOverride: 'ignite',
      },
      profile: {
        ...baseProfile,
        archetype: 'Tide',
        pressureResponse: 'Pull',
      },
      memorySummary: null,
    });

    expect(architectPlan.planTitle).not.toBe(tideRecoveryPlan.planTitle);
    expect(architectPlan.openingLine).not.toBe(tideRecoveryPlan.openingLine);
    expect(architectPlan.mainSequence.map(step => step.title)).not.toEqual(
      tideRecoveryPlan.mainSequence.map(step => step.title),
    );
  });
});
