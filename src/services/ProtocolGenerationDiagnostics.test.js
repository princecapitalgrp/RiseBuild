const {
  getProtocolSourceBadgeText,
} = require('./ProtocolGenerationDiagnostics');

describe('getProtocolSourceBadgeText', () => {
  it('returns the AI source label for AI plans', () => {
    expect(getProtocolSourceBadgeText('ai')).toBe('AI');
  });

  it('groups transport and status failures as network fallbacks', () => {
    expect(getProtocolSourceBadgeText('rule-based', 'network-error-reaching-ai-route')).toBe('Rule (network_error)');
    expect(getProtocolSourceBadgeText('rule-based', 'ai-route-non-ok')).toBe('Rule (network_error)');
  });

  it('groups invalid AI payloads as schema fallbacks', () => {
    expect(getProtocolSourceBadgeText('rule-based', 'ai-route-invalid-json')).toBe('Rule (schema_error)');
    expect(getProtocolSourceBadgeText('rule-based', 'ai-plan-schema-validation-failed')).toBe('Rule (schema_error)');
  });
});
