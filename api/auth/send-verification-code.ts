import type { IncomingMessage, ServerResponse } from 'node:http';
import { handleSendVerificationCode } from '../../server/emailVerification.ts';

type VercelRequest = IncomingMessage & { body?: unknown; headers: Record<string, string | string[] | undefined> };

async function readJsonBody(req: VercelRequest): Promise<unknown> {
  if (req.body !== undefined) return req.body;
  const chunks: Buffer[] = [];
  let totalBytes = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    totalBytes += buf.length;
    if (totalBytes > 32 * 1024) {
      throw new Error('Payload too large');
    }
    chunks.push(buf);
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  return raw ? JSON.parse(raw) : {};
}

export default async function handler(req: VercelRequest, res: ServerResponse) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  if (req.method !== 'POST') {
    res.statusCode = 405;
    res.end(JSON.stringify({ error: 'Méthode non autorisée.' }));
    return;
  }

  try {
    const body = await readJsonBody(req);
    const authRaw = req.headers.authorization;
    const authHeader = Array.isArray(authRaw) ? authRaw[0] : authRaw;
    const forwarded = req.headers['x-forwarded-for'];
    const clientIp = Array.isArray(forwarded) ? forwarded[0] : forwarded?.split(',')[0]?.trim();

    const result = await handleSendVerificationCode({
      authHeader,
      body,
      clientIp,
    });
    res.statusCode = result.status;
    res.end(JSON.stringify(result.body));
  } catch {
    res.statusCode = 400;
    res.end(JSON.stringify({ error: 'Requête invalide.' }));
  }
}
