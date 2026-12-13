# FitForge Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build and deploy **FitForge** (`com.fitforge.app`), a Google Play Store-ready Body Recomposition (fat-loss + muscle-building) mobile & web app powered by Cloudflare Workers + D1 + Workers AI, Netlify legal/web hosting, GitHub (`gokhantama34-arch/fitforge`), and a release-signed Android SDK 35 `.apk` and `.aab`.

**Architecture:** Offline-first React 19 + TypeScript + Vite frontend bundled locally inside a Kotlin Android SDK 35 shell (`WebViewAssetLoader` + native Kotlin bridges for Camera, Android TTS, Haptics, Step Counter, Foreground Workout Timer, PNG Share Intent, and Play Billing v7), paired with a live HTTPS Cloudflare Worker API backed by Cloudflare D1 (SQLite) and Cloudflare Workers AI Vision/LLM (with optional `GEMINI_API_KEY` priority and deterministic client-side offline fallbacks).

**Tech Stack:** React 19, TypeScript 5, Vite 6, Tailwind CSS 4, Vitest, Cloudflare Workers, Cloudflare D1, Cloudflare Workers AI, Web Crypto API (PBKDF2/HMAC/RS256), Kotlin, Android SDK 35, Google Play Billing Library v7, Netlify, GitHub REST API.

**Spec:** `c:\Users\Gökhan Tama\Desktop\kod yazımı\fitforge\docs\superpowers\specs\2026-12-13-fitforge-design.md` (and `fitforge-tasarim.md`)

## Global Constraints

- App identity: `FitForge`, Android `applicationId = "com.fitforge.app"`, `compileSdk = 35`, `targetSdk = 35`, `minSdk = 24`, JDK 17 (`C:\Users\Gökhan Tama\AppData\Local\Programs\jdk-17`).
- Bilingual UI: Turkish (`tr`, default) and English (`en`) across all screens, exercise names/cues, badges, and legal notices.
- Fair Freemium invariants: unlimited workout logging, unlimited custom routines, 4 Free 28-day programs, manual/DB food logging, offline NL food parser, local coach, fasting/water/steps, and D1 cloud sync are FREE; Cloud AI requires sign-in (3 shared calls/week Free, unlimited Pro); 2 advanced gym programs (PPL, Upper/Lower), detailed 72h recovery % + 1RM history charts, and CSV/JSON export are Pro.
- Ephemeral meal photos: meal images are compressed client-side (`<= 1024px`, `<= 2 MB` JPEG), processed in memory by Worker AI, and NEVER persisted to D1 or disk.
- Play Store security & compliance: release build has `usesCleartextTraffic="false"`, uses `WebViewAssetLoader` (never `file://`), disables debug Pro toggle (`BuildConfig.DEBUG` gate), calls `acknowledgePurchase()` in Billing v7, includes Health Disclaimer, Privacy Policy, Terms, and both in-app + live Netlify web account deletion (`DELETE /api/auth/account`).
- Cloudflare Workers defaults: `compatibility_date = "2026-12-13"`, `observability.enabled = true`, `observability.traces.enabled = true`, structured JSON logging, Web Crypto (`crypto.randomUUID`, `crypto.getRandomValues`, `crypto.subtle.timingSafeEqual`), no hardcoded secrets.
- Windows PowerShell execution: use `npm.cmd` / `npx.cmd` and PowerShell syntax (`;` instead of `&&`).

## Review Focus

1. **Extreme biometrics & nutrition safety bounds:** A 140 kg sedentary user with a 75 kg goal must use adjusted body weight for protein (capped at `<= 240 g/day`) and calorie targets must never drop below safety floors (`1200 kcal` female, `1500 kcal` male) — pinned by Task 1 unit tests.
2. **Midnight/local-date streak & recovery clamping:** Consecutive workouts at `23:55` and next-day `00:10` local time must increment streak by 1 (not 0 or 2), and muscle recovery scores across `0h` to `500h` elapsed must clamp cleanly to `[0, 100]` with zero `NaN` — pinned by Task 1 unit tests.
3. **Sync conflict resolution & complete account deletion cascade:** Pushing an older `updatedAt` payload must not overwrite newer server state; `DELETE /api/auth/account` must purge rows across `users`, `password_reset_codes`, `sync_blobs`, `ai_usage_logs`, and `subscriptions` leaving zero orphaned data — pinned by Task 3 tests.
4. **AI photo validation, quota integrity & malformed LLM output:** Payloads `> 2 MB` or invalid MIME types return HTTP `400` without consuming weekly quota; a free user's 4th weekly call returns HTTP `429` (`QUOTA_EXCEEDED`) while Pro passes unlimited; non-JSON model output degrades cleanly without HTTP `500` — pinned by Task 3 tests.
5. **Android release guardrails & Billing lifecycle:** Release manifest enforces `usesCleartextTraffic="false"`, `BillingManager` invokes `acknowledgePurchase()` for unacknowledged `PURCHASED` subscriptions and binds `obfuscatedAccountId`, and `NativeBridge` exposes `isDebugBuild()` as `false` in release — pinned by Task 8 Gradle unit tests and manifest verification.

