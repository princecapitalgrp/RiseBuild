jest.mock('../storage/mmkv', () => {
  const store = new Map<string, string | number | boolean>();
  return {
    encryptedStorage: {
      getString: (key: string) => {
        const v = store.get(key);
        return typeof v === 'string' ? v : undefined;
      },
      getNumber: (key: string) => {
        const v = store.get(key);
        return typeof v === 'number' ? v : undefined;
      },
      getBoolean: (key: string) => {
        const v = store.get(key);
        return typeof v === 'boolean' ? v : undefined;
      },
      set: (key: string, value: string | number | boolean) => { store.set(key, value); },
      delete: (key: string) => { store.delete(key); },
      contains: (key: string) => store.has(key),
      clearAll: () => { store.clear(); },
    },
    __store: store,
  };
});

jest.mock('./ProfileRepository', () => ({
  profileRepository: { getOnboardingProfile: jest.fn(() => null) },
}));
jest.mock('./MemoryRepository', () => ({
  memoryRepository: { getMemorySummary: jest.fn(() => null) },
}));
jest.mock('./PlanRepository', () => ({
  planRepository: { getPlanHistory: jest.fn(() => []) },
}));

const { encryptedStorage } = require('../storage/mmkv');
const { sessionRepository } = require('./SessionRepository');
const {
  ONBOARDING_DRAFT_SESSION,
  ONBOARDING_DRAFT_STEP_INDEX,
  ONBOARDING_DRAFT_THE_WEIGHT,
  ONBOARDING_DRAFT_SAVED_AT,
  CONSENT_TIMESTAMP,
} = require('../storage/keys');

beforeEach(() => {
  encryptedStorage.clearAll();
});

describe('SessionRepository — draft clearing', () => {
  it('clearDraftSession deletes ONBOARDING_DRAFT_THE_WEIGHT along with the other draft keys', () => {
    encryptedStorage.set(ONBOARDING_DRAFT_SESSION, '{"naturalTiredTime":"wired"}');
    encryptedStorage.set(ONBOARDING_DRAFT_STEP_INDEX, 9);
    encryptedStorage.set(ONBOARDING_DRAFT_THE_WEIGHT, 'my mother is unwell and I am worried');
    encryptedStorage.set(ONBOARDING_DRAFT_SAVED_AT, new Date().toISOString());
    encryptedStorage.set(CONSENT_TIMESTAMP, '2026-01-01T00:00:00Z');

    sessionRepository.clearDraftSession();

    expect(encryptedStorage.contains(ONBOARDING_DRAFT_THE_WEIGHT)).toBe(false);
    expect(encryptedStorage.getString(ONBOARDING_DRAFT_THE_WEIGHT)).toBeUndefined();
    expect(encryptedStorage.contains(ONBOARDING_DRAFT_SESSION)).toBe(false);
    expect(encryptedStorage.contains(ONBOARDING_DRAFT_STEP_INDEX)).toBe(false);
    expect(encryptedStorage.contains(ONBOARDING_DRAFT_SAVED_AT)).toBe(false);
    expect(encryptedStorage.contains(CONSENT_TIMESTAMP)).toBe(false);
  });
});

describe('SessionRepository — draft staleness', () => {
  it('saveDraftSession stamps ONBOARDING_DRAFT_SAVED_AT', () => {
    expect(sessionRepository.getDraftSavedAt()).toBeNull();
    sessionRepository.saveDraftSession({ naturalTiredTime: 'wired' });
    expect(sessionRepository.getDraftSavedAt()).not.toBeNull();
    expect(Number.isNaN(new Date(sessionRepository.getDraftSavedAt()).getTime())).toBe(false);
  });

  it('isDraftStale is false when no timestamp has ever been recorded', () => {
    expect(sessionRepository.isDraftStale()).toBe(false);
  });

  it('isDraftStale is false for a draft saved minutes ago', () => {
    encryptedStorage.set(ONBOARDING_DRAFT_SAVED_AT, new Date(Date.now() - 5 * 60 * 1000).toISOString());
    expect(sessionRepository.isDraftStale()).toBe(false);
  });

  it('isDraftStale is true for a draft saved more than 24 hours ago', () => {
    const twentyFiveHoursAgo = Date.now() - 25 * 60 * 60 * 1000;
    encryptedStorage.set(ONBOARDING_DRAFT_SAVED_AT, new Date(twentyFiveHoursAgo).toISOString());
    expect(sessionRepository.isDraftStale()).toBe(true);
  });

  it('isDraftStale is false exactly at the 24-hour boundary (strictly greater-than)', () => {
    const exactlyOneDayAgo = Date.now() - 24 * 60 * 60 * 1000;
    encryptedStorage.set(ONBOARDING_DRAFT_SAVED_AT, new Date(exactlyOneDayAgo).toISOString());
    expect(sessionRepository.isDraftStale()).toBe(false);
  });
});

export {};
