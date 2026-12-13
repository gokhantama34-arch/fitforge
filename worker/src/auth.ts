import type { Env, JwtPayload, SubscriptionRow, UserPublicView, UserRow } from './types';

export const FREE_WEEKLY_AI_LIMIT = 3;
const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;
const JWT_TTL_SEC = 30 * 24 * 60 * 60; // 30 days
const PBKDF2_ITERATIONS = 100_000;

const te = new TextEncoder();

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(str: string): Uint8Array {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (str.length % 4)) % 4);
  const bin = atob(padded);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

export async function hashPassword(
  password: string,
  saltHex?: string
): Promise<{ hashHex: string; saltHex: string }> {
  const saltBytes = saltHex
    ? new Uint8Array(saltHex.match(/.{1,2}/g)!.map((h) => parseInt(h, 16)))
    : crypto.getRandomValues(new Uint8Array(16));

  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    te.encode(password),
    'PBKDF2',
    false,
    ['deriveBits']
  );

  const derivedBits = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: saltBytes,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    256
  );

  return {
    hashHex: toHex(new Uint8Array(derivedBits)),
    saltHex: toHex(saltBytes),
  };
}

export async function verifyPassword(
  password: string,
  expectedHashHex: string,
  saltHex: string
): Promise<boolean> {
  const { hashHex } = await hashPassword(password, saltHex);
  return constantTimeEqual(te.encode(hashHex), te.encode(expectedHashHex));
}

export async function sha256Hex(input: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', te.encode(input));
  return toHex(new Uint8Array(buf));
}

export async function signJwt(
  payload: Omit<JwtPayload, 'iat' | 'exp'>,
  secret: string
): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const fullPayload: JwtPayload = {
    ...payload,
    iat: now,
    exp: now + JWT_TTL_SEC,
  };
  const headerB64 = toBase64Url(te.encode(JSON.stringify({ alg: 'HS256', typ: 'JWT' })));
  const payloadB64 = toBase64Url(te.encode(JSON.stringify(fullPayload)));
  const data = `${headerB64}.${payloadB64}`;

  const key = await crypto.subtle.importKey(
    'raw',
    te.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('HMAC', key, te.encode(data));
  return `${data}.${toBase64Url(new Uint8Array(sig))}`;
}

export async function verifyJwt(token: string, secret: string): Promise<JwtPayload | null> {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [headerB64, payloadB64, sigB64] = parts;
  const data = `${headerB64}.${payloadB64}`;
  try {
    const key = await crypto.subtle.importKey(
      'raw',
      te.encode(secret),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['sign']
    );
    const expectedSig = new Uint8Array(await crypto.subtle.sign('HMAC', key, te.encode(data)));
    const actualSig = fromBase64Url(sigB64);
    if (!constantTimeEqual(expectedSig, actualSig)) return null;

    const payload = JSON.parse(new TextDecoder().decode(fromBase64Url(payloadB64))) as JwtPayload;
    if (!payload.sub || !payload.exp || payload.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return payload;
  } catch {
    return null;
  }
}

export async function getUserPublicView(env: Env, user: UserRow): Promise<UserPublicView> {
  const nowMs = Date.now();
  const sub = await env.DB.prepare(
    'SELECT * FROM subscriptions WHERE user_id = ? LIMIT 1'
  )
    .bind(user.id)
    .first<SubscriptionRow>();

  const playExpiryMs =
    sub && sub.status === 'ACTIVE' && sub.expiry_time_ms > nowMs ? sub.expiry_time_ms : 0;

  let giftExpiryMs = 0;
  try {
    const giftRow = await env.DB.prepare(
      'SELECT MAX(granted_until_ms) as max_until FROM gift_redemptions WHERE user_id = ? AND granted_until_ms > ?'
    )
      .bind(user.id, nowMs)
      .first<{ max_until: number | null }>();
    giftExpiryMs = Number(giftRow?.max_until ?? 0);
  } catch {
    // Gracefully fall back if migration 0002 has not yet been applied
    giftExpiryMs = 0;
  }

  const bestExpiryMs = Math.max(playExpiryMs, giftExpiryMs);
  const isPro = bestExpiryMs > nowMs;
  const proExpiryMs = isPro ? bestExpiryMs : null;

  const usageRow = await env.DB.prepare(
    'SELECT COUNT(*) as cnt FROM ai_usage_logs WHERE user_id = ? AND created_at_ms >= ?'
  )
    .bind(user.id, nowMs - SEVEN_DAYS_MS)
    .first<{ cnt: number }>();

  const weeklyAiUsed = Number(usageRow?.cnt ?? 0);
  const weeklyAiRemaining = isPro
    ? 9999
    : Math.max(0, FREE_WEEKLY_AI_LIMIT - weeklyAiUsed);

  return {
    id: user.id,
    email: user.email,
    name: user.name,
    isPro,
    proExpiryMs,
    weeklyAiUsed,
    weeklyAiLimit: isPro ? 9999 : FREE_WEEKLY_AI_LIMIT,
    weeklyAiRemaining,
  };
}

export async function requireAuthUser(
  request: Request,
  env: Env
): Promise<{ user: UserRow; publicView: UserPublicView } | null> {
  const authHeader = request.headers.get('Authorization') || '';
  if (!authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  if (!token) return null;
  const payload = await verifyJwt(token, env.JWT_SECRET);
  if (!payload) return null;

  const user = await env.DB.prepare('SELECT * FROM users WHERE id = ? LIMIT 1')
    .bind(payload.sub)
    .first<UserRow>();
  if (!user) return null;

  const publicView = await getUserPublicView(env, user);
  return { user, publicView };
}

export function generateSixDigitCode(): string {
  const arr = new Uint32Array(1);
  crypto.getRandomValues(arr);
  return String(100000 + (arr[0] % 900000));
}

export async function deleteUserCascade(env: Env, userId: string): Promise<void> {
  // Explicitly purge all child tables plus user row inside a single batch so cascade
  // guarantees 0 orphaned rows regardless of per-connection SQLite foreign_keys pragma.
  await env.DB.batch([
    env.DB.prepare('DELETE FROM password_reset_codes WHERE user_id = ?').bind(userId),
    env.DB.prepare('DELETE FROM sync_blobs WHERE user_id = ?').bind(userId),
    env.DB.prepare('DELETE FROM ai_usage_logs WHERE user_id = ?').bind(userId),
    env.DB.prepare('DELETE FROM subscriptions WHERE user_id = ?').bind(userId),
    env.DB.prepare('DELETE FROM gift_redemptions WHERE user_id = ?').bind(userId),
    env.DB.prepare('DELETE FROM users WHERE id = ?').bind(userId),
  ]);
}
