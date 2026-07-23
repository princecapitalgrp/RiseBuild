import { AgentInputSchema } from './AgentInputSchema';
import { buildAgentSystemPrompt } from './agentSystemPrompt';
import { OperatingPlanSchema } from '../storage/validators';

const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type',
};

function jsonResponse(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...CORS_HEADERS,
      'Content-Type': 'application/json',
    },
  });
}

function parseAiJson(text: string): unknown {
  const cleaned = text.replace(/^```(?:json)?\n?/, '').replace(/\n?```$/, '').trim();
  return JSON.parse(cleaned);
}

// The model occasionally emits enum synonyms (e.g. confidenceNote 'moderate') that fail
// OperatingPlanSchema and 500 the request. Normalize known drift in place before validation.
const CONFIDENCE_NOTE_ALIASES: Record<string, 'high' | 'medium' | 'low'> = {
  moderate: 'medium', mid: 'medium', med: 'medium', neutral: 'medium',
  hi: 'high', strong: 'high',
  lo: 'low', weak: 'low',
};

export function normalizeEnumDrift(candidate: unknown): void {
  if (!candidate || typeof candidate !== 'object') return;
  const c = candidate as Record<string, unknown>;
  if (typeof c.confidenceNote === 'string') {
    const alias = CONFIDENCE_NOTE_ALIASES[c.confidenceNote.trim().toLowerCase()];
    if (alias) c.confidenceNote = alias;
  }
}

export function getAnthropicApiKey(): string | null {
  return (
    process.env.ANTHROPIC_API_KEY ||
    process.env.ANTHROPIC ||
    process.env.anthropicbumba ||
    null
  );
}

export async function generateProtocolFromBody(body: unknown): Promise<Response> {
  const parsed = AgentInputSchema.safeParse(body);
  if (!parsed.success) {
    if (process.env.NODE_ENV !== 'production') {
      console.warn('[Rise API] generate-protocol: validation failed', parsed.error.flatten());
    }
    return jsonResponse(
      { error: 'Request validation failed', details: parsed.error.flatten() },
      400,
    );
  }

  const apiKey = getAnthropicApiKey();
  if (!apiKey) {
    return jsonResponse(
      { error: 'Server configuration error', code: 'missing-anthropic-api-key', fallback: true },
      500,
    );
  }

  const req = parsed.data;
  const userMessage = `Generate one ${req.available_window}-minute morning protocol for ${req.archetype} in ${req.operating_mode}. Return JSON only.`;

  // Unconditional, server-side-only key diagnostics (all environments). Reports
  // presence per env var name (never the value), plus the length and first 7
  // chars ("sk-ant-") of whichever key is actually used — enough to confirm the
  // key looks real without ever logging the secret.
  console.error(
    '[Rise API] Anthropic key check:',
    JSON.stringify({
      ANTHROPIC_API_KEY: Boolean(process.env.ANTHROPIC_API_KEY),
      ANTHROPIC: Boolean(process.env.ANTHROPIC),
      anthropicbumba: Boolean(process.env.anthropicbumba),
      usedLength: apiKey.length,
      usedPrefix: apiKey.slice(0, 7),
    }),
  );

  let aiResponseText: string;
  try {
    const anthropicResponse = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: 'claude-sonnet-4-6',
        max_tokens: 2400,
        system: buildAgentSystemPrompt(req),
        messages: [{ role: 'user', content: userMessage }],
      }),
    });

    if (!anthropicResponse.ok) {
      const errorText = await anthropicResponse.text();
      // Logged unconditionally (all environments) — this is the literal Anthropic
      // error body for a non-OK /v1/messages response, the primary signal for
      // diagnosing production 400s. Must surface in Vercel function logs.
      console.error('[Rise API] Anthropic error:', anthropicResponse.status, errorText);
      return jsonResponse(
        {
          error: 'AI generation failed',
          code: 'anthropic-non-ok',
          status: anthropicResponse.status,
          fallback: true,
        },
        500,
      );
    }

    const anthropicData = await anthropicResponse.json() as {
      content?: Array<{ type: string; text: string }>;
    };

    const textContent = anthropicData.content?.find(content => content.type === 'text');
    if (!textContent?.text) {
      return jsonResponse({ error: 'Empty AI response', fallback: true }, 500);
    }

    aiResponseText = textContent.text;
  } catch (err) {
    console.error('[Rise API] Anthropic fetch error:', err);
    return jsonResponse(
      {
        error: 'Network error reaching AI service',
        details: err instanceof Error ? err.message : String(err),
        fallback: true,
      },
      500,
    );
  }

  let planCandidate: unknown;
  try {
    planCandidate = parseAiJson(aiResponseText);
  } catch {
    console.error('[Rise API] Failed to parse AI JSON response:', aiResponseText.slice(0, 200));
    return jsonResponse({ error: 'AI response was not valid JSON', fallback: true }, 500);
  }

  const candidateWithoutUid =
    planCandidate && typeof planCandidate === 'object'
      ? { ...planCandidate, uid: undefined }
      : planCandidate;

  if (candidateWithoutUid && typeof candidateWithoutUid === 'object') {
    delete (candidateWithoutUid as { uid?: unknown }).uid;
  }

  normalizeEnumDrift(candidateWithoutUid);

  const planResult = OperatingPlanSchema.omit({ uid: true }).safeParse(candidateWithoutUid);
  if (!planResult.success) {
    console.error('[Rise API] AI response failed schema validation:', planResult.error.flatten());
    return jsonResponse(
      { error: 'AI response failed schema validation', details: planResult.error.flatten(), fallback: true },
      500,
    );
  }

  return jsonResponse({ plan: planResult.data }, 200);
}

export function generateProtocolOptionsResponse(): Response {
  return new Response(null, {
    status: 204,
    headers: CORS_HEADERS,
  });
}
