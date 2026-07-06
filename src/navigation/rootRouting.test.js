const { resolveRootRoute } = require('./rootRouting');

describe('resolveRootRoute', () => {
  const completedUserProfile = {
    schemaVersion: '1.0',
    uid: 'uid-B',
    providers: ['apple'],
    onboardingCompleted: true,
    subscriptionTier: 'free',
    cohortId: 'B',
    createdAt: '2026-06-27T07:00:00.000Z',
  };

  const onboardingProfile = {
    schemaVersion: '2.0',
    uid: 'uid-B',
    createdAt: '2026-06-27T07:00:00.000Z',
    updatedAt: '2026-06-27T07:00:00.000Z',
    consentTimestamp: '2026-06-27T07:00:00.000Z',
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
    onboardingCompleted: true,
  };

  it('routes a signed-in fresh or wiped account with no onboarding profile to onboarding', () => {
    expect(resolveRootRoute({
      uid: 'uid-B',
      userProfile: null,
      onboardingProfile: null,
    })).toBe('/onboarding');
  });

  it('routes a signed-in account with only UserProfile to onboarding, not Today', () => {
    expect(resolveRootRoute({
      uid: 'uid-B',
      userProfile: completedUserProfile,
      onboardingProfile: null,
    })).toBe('/onboarding');
  });

  it('routes a signed-in completed account with onboarding profile to Today', () => {
    expect(resolveRootRoute({
      uid: 'uid-B',
      userProfile: completedUserProfile,
      onboardingProfile,
    })).toBe('/(app)/(tabs)/today');
  });
});
