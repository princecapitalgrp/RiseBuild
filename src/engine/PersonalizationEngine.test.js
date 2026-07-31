jest.mock('../domain/InterpretationService', () => ({
  interpret: jest.fn(() => ({
    context: {
      schemaVersion: '1.0',
      modelVersion: '1.0',
      sessionType: 'morning',
      interpretedAt: '2026-07-01T07:00:00.000Z',
      physiologicalState: {
        energy: 'MODERATE',
        stress: 'MODERATE',
        sleepQuality: 'ADEQUATE',
        overallReadiness: 'MODERATE',
      },
      emotionalTone: 'CALM',
      cognitiveLoad: 'MODERATE',
      commitmentProfile: {
        time: '09:00',
        type: 'SOLO_DEEP_WORK',
        leadTime: 60,
        stakes: 'LOW',
      },
      weightCategory: 'PROFESSIONAL',
      availableMinutes: 30,
      flags: [],
    },
    state: {
      schemaVersion: '1.0',
      modelVersion: '1.0',
      sessionType: 'morning',
      mode: 'STEADY_EXECUTION',
      urgency: 'LOW',
      capacity: 0.7,
      confidence: 0.8,
      pulseState: 'NORMAL',
      availableWindow: 30,
      firstBlockOverride: 'ground',
      producedAt: '2026-07-01T07:00:00.000Z',
    },
  })),
}));

jest.mock('../repositories/PlanRepository', () => ({
  planRepository: {
    savePlan: jest.fn(),
    getPlan: jest.fn(() => null),
    hasPlanForToday: jest.fn(() => false),
  },
}));

jest.mock('../services/LocalAnalyticsService', () => ({
  localAnalyticsService: { record: jest.fn() },
}));

jest.mock('./MetricsEngine', () => ({
  recordSession: jest.fn(),
}));

const { fetchAiRouteWithTimeout, generateMorningPlan } = require('./PersonalizationEngine');

const PROFILE = {
  archetype: 'Architect',
  seasonalFocus: 'Building',
  preferredDuration: 20,
  wakeTarget: '07:00',
  complexityTolerance: 'simple',
  needsRationale: true,
  pressureResponse: 'Push',
  theWeight: '',
  hardestMorningMoment: null,
  existingRoutine: null,
  dreamMorningRoutine: null,
  firstFifteen: 'orient',
  workspaceShape: 'designed',
  complimentResponse: 'hold',
  disruptionResponse: 'regrip',
  highStakesResponse: 'tighten',
  aheadAction: 'build',
  desiredState: 'MOMENTUM',
};
const CHECK_IN = { uid: 'uid-test' };

describe('fetchAiRouteWithTimeout', () => {
  it('aborts slow AI route requests so the app can use fallback', async () => {
    const fetchImpl = jest.fn((_url, init) => new Promise((_resolve, reject) => {
      init.signal.addEventListener('abort', () => {
        reject(Object.assign(new Error('Aborted'), { name: 'AbortError' }));
      });
    }));

    await expect(fetchAiRouteWithTimeout(
      'https://example.com/api/generate-protocol',
      { ok: true },
      1,
      fetchImpl,
    )).rejects.toMatchObject({ name: 'AbortError' });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });
});

// REQUIRES EXPO_PUBLIC_ENABLE_AI_PROTOCOLS=true in the invoking shell — this
// project's jest config never loads .env/.env.local (only the Expo CLI does),
// and babel's transform cache does not reliably invalidate on env changes
// alone. If these tests report "0 calls" instead of failing on the actual
// assertion, run: EXPO_PUBLIC_ENABLE_AI_PROTOCOLS=true npx jest --clearCache
// && EXPO_PUBLIC_ENABLE_AI_PROTOCOLS=true npm test -- PersonalizationEngine
describe('generateMorningPlan — unconditional failure-path logging', () => {
  const originalFetch = global.fetch;
  const originalEnv = process.env.EXPO_PUBLIC_ENABLE_AI_PROTOCOLS;
  let errorSpy;

  beforeEach(() => {
    process.env.EXPO_PUBLIC_ENABLE_AI_PROTOCOLS = 'true';
    errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    global.fetch = originalFetch;
    process.env.EXPO_PUBLIC_ENABLE_AI_PROTOCOLS = originalEnv;
    errorSpy.mockRestore();
  });

  it('logs unconditionally (not gated behind __DEV__) when the response body is not valid JSON', async () => {
    global.fetch = jest.fn(async () => ({
      ok: true,
      json: async () => { throw new SyntaxError('Unexpected token'); },
    }));

    const result = await generateMorningPlan(PROFILE, CHECK_IN, null);

    expect(result.source).toBe('rule-based');
    expect(errorSpy).toHaveBeenCalledWith(
      expect.stringContaining('AI route response was not valid JSON'),
      expect.anything(),
    );
  });

  it('logs unconditionally when the response is valid JSON but missing the plan field', async () => {
    global.fetch = jest.fn(async () => ({
      ok: true,
      json: async () => ({ notPlan: true }),
    }));

    const result = await generateMorningPlan(PROFILE, CHECK_IN, null);

    expect(result.source).toBe('rule-based');
    expect(errorSpy).toHaveBeenCalledWith(
      expect.stringContaining('AI route response missing plan field'),
      expect.anything(),
    );
  });

  it('logs unconditionally when the plan fails client-side Zod validation', async () => {
    global.fetch = jest.fn(async () => ({
      ok: true,
      json: async () => ({ plan: { this: 'does not match OperatingPlanSchema' } }),
    }));

    const result = await generateMorningPlan(PROFILE, CHECK_IN, null);

    expect(result.source).toBe('rule-based');
    expect(errorSpy).toHaveBeenCalledWith(
      expect.stringContaining('AI plan failed schema validation'),
      expect.anything(),
    );
  });

  it('logs unconditionally on a non-OK response (already-unconditional path, confirming no regression)', async () => {
    global.fetch = jest.fn(async () => ({
      ok: false,
      status: 400,
      json: async () => ({ error: 'Server configuration error' }),
    }));

    const result = await generateMorningPlan(PROFILE, CHECK_IN, null);

    expect(result.source).toBe('rule-based');
    expect(errorSpy).toHaveBeenCalledWith(
      '[Rise] PersonalizationEngine: AI route returned non-OK',
      expect.anything(),
    );
  });

  it('logs unconditionally on a network/fetch failure (already-unconditional path, confirming no regression)', async () => {
    global.fetch = jest.fn(async () => { throw new Error('network down'); });

    const result = await generateMorningPlan(PROFILE, CHECK_IN, null);

    expect(result.source).toBe('rule-based');
    expect(errorSpy).toHaveBeenCalledWith(
      '[Rise] PersonalizationEngine: fetch failed',
      expect.anything(),
    );
  });
});
