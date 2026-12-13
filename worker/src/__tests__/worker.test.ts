import { describe, it, expect, beforeEach } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import worker from '../index';
import type { Env } from '../types';

function createMockD1(): { db: D1Database; raw: DatabaseSync } {
  const raw = new DatabaseSync(':memory:');
  const schemaPath = path.resolve(__dirname, '../../migrations/0001_init.sql');
  const giftSchemaPath = path.resolve(__dirname, '../../migrations/0002_gift_codes.sql');
  raw.exec(fs.readFileSync(schemaPath, 'utf8'));
  raw.exec(fs.readFileSync(giftSchemaPath, 'utf8'));

  const makeStmt = (query: string, bound: unknown[] = []) => ({
    bind(...params: unknown[]) {
      return makeStmt(query, params);
    },
    async first<T = Record<string, unknown>>() {
      const stmt = raw.prepare(query);
      const row = stmt.get(...(bound as never[]));
      return (row ?? null) as T | null;
    },
    async all<T = Record<string, unknown>>() {
      const stmt = raw.prepare(query);
      const rows = stmt.all(...(bound as never[]));
      return { results: rows as T[], success: true, meta: {} };
    },
    async run() {
      const stmt = raw.prepare(query);
      const res = stmt.run(...(bound as never[]));
      return { success: true, meta: { changes: Number(res.changes ?? 0) } };
    },
  });

  const db = {
    prepare(query: string) {
      return makeStmt(query);
    },
    async batch(stmts: Array<{ run: () => Promise<unknown> }>) {
      const out = [];
      for (const s of stmts) out.push(await s.run());
      return out;
    },
  } as unknown as D1Database;

  return { db, raw };
}

function createEnv(
  aiMode: 'valid_json' | 'malformed_json' = 'valid_json',
  extra: Partial<Env> = {}
) {
  const { db, raw } = createMockD1();
  const mockAi = {
    async run(_model: string, input: Record<string, unknown>) {
      if (aiMode === 'malformed_json') {
        return { response: 'Sorry I cannot format JSON right now!' };
      }
      const promptStr = JSON.stringify(input);
      if (promptStr.includes('items') || promptStr.includes('meal') || promptStr.includes('image')) {
        return {
          response: JSON.stringify({
            items: [
              { name: 'Izgara Tavuk Göğsü', grams: 180, kcal: 297, protein: 55.8, carbs: 0, fat: 6.5 },
              { name: 'Bulgur Pilavı', grams: 120, kcal: 138, protein: 4.1, carbs: 24.6, fat: 2.6 },
            ],
            note: 'Yüksek proteinli dengeli recomp öğünü.',
          }),
        };
      }
      return {
        response: JSON.stringify({
          headline: 'Harika Recomp İlerleyişi',
          summary: 'Protein hedefin güçlü, göğüs kasın hazır.',
          tips: ['Bench press ağırlığını +2,5 kg artır.', 'Günlük 8500 adımı koru.'],
        }),
      };
    },
  } as unknown as Ai;

  const env: Env = {
    DB: db,
    AI: mockAi,
    JWT_SECRET: 'test-super-secret-jwt-key-1234567890',
    ALLOWED_ORIGINS: '*',
    ALLOW_UNVERIFIED_DEV_BILLING: 'false',
    ...extra,
  };
  return { env, raw };
}