---

## File Structure Map

- `frontend/src/types/domain.ts` — Shared TypeScript interfaces for profile, exercises, workouts, sets, meals, fasting, measurements, sync bundle, entitlements.
- `frontend/src/engines/{recomp,overload,recovery,fasting,localNutritionAndCoach}.ts` — Pure deterministic business & science engines (100% unit-tested, usable offline).
- `frontend/src/data/{exercises,programs,foods,badges}.ts` + `frontend/src/i18n/translations.ts` — 72 exercises, 6 structured 28-day programs (4 Free / 2 Pro), 125+ TR/Global foods, 16 badges, full TR/EN strings.
- `frontend/src/services/{nativeBridge,apiClient}.ts` + `frontend/src/store/useAppStore.ts` — Native Android bridge with web fallbacks, Worker API client, offline-first state & sync queue.
- `frontend/src/components/{MuscleMapSvg,ExerciseDemoSvg,ShareWorkoutCard,OnboardingFlow,ProUpgradeModal}.tsx` — Reusable visual/interactive components.
- `frontend/src/screens/{TodayScreen,WorkoutScreen,ActiveSessionModal,NutritionScreen,ProgressScreen,ProfileCoachScreen}.tsx` — 5 tab screens + live active workout modal.
- `frontend/public/{privacy.html,terms.html,delete-account.html}` — Play Store public legal & live account-deletion web pages.
- `worker/wrangler.jsonc`, `worker/migrations/0001_init.sql`, `worker/src/{types,auth,sync,ai,billing,index}.ts` — Live Cloudflare Worker + D1 + Workers AI API.
- `android-apk/app/src/main/java/com/fitforge/app/{MainActivity,NativeBridge,WorkoutTimerService,BillingManager}.kt` + manifest/resources/keystore/tests.
- `play-store-assets/{store-listing-tr.md,store-listing-en.md,data-safety-guide.md}`.

---

### Task 1: Frontend Scaffolding, Domain Types & Scientific Recomposition Engines

**Files:**
- Create: `frontend/package.json`, `frontend/tsconfig.json`, `frontend/vite.config.ts`, `frontend/index.html`, `frontend/src/index.css`
- Create: `frontend/src/types/domain.ts`
- Create: `frontend/src/engines/recomp.ts`
- Create: `frontend/src/engines/overload.ts`
- Create: `frontend/src/engines/recovery.ts`
- Create: `frontend/src/engines/fasting.ts`
- Create: `frontend/src/engines/localNutritionAndCoach.ts`
- Test: `frontend/src/engines/__tests__/engines.test.ts`

**Interfaces:**
- Produces in `domain.ts`: `UserProfile`, `EquipmentType`, `GoalMode`, `MuscleGroup` (11 union members), `ExerciseDef`, `WorkoutSet`, `WorkoutLog`, `ProgramDef`, `MealItem`, `MealLog`, `FastingSession`, `BodyMeasurement`, `EntitlementStatus`, `SyncPayload`.
- Produces in `recomp.ts`: `calculateRecompTargets(profile: UserProfile): RecompTargets`, `calculateNavyBodyFat(gender, heightCm, waistCm, neckCm, hipCm?): number | null`.
- Produces in `overload.ts`: `calculateEpley1RM(weightKg: number, reps: number): number`, `suggestNextTarget(exercise: ExerciseDef, recentSets: WorkoutSet[], targetMinReps: number, targetMaxReps: number): OverloadSuggestion`, `detectPersonalRecords(history: WorkoutLog[], current: WorkoutLog): PrHit[]`.
- Produces in `recovery.ts`: `calculateMuscleRecovery(logs: WorkoutLog[], exercisesById: Record<string, ExerciseDef>, nowMs?: number): Record<MuscleGroup, MuscleRecoveryStatus>`.
- Produces in `fasting.ts`: `getFastingPhase(elapsedHours: number): FastingPhaseInfo`, `calculateLocalStreak(isoTimestamps: string[], now?: Date): number`.
- Produces in `localNutritionAndCoach.ts`: `parseNaturalLanguageMeal(text: string, foods: FoodItem[]): ParsedMealResult`, `generateLocalCoachAdvice(context: CoachContext, question?: string, lang?: 'tr' | 'en'): CoachAdvice`.

