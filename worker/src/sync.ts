import type { Env } from './types';

const ALLOWED_DOMAINS = new Set([
  'profile',
  'workouts',
  'customRoutines',
  'meals',
  'habits',
  'fasting',
  'measurements',
]);

interface SyncEnvelope {
  updatedAt: string;
  data: unknown;
}

interface SyncBlobRow {
  domain_key: string;
  payload_json: string;
  updated_at: string;
}

export async function pullSyncBundle(
  env: Env,
  userId: string
): Promise<Record<string, SyncEnvelope>> {
  const { results } = await env.DB.prepare(
    'SELECT domain_key, payload_json, updated_at FROM sync_blobs WHERE user_id = ?'
  )
    .bind(userId)
    .all<SyncBlobRow>();

  const bundle: Record<string, SyncEnvelope> = {};
  for (const row of results) {
    try {
      bundle[row.domain_key] = {
        updatedAt: row.updated_at,
        data: JSON.parse(row.payload_json),
      };
    } catch {
      // Skip corrupted JSON safely
    }
  }
  return bundle;
}

export async function pushSyncBundle(
  env: Env,
  userId: string,
  incoming: Record<string, SyncEnvelope>
): Promise<{
  accepted: string[];
  skippedStale: string[];
  bundle: Record<string, SyncEnvelope>;
}> {
  const existing = await pullSyncBundle(env, userId);
  const accepted: string[] = [];
  const skippedStale: string[] = [];

  for (const [key, envObj] of Object.entries(incoming || {})) {
    if (!ALLOWED_DOMAINS.has(key)) continue;
    if (!envObj || typeof envObj.updatedAt !== 'string' || envObj.data === undefined) continue;

    const incomingMs = Date.parse(envObj.updatedAt);
    if (!Number.isFinite(incomingMs)) continue;

    const current = existing[key];
    const currentMs = current ? Date.parse(current.updatedAt) : -1;

    // Last-write-wins: only overwrite if incoming timestamp >= stored timestamp
    if (Number.isFinite(currentMs) && incomingMs < currentMs) {
      skippedStale.push(key);
      continue;
    }

    const serialized = JSON.stringify(envObj.data);
    // Guard against abusive single-domain payload > 2 MB
    if (serialized.length > 2_000_000) continue;

    await env.DB.prepare(
      `INSERT INTO sync_blobs (user_id, domain_key, payload_json, updated_at)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(user_id, domain_key) DO UPDATE SET
         payload_json = excluded.payload_json,
         updated_at = excluded.updated_at`
    )
      .bind(userId, key, serialized, envObj.updatedAt)
      .run();

    accepted.push(key);
  }

  const merged = await pullSyncBundle(env, userId);
  return { accepted, skippedStale, bundle: merged };
}
