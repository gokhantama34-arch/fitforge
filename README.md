# FitForge — Bilimsel Zayıflama ve Kas Gelişimi (Body Recomposition) Uygulaması

**FitForge**, Google Play'deki en popüler 32 zayıflama ve vücut geliştirme uygulamasının en güçlü bilimsel mekaniklerini tek bir temiz, reklamsız, Google Play Store'a hazır uygulamada birleştirir.

## Canlı Bağlantılar
- **Canlı Web Uygulaması:** https://gokhantama34-arch.github.io/fitforge/
- **Canlı HTTPS API (Cloudflare Workers + D1 + Workers AI):** https://fitforge-api.fitforge-gokhan.workers.dev/api/health
- **Gizlilik Politikası:** https://gokhantama34-arch.github.io/fitforge/privacy.html
- **Kullanım & Sağlık Uyarısı:** https://gokhantama34-arch.github.io/fitforge/terms.html
- **Çevrimiçi Hesap Silme Formu:** https://gokhantama34-arch.github.io/fitforge/delete-account.html

## Mimari
- `frontend/` — React 19 + TypeScript + Vite 6 + Tailwind CSS 4 (72 SVG egzersiz, 6 adet 28 günlük program, 128+ Türk/global besin, 11 kaslı canlı anatomik iyileşme haritası, çift progresyon motoru, aralıklı oruç, 1080×1920 paylaşılabilir antrenman kartı, TR/EN).
- `worker/` — Cloudflare Workers + Cloudflare D1 (SQLite) + Cloudflare Workers AI (geçici bellek işleme ile AI yemek fotoğrafı analizi, AI Recomp Koçu, PBKDF2-SHA256 + JWT kimlik doğrulama, çift yönlü senkronizasyon, Google Play Billing v7 doğrulama, kalıcı hesap silme).
- `android-apk/` — Kotlin Android SDK 35 (`com.fitforge.app`, `minSdk 24`, `targetSdk 35`), `WebViewAssetLoader`, kamera/galeri, Android TTS sesli koç, titreşim, `TYPE_STEP_COUNTER` adım sensörü, ön plan zamanlayıcı servisi, PNG paylaşım ve Google Play Billing Library 7.1.1.
- `play-store-assets/` — Google Play TR/EN mağaza açıklamaları ve Veri Güvenliği formu yanıt rehberi.

## Yerel Test & Derleme
```powershell
# Frontend testleri & build
cd frontend; npm.cmd install; npm.cmd run typecheck; npm.cmd test; npm.cmd run build

# Worker testleri & bundle
cd worker; npm.cmd install; npm.cmd run typecheck; npm.cmd test; npm.cmd run bundle

# Android SDK 35 imzalı APK & AAB
cd android-apk; .\gradlew.bat testReleaseUnitTest assembleRelease bundleRelease
```