- [ ] **Step 1: Scaffold `frontend/` with React 19, Vite 6, Tailwind 4, Lucide Icons, and Vitest**
  Install dependencies with `npm.cmd install` in `frontend/`.
- [ ] **Step 2: Write failing unit tests in `frontend/src/engines/__tests__/engines.test.ts`**
  Assert:
  - `calculateRecompTargets` for 80 kg male recomp (`TDEE - 150` training / `TDEE - 350` rest, protein `1.8–2.2 g/kg`, water `80*35` + `500` training).
  - Review Focus #1: 140 kg sedentary male aiming for 75 kg gets protein `<= 240` (adjusted body weight) and female 48 kg aggressive cut stays `>= 1200 kcal` / male `>= 1500 kcal`.
  - `suggestNextTarget` recommends `+2.5 kg` (upper) or `+5 kg` (lower) when all working sets reach `targetMaxReps` with avg `RPE <= 8.5`, else `+1 rep` at same weight.
  - `calculateEpley1RM(100, 5)` returns `116.7` (rounded to 1 decimal) and `detectPersonalRecords` flags new max weight / 1RM / volume.
  - Review Focus #2: `calculateMuscleRecovery` returns scores strictly within `[0, 100]` at `0h`, `24h`, `72h`, and `500h` with no `NaN`; `calculateLocalStreak` treats `2026-12-12T23:55:00` and `2026-12-13T00:10:00` (local) as streak `2`.
  - `getFastingPhase` maps `2h -> digestion`, `8h -> glucose_balance`, `14h -> fat_burning`, `17h -> deep_ketosis_autophagy`.
  - `parseNaturalLanguageMeal("2 yumurta, 100g yulaf")` extracts both items with summed macros; `generateLocalCoachAdvice` cites low protein or ready muscles deterministically.
- [ ] **Step 3: Run `npm.cmd test` and verify tests fail**
  Expected: FAIL (engine modules not implemented yet).
- [ ] **Step 4: Implement `domain.ts` and all 5 engine modules**
  Follow exact signatures and spec formulas (Mifflin-St Jeor, adjusted body weight = `goal + 0.4 * (current - goal)` when `current > goal * 1.15`, double progression, 48h small / 72h large muscle recovery curves, 4 fasting phases, Turkish/English food regex parser + deterministic coach).
- [ ] **Step 5: Run `npm.cmd test` and `npm.cmd run typecheck`**
  Expected: All engine tests PASS, zero TypeScript errors.

---

### Task 2: Offline Content Datasets (72 Exercises, 6 Programs, 125+ Foods, 16 Badges) & TR/EN i18n

**Files:**
- Create: `frontend/src/data/exercises.ts`
- Create: `frontend/src/data/programs.ts`
- Create: `frontend/src/data/foods.ts`
- Create: `frontend/src/data/badges.ts`
- Create: `frontend/src/i18n/translations.ts`
- Test: `frontend/src/data/__tests__/dataIntegrity.test.ts`

**Interfaces:**
- Consumes: `ExerciseDef`, `ProgramDef`, `FoodItem`, `BadgeDef`, `EquipmentType` from `domain.ts`.
- Produces: `EXERCISES` (72 items), `EXERCISES_BY_ID`, `PROGRAMS` (6 items: 4 `tier: 'free'`, 2 `tier: 'pro'`), `adaptWorkoutDay(day, availableEquipment, lowImpactOnly): AdaptedExerciseItem[]`, `FOODS` (125+ items), `BADGES` (16 items), `evaluateBadges(state): UnlockedBadge[]`, `t(lang, key, vars?)`.

