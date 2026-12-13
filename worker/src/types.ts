export interface Env {
  DB: D1Database;
  AI: Ai;
  JWT_SECRET: string;
  ADMIN_SECRET?: string;
  GEMINI_API_KEY?: string;
  GOOGLE_PLAY_SERVICE_ACCOUNT_JSON?: string;
  GOOGLE_PLAY_PACKAGE_NAME?: string;
  RESEND_API_KEY?: string;
  ALLOWED_ORIGINS?: string;
  ALLOW_UNVERIFIED_DEV_BILLING?: string;
  ALLOW_DEV_RESET_CODE?: string;
}

export interface JwtPayload {
  sub: string;
  email: string;
  iat: number;
  exp: number;
}

export interface UserRow {
  id: string;
  email: string;
  name: string;
  password_hash: string;
  password_salt: string;
  created_at: string;
  updated_at: string;
}

export interface SubscriptionRow {
  id: string;
  user_id: string;
  product_id: string;
  purchase_token: string;
  status: string;
  expiry_time_ms: number;
  acknowledged: number;
  updated_at: string;
}

export interface UserPublicView {
  id: string;
  email: string;
  name: string;
  isPro: boolean;
  proExpiryMs: number | null;
  weeklyAiUsed: number;
  weeklyAiLimit: number;
  weeklyAiRemaining: number;
}

export interface GiftCodeRow {
  code: string;
  duration_days: number;
  max_uses: number;
  used_count: number;
  expires_at_ms: number | null;
  active: number;
  note: string | null;
  created_at: string;
}

export interface GiftRedemptionRow {
  id: string;
  code: string;
  user_id: string;
  granted_until_ms: number;
  redeemed_at: string;
}
