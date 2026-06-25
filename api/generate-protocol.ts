import {
  generateProtocolFromBody,
  generateProtocolOptionsResponse,
} from '../src/agent/generateProtocolHandler';

type VercelRequest = {
  method?: string;
  body?: unknown;
};

type VercelResponse = {
  setHeader(name: string, value: string): void;
  status(code: number): VercelResponse;
  send(body: string): void;
  json(body: unknown): void;
};

async function sendFetchResponse(response: Response, res: VercelResponse): Promise<void> {
  response.headers.forEach((value: string, key: string) => {
    res.setHeader(key, value);
  });

  res.status(response.status).send(await response.text());
}

export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  if (req.method === 'OPTIONS') {
    await sendFetchResponse(generateProtocolOptionsResponse(), res);
    return;
  }

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST, OPTIONS');
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  await sendFetchResponse(await generateProtocolFromBody(req.body), res);
}