- [ ] **Step 1: Write failing data-integrity tests in `frontend/src/data/__tests__/dataIntegrity.test.ts`**
  Assert:
  - `EXERCISES.length >= 70`, every ID unique, every `equipmentSwapIds` and `lowImpactAlternativeId` points to an existing exercise ID, and every exercise has non-empty TR & EN name + instructions + `svgPose`.
  - `PROGRAMS.length === 6`, exactly 4 are `tier: 'free'` and 2 are `tier: 'pro'` (PPL & Upper/Lower), every referenced `exerciseId` exists in `EXERCISES_BY_ID`.
  - `adaptWorkoutDay` swaps barbell/gym moves to bodyweight/dumbbell equivalents when only `['bodyweight']` is selected, and swaps jumping exercises to low-impact alternatives when `lowImpactOnly: true`.
  - `FOODS.length >= 120`, all kcal/protein/carbs/fat are finite `>= 0`, includes Turkish staples (`mercimek çorbası`, `menemen`, `ızgara tavuk göğsü`, `bulgur pilavı`, `lor peyniri`).
  - `BADGES.length === 16`, TR and EN translation dictionaries have identical key sets.
- [ ] **Step 2: Run `npm.cmd test` and verify failing tests**
- [ ] **Step 3: Author `exercises.ts`, `programs.ts`, `foods.ts`, `badges.ts`, and `translations.ts`**
- [ ] **Step 4: Run `npm.cmd test` and `npm.cmd run typecheck`**
  Expected: All dataset integrity tests PASS.

---

### Task 3: Cloudflare Worker + D1 + Workers AI Backend (`worker/`)

**Files:**
- Create: `worker/package.json`, `worker/tsconfig.json`, `worker/wrangler.jsonc`, `worker/migrations/0001_init.sql`
- Create: `worker/src/types.ts`
- Create: `worker/src/auth.ts`
- Create: `worker/src/sync.ts`
- Create: `worker/src/ai.ts`
- Create: `worker/src/billing.ts`
- Create: `worker/src/index.ts`
- Test: `worker/src/__tests__/worker.test.ts`

**Interfaces:**
- Consumes: Cloudflare Worker `Env` (`DB: D1Database`, `AI: Ai`, `JWT_SECRET: string`, optional `GEMINI_API_KEY`, `GOOGLE_PLAY_SERVICE_ACCOUNT_JSON`, `RESEND_API_KEY`, `ALLOWED_ORIGINS`).
- Produces HTTP API:
  - `GET /api/health` -> `{ ok, version, aiProvider, timestamp }`
  - `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/auth/me`, `POST /api/auth/change-password`, `POST /api/auth/forgot-password`, `POST /api/auth/reset-password`, `DELETE /api/auth/account`
  - `GET /api/sync/pull`, `POST /api/sync/push`
  - `POST /api/ai/analyze-meal` (JWT required, weekly 3-call free quota, ephemeral image processing), `POST /api/ai/coach` (JWT required, shared weekly quota)
  - `POST /api/billing/verify`, `GET /api/billing/status`

- [ ] **Step 1: Scaffold `worker/` (`package.json`, `wrangler.jsonc` with `compatibility_date: "2026-12-13"`, `observability.enabled: true`, `observability.traces.enabled: true`, D1 + AI bindings) and `migrations/0001_init.sql`**
  Tables: `users`, `password_reset_codes`, `sync_blobs`, `ai_usage_logs`, `subscriptions` with `ON DELETE CASCADE` foreign keys and indexed lookup columns.