async function call(env: Env, urlPath: string, init: RequestInit = {}) {
  const req = new Request(`https://fitforge-api.test${urlPath}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init.headers || {}),
    },
  });
  const ctx = {
    waitUntil() {},
    passThroughOnException() {},
  } as unknown as ExecutionContext;
  const res = await worker.fetch(req, env, ctx);
  const body = await res.json().catch(() => ({}));
  return { status: res.status, body: body as Record<string, unknown>, headers: res.headers };
}

describe('FitForge Cloudflare Worker API', () => {
  let env: Env;
  let raw: DatabaseSync;

  beforeEach(() => {
    const setup = createEnv('valid_json');
    env = setup.env;
    raw = setup.raw;
  });

  it('returns healthy status from GET /api/health', async () => {
    const res = await call(env, '/api/health');
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(true);
    expect(res.body.aiProvider).toBe('workers_ai');
  });

  it('handles register, login, me, wrong password, and forgot/reset password flow', async () => {
    const reg = await call(env, '/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ name: 'Gökhan', email: 'test@fitforge.app', password: 'Password123!' }),
    });
    expect(reg.status).toBe(201);
    expect(typeof reg.body.token).toBe('string');

    const badLogin = await call(env, '/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'test@fitforge.app', password: 'WrongPassword' }),
    });
    expect(badLogin.status).toBe(401);

    const me = await call(env, '/api/auth/me', {
      headers: { Authorization: `Bearer ${reg.body.token}` },
    });
    expect(me.status).toBe(200);
    const user = me.body.user as Record<string, unknown>;
    expect(user.isPro).toBe(false);
    expect(user.weeklyAiRemaining).toBe(3);

    const forgot = await call(env, '/api/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email: 'test@fitforge.app' }),
    });
    // Critical #1: default production mode MUST fail closed (503) and NEVER leak devCode
    expect(forgot.status).toBe(503);
    expect(forgot.body.devCode).toBeUndefined();

    // Only when explicit ALLOW_DEV_RESET_CODE === 'true' is devCode issued
    const devEnv: Env = { ...env, ALLOW_DEV_RESET_CODE: 'true' };
    const forgotDev = await call(devEnv, '/api/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email: 'test@fitforge.app' }),
    });
    expect(forgotDev.status).toBe(200);
    const code = forgotDev.body.devCode as string;
    expect(code).toMatch(/^\d{6}$/);

    const reset = await call(devEnv, '/api/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify({ email: 'test@fitforge.app', code, newPassword: 'NewPassword456!' }),
    });
    expect(reset.status).toBe(200);

    const newLogin = await call(env, '/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: 'test@fitforge.app', password: 'NewPassword456!' }),
    });
    expect(newLogin.status).toBe(200);
  });

  it('Review Focus #3: enforces last-write-wins sync merge and full cascade delete on DELETE /api/auth/account', async () => {
    const reg = await call(env, '/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ name: 'SyncUser', email: 'sync@fitforge.app', password: 'Password123!' }),
    });
    const token = reg.body.token as string;
    const authHeaders = { Authorization: `Bearer ${token}` };

    // Push newer profile
    const push1 = await call(env, '/api/sync/push', {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        bundle: {
          profile: {
            updatedAt: '2026-12-13T12:00:00.000Z',
            data: { name: 'Newer Name', weightKg: 78 },
          },
        },
      }),
    });
    expect(push1.status).toBe(200);

    // Push STALE older profile -> must NOT overwrite
    await call(env, '/api/sync/push', {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({
        bundle: {
          profile: {
            updatedAt: '2026-12-10T08:00:00.000Z',
            data: { name: 'Stale Old Name', weightKg: 90 },
          },
        },
      }),
    });

    const pull = await call(env, '/api/sync/pull', { headers: authHeaders });
    expect(pull.status).toBe(200);
    const pulledBundle = pull.body.bundle as Record<string, { data: { name: string } }>;
    expect(pulledBundle.profile.data.name).toBe('Newer Name');

    // Create AI usage + reset code so cascade delete has rows in multiple tables
    await call(env, '/api/ai/coach', {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ question: 'Test', context: {} }),
    });
    await call(env, '/api/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email: 'sync@fitforge.app' }),
    });

    // Important #1: Empty password with Bearer JWT MUST fail with 401
    const emptyPwDel = await call(env, '/api/auth/account', {
      method: 'DELETE',
      headers: authHeaders,
      body: JSON.stringify({ password: '' }),
    });
    expect(emptyPwDel.status).toBe(401);

    const del = await call(env, '/api/auth/account', {
      method: 'DELETE',
      headers: authHeaders,
      body: JSON.stringify({ password: 'Password123!' }),
    });
    expect(del.status).toBe(200);

    for (const table of ['users', 'password_reset_codes', 'sync_blobs', 'ai_usage_logs', 'subscriptions']) {
      const row = raw.prepare(`SELECT COUNT(*) as cnt FROM ${table}`).get() as { cnt: number };
      expect(row.cnt, `Table ${table} still has orphaned rows`).toBe(0);
    }
  });

  it('Review Focus #4: rejects unauth/oversized/bad-mime images without using quota, enforces 3/week free quota, passes Pro unlimited, handles malformed AI, never persists photo', async () => {
    const unauth = await call(env, '/api/ai/analyze-meal', {
      method: 'POST',
      body: JSON.stringify({ text: 'tavuk pilav' }),
    });
    expect(unauth.status).toBe(401);

    const reg = await call(env, '/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ name: 'AiUser', email: 'ai@fitforge.app', password: 'Password123!' }),
    });
    const token = reg.body.token as string;
    const authHeaders = { Authorization: `Bearer ${token}` };

    // Bad MIME type -> 400 and does NOT consume quota
    const badMime = await call(env, '/api/ai/analyze-meal', {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ imageBase64: 'AAAA', mimeType: 'application/pdf' }),
    });
    expect(badMime.status).toBe(400);

    // Important #6: Corrupt non-base64 image returns 400 INVALID_INPUT (not fake 200 meal)
    const badB64 = await call(env, '/api/ai/analyze-meal', {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ imageBase64: '!!!NOT_VALID_BASE64!!!', mimeType: 'image/jpeg' }),
    });
    expect(badB64.status).toBe(400);
    expect(badB64.body.code).toBe('INVALID_INPUT');

    // Oversized (>2MB decoded -> >2.8MB base64) -> 400 and does NOT consume quota
    const huge = await call(env, '/api/ai/analyze-meal', {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ imageBase64: 'A'.repeat(3_000_000), mimeType: 'image/jpeg' }),
    });
    expect(huge.status).toBe(400);

    // 3 valid calls succeed
    const sampleTinyImg = 'R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
    for (let i = 0; i < 3; i++) {
      const ok = await call(env, '/api/ai/analyze-meal', {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({ imageBase64: sampleTinyImg, mimeType: 'image/jpeg', lang: 'tr' }),
      });
      expect(ok.status).toBe(200);
      expect(Array.isArray(ok.body.items)).toBe(true);
    }

    // Verify raw photo was NEVER stored anywhere in D1
    const allBlobs = JSON.stringify(raw.prepare('SELECT * FROM ai_usage_logs').all());
    expect(allBlobs).not.toContain(sampleTinyImg);

    // 4th weekly call blocked with 429 QUOTA_EXCEEDED
    const blocked = await call(env, '/api/ai/coach', {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ question: '4th call', context: {} }),
    });
    expect(blocked.status).toBe(429);
    expect(blocked.body.code).toBe('QUOTA_EXCEEDED');

    // Grant active Pro subscription in D1 -> 4th+ call succeeds
    const userRow = raw.prepare("SELECT id FROM users WHERE email = 'ai@fitforge.app'").get() as { id: string };
    raw
      .prepare(
        "INSERT INTO subscriptions (id, user_id, product_id, purchase_token, status, expiry_time_ms, acknowledged, updated_at) VALUES (?, ?, 'fitforge_pro_monthly', 'tok_123', 'ACTIVE', ?, 1, ?)"
      )
      .run('sub_1', userRow.id, Date.now() + 30 * 86400_000, new Date().toISOString());

    const proCall = await call(env, '/api/ai/coach', {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify({ question: 'Pro call', context: {} }),
    });
    expect(proCall.status).toBe(200);

    // Malformed LLM output degrades safely without 500
    const badSetup = createEnv('malformed_json');
    const reg2 = await call(badSetup.env, '/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ name: 'M', email: 'm@fitforge.app', password: 'Password123!' }),
    });
    const malformed = await call(badSetup.env, '/api/ai/analyze-meal', {
      method: 'POST',
      headers: { Authorization: `Bearer ${reg2.body.token}` },
      body: JSON.stringify({ text: 'ızgara tavuk ve pilav', lang: 'tr' }),
    });
    expect(malformed.status).toBe(200);
    expect(malformed.body.fallback).toBe(true);
  });

  it('handles Workers AI returning an already-parsed JSON object in res.response without throwing', async () => {
    const { env: objEnv } = createEnv('valid_json');
    objEnv.AI = {
      async run() {
        return {
          response: {
            headline: 'Obj Response OK',
            summary: 'Workers AI sometimes parses JSON directly.',
            tips: ['Tip A', 'Tip B'],
          },
        };
      },
    } as unknown as Ai;
    const reg = await call(objEnv, '/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ name: 'Obj', email: 'obj@fitforge.app', password: 'Password123!' }),
    });
    const res = await call(objEnv, '/api/ai/coach', {
      method: 'POST',
      headers: { Authorization: `Bearer ${reg.body.token}` },
      body: JSON.stringify({ question: 'Test object response', context: {} }),
    });
    expect(res.status).toBe(200);
    expect(res.body.headline).toBe('Obj Response OK');
    expect(res.body.fallback).toBe(false);
  });

  it('Important #7 & Critical #3: enforces strict CORS allowlist and retains canceled-but-unexpired Pro subscriptions', async () => {
    const strictEnv: Env = { ...env, ALLOWED_ORIGINS: 'https://gokhantama34-arch.github.io' };
    const evil = await call(strictEnv, '/api/health', {
      headers: { Origin: 'https://evil.example.com' },
    });
    expect(evil.headers.get('Access-Control-Allow-Origin')).not.toBe('*');
    expect(evil.headers.get('Access-Control-Allow-Origin')).not.toBe('https://evil.example.com');

    const { evaluatePlaySubscriptionState } = await import('../billing');
    const futureIso = new Date(Date.now() + 10 * 86400_000).toISOString();
    const canceledStillPaid = evaluatePlaySubscriptionState(
      {
        subscriptionState: 'SUBSCRIPTION_STATE_CANCELED',
        externalAccountIdentifiers: { obfuscatedExternalAccountId: 'user-123' },
        lineItems: [{ productId: 'fitforge_pro_monthly', expiryTime: futureIso }],
      },
      'user-123'
    );
    expect(canceledStillPaid.ownerMismatch).toBe(false);
    expect(canceledStillPaid.isActive).toBe(true);

    const wrongOwner = evaluatePlaySubscriptionState(
      {
        subscriptionState: 'SUBSCRIPTION_STATE_ACTIVE',
        externalAccountIdentifiers: { obfuscatedExternalAccountId: 'other-user' },
        lineItems: [{ productId: 'fitforge_pro_monthly', expiryTime: futureIso }],
      },
      'user-123'
    );
    expect(wrongOwner.ownerMismatch).toBe(true);
    expect(wrongOwner.isActive).toBe(false);
  });

  it('rejects unverified billing tokens in production mode when Google Play service account is not set', async () => {
    const reg = await call(env, '/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ name: 'BillUser', email: 'bill@fitforge.app', password: 'Password123!' }),
    });
    const res = await call(env, '/api/billing/verify', {
      method: 'POST',
      headers: { Authorization: `Bearer ${reg.body.token}` },
      body: JSON.stringify({ productId: 'fitforge_pro_monthly', purchaseToken: 'fake_token' }),
    });
    expect(res.status).toBe(503);
  });

  it('supports 1-year gift codes (shared campaign + single-use), enforces limits/dedup/revoke, grants unlimited Pro AI, and cascades on account delete', async () => {
    // Admin fails closed without ADMIN_SECRET
    const noSecret = await call(env, '/api/admin/gift-codes', {
      method: 'POST',
      headers: { 'X-Admin-Secret': 'any' },
      body: JSON.stringify({ code: 'FITFORGE365', maxUses: 2, durationDays: 365 }),
    });
    expect(noSecret.status).toBe(503);

    const adminEnv: Env = { ...env, ADMIN_SECRET: 'super-admin-secret-999' };
    const badSecret = await call(adminEnv, '/api/admin/gift-codes', {
      method: 'POST',
      headers: { 'X-Admin-Secret': 'wrong-secret' },
      body: JSON.stringify({ code: 'FITFORGE365', maxUses: 2, durationDays: 365 }),
    });
    expect(badSecret.status).toBe(401);

    // Create shared campaign code (max 2 uses, 365 days)
    const createShared = await call(adminEnv, '/api/admin/gift-codes', {
      method: 'POST',
      headers: { 'X-Admin-Secret': 'super-admin-secret-999' },
      body: JSON.stringify({ code: 'FITFORGE365', maxUses: 2, durationDays: 365, note: 'Launch VIP' }),
    });
    expect(createShared.status).toBe(201);
    expect((createShared.body.codes as string[])[0]).toBe('FITFORGE365');

    // Create 2 single-use random codes (365 days)
    const createBatch = await call(adminEnv, '/api/admin/gift-codes', {
      method: 'POST',
      headers: { 'X-Admin-Secret': 'super-admin-secret-999' },
      body: JSON.stringify({ count: 2, maxUses: 1, durationDays: 365, note: 'Single VIP' }),
    });
    expect(createBatch.status).toBe(201);
    const singleCodes = createBatch.body.codes as string[];
    expect(singleCodes).toHaveLength(2);
    expect(singleCodes[0]).toMatch(/^FF-[A-Z0-9]{4}-[A-Z0-9]{4}$/);

    // Register 3 users
    const u1 = await call(adminEnv, '/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ name: 'U1', email: 'u1@fitforge.app', password: 'Password123!' }),
    });
    const u2 = await call(adminEnv, '/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ name: 'U2', email: 'u2@fitforge.app', password: 'Password123!' }),
    });
    const u3 = await call(adminEnv, '/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ name: 'U3', email: 'u3@fitforge.app', password: 'Password123!' }),
    });

    // User 1 redeems shared code (case-insensitive) -> unlocks 1 year Pro
    const r1 = await call(adminEnv, '/api/gift/redeem', {
      method: 'POST',
      headers: { Authorization: `Bearer ${u1.body.token}` },
      body: JSON.stringify({ code: '  fitforge365  ' }),
    });
    expect(r1.status).toBe(200);
    const u1View = r1.body.user as Record<string, unknown>;
    expect(u1View.isPro).toBe(true);
    expect(u1View.weeklyAiLimit).toBe(9999);
    expect(Number(u1View.proExpiryMs)).toBeGreaterThan(Date.now() + 364 * 86400_000);

    // User 1 now gets unlimited AI (>3 weekly calls succeed without 429)
    for (let i = 0; i < 4; i++) {
      const aiRes = await call(adminEnv, '/api/ai/coach', {
        method: 'POST',
        headers: { Authorization: `Bearer ${u1.body.token}` },
        body: JSON.stringify({ question: `Pro call ${i}`, context: {} }),
      });
      expect(aiRes.status).toBe(200);
    }

    // Duplicate redemption by same user blocked
    const r1Dup = await call(adminEnv, '/api/gift/redeem', {
      method: 'POST',
      headers: { Authorization: `Bearer ${u1.body.token}` },
      body: JSON.stringify({ code: 'FITFORGE365' }),
    });
    expect(r1Dup.status).toBe(409);

    // User 2 redeems shared code (2/2)
    const r2 = await call(adminEnv, '/api/gift/redeem', {
      method: 'POST',
      headers: { Authorization: `Bearer ${u2.body.token}` },
      body: JSON.stringify({ code: 'FITFORGE365' }),
    });
    expect(r2.status).toBe(200);

    // User 3 hits max_uses exhaustion on shared code
    const r3Exhausted = await call(adminEnv, '/api/gift/redeem', {
      method: 'POST',
      headers: { Authorization: `Bearer ${u3.body.token}` },
      body: JSON.stringify({ code: 'FITFORGE365' }),
    });
    expect(r3Exhausted.status).toBe(409);

    // Revoke singleCodes[0] -> User 3 gets 410
    const rev = await call(adminEnv, '/api/admin/gift-codes/revoke', {
      method: 'POST',
      headers: { 'X-Admin-Secret': 'super-admin-secret-999' },
      body: JSON.stringify({ code: singleCodes[0] }),
    });
    expect(rev.status).toBe(200);

    const r3Revoked = await call(adminEnv, '/api/gift/redeem', {
      method: 'POST',
      headers: { Authorization: `Bearer ${u3.body.token}` },
      body: JSON.stringify({ code: singleCodes[0] }),
    });
    expect(r3Revoked.status).toBe(410);

    // User 3 redeems valid singleCodes[1] -> 1 year Pro
    const r3Ok = await call(adminEnv, '/api/gift/redeem', {
      method: 'POST',
      headers: { Authorization: `Bearer ${u3.body.token}` },
      body: JSON.stringify({ code: singleCodes[1] }),
    });
    expect(r3Ok.status).toBe(200);

    // Deleting User 3 cascades gift_redemptions cleanly
    const delU3 = await call(adminEnv, '/api/auth/account', {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${u3.body.token}` },
      body: JSON.stringify({ password: 'Password123!' }),
    });
    expect(delU3.status).toBe(200);
    const leftCount = raw.prepare('SELECT COUNT(*) as c FROM gift_redemptions WHERE code = ?').get(singleCodes[1]) as { c: number };
    expect(leftCount.c).toBe(0);
  });
});
