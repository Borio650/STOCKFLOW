import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { cert, getApps, initializeApp, type ServiceAccount } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const CODE_TTL_MS = 10 * 60 * 1000; // 10 minutes
const RESEND_COOLDOWN_MS = 45 * 1000; // 45 seconds
const MAX_ATTEMPTS_PER_CODE = 5;
const MAX_SENDS_PER_HOUR = 8;
const HOUR_MS = 60 * 60 * 1000;

interface FirebaseClientConfig {
  projectId: string;
  apiKey: string;
}

interface ChallengePayload {
  uid: string;
  email: string;
  nonce: string;
  expiresAt: number;
  codeHash: string;
}

interface InMemoryChallengeState {
  nonce: string;
  email: string;
  codeHash: string;
  expiresAt: number;
  attempts: number;
  lastSentAt: number;
}

interface RateBucket {
  timestamps: number[];
}

export interface ApiResult {
  status: number;
  body: Record<string, unknown>;
}

const FALLBACK_OTP_KEY = crypto.randomBytes(32);
const activeChallengesByUid = new Map<string, InMemoryChallengeState>();
const consumedOrLockedNonces = new Map<string, number>();
const hourlySendBuckets = new Map<string, RateBucket>();

function getOtpSigningKey(): Buffer {
  const configured = process.env.OTP_SIGNING_SECRET?.trim();
  if (configured && configured.length >= 16) {
    return crypto.createHash('sha256').update(configured).digest();
  }
  return FALLBACK_OTP_KEY;
}

function readFirebaseClientConfig(): FirebaseClientConfig {
  const envProjectId = process.env.FIREBASE_PROJECT_ID?.trim();
  const envApiKey = process.env.FIREBASE_WEB_API_KEY?.trim();
  if (envProjectId && envApiKey) {
    return { projectId: envProjectId, apiKey: envApiKey };
  }

  const candidatePaths = [
    path.resolve(process.cwd(), 'firebase-applet-config.json'),
    path.resolve(__dirname, '..', 'firebase-applet-config.json'),
  ];

  for (const configPath of candidatePaths) {
    if (!fs.existsSync(configPath)) continue;
    const raw = fs.readFileSync(configPath, 'utf8');
    const parsed = JSON.parse(raw) as Partial<FirebaseClientConfig>;
    if (parsed.projectId && parsed.apiKey) {
      return {
        projectId: parsed.projectId,
        apiKey: parsed.apiKey,
      };
    }
  }

  throw new Error('Configuration Firebase introuvable.');
}