- [ ] **Step 2: Write failing tests in `worker/src/__tests__/worker.test.ts` (using an in-memory SQLite D1-compatible mock + mock AI binding)**
  Assert:
  - Register -> Login -> `GET /api/auth/me` returns user + `isPro: false` + `weeklyAiRemaining: 3`; wrong password returns `401`.
  - Forgot password -> Reset password rotates password hash and invalidates code.
  - Review Focus #3: `POST /api/sync/push` merges domain blobs by `updatedAt` (older client payload cannot overwrite newer server payload); `DELETE /api/auth/account` deletes the user and leaves `0` rows across `users`, `password_reset_codes`, `sync_blobs`, `ai_usage_logs`, and `subscriptions`.
  - Review Focus #4: `/api/ai/analyze-meal` without JWT returns `401`; oversized `> 2 MB` base64 or invalid MIME returns `400` without incrementing `ai_usage_logs`; 3 valid calls succeed and 4th weekly call returns `429` with `code: "QUOTA_EXCEEDED"`; active Pro subscription allows 4th+ call; malformed non-JSON AI response degrades safely to structured error/fallback (`200` with fallback flag or clean JSON, never unhandled `500`); raw image bytes never appear in any D1 table.
  - `/api/billing/verify` rejects unverified token when `GOOGLE_PLAY_SERVICE_ACCOUNT_JSON` is missing in production mode (`403` / `503`), and validates active status + expiry when verified.
- [ ] **Step 3: Run `npm.cmd test` in `worker/` and verify failure**
- [ ] **Step 4: Implement `auth.ts`, `sync.ts`, `ai.ts`, `billing.ts`, and `index.ts`**
  - Use Web Crypto PBKDF2-SHA256 (`100_000` iterations, random 16-byte salt) + `crypto.subtle.timingSafeEqual` + HMAC-SHA256 JWT.
  - Use Cloudflare Workers AI (`@cf/meta/llama-3.2-11b-vision-instruct` for Vision, `@cf/meta/llama-3.3-70b-instruct-fp8-fast` for Coach, with automatic priority for `GEMINI_API_KEY` -> `gemini-2.5-flash` if configured).
  - Structured JSON logging per request (never logging passwords, tokens, or image payloads).
- [ ] **Step 5: Run `npm.cmd test` and `npm.cmd run typecheck` in `worker/`**
  Expected: All Worker tests PASS, zero TypeScript errors.

---

### Task 4: Provision & Deploy Live Cloudflare Infrastructure (D1 + Worker + Secrets)

**Files:**
- Modify: `worker/wrangler.jsonc` (write created D1 `database_id`)
- Create: `frontend/.env.production` (write deployed live HTTPS `VITE_API_URL`)

**Interfaces:**
- Consumes: Task 3 bundled Worker (`worker/dist/index.js`) and `worker/migrations/0001_init.sql`.
- Produces: Live HTTPS API URL `https://fitforge-api.<subdomain>.workers.dev` with initialized D1 database `fitforge-db` and configured `JWT_SECRET`.

- [ ] **Step 1: Bundle Worker module with `esbuild` / `wrangler` dry-run to single ESM `worker/dist/index.js`**
- [ ] **Step 2: Using Cloudflare MCP (`cloudflare_cloudflare:execute`), create D1 database `fitforge-db`, execute `0001_init.sql`, register `workers.dev` subdomain if unset, upload `fitforge-api` Worker with D1 + AI bindings + `JWT_SECRET` secret, and enable `workers.dev` route**
- [ ] **Step 3: Smoke-test live HTTPS endpoints**
  Run PowerShell `Invoke-RestMethod`:
  - `GET https://<live-url>/api/health` -> `ok: true`
  - `POST /api/auth/register` -> create smoke-test user -> `POST /api/sync/push` -> `GET /api/sync/pull` -> `POST /api/ai/coach` -> `DELETE /api/auth/account` (verify test account completely deleted!).
- [ ] **Step 4: Save `VITE_API_URL=https://<live-url>` in `frontend/.env.production` and update `worker/wrangler.jsonc` with D1 UUID**

---

### Task 5: Frontend Native Bridge, Offline-First Store & API Client

**Files:**
- Create: `frontend/src/services/nativeBridge.ts`
- Create: `frontend/src/services/apiClient.ts`
- Create: `frontend/src/store/useAppStore.ts`
- Test: `frontend/src/store/__tests__/store.test.ts`

**Interfaces:**
- Consumes: Task 1 engines, Task 2 data, Task 3/4 Worker API contract.
- Produces: `nativeBridge` (`pickMealPhoto`, `speak`, `haptic`, `getTodaySteps`, `startForegroundTimer`, `stopForegroundTimer`, `shareImageBase64`, `purchasePro`, `restorePro`, `isNativeAndroid`, `isDebugBuild`), `apiClient`, `useAppStore` React context/hook + `entitlements` helpers (`canAccessProgram`, `canViewDetailedRecovery`, `canExportData`, `canUseCloudAi`).

