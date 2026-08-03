jest.mock('../storage/mmkv', () => {
  const store = new Map<string, string>();
  let activeUid: string | null = null;
  const scoped = (key: string) => `solis.user.${activeUid ?? '__signed_out__'}.${key}`;
  const prefix = (uid: string) => `solis.user.${uid}.`;

  return {
    encryptedStorage: {
      getString: (key: string) => store.get(scoped(key)),
      set: (key: string, value: string) => { store.set(scoped(key), value); },
      delete: (key: string) => { store.delete(scoped(key)); },
      contains: (key: string) => store.has(scoped(key)),
      clearAll: () => { store.clear(); },
      getAllKeys: () => Array.from(store.keys()),
    },
    setActiveAccountUid: (uid: string | null) => { activeUid = uid; },
    getActiveAccountUid: () => activeUid,
    clearAccountNamespace: (uid: string) => {
      for (const key of Array.from(store.keys())) {
        if (key.startsWith(prefix(uid))) store.delete(key);
      }
    },
  };
});

jest.mock('./NotificationService', () => ({
  notificationService: { cancelAll: jest.fn(() => Promise.resolve()) },
}));

const { encryptedStorage, setActiveAccountUid } = require('../storage/mmkv');
const { accountIsolationService } = require('./AccountIsolationService');
const { profileRepository } = require('../repositories/ProfileRepository');
const { resolveRootRoute } = require('../navigation/rootRouting');
const { PROFILE_USER, MEMORY_SUMMARY } = require('../storage/keys');

function seedAccount(uid: string) {
  setActiveAccountUid(uid);
  encryptedStorage.set(
    PROFILE_USER,
    JSON.stringify({
      schemaVersion: '1.0',
      uid,
      providers: ['google'],
      onboardingCompleted: true,
      subscriptionTier: 'free',
      cohortId: 'B',
      createdAt: '2026-01-01T00:00:00Z',
    }),
  );
  encryptedStorage.set(MEMORY_SUMMARY, JSON.stringify({ stabilizers: [`${uid}-pattern`] }));
}

beforeEach(() => {
  encryptedStorage.clearAll();
  setActiveAccountUid(null);
});

describe('AccountIsolationService namespace isolation', () => {
  it('switching active uid hides the previous account data without reusing it', () => {
    seedAccount('uid-A');
    expect(encryptedStorage.getString(MEMORY_SUMMARY)).toContain('uid-A');

    accountIsolationService.enforceForUid('uid-B');

    expect(encryptedStorage.getString(PROFILE_USER)).toBeUndefined();
    expect(encryptedStorage.getString(MEMORY_SUMMARY)).toBeUndefined();
    expect(resolveRootRoute({
      uid: 'uid-B',
      userProfile: profileRepository.getUserProfile(),
      onboardingProfile: profileRepository.getOnboardingProfile(),
    })).toBe('/onboarding');
  });

  it('sign-out cleanup clears only the requested namespace', () => {
    seedAccount('uid-A');
    seedAccount('uid-B');

    accountIsolationService.clearLocalUserData('uid-A');

    setActiveAccountUid('uid-A');
    expect(encryptedStorage.getString(MEMORY_SUMMARY)).toBeUndefined();

    setActiveAccountUid('uid-B');
    expect(encryptedStorage.getString(MEMORY_SUMMARY)).toContain('uid-B');
  });

  it('logs unconditionally when namespace clearing fails, but still proceeds', () => {
    const consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    const mmkv = require('../storage/mmkv');
    const clearSpy = jest.spyOn(mmkv, 'clearAccountNamespace').mockImplementationOnce(() => {
      throw new Error('boom');
    });

    seedAccount('uid-A');
    expect(() => accountIsolationService.clearLocalUserData('uid-A')).not.toThrow();

    expect(consoleErrorSpy).toHaveBeenCalledWith(
      '[Rise] AccountIsolation: namespace clear failed:',
      expect.any(Error),
    );

    consoleErrorSpy.mockRestore();
    clearSpy.mockRestore();
  });
});

export {};
