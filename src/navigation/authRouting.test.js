const { resolveAuthRoute } = require('./authRouting');

describe('resolveAuthRoute', () => {
  it('routes to onboarding instead of a dead-end auth screen when no onboarding profile exists', () => {
    expect(resolveAuthRoute(null)).toBe('/onboarding');
  });

  it('keeps users with an onboarding profile on the auth gate', () => {
    expect(resolveAuthRoute({ uid: 'uid-1' })).toBe('auth_gate');
  });
});