- [ ] **Step 1: Write failing tests in `frontend/src/store/__tests__/store.test.ts`**
  Assert:
  - Guest user workouts/meals persist to localStorage and migrate cleanly into authenticated sync payload on register/login.
  - Entitlement checks match spec matrix: 4 Free programs allowed for free users, 2 Pro programs locked; detailed recovery % & 1RM history gated to Pro; Cloud AI requires login + respects `weeklyAiRemaining > 0 || isPro`.
  - Offline sync queue retries on reconnect without losing locally edited newer records.
- [ ] **Step 2: Run `npm.cmd test` and verify failure**
- [ ] **Step 3: Implement `nativeBridge.ts`, `apiClient.ts`, and `useAppStore.ts`**
  Include client-side canvas image resize (`<= 1024px`, JPEG quality `0.8`, enforce `<= 2 MB`) in `pickMealPhoto` for both Web `<input type="file">` and Android native photo callback.
- [ ] **Step 4: Run `npm.cmd test` and `npm.cmd run typecheck`**
  Expected: All store/service tests PASS.

---

### Task 6: UI Components, 5 Core Screens, Active Session Modal & Public Legal Pages

**Files:**
- Create: `frontend/src/components/MuscleMapSvg.tsx`
- Create: `frontend/src/components/ExerciseDemoSvg.tsx`
- Create: `frontend/src/components/ShareWorkoutCard.tsx`
- Create: `frontend/src/components/OnboardingFlow.tsx`
- Create: `frontend/src/components/ProUpgradeModal.tsx`
- Create: `frontend/src/screens/TodayScreen.tsx`
- Create: `frontend/src/screens/WorkoutScreen.tsx`
- Create: `frontend/src/screens/ActiveSessionModal.tsx`
- Create: `frontend/src/screens/NutritionScreen.tsx`
- Create: `frontend/src/screens/ProgressScreen.tsx`
- Create: `frontend/src/screens/ProfileCoachScreen.tsx`
- Modify: `frontend/src/App.tsx`, `frontend/src/main.tsx`
- Create: `frontend/public/privacy.html`, `frontend/public/terms.html`, `frontend/public/delete-account.html`, `frontend/public/icon.svg`, `frontend/public/manifest.json`

**Interfaces:**
- Consumes: `useAppStore`, `nativeBridge`, `apiClient`, Task 1 engines, Task 2 datasets & `t()`.
- Produces: Complete responsive Modern Athletic Dark SPA (`#090D16` bg, `#111827` cards, `#10B981` emerald, `#F97316` orange, `#38BDF8` sky, `#EF4444` red) + static HTML Play Store legal/deletion pages wired to live Worker URL.

- [ ] **Step 1: Build core visual components**
  - `MuscleMapSvg.tsx`: Clean front + back 11-muscle interactive anatomical SVG heatmap with color coding (Red/Amber/Emerald), tap-to-inspect modal (Free shows status + weekly sets; Pro unlocks exact 72h recovery %, hours remaining & suggested exercises).
  - `ExerciseDemoSvg.tsx`: Crisp animated SVG form guide by movement pattern (`push`, `pull`, `squat`, `hinge`, `core`, `hiit`, `cardio`, `isolation`).
  - `ShareWorkoutCard.tsx`: Generates 1080×1920 vertical athletic PNG summary card on Canvas (duration, volume kg, est. kcal, PR badges, worked muscles) and invokes `nativeBridge.shareImageBase64` (or Web Share / PNG download).
  - `OnboardingFlow.tsx`: Clear Health Disclaimer checkbox + 5-step biometric/equipment/goal/fasting wizard + instant Recomp target reveal + Guest or Sign-in start.
  - `ProUpgradeModal.tsx`: Transparent Free vs. Pro comparison table, Monthly/Yearly Google Play Billing v7 triggers, Restore Purchases, and debug-only preview toggle strictly gated behind `nativeBridge.isDebugBuild()`.
