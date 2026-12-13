import type { Env, GiftCodeRow, UserRow } from './types';
import { constantTimeEqual, getUserPublicView, sha256Hex } from './auth';

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const DAY_MS = 24 * 60 * 60 * 1000;
const te = new TextEncoder();

export function normalizeGiftCode(raw: string): string {
  return String(raw || '')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '');
}

export function isValidGiftCodeFormat(code: string): boolean {
  return /^[A-Z0-9][A-Z0-9-]{3,31}$/.test(code);
}

export function generateRandomGiftCode(prefix = 'FF'): string {
  const cleanPrefix = normalizeGiftCode(prefix).replace(/[^A-Z0-9]/g, '').slice(0, 6) || 'FF';
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  const chars = Array.from(bytes, (b) => CODE_ALPHABET[b % CODE_ALPHABET.length]);
  return `${cleanPrefix}-${chars.slice(0, 4).join('')}-${chars.slice(4, 8).join('')}`;
}

export async function verifyAdminAccess(
  request: Request,
  env: Env
): Promise<{ ok: true } | { ok: false; status: number; error: string }> {
  const configured = (env.ADMIN_SECRET || '').trim();
  if (!configured) {
    return { ok: false, status: 503, error: 'Yönetici gizli anahtarı (ADMIN_SECRET) yapılandırılmadı.' };
  }
  const provided = (request.headers.get('X-Admin-Secret') || '').trim();
  if (!provided) {
    return { ok: false, status: 401, error: 'Yetkisiz yönetici erişimi.' };
  }
  const [aHex, bHex] = await Promise.all([sha256Hex(provided), sha256Hex(configured)]);
  if (!constantTimeEqual(te.encode(aHex), te.encode(bHex))) {
    return { ok: false, status: 401, error: 'Yetkisiz yönetici erişimi.' };
  }
  return { ok: true };
}

export async function redeemGiftCode(
  env: Env,
  user: UserRow,
  rawCode: string
): Promise<{ status: number; payload: Record<string, unknown> }> {
  const code = normalizeGiftCode(rawCode);
  if (!isValidGiftCodeFormat(code)) {
    return {
      status: 400,
      payload: { error: 'Geçerli bir hediye kodu girin (en az 4 karakter).', code: 'INVALID_CODE' },
    };
  }

  const row = await env.DB.prepare('SELECT * FROM gift_codes WHERE code = ? LIMIT 1')
    .bind(code)
    .first<GiftCodeRow>();

  if (!row) {
    return {
      status: 404,
      payload: { error: 'Hediye kodu bulunamadı. Yazımı kontrol edin.', code: 'CODE_NOT_FOUND' },
    };
  }

  const nowMs = Date.now();
  if (row.active !== 1) {
    return {
      status: 410,
      payload: { error: 'Bu hediye kodu devre dışı bırakılmış.', code: 'CODE_INACTIVE' },
    };
  }
  if (row.expires_at_ms !== null && row.expires_at_ms <= nowMs) {
    return {
      status: 410,
      payload: { error: 'Bu hediye kodunun geçerlilik süresi dolmuş.', code: 'CODE_EXPIRED' },
    };
  }

  const existing = await env.DB.prepare(
    'SELECT id FROM gift_redemptions WHERE code = ? AND user_id = ? LIMIT 1'
  )
    .bind(code, user.id)
    .first<{ id: string }>();

  if (existing) {
    return {
      status: 409,
      payload: { error: 'Bu hediye kodunu hesabınızda zaten kullandınız.', code: 'ALREADY_REDEEMED' },
    };
  }

  // Atomic conditional increment prevents over-redemption races
  const updateRes = await env.DB.prepare(
    `UPDATE gift_codes
     SET used_count = used_count + 1
     WHERE code = ?
       AND active = 1
       AND used_count < max_uses
       AND (expires_at_ms IS NULL OR expires_at_ms > ?)`
  )
    .bind(code, nowMs)
    .run();

  if (Number(updateRes.meta?.changes ?? 0) !== 1) {
    return {
      status: 409,
      payload: { error: 'Bu hediye kodunun kullanım limiti dolmuş.', code: 'CODE_EXHAUSTED' },
    };
  }

  const currentView = await getUserPublicView(env, user);
  const baseMs = Math.max(nowMs, currentView.proExpiryMs ?? 0);
  const grantedUntilMs = baseMs + Math.max(1, row.duration_days) * DAY_MS;

  try {
    await env.DB.prepare(
      `INSERT INTO gift_redemptions (id, code, user_id, granted_until_ms, redeemed_at)
       VALUES (?, ?, ?, ?, ?)`
    )
      .bind(crypto.randomUUID(), code, user.id, grantedUntilMs, new Date(nowMs).toISOString())
      .run();
  } catch {
    // Roll back usage slot on conflict/error
    await env.DB.prepare(
      'UPDATE gift_codes SET used_count = CASE WHEN used_count > 0 THEN used_count - 1 ELSE 0 END WHERE code = ?'
    )
      .bind(code)
      .run();
    return {
      status: 409,
      payload: { error: 'Hediye kodu zaten kullanılmış veya işlenemedi.', code: 'REDEMPTION_CONFLICT' },
    };
  }

  const updatedUser = await getUserPublicView(env, user);
  return {
    status: 200,
    payload: {
      ok: true,
      code,
      durationDays: row.duration_days,
      grantedUntilMs,
      user: updatedUser,
      message: `${row.duration_days} günlük FitForge Pro üyeliği hesabınıza tanımlandı!`,
    },
  };
}

