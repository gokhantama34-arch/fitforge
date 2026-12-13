# Google Play Console — Data Safety & Release Checklist

## 1. Live URLs (Verified HTTPS 200)
- **Privacy Policy URL:** `https://gokhantama34-arch.github.io/fitforge/privacy.html`
- **Delete Account Web URL:** `https://gokhantama34-arch.github.io/fitforge/delete-account.html`
- **Terms & Health Disclaimer:** `https://gokhantama34-arch.github.io/fitforge/terms.html`
- **Live Cloud API:** `https://fitforge-api.fitforge-gokhan.workers.dev`

## 2. Google Play Data Safety Form Answers
- **Does your app collect or share any of the required user data types?** `Yes` (optional account & cloud sync only; guest mode collects zero server data).
- **Is all of the user data collected by your app encrypted in transit?** `Yes` (HTTPS TLS 1.3 enforced; `android:usesCleartextTraffic="false"`).
- **Do you provide a way for users to request that their data is deleted?** `Yes` — both in-app (`Profile → Permanently Delete Account`) and via web URL (`https://gokhantama34-arch.github.io/fitforge/delete-account.html`).
- **Data types collected (optional, user-initiated):**
  - *Personal info → Name & Email address*: Account management & sync (not shared with third parties).
  - *Health and fitness → Fitness info*: Workout logs, macros, fasting, weight/measurements synced across devices (not shared with third parties).
  - *Photos and videos → Photos*: **Ephemeral processing only** (sent to AI inference in memory to estimate macros and immediately discarded — NOT stored or shared).
  - *Financial info → Purchase history*: Subscription entitlements verified via Google Play Billing v7.
- **Data shared with third parties for advertising/marketing:** `None`.

## 3. Google Play Billing Setup (Play Console → Monetize → Subscriptions)
Create these two Subscription IDs matching `BillingManager.kt` & `worker/src/billing.ts`:
1. `fitforge_pro_monthly` (Monthly recurring base plan)
2. `fitforge_pro_yearly` (Yearly recurring base plan)

To enable server-side receipt verification on Cloudflare Worker, add secret `GOOGLE_PLAY_SERVICE_ACCOUNT_JSON` (Google Cloud Service Account JSON with Android Publisher API permission) to worker `fitforge-api`.
