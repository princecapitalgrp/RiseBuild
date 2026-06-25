type ProtocolGenerationDiagnostic = {
  source: 'ai' | 'rule-based';
  reason?: string;
  fallbackReason?: string;
  latencyMs?: number;
  status?: number;
  details?: unknown;
};

export type ProtocolSourceBadgeText =
  | 'AI'
  | 'Rule (network_error)'
  | 'Rule (schema_error)';

let latestDiagnostic: ProtocolGenerationDiagnostic | null = null;

function diagnosticsLoggingEnabled(): boolean {
  return __DEV__ || process.env.EXPO_PUBLIC_SHOW_PROTOCOL_SOURCE_BADGE === 'true';
}

export function recordProtocolGenerationDiagnostic(
  diagnostic: ProtocolGenerationDiagnostic,
): void {
  latestDiagnostic = {
    ...diagnostic,
    fallbackReason: diagnostic.fallbackReason ?? diagnostic.reason,
    latencyMs: diagnostic.latencyMs,
  };

  if (diagnosticsLoggingEnabled()) {
    console.log('[Rise] Protocol generation diagnostic:', latestDiagnostic);
  }
}

export function getLatestProtocolGenerationDiagnostic(): ProtocolGenerationDiagnostic | null {
  return latestDiagnostic;
}

export function getProtocolSourceBadgeText(
  source: 'ai' | 'rule-based',
  fallbackReason?: string,
): ProtocolSourceBadgeText {
  if (source === 'ai') {
    return 'AI';
  }

  if (
    fallbackReason === 'ai-route-invalid-json' ||
    fallbackReason === 'ai-route-missing-plan' ||
    fallbackReason === 'ai-plan-schema-validation-failed'
  ) {
    return 'Rule (schema_error)';
  }

  return 'Rule (network_error)';
}