function ensureFirebaseAdminApp(): void {
  if (getApps().length > 0) return;
  const { projectId } = readFirebaseClientConfig();
  const rawSa = process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim();
  if (rawSa) {
    const parsed = JSON.parse(rawSa) as ServiceAccount & { private_key?: string };
    if (typeof parsed.private_key === 'string') {
      parsed.private_key = parsed.private_key.replace(/\\n/g, '\n');
    }
    initializeApp({
      credential: cert(parsed),
      projectId,
    });
    return;
  }
  initializeApp({ projectId });
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function cleanupExpiredState(now: number): void {
  for (const [uid, entry] of activeChallengesByUid.entries()) {
    if (entry.expiresAt + HOUR_MS < now) {
      activeChallengesByUid.delete(uid);
    }
  }
  for (const [nonce, expiresAt] of consumedOrLockedNonces.entries()) {
    if (expiresAt + HOUR_MS < now) {
      consumedOrLockedNonces.delete(nonce);
    }
  }
  for (const [key, bucket] of hourlySendBuckets.entries()) {
    const recent = bucket.timestamps.filter((ts) => now - ts < HOUR_MS);
    if (recent.length === 0) {
      hourlySendBuckets.delete(key);
    } else {
      bucket.timestamps = recent;
    }
  }
}

function signChallengePayload(payload: ChallengePayload): string {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', getOtpSigningKey()).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyChallengeToken(token: string): ChallengePayload | null {
  if (typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, providedSig] = parts;
  if (!encoded || !providedSig) return null;

  const expectedSig = crypto
    .createHmac('sha256', getOtpSigningKey())
    .update(encoded)
    .digest('base64url');

  const a = Buffer.from(providedSig, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as Partial<ChallengePayload>;
    if (
      typeof parsed.uid !== 'string' ||
      typeof parsed.email !== 'string' ||
      typeof parsed.nonce !== 'string' ||
      typeof parsed.expiresAt !== 'number' ||
      typeof parsed.codeHash !== 'string'
    ) {
      return null;
    }
    return parsed as ChallengePayload;
  } catch {
    return null;
  }
}

function computeOtpHash(params: {
  uid: string;
  email: string;
  nonce: string;
  expiresAt: number;
  code: string;
}): string {
  const normalizedEmail = params.email.trim().toLowerCase();
  return crypto
    .createHmac('sha256', getOtpSigningKey())
    .update(`${params.uid}:${normalizedEmail}:${params.nonce}:${params.expiresAt}:${params.code}`)
    .digest('hex');
}

function safeEqualHex(leftHex: string, rightHex: string): boolean {
  if (!/^[0-9a-f]+$/i.test(leftHex) || !/^[0-9a-f]+$/i.test(rightHex)) {
    return false;
  }
  const left = Buffer.from(leftHex, 'hex');
  const right = Buffer.from(rightHex, 'hex');
  return left.length === right.length && crypto.timingSafeEqual(left, right);
}

interface VerifiedCaller {
  uid: string;
  email: string;
  displayName: string;
  emailVerified: boolean;
}

async function verifyCallerFromAuthHeader(authHeader: string | undefined): Promise<VerifiedCaller | ApiResult> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return {
      status: 401,
      body: { error: 'Session utilisateur requise pour cette opération.' },
    };
  }
  const idToken = authHeader.slice('Bearer '.length).trim();
  if (!idToken || idToken.length > 8192) {
    return {
      status: 401,
      body: { error: 'Jeton d’authentification invalide.' },
    };
  }

  const { apiKey } = readFirebaseClientConfig();
  const lookupRes = await fetch(
    `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(apiKey)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken }),
    }
  );

  if (!lookupRes.ok) {
    return {
      status: 401,
      body: { error: 'Votre session a expiré. Veuillez vous reconnecter.' },
    };
  }

  const data = (await lookupRes.json()) as {
    users?: Array<{
      localId?: string;
      email?: string;
      displayName?: string;
      emailVerified?: boolean;
      disabled?: boolean;
    }>;
  };
  const user = data.users?.[0];
  if (!user || !user.localId || !user.email || user.disabled) {
    return {
      status: 401,
      body: { error: 'Compte utilisateur introuvable ou désactivé.' },
    };
  }

  return {
    uid: user.localId,
    email: user.email.trim().toLowerCase(),
    displayName: (user.displayName || '').trim(),
    emailVerified: Boolean(user.emailVerified),
  };
}

function buildEmailTemplates(params: { fullName: string; code: string }) {
  const safeName = escapeHtml(params.fullName || 'Client');
  const safeCode = escapeHtml(params.code);
  const subject = `${params.code} — Votre code de validation STOCKFLOW`;
  const text = [
    `Bonjour ${params.fullName || ''},`,
    '',
    `Votre code de validation à 4 chiffres pour activer votre compte STOCKFLOW est : ${params.code}`,
    '',
    'Ce code est valable pendant 10 minutes. Ne le partagez avec personne.',
    '',
    'Si vous n’êtes pas à l’origine de cette demande, vous pouvez ignorer cet e-mail.',
  ].join('\n');

  const html = `
<!DOCTYPE html>
<html lang="fr">
  <body style="margin:0;padding:24px;background:#F8F9FC;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#172B4D;">
    <div style="max-width:480px;margin:0 auto;background:#FFFFFF;border:1px solid #E2E8F0;border-radius:20px;padding:32px;">
      <p style="margin:0 0 8px;font-size:13px;font-weight:700;letter-spacing:0.08em;color:#3267D6;text-transform:uppercase;">STOCKFLOW</p>
      <h1 style="margin:0 0 16px;font-size:22px;line-height:1.3;color:#172B4D;">Validez votre adresse e-mail</h1>
      <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#475569;">
        Bonjour ${safeName},<br />
        Saisissez le code à 4 chiffres ci-dessous dans l’application pour confirmer votre compte :
      </p>
      <div style="margin:0 0 20px;padding:18px 24px;background:#F1F5F9;border-radius:14px;text-align:center;">
        <span style="font-family:'IBM Plex Mono',Consolas,monospace;font-size:32px;font-weight:700;letter-spacing:0.35em;color:#172B4D;">${safeCode}</span>
      </div>
      <p style="margin:0;font-size:12px;line-height:1.6;color:#64748B;">
        Ce code expire dans 10 minutes et reste strictement personnel.
      </p>
    </div>
  </body>
</html>`.trim();

  return { subject, text, html };
}

async function sendOtpViaEmailProvider(params: {
  toEmail: string;
  fullName: string;
  code: string;
}): Promise<ApiResult | null> {
  const resendKey = process.env.RESEND_API_KEY?.trim();
  const brevoKey = process.env.BREVO_API_KEY?.trim();
  const { subject, text, html } = buildEmailTemplates({
    fullName: params.fullName,
    code: params.code,
  });

  if (resendKey) {
    const from = process.env.EMAIL_FROM?.trim() || 'STOCKFLOW <onboarding@resend.dev>';
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to: [params.toEmail],
        subject,
        html,
        text,
      }),
    });

    if (!res.ok) {
      const errBody = await res.text().catch(() => '');
      console.error('Resend API error:', res.status, errBody.slice(0, 300));
      return {
        status: 502,
        body: {
          error:
            "L'envoi de l'e-mail via Resend a échoué. Vérifiez votre clé RESEND_API_KEY et votre adresse expéditeur EMAIL_FROM.",
          code: 'EMAIL_DELIVERY_FAILED',
        },
      };
    }
    return null;
  }

  if (brevoKey) {
    const rawFrom = process.env.EMAIL_FROM?.trim() || 'no-reply@stockflow.app';
    const match = rawFrom.match(/^(.*?)<([^>]+)>$/);
    const sender = match
      ? { name: match[1].trim() || 'STOCKFLOW', email: match[2].trim() }
      : { name: 'STOCKFLOW', email: rawFrom };

    const res = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: {
        'api-key': brevoKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        sender,
        to: [{ email: params.toEmail, name: params.fullName || params.toEmail }],
        subject,
        htmlContent: html,
        textContent: text,
      }),
    });

    if (!res.ok) {
      const errBody = await res.text().catch(() => '');
      console.error('Brevo API error:', res.status, errBody.slice(0, 300));
      return {
        status: 502,
        body: {
          error:
            "L'envoi de l'e-mail via Brevo a échoué. Vérifiez votre clé BREVO_API_KEY et votre expéditeur EMAIL_FROM.",
          code: 'EMAIL_DELIVERY_FAILED',
        },
      };
    }
    return null;
  }

  return {
    status: 200,
    body: {
      ok: false,
      fallbackRequired: true,
      error:
        "L'envoi de code à 4 chiffres nécessite la configuration de RESEND_API_KEY ou BREVO_API_KEY sur le serveur.",
      code: 'EMAIL_PROVIDER_NOT_CONFIGURED',
    },
  };
}

export async function handleSendVerificationCode(params: {
  authHeader: string | undefined;
  body: unknown;
  clientIp?: string;
}): Promise<ApiResult> {
  const now = Date.now();
  cleanupExpiredState(now);

  const caller = await verifyCallerFromAuthHeader(params.authHeader);
  if ('status' in caller) return caller;

  if (caller.emailVerified) {
    return {
      status: 200,
      body: { alreadyVerified: true },
    };
  }

  const existing = activeChallengesByUid.get(caller.uid);
  if (existing && now - existing.lastSentAt < RESEND_COOLDOWN_MS) {
    const retryAfterSeconds = Math.ceil((RESEND_COOLDOWN_MS - (now - existing.lastSentAt)) / 1000);
    return {
      status: 429,
      body: {
        error: `Veuillez patienter ${retryAfterSeconds} seconde(s) avant de demander un nouveau code.`,
        retryAfterSeconds,
      },
    };
  }

  const bucketKey = `${caller.uid}:${params.clientIp || 'unknown'}`;
  const bucket = hourlySendBuckets.get(bucketKey) || { timestamps: [] };
  bucket.timestamps = bucket.timestamps.filter((ts) => now - ts < HOUR_MS);
  if (bucket.timestamps.length >= MAX_SENDS_PER_HOUR) {
    return {
      status: 429,
      body: {
        error: "Trop de codes demandés pour cette adresse. Réessayez dans environ une heure.",
      },
    };
  }

  const bodyObj =
    params.body && typeof params.body === 'object' ? (params.body as Record<string, unknown>) : {};
  const requestedName =
    typeof bodyObj.fullName === 'string' && bodyObj.fullName.trim().length > 0
      ? bodyObj.fullName.trim().slice(0, 120)
      : caller.displayName;

  const code = crypto.randomInt(0, 10000).toString().padStart(4, '0');
  const nonce = crypto.randomBytes(12).toString('hex');
  const expiresAt = now + CODE_TTL_MS;
  const codeHash = computeOtpHash({
    uid: caller.uid,
    email: caller.email,
    nonce,
    expiresAt,
    code,
  });

  const deliveryError = await sendOtpViaEmailProvider({
    toEmail: caller.email,
    fullName: requestedName,
    code,
  });
  if (deliveryError) {
    return deliveryError;
  }

  bucket.timestamps.push(now);
  hourlySendBuckets.set(bucketKey, bucket);

  activeChallengesByUid.set(caller.uid, {
    nonce,
    email: caller.email,
    codeHash,
    expiresAt,
    attempts: 0,
    lastSentAt: now,
  });

  const challengeToken = signChallengePayload({
    uid: caller.uid,
    email: caller.email,
    nonce,
    expiresAt,
    codeHash,
  });

  return {
    status: 200,
    body: {
      ok: true,
      email: caller.email,
      challengeToken,
      expiresAt,
      cooldownSeconds: Math.ceil(RESEND_COOLDOWN_MS / 1000),
    },
  };
}

export async function handleVerifyVerificationCode(params: {
  authHeader: string | undefined;
  body: unknown;
}): Promise<ApiResult> {
  const now = Date.now();
  cleanupExpiredState(now);

  const caller = await verifyCallerFromAuthHeader(params.authHeader);
  if ('status' in caller) return caller;

  if (caller.emailVerified) {
    return {
      status: 200,
      body: { ok: true, alreadyVerified: true },
    };
  }

  const bodyObj =
    params.body && typeof params.body === 'object' ? (params.body as Record<string, unknown>) : {};
  const rawCode = typeof bodyObj.code === 'string' ? bodyObj.code.trim() : '';
  const rawChallengeToken =
    typeof bodyObj.challengeToken === 'string' ? bodyObj.challengeToken.trim() : '';

  if (!/^\d{4}$/.test(rawCode)) {
    return {
      status: 400,
      body: { error: 'Veuillez saisir un code valide à 4 chiffres.' },
    };
  }

  let challenge: ChallengePayload | null = null;
  if (rawChallengeToken) {
    const parsedToken = verifyChallengeToken(rawChallengeToken);
    if (
      parsedToken &&
      parsedToken.uid === caller.uid &&
      parsedToken.email === caller.email
    ) {
      challenge = parsedToken;
    }
  }

  const memState = activeChallengesByUid.get(caller.uid);
  if (!challenge && memState && memState.email === caller.email) {
    challenge = {
      uid: caller.uid,
      email: memState.email,
      nonce: memState.nonce,
      expiresAt: memState.expiresAt,
      codeHash: memState.codeHash,
    };
  }

  if (!challenge) {
    return {
      status: 400,
      body: {
        error: 'Aucun code actif trouvé. Cliquez sur « Renvoyer un code » pour en recevoir un nouveau.',
      },
    };
  }

  if (consumedOrLockedNonces.has(challenge.nonce)) {
    return {
      status: 400,
      body: {
        error: 'Ce code a déjà été utilisé ou invalidé. Demandez un nouveau code.',
      },
    };
  }

  if (now > challenge.expiresAt) {
    consumedOrLockedNonces.set(challenge.nonce, challenge.expiresAt);
    activeChallengesByUid.delete(caller.uid);
    return {
      status: 400,
      body: {
        error: 'Ce code a expiré (validité 10 minutes). Cliquez sur « Renvoyer un code ».',
      },
    };
  }

  if (memState && memState.nonce === challenge.nonce && memState.attempts >= MAX_ATTEMPTS_PER_CODE) {
    consumedOrLockedNonces.set(challenge.nonce, challenge.expiresAt);
    activeChallengesByUid.delete(caller.uid);
    return {
      status: 429,
      body: {
        error: 'Trop de tentatives incorrectes. Veuillez demander un nouveau code.',
      },
    };
  }

  const computedHash = computeOtpHash({
    uid: caller.uid,
    email: caller.email,
    nonce: challenge.nonce,
    expiresAt: challenge.expiresAt,
    code: rawCode,
  });

  if (!safeEqualHex(computedHash, challenge.codeHash)) {
    if (memState && memState.nonce === challenge.nonce) {
      memState.attempts += 1;
      if (memState.attempts >= MAX_ATTEMPTS_PER_CODE) {
        consumedOrLockedNonces.set(challenge.nonce, challenge.expiresAt);
        activeChallengesByUid.delete(caller.uid);
        return {
          status: 429,
          body: {
            error: 'Trop de tentatives incorrectes. Veuillez demander un nouveau code.',
          },
        };
      }
      const remaining = MAX_ATTEMPTS_PER_CODE - memState.attempts;
      return {
        status: 400,
        body: {
          error: `Code incorrect. Il vous reste ${remaining} tentative(s).`,
        },
      };
    }

    return {
      status: 400,
      body: { error: 'Code incorrect. Vérifiez les 4 chiffres reçus par e-mail.' },
    };
  }

  try {
    ensureFirebaseAdminApp();
    await getAuth().updateUser(caller.uid, { emailVerified: true });
  } catch (err) {
    console.error('Firebase Admin updateUser error:', err instanceof Error ? err.message : err);
    return {
      status: 200,
      body: {
        ok: false,
        fallbackRequired: true,
        error:
          "Le code est valide, mais la validation serveur Firebase requiert FIREBASE_SERVICE_ACCOUNT_JSON dans les secrets d'environnement.",
        code: 'FIREBASE_ADMIN_NOT_CONFIGURED',
      },
    };
  }

  consumedOrLockedNonces.set(challenge.nonce, challenge.expiresAt);
  activeChallengesByUid.delete(caller.uid);

  return {
    status: 200,
    body: { ok: true, emailVerified: true },
  };
}
