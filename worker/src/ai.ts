import type { Env, UserPublicView } from './types';
import { FREE_WEEKLY_AI_LIMIT } from './auth';

const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);
const MAX_BASE64_LEN = 2_800_000; // ~2 MB decoded JPEG/PNG

export interface AnalyzedMealResponse {
  items: Array<{
    name: string;
    grams: number;
    kcal: number;
    protein: number;
    carbs: number;
    fat: number;
  }>;
  note: string;
  provider: 'gemini' | 'workers_ai' | 'fallback';
  fallback: boolean;
  weeklyAiRemaining: number;
}

export interface CoachAiResponse {
  headline: string;
  summary: string;
  tips: string[];
  provider: 'gemini' | 'workers_ai' | 'fallback';
  fallback: boolean;
  weeklyAiRemaining: number;
}

function extractJsonObject(raw: unknown): Record<string, unknown> | null {
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    return raw as Record<string, unknown>;
  }
  if (typeof raw !== 'string') return null;
  const cleaned = raw
    .replace(/```json\s*/gi, '')
    .replace(/```\s*/g, '')
    .trim();
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start === -1 || end === -1 || end <= start) return null;
  try {
    return JSON.parse(cleaned.slice(start, end + 1)) as Record<string, unknown>;
  } catch {
    return null;
  }
}

function base64ToUint8Array(b64: string): Uint8Array {
  const clean = b64.includes(',') ? b64.split(',')[1] : b64;
  const bin = atob(clean);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

async function callGemini(
  apiKey: string,
  prompt: string,
  imageBase64?: string,
  mimeType?: string
): Promise<string> {
  const parts: Array<Record<string, unknown>> = [{ text: prompt }];
  if (imageBase64 && mimeType) {
    const clean = imageBase64.includes(',') ? imageBase64.split(',')[1] : imageBase64;
    parts.push({ inline_data: { mime_type: mimeType, data: clean } });
  }
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts }],
        generationConfig: { responseMimeType: 'application/json', temperature: 0.2 },
      }),
    }
  );
  if (!res.ok) throw new Error(`Gemini HTTP ${res.status}`);
  const data = (await res.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };
  return data.candidates?.[0]?.content?.parts?.[0]?.text || '';
}

async function recordAiUsage(
  env: Env,
  userId: string,
  feature: 'meal_photo' | 'meal_text' | 'coach',
  provider: string
): Promise<void> {
  await env.DB.prepare(
    'INSERT INTO ai_usage_logs (id, user_id, feature, provider, created_at_ms) VALUES (?, ?, ?, ?, ?)'
  )
    .bind(crypto.randomUUID(), userId, feature, provider, Date.now())
    .run();
}

export function validateMealAiPayload(body: {
  imageBase64?: string;
  mimeType?: string;
  text?: string;
}): string | null {
  const hasImage = typeof body.imageBase64 === 'string' && body.imageBase64.trim().length > 0;
  const hasText = typeof body.text === 'string' && body.text.trim().length > 0;
  if (!hasImage && !hasText) {
    return 'Fotoğraf veya öğün açıklaması gerekli.';
  }
  if (hasImage) {
    const mime = (body.mimeType || '').toLowerCase().trim();
    if (!ALLOWED_IMAGE_MIMES.has(mime)) {
      return 'Desteklenmeyen dosya türü. Yalnızca JPEG, PNG veya WebP yükleyin.';
    }
    if (body.imageBase64!.length > MAX_BASE64_LEN) {
      return 'Fotoğraf boyutu 2 MB sınırını aşıyor.';
    }
    const clean = body.imageBase64!.includes(',')
      ? body.imageBase64!.split(',')[1]
      : body.imageBase64!;
    const stripped = clean.replace(/\s+/g, '');
    if (!stripped || stripped.length % 4 === 1 || !/^[A-Za-z0-9+/]+={0,2}$/.test(stripped)) {
      return 'Geçersiz base64 görsel verisi.';
    }
    try {
      atob(stripped.slice(0, Math.min(stripped.length, 256)));
    } catch {
      return 'Bozuk görsel verisi çözümlenemedi.';
    }
  }
  if (hasText && body.text!.length > 800) {
    return 'Öğün metni en fazla 800 karakter olabilir.';
  }
  return null;
}

