jest.mock('../../repositories/ProfileRepository', () => ({
  profileRepository: {
    saveUserProfile: jest.fn(),
    saveOnboardingProfile: jest.fn(),
    getUserProfile: jest.fn(() => null),
  },
}));

jest.mock('../../repositories/SessionRepository', () => ({
  sessionRepository: {
    clearDraftSession: jest.fn(),
    recordFirstSessionIfNeeded: jest.fn(),
  },
}));

jest.mock('../../services/NotificationService', () => ({
  notificationService: {
    requestPermissions: jest.fn(),
    reconcile: jest.fn(),
  },
}));

jest.mock('../../services/LocalAnalyticsService', () => ({
  localAnalyticsService: {
    record: jest.fn(),
  },
}));

jest.mock('../../auth/resolveCohortId', () => ({
  resolveCohortId: jest.fn(() => 'B'),
}));

jest.mock('../../services/AuthService', () => ({
  signInWithApple: jest.fn(),
  signInWithGoogle: jest.fn(),
  createEmailAccount: jest.fn(),
  signInWithEmail: jest.fn(),
}));

jest.mock('../../services/AccountIsolationService', () => ({
  accountIsolationService: {
    enforceForUid: jest.fn(),
  },
}));

const { handlePostAuth } = require('./AuthGateScreen');
const { profileRepository } = require('../../repositories/ProfileRepository');
const { accountIsolationService } = require('../../services/AccountIsolationService');

describe('handlePostAuth', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('activates the signed-in namespace before profile and onboarding completion writes', async () => {
    const calls: string[] = [];
    accountIsolationService.enforceForUid.mockImplementation(() => {
      calls.push('isolation');
      return true;
    });
    profileRepository.saveUserProfile.mockImplementation(() => {
      calls.push('save-user-profile');
    });
    profileRepository.saveOnboardingProfile.mockImplementation(() => {
      calls.push('save-onboarding-profile');
    });

    await handlePostAuth(
      'uid-B',
      'apple',
      null,
      {},
      () => {
        profileRepository.saveOnboardingProfile({});
      },
    );

    expect(accountIsolationService.enforceForUid).toHaveBeenCalledWith('uid-B');
    expect(calls).toEqual(['isolation', 'save-user-profile', 'save-onboarding-profile']);
  });

  it('no existing profile: writes a full fresh profile, unchanged from today\'s behavior', async () => {
    profileRepository.getUserProfile.mockReturnValue(null);

    await handlePostAuth('uid-new', 'apple', 'new@example.com', {}, () => {});

    expect(profileRepository.saveUserProfile).toHaveBeenCalledTimes(1);
    const saved = profileRepository.saveUserProfile.mock.calls[0][0];
    expect(saved.subscriptionTier).toBe('free');
    expect(saved.providers).toEqual(['apple']);
    expect(typeof saved.createdAt).toBe('string');
  });

  it('existing profile found: preserves subscriptionTier/createdAt, merges providers, still applies fresh cohort/completion fields', async () => {
    const originalCreatedAt = '2025-03-01T00:00:00.000Z';
    profileRepository.getUserProfile.mockReturnValue({
      schemaVersion: '1.0',
      uid: 'uid-returning',
      providers: ['google'],
      onboardingCompleted: true,
      onboardingCompletedAt: '2025-03-01T00:05:00.000Z',
      subscriptionTier: 'premium',
      cohortId: 'A',
      createdAt: originalCreatedAt,
    });

    await handlePostAuth('uid-returning', 'apple', 'returning@example.com', {}, () => {});

    expect(profileRepository.saveUserProfile).toHaveBeenCalledTimes(1);
    const saved = profileRepository.saveUserProfile.mock.calls[0][0];

    // Preserved from the existing record — the whole point of this fix.
    expect(saved.subscriptionTier).toBe('premium');
    expect(saved.createdAt).toBe(originalCreatedAt);
    // Merged, not replaced — existing 'google' kept, new 'apple' added.
    expect(saved.providers).toEqual(['google', 'apple']);

    // Fresh fields for this auth event still update normally.
    expect(saved.cohortId).toBe('B'); // from mocked resolveCohortId()
    expect(saved.uid).toBe('uid-returning');
    expect(typeof saved.onboardingCompletedAt).toBe('string');
  });

  it('existing profile found with the same provider already present: does not duplicate it', async () => {
    profileRepository.getUserProfile.mockReturnValue({
      schemaVersion: '1.0',
      uid: 'uid-returning',
      providers: ['apple'],
      onboardingCompleted: true,
      subscriptionTier: 'free',
      cohortId: 'A',
      createdAt: '2025-01-01T00:00:00.000Z',
    });

    await handlePostAuth('uid-returning', 'apple', null, {}, () => {});

    const saved = profileRepository.saveUserProfile.mock.calls[0][0];
    expect(saved.providers).toEqual(['apple']);
  });
});

export {};
