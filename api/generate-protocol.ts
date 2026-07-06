/**
 * Vercel serverless adapter for POST /api/generate-protocol.
 *
 * The generation contract lives in src/agent/generateProtocolHandler.ts so the
 * app and deployed function cannot drift on validation, privacy, or response
 * shape. The mobile client expects a JSON envelope: { plan: OperatingPlan }.
 */

import type { VercelRequest, VercelResponse } from '@vercel/node';
import {
  generateProtocolFromBody,
  generateProtocolOptionsResponse,
} from '../src/agent/generateProtocolHandler';

async function writeWebResponse(
  webResponse: Response,
  res: VercelResponse,
): Promise<void> {
  webResponse.headers.forEach((value: string, key: string) => {
    res.setHeader(key, value);
  });

  const text = await webResponse.text();
  res.status(webResponse.status).send(text);
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method === 'OPTIONS') {
    await writeWebResponse(generateProtocolOptionsResponse(), res);
    return;
  }

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST, OPTIONS');
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  await writeWebResponse(await generateProtocolFromBody(req.body), res);
}
