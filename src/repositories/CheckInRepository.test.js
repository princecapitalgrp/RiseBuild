jest.mock('../storage/mmkv', () => {
  const store = new Map();
  return {
    encryptedStorage: {
      getString: key => store.get(key),
      set: (key, value) => { store.set(key, value); },
      delete: key => { store.delete(key); },
      contains: key => store.has(key),
      clearAll: () => { store.clear(); },
    },
  };
});

const { encryptedStorage } = require('../storage/mmkv');
const { checkInRepository } = require('./CheckInRepository');
const { CHECKIN_HISTORY_PREFIX, CHECKIN_LATEST, dateKey, todayKey } = require('../storage/keys');

function validCheckIn(overrides = {}) {
  return {
    schemaVersion: '1.0',
    sessionType: 'morning',
    uid: 'uid-1',
    date: todayKey(),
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
    createdAt: new Date().toISOString(),
    ...overrides,
  };
}

beforeEach(() => encryptedStorage.clearAll());

describe('CheckInRepository', () => {
  it('returns the validated today check-in even if the latest slot is missing', () => {
    const checkIn = validCheckIn();
    encryptedStorage.set(
      dateKey(CHECKIN_HISTORY_PREFIX, todayKey()),
      JSON.stringify(checkIn),
    );

    expect(encryptedStorage.getString(CHECKIN_LATEST)).toBeUndefined();
    expect(checkInRepository.getTodayCheckIn()).toEqual(checkIn);
    expect(checkInRepository.hasCheckedInToday()).toBe(true);
  });

  it('does not treat an invalid today history key as a completed check-in', () => {
    const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {});
    encryptedStorage.set(
      dateKey(CHECKIN_HISTORY_PREFIX, todayKey()),
      JSON.stringify({ date: todayKey() }),
    );

    expect(checkInRepository.getTodayCheckIn()).toBeNull();
    expect(checkInRepository.hasCheckedInToday()).toBe(false);
    warnSpy.mockRestore();
  });

  it('logs unconditionally when saveCheckIn receives an invalid record', () => {
    const consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});

    checkInRepository.saveCheckIn({ not: 'a valid check-in' });

    expect(consoleErrorSpy).toHaveBeenCalledWith(
      '[Rise] CheckInRepository: saveCheckIn validation failed — not written:',
      expect.any(Object),
    );
    expect(encryptedStorage.getString(CHECKIN_LATEST)).toBeUndefined();

    consoleErrorSpy.mockRestore();
  });

  it('logs unconditionally when stored JSON is unparseable', () => {
    const consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    encryptedStorage.set(CHECKIN_LATEST, '{not valid json');

    const result = checkInRepository.getLatestCheckIn();

    expect(result).toBeNull();
    expect(consoleErrorSpy).toHaveBeenCalledWith(
      `[Rise] CheckInRepository: failed to JSON.parse key "${CHECKIN_LATEST}"`,
    );

    consoleErrorSpy.mockRestore();
  });
});
