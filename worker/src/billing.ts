import type { Env } from './types';

const ALLOWED_PRODUCTS = new Set(['fitforge_pro_monthly', 'fitforge_pro_yearly']);

interface ServiceAccountJson {
  client_email: string;
  private_key: string;
  token_uri?: string;
}

function toBase64Url(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function pemToArrayBuffer(pem: string): ArrayBuffer {
  const b64 = pem
    .replace(/-----BEGIN PRIVATE KEY-----/g, '')
    .replace(/-----END PRIVATE KEY-----/g, '')
    .replace(/\s+/g, '');
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes.buffer;
}

async function getGoogleAccessToken(sa: ServiceAccountJson): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const tokenUri = sa.token_uri || 'https://oauth2.googleapis.com/token';
  const header = toBase64Url(new TextEncoder().encode(JSON.stringify({ alg: 'RS256', typ: 'JWT' })));
  const claim = toBase64Url(
    new TextEncoder().encode(
      JSON.stringify({
        iss: sa.client_email,
        scope: 'https://www.googleapis.com/auth/androidpublisher',
        aud: tokenUri,
        iat: now,
        exp: now + 3600,
      })
    )
  );
  const unsigned = `${header}.${claim}`;
  const key = await crypto.subtle.importKey(
    'pkcs8',
    pemToArrayBuffer(sa.private_key),
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(unsigned));
  const assertion = `${unsigned}.${toBase64Url(new Uint8Array(sig))}`;

  const res = await fetch(tokenUri, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    }),
  });
  if (!res.ok) throw new Error(`Google OAuth failed (${res.status})`);
  const json = (await res.json()) as { access_token: string };
  return json.access_token;
}

export interface PlaySubscriptionApiResponse {
  subscriptionState?: string;
  acknowledgementState?: string;
  externalAccountIdentifiers?: {
    obfuscatedExternalAccountId?: string;
  };
  lineItems?: Array<{ productId?: string; expiryTime?: string }>;
}

export function evaluatePlaySubscriptionState(
  subData: PlaySubscriptionApiResponse,
  expectedUserId: string,
  nowMs: number = Date.now()
): { isActive: boolean; statusStr: string; expiryTimeMs: number; ownerMismatch: boolean } {
  const boundId = subData.externalAccountIdentifiers?.obfuscatedExternalAccountId;
  if (boundId && boundId !== expectedUserId) {
    return { isActive: false, statusStr: 'OWNER_MISMATCH', expiryTimeMs: 0, ownerMismatch: true };
  }
  const line = subData.lineItems?.[0];
  const expiryTimeMs = line?.expiryTime ? Date.parse(line.expiryTime) : 0;
  const activeStates = new Set([
    'SUBSCRIPTION_STATE_ACTIVE',
    'SUBSCRIPTION_STATE_IN_GRACE_PERIOD',
    'SUBSCRIPTION_STATE_CANCELED', // Paid user who turned off auto-renew keeps Pro until expiryTimeMs
  ]);
  const isActive = Boolean(
    subData.subscriptionState &&
      activeStates.has(subData.subscriptionState) &&
      Number.isFinite(expiryTimeMs) &&
      expiryTimeMs > nowMs
  );
  const statusStr = isActive ? 'ACTIVE' : subData.subscriptionState || 'EXPIRED';
  return { isActive, statusStr, expiryTimeMs, ownerMismatch: false };
}