- [ ] **Step 2: Build the 5 core screens + `ActiveSessionModal.tsx`**
  - `TodayScreen`: Hero "Today's Workout" 1-tap start card, Calorie/Protein ring, Water `+250ml` & Step counter card, live Intermittent Fasting status pill, current streak.
  - `WorkoutScreen` + `ActiveSessionModal`: 6 structured 28-day programs (Free/Pro badges), Equipment & Low-Impact instant swap toggles, Unlimited Custom Routine Builder, 72-exercise searchable library; Active Session supports Strength Mode (W/N/D/S/F sets, Progressive Overload suggestion chip, `+/-` quick input, RPE, auto rest countdown with Foreground Timer + Haptics + TTS, instant PR celebration) AND HIIT/EMOM/AMRAP/Tabata/Plank circular countdown mode with Voice Coach + Finish Summary + Share Card.
  - `NutritionScreen`: Dynamic training/rest-day Calorie & Macro rings, AI Photo Meal Analyzer (camera/gallery -> editable breakdown -> save, privacy note that photo is not stored), Natural Language instant meal input, searchable 125+ TR/Global food library with unit selectors, Intermittent Fasting timer (`14:10`–`20:4` + 4 metabolic phases), Water & Steps.
  - `ProgressScreen`: Interactive Front/Back `MuscleMapSvg`, Weight logger + SVG 7-day moving average chart, Body measurements + US Navy BF%, Weekly volume & Pro 1RM history charts, 16 Badges gallery.
  - `ProfileCoachScreen`: AI Recomp Coach chat (local instant coach offline + live Cloud AI with weekly quota counter), Equipment/Goal/Low-Impact/Language(TR↔EN)/Unit(`kg`/`lb`) settings, Account Register/Login/Forgot Password/Sync Now, FitForge Pro card, CSV/JSON Export (Pro), Privacy Policy/Terms links, and **Permanent Account & Data Deletion** with confirmation dialog.
- [ ] **Step 3: Create Play Store public pages in `frontend/public/`**
  - `privacy.html` (bilingual TR/EN, explicitly noting ephemeral meal photo processing, D1 data types, billing via Google Play, contact & deletion instructions).
  - `terms.html` (Health & medical disclaimer + subscription terms).
  - `delete-account.html` (live form taking email + password + confirmation checkbox and calling live Cloudflare Worker `DELETE /api/auth/account`, plus email fallback).
- [ ] **Step 4: Build & verify frontend**
  Run in `frontend/`: `npm.cmd run typecheck; npm.cmd test; npm.cmd run build`
  Expected: Zero TypeScript errors, all tests PASS, clean production bundle in `frontend/dist/`.

---

### Task 7: Live Netlify Deployment (Web App + Play Store Privacy & Account Deletion URLs)

**Files:**
- Modify: `play-store-assets/store-listing-tr.md`, `play-store-assets/store-listing-en.md`, `play-store-assets/data-safety-guide.md` (inject verified live Netlify & Worker URLs)

**Interfaces:**
- Consumes: `frontend/dist/` built against live Cloudflare Worker URL.
- Produces: Live HTTPS Netlify URL (`https://<site>.netlify.app`) serving the Web App, `/privacy.html`, `/terms.html`, and `/delete-account.html`.

- [ ] **Step 1: Create Netlify project & deploy `frontend/dist/` via Netlify MCP**
- [ ] **Step 2: Verify live HTTPS responses**
  Check HTTP `200` on `/`, `/privacy.html`, `/terms.html`, and `/delete-account.html`.

---

### Task 8: Kotlin Android SDK 35 App (`android-apk/`), Play Store Assets & Signed `.apk`/`.aab`

**Files:**
- Create: `android-apk/settings.gradle.kts`, `android-apk/build.gradle.kts`, `android-apk/gradle.properties`, `android-apk/local.properties`, `android-apk/app/build.gradle.kts`, `android-apk/app/proguard-rules.pro`
- Create: `android-apk/app/src/main/AndroidManifest.xml`, `android-apk/app/src/main/res/xml/file_paths.xml`, `android-apk/app/src/main/res/drawable/ic_launcher_foreground.xml`, `android-apk/app/src/main/res/mipmap-anydpi-v26/{ic_launcher,ic_launcher_round}.xml`, `android-apk/app/src/main/res/values/{colors,strings,themes}.xml`
- Create: `android-apk/app/src/main/java/com/fitforge/app/{MainActivity,NativeBridge,WorkoutTimerService,BillingManager}.kt`
- Test: `android-apk/app/src/test/java/com/fitforge/app/ReleaseGuardrailsTest.kt`
- Create: `play-store-assets/{store-listing-tr.md,store-listing-en.md,data-safety-guide.md}`
- Output: `c:\Users\Gökhan Tama\Desktop\kod yazımı\fitforge\FitForge-v1.0.0.apk` & `FitForge-v1.0.0.aab`

