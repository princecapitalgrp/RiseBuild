jest.mock('../repositories/MemoryRepository', () => ({
  memoryRepository: {
    getMemorySummary: jest.fn(),
    initializeMemorySummary: jest.fn(),
    saveMemorySummary: jest.fn(),
  },
}));

const { memoryEngine } = require('./MemoryEngine');
const { memoryRepository } = require('../repositories/MemoryRepository');

function makeSummary() {
  return {
    schemaVersion: '1.0',
    engineVersion: '1.0',
    uid: 'user-1',
    updatedAt: new Date().toISOString(),
    updateCount: 0,
    stabilizers: [],
    derailers: [],
    tractionBuilders: [],
    selfTrustThreats: [],
    reliableFirstMoves: [],
    lowAccuracyPatterns: [],
    highAccuracyPatterns: [],
    abandonmentPatterns: [],
    averageFollowThrough: 0.5,
    averageExecutionDepth: 0.5,
    recentSessionCount: 0,
    trustSignal: {
      schemaVersion: '1.0',
      computedAt: new Date().toISOString(),
      sampleSize: 0,
      accuracyTrend: 0.5,
      followThroughConsistency: 0.5,
      abandonmentRate: 0,
      correctionFrequency: 0.5,
      beginWillingness: 0.5,
      composite: 0.5,
      trend: 'STABLE',
    },
  };
}

describe('memoryEngine reliableFirstMoves', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('records the first completed block when start precedes completion', () => {
    memoryRepository.getMemorySummary.mockReturnValue(makeSummary());

    memoryEngine.update(
      {
        schemaVersion: '1.0',
        sessionType: 'morning',
        uid: 'user-1',
        planId: '2026-06-22:morning',
        date: '2026-06-22',
        feltAccurate: 4,
        followedSequence: 'followed',
        createdAt: '2026-06-22T07:30:00.000Z',
      },
      {
        schemaVersion: '1.0',
        sessionType: 'morning',
        date: '2026-06-22',
        planId: '2026-06-22:morning',
        morning_intention: null,
        blocksCompleted: 1,
        blocksSkipped: 0,
        totalBlocks: 2,
        sessionCompleted: true,
        events: [
          { eventType: 'session_started', timestamp: '2026-06-22T07:00:00.000Z' },
          { eventType: 'plan_completed', timestamp: '2026-06-22T07:30:00.000Z' },
        ],
        blockEvents: [
          {
            blockId: '1',
            blockType: 'ground',
            event: 'started',
            timestamp: '2026-06-22T07:01:00.000Z',
          },
          {
            blockId: '1',
            blockType: 'ground',
            event: 'completed',
            timestamp: '2026-06-22T07:03:00.000Z',
          },
        ],
      },
      { uid: 'user-1' },
    );

    expect(memoryRepository.saveMemorySummary).toHaveBeenCalledTimes(1);
    const saved = memoryRepository.saveMemorySummary.mock.calls[0][0];
    expect(saved.reliableFirstMoves).toEqual(['ground']);
  });

  it('logs unconditionally when the update fails', () => {
    const consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    const boomError = new Error('boom');
    memoryRepository.getMemorySummary.mockImplementation(() => {
      throw boomError;
    });

    memoryEngine.update(
      {
        schemaVersion: '1.0',
        sessionType: 'morning',
        uid: 'user-1',
        planId: '2026-06-22:morning',
        date: '2026-06-22',
        feltAccurate: 4,
        followedSequence: 'followed',
        createdAt: '2026-06-22T07:30:00.000Z',
      },
      {
        schemaVersion: '1.0',
        sessionType: 'morning',
        date: '2026-06-22',
        planId: '2026-06-22:morning',
        morning_intention: null,
        blocksCompleted: 1,
        blocksSkipped: 0,
        totalBlocks: 2,
        sessionCompleted: true,
        events: [],
        blockEvents: [],
      },
      { uid: 'user-1' },
    );

    expect(consoleErrorSpy).toHaveBeenCalledWith(
      '[Rise] MemoryEngine: update failed silently:',
      boomError,
    );
    expect(memoryRepository.saveMemorySummary).not.toHaveBeenCalled();

    consoleErrorSpy.mockRestore();
  });
});
