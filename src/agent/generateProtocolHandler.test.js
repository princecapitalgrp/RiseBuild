const {
  getAnthropicApiKey,
  normalizeEnumDrift,
  generateProtocolFromBody,
} = require('./generateProtocolHandler');

describe('getAnthropicApiKey', () => {
  const originalEnv = process.env;

  beforeEach(() => {
    process.env = { ...originalEnv };
    delete process.env.ANTHROPIC_API_KEY;
    delete process.env.ANTHROPIC;
    delete process.env.anthropicbumba;
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  it('ignores empty standard env values and falls back to configured aliases', () => {
    process.env.ANTHROPIC_API_KEY = '';
    process.env.ANTHROPIC = 'anthropic-alias-key';

    expect(getAnthropicApiKey()).toBe('anthropic-alias-key');
  });

  it('supports the existing Vercel project env alias', () => {
    process.env.anthropicbumba = 'legacy-vercel-key';

    expect(getAnthropicApiKey()).toBe('legacy-vercel-key');
  });
});

describe('generateProtocolFromBody validation failure logging', () => {
  it('logs unconditionally when the request body fails schema validation', async () => {
    const consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});

    const response = await generateProtocolFromBody({});

    expect(response.status).toBe(400);
    expect(consoleErrorSpy).toHaveBeenCalledWith(
      '[Rise API] generate-protocol: validation failed',
      expect.any(Object),
    );

    consoleErrorSpy.mockRestore();
  });
});

describe('normalizeEnumDrift (AI enum-drift → valid OperatingPlan enum)', () => {
  it("coerces confidenceNote 'moderate' (the observed 500 cause) to 'medium'", () => {
    const plan = { confidenceNote: 'moderate' };
    normalizeEnumDrift(plan);
    expect(plan.confidenceNote).toBe('medium');
  });

  it('coerces other common synonyms', () => {
    const hi = { confidenceNote: 'HI' };
    normalizeEnumDrift(hi);
    expect(hi.confidenceNote).toBe('high');
  });

  it('leaves valid values untouched and is a safe no-op on non-objects', () => {
    const valid = { confidenceNote: 'low' };
    normalizeEnumDrift(valid);
    expect(valid.confidenceNote).toBe('low');
    expect(() => normalizeEnumDrift(null)).not.toThrow();
    expect(() => normalizeEnumDrift('x')).not.toThrow();
  });
});
