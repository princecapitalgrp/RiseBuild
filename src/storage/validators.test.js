const { OnboardingProfileSchema, ReflectionSchema, WeightProfileSchema, validateAndParse } = require('./validators');

describe('WeightProfileSchema', () => {
  const item = {
    domain: 'work',
    horizon: 'near',
    valence: 'mixed',
  };

  it('accepts internally consistent structured weight profiles', () => {
    const result = WeightProfileSchema.safeParse({
      domains: ['work', 'money', 'home'],
      domainCount: 3,
      primary: item,
      heaviest: { ...item, domain: 'money', valence: 'dread' },
      loadShape: 'moderate',
    });

    expect(result.success).toBe(true);
  });

  it('rejects mismatched domain counts and load shape', () => {
    const mismatchedCount = WeightProfileSchema.safeParse({
      domains: ['work', 'money'],
      domainCount: 3,
      primary: item,
      heaviest: item,
      loadShape: 'narrow',
    });

    const mismatchedShape = WeightProfileSchema.safeParse({
      domains: ['work', 'money', 'home', 'school', 'documents'],
      domainCount: 5,
      primary: item,
      heaviest: item,
      loadShape: 'moderate',
    });

    expect(mismatchedCount.success).toBe(false);
    expect(mismatchedShape.success).toBe(false);
  });
});

describe('OnboardingProfileSchema onboarding v2 fields', () => {
  const baseProfile = {
    schemaVersion: '2.0',
    uid: 'user-1',
    createdAt: '2026-06-19T07:00:00.000Z',
    updatedAt: '2026-06-19T07:00:00.000Z',
    consentTimestamp: '2026-06-19T07:00:00.000Z',
    wakeTarget: '07:00',
    preferredDuration: 30,
    movementBaseline: 'occasional',
    agencyStructure: 'Author',
    pressureResponse: 'Push',
    archetype: 'Architect',
    archetypeTranslation: 'Structure helps.',
    archetypeConfidence: 0.85,
    complexityTolerance: 'simple',
    needsRationale: true,
    overwhelmStyle: 'reduction',
    sensoryStyle: 'quiet',
    theWeight: '',
    weightProfile: null,
    seasonalFocus: 'Building',
  };

  it('accepts nullable 17-question onboarding fields', () => {
    const result = OnboardingProfileSchema.safeParse({
      ...baseProfile,
      naturalTiredTime: null,
      bedTime: null,
      postWorkWorkoutMinutes: null,
      hardestMorningMoment: null,
      sleepMinimumHours: null,
      existingRoutine: null,
      desiredState: null,
    });

    expect(result.success).toBe(true);
  });

  it('rejects invalid desired state values', () => {
    const result = OnboardingProfileSchema.safeParse({
      ...baseProfile,
      naturalTiredTime: null,
      bedTime: null,
      postWorkWorkoutMinutes: null,
      hardestMorningMoment: null,
      sleepMinimumHours: null,
      existingRoutine: null,
      desiredState: 'ENERGY',
    });

    expect(result.success).toBe(false);
  });
});

describe('ReflectionSchema', () => {
  it('accepts did_not_follow as a distinct followedSequence execution signal', () => {
    const result = ReflectionSchema.safeParse({
      schemaVersion: '1.0',
      sessionType: 'morning',
      uid: 'user-1',
      planId: 'plan-1',
      date: '2026-06-27',
      feltAccurate: 3,
      followedSequence: 'did_not_follow',
      createdAt: '2026-06-27T07:00:00.000Z',
    });

    expect(result.success).toBe(true);
  });
});

describe('validateAndParse — unconditional failure logging', () => {
  it('logs the key and structured Zod error via console.error regardless of __DEV__', () => {
    const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});

    const result = validateAndParse(
      OnboardingProfileSchema,
      { schemaVersion: '2.0' }, // missing every other required field
      'solis.profile.onboarding',
    );

    expect(result).toBeNull();
    expect(errorSpy).toHaveBeenCalledTimes(1);
    const [message, payload] = errorSpy.mock.calls[0];
    expect(message).toContain('Storage validation failed for key "solis.profile.onboarding"');
    expect(payload).toContain('fieldErrors');

    errorSpy.mockRestore();
  });

  it('does not log anything on successful validation', () => {
    const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    const item = { domain: 'work', horizon: 'near', valence: 'mixed' };

    const result = validateAndParse(
      WeightProfileSchema,
      {
        domains: ['work', 'money', 'home'],
        domainCount: 3,
        primary: item,
        heaviest: { ...item, domain: 'money', valence: 'dread' },
        loadShape: 'moderate',
      },
      'irrelevant-key',
    );

    expect(result).not.toBeNull();
    expect(errorSpy).not.toHaveBeenCalled();
    errorSpy.mockRestore();
  });
});