export async function analyzeMealWithAi(
  env: Env,
  user: UserPublicView,
  body: { imageBase64?: string; mimeType?: string; text?: string; lang?: 'tr' | 'en' }
): Promise<{ status: number; payload: AnalyzedMealResponse | { error: string; code?: string } }> {
  // 1. Validate BEFORE quota check so invalid inputs never burn user quota
  const validationError = validateMealAiPayload(body);
  if (validationError) {
    return { status: 400, payload: { error: validationError, code: 'INVALID_INPUT' } };
  }

  // 2. Enforce weekly free quota
  if (!user.isPro && user.weeklyAiRemaining <= 0) {
    return {
      status: 429,
      payload: {
        error: `Ücretsiz haftalık ${FREE_WEEKLY_AI_LIMIT} Bulut AI hakkın doldu. Sınırsız AI fotoğraf analizi için FitForge Pro'ya geçebilir veya çevrimdışı besin arama/metin ayrıştırıcıyı sınırsız kullanabilirsin.`,
        code: 'QUOTA_EXCEEDED',
      },
    };
  }

  const lang = body.lang === 'en' ? 'en' : 'tr';
  const hasImage = Boolean(body.imageBase64 && body.imageBase64.trim().length > 0);
  const prompt =
    lang === 'tr'
      ? `Sen bir spor diyetisyenisin. Verilen yemek ${hasImage ? 'fotoğrafındaki' : 'açıklamasındaki'} tüm besinleri ve tahmini porsiyonlarını (gram) çıkar. SADECE şu JSON formatında yanıt ver: {"items":[{"name":"Yemek adı","grams":150,"kcal":250,"protein":28,"carbs":10,"fat":8}],"note":"Kısa Türkçe Body Recomposition yorumu"}.${body.text ? ` Kullanıcı notu: ${body.text}` : ''}`
      : `You are a sports nutritionist. Identify all foods and estimated gram portions from this meal ${hasImage ? 'photo' : 'description'}. Respond ONLY with valid JSON: {"items":[{"name":"Food name","grams":150,"kcal":250,"protein":28,"carbs":10,"fat":8}],"note":"Brief Body Recomposition note"}.${body.text ? ` User note: ${body.text}` : ''}`;

  let rawOutput: unknown = '';
  let provider: 'gemini' | 'workers_ai' | 'fallback' = 'workers_ai';

  try {
    if (env.GEMINI_API_KEY) {
      provider = 'gemini';
      rawOutput = await callGemini(env.GEMINI_API_KEY, prompt, body.imageBase64, body.mimeType);
    } else if (hasImage) {
      // Ephemeral memory-only vision processing: image bytes are discarded immediately after return
      const imageBytes = Array.from(base64ToUint8Array(body.imageBase64!));
      const res = (await env.AI.run(
        '@cf/meta/llama-3.2-11b-vision-instruct' as keyof AiModels,
        {
          prompt,
          image: imageBytes,
          max_tokens: 512,
        } as never
      )) as { response?: unknown; description?: unknown };
      rawOutput = res?.response ?? res?.description ?? '';
    } else {
      const res = (await env.AI.run(
        '@cf/meta/llama-3.3-70b-instruct-fp8-fast' as keyof AiModels,
        {
          messages: [
            { role: 'system', content: 'Return strict JSON only with no markdown.' },
            { role: 'user', content: prompt },
          ],
          max_tokens: 512,
        } as never
      )) as { response?: unknown };
      rawOutput = res?.response ?? '';
    }
  } catch {
    rawOutput = '';
  }

  const parsed = extractJsonObject(rawOutput);
  const rawItems = Array.isArray(parsed?.items) ? parsed!.items : [];
  const items = rawItems
    .filter((i): i is Record<string, unknown> => Boolean(i && typeof i === 'object'))
    .map((i) => ({
      name: String(i.name || 'Öğün'),
      grams: Math.max(1, Math.round(Number(i.grams) || 100)),
      kcal: Math.max(0, Math.round(Number(i.kcal) || 0)),
      protein: Math.max(0, Math.round((Number(i.protein) || 0) * 10) / 10),
      carbs: Math.max(0, Math.round((Number(i.carbs) || 0) * 10) / 10),
      fat: Math.max(0, Math.round((Number(i.fat) || 0) * 10) / 10),
    }))
    .slice(0, 12);

  // Record usage only on non-fallback valid AI completion
  const isFallback = items.length === 0;
  let remaining = user.weeklyAiRemaining;
  if (!isFallback) {
    await recordAiUsage(env, user.id, hasImage ? 'meal_photo' : 'meal_text', provider);
    if (!user.isPro) remaining = Math.max(0, user.weeklyAiRemaining - 1);
  }

  if (isFallback) {
    return {
      status: 200,
      payload: {
        items: [
          {
            name: body.text ? body.text.slice(0, 40) : lang === 'tr' ? 'Karma Öğün (Tahmini)' : 'Mixed Meal (Est.)',
            grams: 250,
            kcal: 420,
            protein: 28,
            carbs: 42,
            fat: 14,
          },
        ],
        note:
          lang === 'tr'
            ? 'AI yanıtı net ayrıştırılamadı; başlangıç tahmini eklendi, kaydederken düzenleyebilirsin (kotandan düşülmedi).'
            : 'AI output could not be structured cleanly; editable baseline estimate added (quota not charged).',
        provider: 'fallback',
        fallback: true,
        weeklyAiRemaining: remaining,
      },
    };
  }

  return {
    status: 200,
    payload: {
      items,
      note: String(parsed?.note || ''),
      provider,
      fallback: false,
      weeklyAiRemaining: remaining,
    },
  };
}