export async function verifyPlaySubscription(
  env: Env,
  userId: string,
  body: { productId?: string; purchaseToken?: string; acknowledged?: boolean }
): Promise<{ status: number; payload: Record<string, unknown> }> {
  const productId = String(body.productId || '').trim();
  const purchaseToken = String(body.purchaseToken || '').trim();

  if (!ALLOWED_PRODUCTS.has(productId) || purchaseToken.length < 8) {
    return { status: 400, payload: { error: 'Geçersiz abonelik ürünü veya satın alma jetonu.' } };
  }

  // Strict production guard: never trust unverified tokens unless explicitly enabled for local dev
  if (!env.GOOGLE_PLAY_SERVICE_ACCOUNT_JSON) {
    if (env.ALLOW_UNVERIFIED_DEV_BILLING === 'true') {
      const expiryMs =
        Date.now() + (productId === 'fitforge_pro_yearly' ? 365 : 30) * 86400_000;
      await upsertSubscription(env, userId, productId, purchaseToken, 'ACTIVE', expiryMs, 1);
      return { status: 200, payload: { ok: true, isPro: true, expiryTimeMs: expiryMs, mode: 'dev' } };
    }
    return {
      status: 503,
      payload: {
        error: 'Google Play Developer API doğrulama anahtarı henüz sunucuya tanımlanmadı.',
        code: 'BILLING_NOT_CONFIGURED',
      },
    };
  }

  try {
    const sa = JSON.parse(env.GOOGLE_PLAY_SERVICE_ACCOUNT_JSON) as ServiceAccountJson;
    const accessToken = await getGoogleAccessToken(sa);
    const pkg = env.GOOGLE_PLAY_PACKAGE_NAME || 'com.fitforge.app';
    const url = `https://androidpublisher.googleapis.com/androidpublisher/v3/applications/${encodeURIComponent(pkg)}/purchases/subscriptionsv2/tokens/${encodeURIComponent(purchaseToken)}`;

    const gpRes = await fetch(url, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    if (!gpRes.ok) {
      return { status: 403, payload: { error: 'Google Play satın alma doğrulanamadı.' } };
    }

    const subData = (await gpRes.json()) as PlaySubscriptionApiResponse;
    const evaluated = evaluatePlaySubscriptionState(subData, userId);
    if (evaluated.ownerMismatch) {
      return {
        status: 403,
        payload: { error: 'Bu abonelik başka bir FitForge hesabına bağlı.' },
      };
    }

    // Prevent purchase_token hijacking across different user rows
    const existingTokenOwner = await env.DB.prepare(
      'SELECT user_id FROM subscriptions WHERE purchase_token = ? LIMIT 1'
    )
      .bind(purchaseToken)
      .first<{ user_id: string }>();
    if (existingTokenOwner && existingTokenOwner.user_id !== userId) {
      return {
        status: 403,
        payload: { error: 'Bu satın alma jetonu başka bir hesapta zaten kullanılıyor.' },
      };
    }

    const line = subData.lineItems?.[0];
    const ack =
      subData.acknowledgementState === 'ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED' || body.acknowledged
        ? 1
        : 0;

    await upsertSubscription(
      env,
      userId,
      line?.productId || productId,
      purchaseToken,
      evaluated.statusStr,
      evaluated.expiryTimeMs,
      ack
    );
    return {
      status: 200,
      payload: {
        ok: true,
        isPro: evaluated.isActive,
        status: evaluated.statusStr,
        expiryTimeMs: evaluated.expiryTimeMs,
      },
    };
  } catch (err) {
    return {
      status: 502,
      payload: { error: 'Play Billing doğrulama bağlantısı başarısız.', detail: (err as Error).message },
    };
  }
}

async function upsertSubscription(
  env: Env,
  userId: string,
  productId: string,
  purchaseToken: string,
  status: string,
  expiryTimeMs: number,
  acknowledged: number
) {
  const now = new Date().toISOString();
  await env.DB.prepare(
    `INSERT INTO subscriptions (id, user_id, product_id, purchase_token, status, expiry_time_ms, acknowledged, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(user_id) DO UPDATE SET
       product_id = excluded.product_id,
       purchase_token = excluded.purchase_token,
       status = excluded.status,
       expiry_time_ms = excluded.expiry_time_ms,
       acknowledged = excluded.acknowledged,
       updated_at = excluded.updated_at`
  )
    .bind(crypto.randomUUID(), userId, productId, purchaseToken, status, expiryTimeMs, acknowledged, now)
    .run();
}
