import type { Env, UserRow } from './types';
import {
  deleteUserCascade,
  generateSixDigitCode,
  getUserPublicView,
  hashPassword,
  requireAuthUser,
  sha256Hex,
  signJwt,
  verifyPassword,
} from './auth';
import { pullSyncBundle, pushSyncBundle } from './sync';
import { analyzeMealWithAi, runAiCoach } from './ai';
import { verifyPlaySubscription } from './billing';
import {
  createGiftCodes,
  listGiftCodes,
  redeemGiftCode,
  revokeGiftCode,
  verifyAdminAccess,
} from './gift';

function corsHeaders(env: Env, request: Request): Record<string, string> {
  const origin = request.headers.get('Origin') || '';
  const allowed = (env.ALLOWED_ORIGINS || '*').trim();
  const base: Record<string, string> = {
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Max-Age': '86400',
  };
  if (allowed === '*') {
    return { 'Access-Control-Allow-Origin': '*', ...base };
  }
  const allowList = allowed
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (origin && allowList.includes(origin)) {
    return { 'Access-Control-Allow-Origin': origin, Vary: 'Origin', ...base };
  }
  return base;
}

function jsonResponse(
  env: Env,
  request: Request,
  status: number,
  body: Record<string, unknown>
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...corsHeaders(env, request),
    },
  });
}

async function readJson<T = Record<string, unknown>>(request: Request): Promise<T | null> {
  try {
    return (await request.json()) as T;
  } catch {
    return null;
  }
}