export async function runAiCoach(
  env: Env,
  user: UserPublicView,
  body: { question?: string; context?: Record<string, unknown>; lang?: 'tr' | 'en' }
): Promise<{ status: number; payload: CoachAiResponse | { error: string; code?: string } }> {
  if (!user.isPro && user.weeklyAiRemaining <= 0) {
    return {
      status: 429,
      payload: {
        error: `Haftalık ${FREE_WEEKLY_AI_LIMIT} ücretsiz Bulut AI hakkın doldu. Yerel Akıllı Koç sınırsız açıktır; sınırsız Bulut AI için FitForge Pro'ya geçebilirsin.`,
        code: 'QUOTA_EXCEEDED',
      },
    };
  }

  const lang = body.lang === 'en' ? 'en' : 'tr';
  const safeContext = JSON.stringify(body.context || {}).slice(0, 2000);
  const question = String(body.question || '').slice(0, 500);

  const prompt =
    lang === 'tr'
      ? `Sen bilimsel bir Body Recomposition (yağ yakarken kas yapma) antrenörüsün. Kullanıcı özeti: ${safeContext}. Soru: "${question || 'Haftalık durumumu değerlendir ve bugün için net aksiyon ver.'}". SADECE şu JSON ile yanıt ver: {"headline":"Kısa başlık","summary":"1 cümle özet","tips":["Somut öneri 1","Somut öneri 2","Somut öneri 3"]}.`
      : `You are a science-based Body Recomposition coach. User snapshot: ${safeContext}. Question: "${question || 'Review my week and give actionable guidance for today.'}". Respond ONLY with JSON: {"headline":"Short title","summary":"1-sentence summary","tips":["Actionable tip 1","Actionable tip 2","Actionable tip 3"]}.`;

  let rawOutput: unknown = '';
  let provider: 'gemini' | 'workers_ai' | 'fallback' = 'workers_ai';

  try {
    if (env.GEMINI_API_KEY) {
      provider = 'gemini';
      rawOutput = await callGemini(env.GEMINI_API_KEY, prompt);
    } else {
      const res = (await env.AI.run(
        '@cf/meta/llama-3.3-70b-instruct-fp8-fast' as keyof AiModels,
        {
          messages: [
            { role: 'system', content: 'Respond strictly with valid JSON matching the requested schema.' },
            { role: 'user', content: prompt },
          ],
          max_tokens: 450,
        } as never
      )) as { response?: unknown };
      rawOutput = res?.response ?? '';
    }
  } catch {
    rawOutput = '';
  }

  const parsed = extractJsonObject(rawOutput);
  const tips = Array.isArray(parsed?.tips)
    ? parsed!.tips.map((x) => String(x)).filter(Boolean).slice(0, 5)
    : [];

  if (!parsed || tips.length === 0) {
    return {
      status: 200,
      payload: {
        headline: lang === 'tr' ? 'Akıllı Recomp Önerisi' : 'Smart Recomp Guidance',
        summary:
          lang === 'tr'
            ? 'Kalori açığını korurken günlük protein hedefine ulaşmak ve temel hareketlerde ağırlık/tekrar artırmak en hızlı sonuç verir.'
            : 'Combine your protein target, controlled calorie deficit, and steady progressive overload on compound lifts.',
        tips:
          lang === 'tr'
            ? [
                'Her ana öğünde en az 30–40g kaliteli protein bulundur.',
                'Dinlenmiş kas gruplarında son seanstan +1 tekrar veya +2,5 kg hedefle.',
                'Dinlenme günlerinde 8.500+ adım ile yağ yakımını eklemleri yormadan hızlandır.',
              ]
            : [
                'Include 30–40g lean protein at every main meal.',
                'Aim for +1 rep or +2.5 kg on fully recovered muscle groups.',
                'Hit 8,500+ daily steps on rest days for effortless fat oxidation.',
              ],
        provider: 'fallback',
        fallback: true,
        weeklyAiRemaining: user.weeklyAiRemaining,
      },
    };
  }

  await recordAiUsage(env, user.id, 'coach', provider);
  const remaining = user.isPro ? 9999 : Math.max(0, user.weeklyAiRemaining - 1);

  return {
    status: 200,
    payload: {
      headline: String(parsed.headline || (lang === 'tr' ? 'Recomp Analizi' : 'Recomp Review')),
      summary: String(parsed.summary || ''),
      tips,
      provider,
      fallback: false,
      weeklyAiRemaining: remaining,
    },
  };
}
