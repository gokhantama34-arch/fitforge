import type { AuthUser, Language, MealEntryItem, SyncBundle } from '../types/domain';

const DEFAULT_API_URL =
  (import.meta.env.VITE_API_URL as string | undefined)?.trim().replace(/\/+$/, '') ||
  'https://fitforge-api.fitforge-gokhan.workers.dev';

const TOKEN_STORAGE_KEY = 'fitforge_jwt_token_v1';

export function getApiBaseUrl(): string {
  return DEFAULT_API_URL;
}

export function getStoredToken(): string | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage.getItem(TOKEN_STORAGE_KEY) : null;
  } catch {
    return null;
  }
}

export function setStoredToken(token: string | null) {
  try {
    if (typeof localStorage === 'undefined') return;
    if (token) localStorage.setItem(TOKEN_STORAGE_KEY, token);
    else localStorage.removeItem(TOKEN_STORAGE_KEY);
  } catch {
    // ignore storage quota errors
  }
}

export class ApiError extends Error {
  status: number;
  code?: string;
  constructor(message: string, status: number, code?: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = getStoredToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(init.headers as Record<string, string> | undefined),
  };
  if (token) headers.Authorization = `Bearer ${token}`;

  let res: Response;
  try {
    res = await fetch(`${DEFAULT_API_URL}${path}`, { ...init, headers });
  } catch {
    throw new ApiError('Sunucuya bağlanılamadı — çevrimdışı modda devam ediliyor.', 0, 'OFFLINE');
  }

  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    throw new ApiError(
      String(data.error || `Sunucu hatası (${res.status})`),
      res.status,
      typeof data.code === 'string' ? data.code : undefined
    );
  }
  return data as T;
}

export const apiClient = {
  health: () =>
    apiFetch<{ ok: boolean; service: string; version: string; aiProvider: string }>('/api/health'),

  register: (name: string, email: string, password: string) =>
    apiFetch<{ token: string; user: AuthUser }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ name, email, password }),
    }),

  login: (email: string, password: string) =>
    apiFetch<{ token: string; user: AuthUser }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),

  me: () => apiFetch<{ user: AuthUser }>('/api/auth/me'),

  changePassword: (currentPassword: string, newPassword: string) =>
    apiFetch<{ ok: boolean }>('/api/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword }),
    }),

  forgotPassword: (email: string) =>
    apiFetch<{ ok: boolean; message: string; devCode?: string }>('/api/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email }),
    }),

  resetPassword: (email: string, code: string, newPassword: string) =>
    apiFetch<{ ok: boolean; message: string }>('/api/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify({ email, code, newPassword }),
    }),

  deleteAccount: (password: string) =>
    apiFetch<{ ok: boolean; deleted: boolean }>('/api/auth/account', {
      method: 'DELETE',
      body: JSON.stringify({ password }),
    }),

  syncPull: () => apiFetch<{ bundle: SyncBundle; user: AuthUser; syncedAt: string }>('/api/sync/pull'),

  syncPush: (bundle: SyncBundle) =>
    apiFetch<{ accepted: string[]; skippedStale: string[]; bundle: SyncBundle; syncedAt: string }>(
      '/api/sync/push',
      {
        method: 'POST',
        body: JSON.stringify({ bundle }),
      }
    ),

  analyzeMeal: (payload: {
    imageBase64?: string;
    mimeType?: string;
    text?: string;
    lang: Language;
  }) =>
    apiFetch<{
      items: MealEntryItem[];
      note: string;
      provider: 'gemini' | 'workers_ai' | 'fallback';
      fallback: boolean;
      weeklyAiRemaining: number;
    }>('/api/ai/analyze-meal', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  askCoach: (payload: {
    question: string;
    context: Record<string, unknown>;
    lang: Language;
  }) =>
    apiFetch<{
      headline: string;
      summary: string;
      tips: string[];
      provider: 'gemini' | 'workers_ai' | 'fallback';
      fallback: boolean;
      weeklyAiRemaining: number;
    }>('/api/ai/coach', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  verifyBilling: (payload: { productId: string; purchaseToken: string; acknowledged?: boolean }) =>
    apiFetch<{ ok: boolean; isPro: boolean; expiryTimeMs?: number }>('/api/billing/verify', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  redeemGiftCode: (code: string) =>
    apiFetch<{
      ok: boolean;
      code: string;
      durationDays: number;
      grantedUntilMs: number;
      user: AuthUser;
      message: string;
    }>('/api/gift/redeem', {
      method: 'POST',
      body: JSON.stringify({ code }),
    }),
};
