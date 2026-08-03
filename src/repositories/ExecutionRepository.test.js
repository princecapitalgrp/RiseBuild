jest.mock('../storage/mmkv', () => ({
  encryptedStorage: {
    getString: jest.fn(),
    set: jest.fn(),
    delete: jest.fn(),
    contains: jest.fn(),
  },
}));

const { executionRepository } = require('./ExecutionRepository');
const { encryptedStorage } = require('../storage/mmkv');

function makeExecution(date, sessionCompleted = true) {
  return {
    schemaVersion: '1.0',
    sessionType: 'morning',
    date,
    planId: `${date}:morning`,
    morning_intention: null,
    blocksCompleted: sessionCompleted ? 2 : 1,
    blocksSkipped: sessionCompleted ? 0 : 1,
    totalBlocks: 2,
    sessionCompleted,
    events: [
      { eventType: 'session_started', timestamp: `${date}T07:00:00.000Z` },
      {
        eventType: sessionCompleted ? 'plan_completed' : 'plan_abandoned',
        timestamp: `${date}T07:30:00.000Z`,
      },
    ],
    blockEvents: [
      {
        blockId: '1',
        blockType: 'ground',
        event: 'completed',
        timestamp: `${date}T07:05:00.000Z`,
      },
    ],
  };
}

describe('ExecutionRepository.getExecutionHistory', () => {
  beforeEach(() => {
    jest.useFakeTimers().setSystemTime(new Date('2026-06-23T12:00:00.000Z'));
    jest.clearAllMocks();
    encryptedStorage.getString.mockReturnValue(undefined);
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('returns an empty array when no history exists', () => {
    expect(executionRepository.getExecutionHistory(14)).toEqual([]);
  });

  it('returns records inside the calendar-day window and skips missing dates', () => {
    const records = {
      'solis.execution.history.2026-06-23': makeExecution('2026-06-23'),
      'solis.execution.history.2026-06-21': makeExecution('2026-06-21', false),
      'solis.execution.history.2026-06-20': makeExecution('2026-06-20'),
    };

    encryptedStorage.getString.mockImplementation((key) => {
      const record = records[key];
      return record ? JSON.stringify(record) : undefined;
    });

    const history = executionRepository.getExecutionHistory(3);

    expect(history.map(record => record.date)).toEqual(['2026-06-23', '2026-06-21']);
    expect(history.map(record => record.sessionCompleted)).toEqual([true, false]);
  });
});

describe('ExecutionRepository failure-path logging', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('logs unconditionally when saveExecution receives an invalid record', () => {
    const consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});

    executionRepository.saveExecution({ not: 'a valid execution record' });

    expect(consoleErrorSpy).toHaveBeenCalledWith(
      '[Rise] ExecutionRepository: saveExecution validation failed — not written:',
      expect.any(Object),
    );
    expect(encryptedStorage.set).not.toHaveBeenCalled();

    consoleErrorSpy.mockRestore();
  });

  it('logs unconditionally when stored JSON is unparseable', () => {
    const consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    encryptedStorage.getString.mockReturnValue('{not valid json');

    const result = executionRepository.getLatestExecution();

    expect(result).toBeNull();
    expect(consoleErrorSpy).toHaveBeenCalledWith(
      '[Rise] ExecutionRepository: failed to JSON.parse key "solis.execution.latest"',
    );

    consoleErrorSpy.mockRestore();
  });
});