**Interfaces:**
- Consumes: `frontend/dist/` copied into `android-apk/app/src/main/assets/`.
- Produces: Signed release `FitForge-v1.0.0.apk` and Google Play `FitForge-v1.0.0.aab` (`compileSdk 35`, `targetSdk 35`, `minSdk 24`).

- [ ] **Step 1: Scaffold Gradle wrapper (reuse proven Gradle wrapper jars from local workspace) + Android project files + generate release keystore (`keystore/fitforge-release.jks`)**
- [ ] **Step 2: Write unit test `ReleaseGuardrailsTest.kt` covering Review Focus #5**
  Assert SKU constants (`fitforge_pro_monthly`, `fitforge_pro_yearly`), acknowledgement helper logic for unacknowledged `PURCHASED` tokens, and `NativeBridge` release/debug flag contract.
- [ ] **Step 3: Implement `MainActivity.kt`, `NativeBridge.kt`, `WorkoutTimerService.kt`, and `BillingManager.kt`**
  - `AndroidManifest.xml`: `android:usesCleartextTraffic="false"`, `FileProvider` for sharing workout cards, `WorkoutTimerService` with `foregroundServiceType="health"`, runtime permissions (`CAMERA`, `ACTIVITY_RECOGNITION`, `POST_NOTIFICATIONS`, `VIBRATE`, `INTERNET`).
  - `MainActivity.kt`: `WebViewAssetLoader` serving `https://appassets.androidplatform.net/assets/`, edge-to-edge window insets, hardware back button delegating to `window.__onAndroidBackPress()`, camera/gallery photo picker returning compressed base64 JPEG.
  - `BillingManager.kt`: Google Play Billing Library `7.1.1`, query subscriptions, launch billing flow with `setObfuscatedAccountId(userId)`, call `acknowledgePurchase()` automatically before unlocking entitlement, restore purchases.
- [ ] **Step 4: Copy `frontend/dist/*` into `android-apk/app/src/main/assets/`, run Gradle tests + build release APK & AAB using JDK 17**
  Run with `JAVA_HOME=C:\Users\Gökhan Tama\AppData\Local\Programs\jdk-17`:
  `.\gradlew.bat testReleaseUnitTest assembleRelease bundleRelease`
  Expected: `BUILD SUCCESSFUL`, valid `.apk` and `.aab` produced and copied to `fitforge/FitForge-v1.0.0.apk` & `fitforge/FitForge-v1.0.0.aab`.
- [ ] **Step 5: Write `play-store-assets/` (TR/EN store listing copy, Privacy/Deletion live URLs, Google Play Data Safety checklist)**

---

### Task 9: GitHub Repository (`gokhantama34-arch/fitforge`) & Full End-to-End Verification

**Files:**
- Create: `fitforge/.gitignore`, `fitforge/README.md`

**Interfaces:**
- Consumes: Complete tested `fitforge/` workspace (excluding `node_modules`, `build`, `.jks` keystores, and `.env` secrets).
- Produces: Live GitHub repository `https://github.com/gokhantama34-arch/fitforge`.

- [ ] **Step 1: Add `.gitignore` (explicitly ignoring `*.jks`, `*.keystore`, `.env*` except `.env.example`, `node_modules/`, `dist/`, `build/`, `.gradle/`, `*.apk`, `*.aab`) and concise `README.md`**
- [ ] **Step 2: Create GitHub repository `gokhantama34-arch/fitforge` via authenticated GitHub REST API and upload source tree**
- [ ] **Step 3: Run full final verification pass**
  - `frontend`: `npm.cmd run typecheck`, `npm.cmd test`, `npm.cmd run build`
  - `worker`: `npm.cmd run typecheck`, `npm.cmd test`
  - `android-apk`: verify `FitForge-v1.0.0.apk` & `FitForge-v1.0.0.aab` exist and inspect APK manifest (`usesCleartextTraffic=false`, `targetSdkVersion=35`)
  - Live URLs: HTTP 200 check on Cloudflare Worker `/api/health`, Netlify `/`, `/privacy.html`, `/delete-account.html`, and GitHub repo URL.