export async function createGiftCodes(
  env: Env,
  body: {
    code?: string;
    count?: number;
    prefix?: string;
    durationDays?: number;
    maxUses?: number;
    expiresAtMs?: number | null;
    note?: string;
  }
): Promise<{ status: number; payload: Record<string, unknown> }> {
  const durationDays = Math.max(1, Math.min(3650, Math.floor(Number(body.durationDays ?? 365))));
  const maxUses = Math.max(1, Math.min(100_000, Math.floor(Number(body.maxUses ?? 1))));
  const expiresAtMs =
    typeof body.expiresAtMs === 'number' && Number.isFinite(body.expiresAtMs)
      ? Math.floor(body.expiresAtMs)
      : null;
  const note = typeof body.note === 'string' ? body.note.trim().slice(0, 140) : null;
  const nowIso = new Date().toISOString();

  const generated: string[] = [];

  if (body.code && body.code.trim()) {
    const normalized = normalizeGiftCode(body.code);
    if (!isValidGiftCodeFormat(normalized)) {
      return {
        status: 400,
        payload: { error: 'Kod 4-32 karakter olmalı ve sadece A-Z, 0-9, tire içermelidir.' },
      };
    }
    const exists = await env.DB.prepare('SELECT code FROM gift_codes WHERE code = ? LIMIT 1')
      .bind(normalized)
      .first();
    if (exists) {
      return { status: 409, payload: { error: 'Bu kod zaten mevcut.' } };
    }
    await env.DB.prepare(
      `INSERT INTO gift_codes (code, duration_days, max_uses, used_count, expires_at_ms, active, note, created_at)
       VALUES (?, ?, ?, 0, ?, 1, ?, ?)`
    )
      .bind(normalized, durationDays, maxUses, expiresAtMs, note, nowIso)
      .run();
    generated.push(normalized);
  } else {
    const count = Math.max(1, Math.min(100, Math.floor(Number(body.count ?? 1))));
    const prefix = body.prefix || 'FF';
    const seen = new Set<string>();
    while (generated.length < count) {
      const candidate = generateRandomGiftCode(prefix);
      if (seen.has(candidate)) continue;
      seen.add(candidate);
      try {
        await env.DB.prepare(
          `INSERT INTO gift_codes (code, duration_days, max_uses, used_count, expires_at_ms, active, note, created_at)
           VALUES (?, ?, ?, 0, ?, 1, ?, ?)`
        )
          .bind(candidate, durationDays, maxUses, expiresAtMs, note, nowIso)
          .run();
        generated.push(candidate);
      } catch {
        // retry on rare collision
      }
    }
  }

  return {
    status: 201,
    payload: {
      ok: true,
      codes: generated,
      durationDays,
      maxUses,
      expiresAtMs,
      note,
    },
  };
}

export async function listGiftCodes(env: Env): Promise<{ status: number; payload: Record<string, unknown> }> {
  const rows = await env.DB.prepare(
    'SELECT code, duration_days, max_uses, used_count, expires_at_ms, active, note, created_at FROM gift_codes ORDER BY created_at DESC LIMIT 200'
  ).all<GiftCodeRow>();
  return {
    status: 200,
    payload: { ok: true, codes: rows.results || [] },
  };
}

export async function revokeGiftCode(
  env: Env,
  rawCode: string
): Promise<{ status: number; payload: Record<string, unknown> }> {
  const code = normalizeGiftCode(rawCode);
  if (!code) return { status: 400, payload: { error: 'Kod gerekli.' } };
  const res = await env.DB.prepare('UPDATE gift_codes SET active = 0 WHERE code = ?')
    .bind(code)
    .run();
  if (Number(res.meta?.changes ?? 0) === 0) {
    return { status: 404, payload: { error: 'Kod bulunamadı.' } };
  }
  return { status: 200, payload: { ok: true, code, active: false } };
}
