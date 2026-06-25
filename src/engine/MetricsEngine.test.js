jest.mock('../storage/mmkv', () => ({
  encryptedStorage: {
    getString: jest.fn(),
    set: jest.fn(),
  },
}));

jest.mock('../repositories/ExecutionRepository', () => ({
  executionRepository: {
    getExecutionHistory: jest.fn(),
  },
}));

const { getCompletedSessionCount } = require('./MetricsEngine');
const { executionRepository } = require('../repositories/ExecutionRepository');

function makeExecution(date, sessionCompleted) {
  return {
    schemaVersion: '1.0',
    sessionType: 'morning',
    date,
    planId: `${date}:morning`,
    morning_intention: null,
    blocksCompleted: sessionCompleted ? 1 : 0,
    blocksSkipped: sessionCompleted ? 0 : 1,
    totalBlocks: 1,
    sessionCompleted,
    events: [],
    blockEvents: [],
  };
}

describe('getCompletedSessionCount', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('counts only completed sessions in the requested window', () => {
    executionRepository.getExecutionHistory.mockReturnValue([
      makeExecution('2026-06-23', true),
      makeExecution('2026-06-22', false),
      makeExecution('2026-06-21', true),
    ]);

    expect(getCompletedSessionCount(14)).toBe(2);
    expect(executionRepository.getExecutionHistory).toHaveBeenCalledWith(14);
  });

  it('returns 5 for the 5-in-14 boundary case', () => {
    executionRepository.getExecutionHistory.mockReturnValue([
      makeExecution('2026-06-23', true),
      makeExecution('2026-06-20', true),
      makeExecution('2026-06-17', true),
      makeExecution('2026-06-13', true),
      makeExecution('2026-06-10', true),
      makeExecution('2026-06-09', false),
    ]);

    expect(getCompletedSessionCount(14)).toBe(5);
  });
});
