# FitForge — Zayıflama ve Kas Yapma Süper Uygulaması Tasarım Belgesi

*(Onaylanan nihai tasarım kopyası — kaynak: `fitforge-tasarim.md`, 2026-12-13)*

- **Uygulama Adı & Paket:** FitForge (`com.fitforge.app`)
- **Platform:** Android SDK 35 (`minSdk 24`, `targetSdk 35`, imzalı `.aab` + `.apk`) + Canlı Web (Netlify)
- **Canlı Altyapı:**
  - Backend + DB + AI: **Cloudflare Workers + Cloudflare D1 (SQLite) + Cloudflare Workers AI** (opsiyonel `GEMINI_API_KEY` öncelikli)
  - Web & Google Play Yasal/Hesap Silme Sayfaları: **Netlify** (`/`, `/privacy.html`, `/terms.html`, `/delete-account.html`)
  - Kaynak Kod Deposu: **GitHub** (`gokhantama34-arch/fitforge`)
- **4 Ana Ürün Modülü:**
  1. Akıllı İlk Kurulum & Body Recomposition TDEE/Protein/Su/Adım Motoru
  2. Akıllı Antrenman (6 adet 28 günlük plan: 4 Ücretsiz + 2 Pro), Tek Tık Ekipman & Diz Dostu Swap Motoru, Çift Progresyon Progressive Overload, 70+ Özgün SVG Egzersiz, HIIT/EMOM/AMRAP/Tabata/Plank + Native Android TTS Sesli Koç + Sınırsız Özel Rutin
  3. 11 Kas Gruplu Canlı Ön/Arka SVG Kas İyileşme Isı Haritası, Kilo (7 Günlük Hareketli Ortalama), US Navy Yağ Oranı, 1RM/Hacim Grafikleri, 16 Rozet & 1080×1920 Paylaşılabilir Antrenman Kartı
  4. Body Recomposition Beslenme Kokpiti, Geçici İşlemeli AI Fotoğraf Kalori Analizi (ham fotoğraf sunucuda saklanmaz), 120+ Türk/Global Besin Veritabanı & Yerel Doğal Dil Ayrıştırıcı, Aralıklı Oruç (14:10–20:4) 4 Metabolik Faz Sayacı, Su & Android Adım Sensörü + AI/Yerel Recomp Koçu
- **Freemium & Google Play Billing v7:**
  - Ücretsiz: Sınırsız antrenman & özel rutin, 4 temel 28 günlük program, Progressive Overload, canlı 11 kas renk haritası + anlık PR, manuel/veritabanı kalori + yerel metin ayrıştırma + yerel koç, aralıklı oruç, su/adım, bulut senkronizasyon, giriş yapan hesaplarda haftada 3 ortak bulut AI hakkı.
  - FitForge Pro (`fitforge_pro_monthly`, `fitforge_pro_yearly`): Sınırsız bulut AI fotoğraf & derin koç, 2 ileri salon programı (PPL & Upper/Lower), 72 saatlik detaylı kas iyileşme % ve 1RM uzun dönem grafikleri, sınırsız CSV/JSON dışa aktarım.
  - Satın alma için FitForge hesabı zorunlu (`obfuscatedExternalAccountId = userId`), `acknowledgePurchase()` zorunlu, release build'de test Pro anahtarı kapalı.
- **V1 Giriş & Hesap Silme:** Misafir başlangıç, E-posta/Şifre kayıt/giriş/parola değiştirme/6 haneli şifre sıfırlama, uygulama içi + canlı Netlify web formundan kalıcı hesap ve tüm D1 veri silme. Native Google Sign-In V1.1'e bırakıldı.
