const mockNotificationApi = {
  requestPermissionsAsync: jest.fn(),
  scheduleNotificationAsync: jest.fn(),
  cancelScheduledNotificationAsync: jest.fn(),
  cancelAllScheduledNotificationsAsync: jest.fn(),
  setNotificationHandler: jest.fn(),
  addNotificationResponseReceivedListener: jest.fn(),
};

jest.mock('expo-notifications', () => mockNotificationApi);

jest.mock('../storage/mmkv', () => ({
  encryptedStorage: {
    getString: jest.fn(),
    set: jest.fn(),
    getBoolean: jest.fn(),
    delete: jest.fn(),
  },
}));

jest.mock('../repositories/SessionRepository', () => ({
  sessionRepository: {
    getFirstSessionDate: jest.fn(),
  },
}));

jest.mock('../repositories/ExecutionRepository', () => ({
  executionRepository: {
    getExecution: jest.fn(),
  },
}));

const { notificationService } = require('./NotificationService');
const { encryptedStorage } = require('../storage/mmkv');
const { executionRepository } = require('../repositories/ExecutionRepository');

const ATTRIBUTION_KEY = 'solis.notification.attribution';

function mockExecution(sessionStart) {
  executionRepository.getExecution.mockReturnValue({
    schemaVersion: '1.0',
    sessionType: 'morning',
    date: '2026-06-23',
    planId: '2026-06-23:morning',
    morning_intention: null,
    blocksCompleted: 1,
    blocksSkipped: 0,
    totalBlocks: 1,
    sessionCompleted: true,
    events: [
      { eventType: 'session_started', timestamp: sessionStart },
    ],
    blockEvents: [],
  });
}

describe('NotificationService attribution', () => {
  let responseHandler;
  let stored;

  beforeEach(() => {
    jest.useFakeTimers().setSystemTime(new Date('2026-06-23T07:00:00.000Z'));
    jest.clearAllMocks();
    responseHandler = undefined;
    stored = undefined;

    encryptedStorage.getString.mockImplementation((key) => (
      key === ATTRIBUTION_KEY && stored ? JSON.stringify(stored) : undefined
    ));
    encryptedStorage.set.mockImplementation((key, value) => {
      if (key === ATTRIBUTION_KEY) stored = JSON.parse(value);
    });
    mockNotificationApi.addNotificationResponseReceivedListener.mockImplementation((handler) => {
      responseHandler = handler;
      return { remove: jest.fn() };
    });
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('records notification taps with notificationId, firedAt, and tappedAt', () => {
    notificationService.recordNotificationTap({
      notification: {
        date: new Date('2026-06-23T06:55:00.000Z').getTime(),
        request: {
          identifier: 'solis.morning.wake',
        },
      },
    });

    expect(stored.taps).toEqual([
      {
        notificationId: 'solis.morning.wake',
        firedAt: '2026-06-23T06:55:00.000Z',
        tappedAt: '2026-06-23T07:00:00.000Z',
      },
    ]);
  });

  it('schedules morning notification with routing data', async () => {
    mockNotificationApi.scheduleNotificationAsync.mockResolvedValue('solis.morning.wake');

    await notificationService.scheduleMorningNotification('08:15');

    expect(mockNotificationApi.scheduleNotificationAsync).toHaveBeenCalledWith(expect.objectContaining({
      identifier: 'solis.morning.wake',
      content: expect.objectContaining({
        data: { type: 'morning_wake' },
      }),
    }));
  });

  it('records expected fire timestamp when scheduling day-2 notification', async () => {
    jest.setSystemTime(new Date('2026-06-22T07:00:00.000Z'));
    mockNotificationApi.scheduleNotificationAsync.mockResolvedValue('solis.morning.day2');
    const firstSessionTimestamp = new Date('2026-06-22T00:00:00.000Z').getTime();
    const expectedFire = new Date(firstSessionTimestamp);
    expectedFire.setDate(expectedFire.getDate() + 1);
    expectedFire.setHours(8, 15, 0, 0);

    await notificationService.scheduleDay2Notification(
      firstSessionTimestamp,
      '08:15',
    );

    expect(mockNotificationApi.scheduleNotificationAsync).toHaveBeenCalledWith(expect.objectContaining({
      identifier: 'solis.morning.day2',
      content: expect.objectContaining({
        data: { type: 'morning_wake' },
      }),
    }));

    expect(stored.scheduled).toEqual([
      {
        notificationId: 'solis.morning.day2',
        scheduledAt: '2026-06-22T07:00:00.000Z',
        expectedFireAt: expectedFire.toISOString(),
      },
    ]);
  });

  it('returns false when no notification tap occurred before the session', () => {
    stored = { scheduled: [], taps: [] };
    mockExecution('2026-06-23T07:30:00.000Z');

    expect(notificationService.wasSessionPromptedByNotification('2026-06-23')).toBe(false);
  });

  it('returns false when the tap is outside the prompt attribution window', () => {
    stored = {
      scheduled: [],
      taps: [
        {
          notificationId: 'solis.morning.wake',
          firedAt: '2026-06-23T04:00:00.000Z',
          tappedAt: '2026-06-23T04:30:00.000Z',
        },
      ],
    };
    mockExecution('2026-06-23T07:30:00.000Z');

    expect(notificationService.wasSessionPromptedByNotification('2026-06-23')).toBe(false);
  });

  it('logs unconditionally when scheduleMorningNotification fails', async () => {
    const consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    const boomError = new Error('boom');
    mockNotificationApi.scheduleNotificationAsync.mockRejectedValue(boomError);

    await expect(notificationService.scheduleMorningNotification('08:15')).resolves.not.toThrow();

    expect(consoleErrorSpy).toHaveBeenCalledWith(
      '[Rise] NotificationService: scheduleMorningNotification failed:',
      boomError,
    );

    consoleErrorSpy.mockRestore();
  });

  it('logs unconditionally when the attribution log is unparseable', () => {
    const consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    encryptedStorage.getString.mockImplementation((key) => (
      key === ATTRIBUTION_KEY ? '{not valid json' : undefined
    ));

    notificationService.recordNotificationTap({
      notification: {
        date: new Date('2026-06-23T06:55:00.000Z').getTime(),
        request: { identifier: 'solis.morning.wake' },
      },
    });

    expect(consoleErrorSpy).toHaveBeenCalledWith(
      `[Rise] NotificationService: failed to JSON.parse key "${ATTRIBUTION_KEY}"`,
    );

    consoleErrorSpy.mockRestore();
  });
});
