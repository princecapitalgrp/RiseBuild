jest.mock('../../repositories/ProfileRepository', () => ({
  profileRepository: {
    saveUserProfile: jest.fn(),
    saveOnboardingProfile: jest.fn(),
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
});

export {};