export default {
  async fetch(request: Request, env: Env, _ctx: ExecutionContext): Promise<Response> {
    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders(env, request) });
    }

    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, '') || '/';
    const started = Date.now();

    const finish = (status: number, payload: Record<string, unknown>) => {
      console.log(
        JSON.stringify({
          event: 'http_request',
          method: request.method,
          path,
          status,
          durationMs: Date.now() - started,
        })
      );
      return jsonResponse(env, request, status, payload);
    };

    try {
      // Health
      if (request.method === 'GET' && (path === '/api/health' || path === '/')) {
        return finish(200, {
          ok: true,
          service: 'fitforge-api',
          version: '1.0.0',
          aiProvider: env.GEMINI_API_KEY ? 'gemini' : 'workers_ai',
          timestamp: new Date().toISOString(),
        });
      }

      // Register
      if (request.method === 'POST' && path === '/api/auth/register') {
        const body = await readJson<{ name?: string; email?: string; password?: string }>(request);
        const name = String(body?.name || '').trim();
        const email = String(body?.email || '').trim().toLowerCase();
        const password = String(body?.password || '');

        if (!name || !email.includes('@') || password.length < 6) {
          return finish(400, { error: 'Geçerli ad, e-posta ve en az 6 karakterli şifre girin.' });
        }

        const exists = await env.DB.prepare('SELECT id FROM users WHERE email = ? LIMIT 1')
          .bind(email)
          .first<{ id: string }>();
        if (exists) {
          return finish(409, { error: 'Bu e-posta adresi zaten kayıtlı.' });
        }

        const { hashHex, saltHex } = await hashPassword(password);
        const id = crypto.randomUUID();
        const now = new Date().toISOString();
        await env.DB.prepare(
          'INSERT INTO users (id, email, name, password_hash, password_salt, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
        )
          .bind(id, email, name, hashHex, saltHex, now, now)
          .run();

        const userRow: UserRow = {
          id,
          email,
          name,
          password_hash: hashHex,
          password_salt: saltHex,
          created_at: now,
          updated_at: now,
        };
        const token = await signJwt({ sub: id, email }, env.JWT_SECRET);
        const publicView = await getUserPublicView(env, userRow);
        return finish(201, { token, user: publicView });
      }

      // Login
      if (request.method === 'POST' && path === '/api/auth/login') {
        const body = await readJson<{ email?: string; password?: string }>(request);
        const email = String(body?.email || '').trim().toLowerCase();
        const password = String(body?.password || '');

        const user = await env.DB.prepare('SELECT * FROM users WHERE email = ? LIMIT 1')
          .bind(email)
          .first<UserRow>();
        if (!user) {
          return finish(401, { error: 'E-posta veya şifre hatalı.' });
        }
        const ok = await verifyPassword(password, user.password_hash, user.password_salt);
        if (!ok) {
          return finish(401, { error: 'E-posta veya şifre hatalı.' });
        }

        const token = await signJwt({ sub: user.id, email: user.email }, env.JWT_SECRET);
        const publicView = await getUserPublicView(env, user);
        return finish(200, { token, user: publicView });
      }

      // Me
      if (request.method === 'GET' && path === '/api/auth/me') {
        const auth = await requireAuthUser(request, env);
        if (!auth) return finish(401, { error: 'Oturum gerekli.' });
        return finish(200, { user: auth.publicView });
      }

      // Change password
      if (request.method === 'POST' && path === '/api/auth/change-password') {
        const auth = await requireAuthUser(request, env);
        if (!auth) return finish(401, { error: 'Oturum gerekli.' });
        const body = await readJson<{ currentPassword?: string; newPassword?: string }>(request);
        if (!body?.currentPassword || !body?.newPassword || body.newPassword.length < 6) {
          return finish(400, { error: 'Mevcut şifre ve en az 6 karakterli yeni şifre gerekli.' });
        }
        const valid = await verifyPassword(
          body.currentPassword,
          auth.user.password_hash,
          auth.user.password_salt
        );
        if (!valid) return finish(401, { error: 'Mevcut şifre hatalı.' });

        const { hashHex, saltHex } = await hashPassword(body.newPassword);
        await env.DB.prepare('UPDATE users SET password_hash = ?, password_salt = ?, updated_at = ? WHERE id = ?')
          .bind(hashHex, saltHex, new Date().toISOString(), auth.user.id)
          .run();
        return finish(200, { ok: true });
      }

      // Forgot password (6-digit code, 15-min TTL — NEVER leaks code in production)
      if (request.method === 'POST' && path === '/api/auth/forgot-password') {
        const allowDevCode = env.ALLOW_DEV_RESET_CODE === 'true';
        if (!env.RESEND_API_KEY && !allowDevCode) {
          return finish(503, {
            error: 'Şifre sıfırlama e-posta servisi henüz aktif değil. Lütfen destekle iletişime geçin.',
            code: 'EMAIL_SERVICE_UNAVAILABLE',
          });
        }

        const body = await readJson<{ email?: string }>(request);
        const email = String(body?.email || '').trim().toLowerCase();
        const user = await env.DB.prepare('SELECT id, email FROM users WHERE email = ? LIMIT 1')
          .bind(email)
          .first<{ id: string; email: string }>();

        if (!user) {
          return finish(200, {
            ok: true,
            message: 'Eğer hesap kayıtlıysa şifre sıfırlama kodu gönderildi.',
          });
        }

        const code = generateSixDigitCode();
        const codeHash = await sha256Hex(code);
        const expiresAt = Date.now() + 15 * 60 * 1000;
        // Invalidate previous unused codes for this user before issuing a fresh one
        await env.DB.batch([
          env.DB.prepare('UPDATE password_reset_codes SET used = 1 WHERE user_id = ? AND used = 0').bind(user.id),
          env.DB.prepare(
            'INSERT INTO password_reset_codes (id, user_id, code_hash, expires_at_ms, used, created_at) VALUES (?, ?, ?, ?, 0, ?)'
          ).bind(crypto.randomUUID(), user.id, codeHash, expiresAt, new Date().toISOString()),
        ]);

        if (env.RESEND_API_KEY) {
          try {
            const mailRes = await fetch('https://api.resend.com/emails', {
              method: 'POST',
              headers: {
                Authorization: `Bearer ${env.RESEND_API_KEY}`,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({
                from: 'FitForge <noreply@fitforge.app>',
                to: [user.email],
                subject: 'FitForge Şifre Sıfırlama Kodu',
                text: `FitForge 6 haneli şifre sıfırlama kodun (15 dk geçerli): ${code}`,
              }),
            });
            if (!mailRes.ok) {
              return finish(503, { error: 'Doğrulama e-postası gönderilemedi, lütfen tekrar deneyin.' });
            }
            return finish(200, {
              ok: true,
              emailDispatched: true,
              message: '6 haneli doğrulama kodu e-posta adresine gönderildi.',
            });
          } catch {
            return finish(503, { error: 'Doğrulama e-postası gönderilemedi, lütfen tekrar deneyin.' });
          }
        }

        // Only reachable when ALLOW_DEV_RESET_CODE === 'true' in local/unit tests
        return finish(200, {
          ok: true,
          emailDispatched: false,
          devCode: code,
          message: 'Test sıfırlama kodu üretildi.',
        });
      }

      // Reset password
      if (request.method === 'POST' && path === '/api/auth/reset-password') {
        const body = await readJson<{ email?: string; code?: string; newPassword?: string }>(request);
        const email = String(body?.email || '').trim().toLowerCase();
        const code = String(body?.code || '').trim();
        const newPassword = String(body?.newPassword || '');

        if (!email || !/^\d{6}$/.test(code) || newPassword.length < 6) {
          return finish(400, { error: 'Geçerli e-posta, 6 haneli kod ve en az 6 karakterli şifre girin.' });
        }

        const user = await env.DB.prepare('SELECT id FROM users WHERE email = ? LIMIT 1')
          .bind(email)
          .first<{ id: string }>();
        if (!user) return finish(400, { error: 'Geçersiz sıfırlama isteği.' });

        const codeHash = await sha256Hex(code);
        const row = await env.DB.prepare(
          'SELECT id, expires_at_ms FROM password_reset_codes WHERE user_id = ? AND code_hash = ? AND used = 0 ORDER BY created_at DESC LIMIT 1'
        )
          .bind(user.id, codeHash)
          .first<{ id: string; expires_at_ms: number }>();

        if (!row || row.expires_at_ms < Date.now()) {
          return finish(400, { error: 'Kod geçersiz veya süresi dolmuş.' });
        }

        const { hashHex, saltHex } = await hashPassword(newPassword);
        await env.DB.batch([
          env.DB.prepare('UPDATE users SET password_hash = ?, password_salt = ?, updated_at = ? WHERE id = ?').bind(
            hashHex,
            saltHex,
            new Date().toISOString(),
            user.id
          ),
          env.DB.prepare('UPDATE password_reset_codes SET used = 1 WHERE id = ?').bind(row.id),
        ]);

        return finish(200, { ok: true, message: 'Şifreniz güncellendi.' });
      }

      // Permanent Account & Data Deletion (ALWAYS requires password verification)
      if (request.method === 'DELETE' && path === '/api/auth/account') {
        const body = await readJson<{ email?: string; password?: string }>(request);
        const password = typeof body?.password === 'string' ? body.password : '';
        if (!password) {
          return finish(401, { error: 'Hesabı kalıcı silmek için şifrenizi doğrulayın.' });
        }

        const auth = await requireAuthUser(request, env);
        let targetUser: UserRow | null = auth?.user ?? null;

        if (!targetUser && body?.email) {
          const candidate = await env.DB.prepare('SELECT * FROM users WHERE email = ? LIMIT 1')
            .bind(body.email.trim().toLowerCase())
            .first<UserRow>();
          if (
            candidate &&
            (await verifyPassword(password, candidate.password_hash, candidate.password_salt))
          ) {
            targetUser = candidate;
          }
        } else if (targetUser) {
          const valid = await verifyPassword(
            password,
            targetUser.password_hash,
            targetUser.password_salt
          );
          if (!valid) {
            return finish(401, { error: 'Şifre doğrulaması başarısız.' });
          }
        }

        if (!targetUser) {
          return finish(401, { error: 'Hesap silme için geçerli oturum veya e-posta/şifre gerekli.' });
        }

        await deleteUserCascade(env, targetUser.id);
        return finish(200, { ok: true, deleted: true });
      }

      // Sync Pull
      if (request.method === 'GET' && path === '/api/sync/pull') {
        const auth = await requireAuthUser(request, env);
        if (!auth) return finish(401, { error: 'Oturum gerekli.' });
        const bundle = await pullSyncBundle(env, auth.user.id);
        return finish(200, { bundle, user: auth.publicView, syncedAt: new Date().toISOString() });
      }

      // Sync Push
      if (request.method === 'POST' && path === '/api/sync/push') {
        const auth = await requireAuthUser(request, env);
        if (!auth) return finish(401, { error: 'Oturum gerekli.' });
        const body = await readJson<{ bundle?: Record<string, { updatedAt: string; data: unknown }> }>(request);
        if (!body?.bundle || typeof body.bundle !== 'object') {
          return finish(400, { error: 'Geçerli sync paketi gerekli.' });
        }
        const res = await pushSyncBundle(env, auth.user.id, body.bundle);
        return finish(200, { ...res, syncedAt: new Date().toISOString() });
      }

      // AI Analyze Meal (Ephemeral Photo or Text)
      if (request.method === 'POST' && path === '/api/ai/analyze-meal') {
        const auth = await requireAuthUser(request, env);
        if (!auth) return finish(401, { error: 'Bulut AI fotoğraf analizi için ücretsiz hesapla giriş yapın.' });
        const body = await readJson<{
          imageBase64?: string;
          mimeType?: string;
          text?: string;
          lang?: 'tr' | 'en';
        }>(request);
        const res = await analyzeMealWithAi(env, auth.publicView, body || {});
        return finish(res.status, res.payload as unknown as Record<string, unknown>);
      }

      // AI Recomp Coach
      if (request.method === 'POST' && path === '/api/ai/coach') {
        const auth = await requireAuthUser(request, env);
        if (!auth) return finish(401, { error: 'Bulut AI Koç için ücretsiz hesapla giriş yapın.' });
        const body = await readJson<{
          question?: string;
          context?: Record<string, unknown>;
          lang?: 'tr' | 'en';
        }>(request);
        const res = await runAiCoach(env, auth.publicView, body || {});
        return finish(res.status, res.payload as unknown as Record<string, unknown>);
      }

      // Google Play Billing v7 Verification
      if (request.method === 'POST' && path === '/api/billing/verify') {
        const auth = await requireAuthUser(request, env);
        if (!auth) return finish(401, { error: 'Abonelik doğrulaması için hesap girişi gerekli.' });
        const body = await readJson<{ productId?: string; purchaseToken?: string; acknowledged?: boolean }>(
          request
        );
        const res = await verifyPlaySubscription(env, auth.user.id, body || {});
        return finish(res.status, res.payload);
      }

      if (request.method === 'GET' && path === '/api/billing/status') {
        const auth = await requireAuthUser(request, env);
        if (!auth) return finish(401, { error: 'Oturum gerekli.' });
        return finish(200, {
          isPro: auth.publicView.isPro,
          proExpiryMs: auth.publicView.proExpiryMs,
        });
      }

      // Gift / VIP 1-Year Pro Code Redemption (authenticated user)
      if (request.method === 'POST' && path === '/api/gift/redeem') {
        const auth = await requireAuthUser(request, env);
        if (!auth) {
          return finish(401, {
            error: 'Hediye kodunu hesabınıza tanımlamak için önce ücretsiz giriş yapın.',
          });
        }
        const body = await readJson<{ code?: string }>(request);
        const res = await redeemGiftCode(env, auth.user, body?.code || '');
        return finish(res.status, res.payload);
      }

      // Admin Gift Code Management (guarded by ADMIN_SECRET)
      if (path === '/api/admin/gift-codes' && request.method === 'POST') {
        const admin = await verifyAdminAccess(request, env);
        if (!admin.ok) return finish(admin.status, { error: admin.error });
        const body = await readJson<{
          code?: string;
          count?: number;
          prefix?: string;
          durationDays?: number;
          maxUses?: number;
          expiresAtMs?: number | null;
          note?: string;
        }>(request);
        const res = await createGiftCodes(env, body || {});
        return finish(res.status, res.payload);
      }

      if (path === '/api/admin/gift-codes' && request.method === 'GET') {
        const admin = await verifyAdminAccess(request, env);
        if (!admin.ok) return finish(admin.status, { error: admin.error });
        const res = await listGiftCodes(env);
        return finish(res.status, res.payload);
      }

      if (path === '/api/admin/gift-codes/revoke' && request.method === 'POST') {
        const admin = await verifyAdminAccess(request, env);
        if (!admin.ok) return finish(admin.status, { error: admin.error });
        const body = await readJson<{ code?: string }>(request);
        const res = await revokeGiftCode(env, body?.code || '');
        return finish(res.status, res.payload);
      }

      return finish(404, { error: 'Endpoint bulunamadı.' });
    } catch (err) {
      console.error(
        JSON.stringify({
          event: 'unhandled_error',
          path,
          message: err instanceof Error ? err.message : 'unknown',
        })
      );
      return jsonResponse(env, request, 500, { error: 'Sunucu hatası oluştu.' });
    }
  },
};
