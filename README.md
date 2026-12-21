# 📱 InvestiQ — Akıllı Yatırım ve Kişisel Finans Takipçisi

[![Android APK İndir (v1.1.1 Debug)](https://img.shields.io/badge/Android-APK%20%C4%B0ndir%20(v1.1.1%20Debug)-brightgreen?style=for-the-badge&logo=android&logoColor=white)](https://github.com/AhmetKanyilmaz/InvestiQ/releases/download/v1.1.1/InvestiQ-v1.1.1-debug.apk)
[![GitHub Releases](https://img.shields.io/badge/T%C3%BCm-S%C3%BCr%C3%BCmler-blue?style=for-the-badge&logo=github)](https://github.com/AhmetKanyilmaz/InvestiQ/releases)

> **Android Kurulum Notu (`v1.1.1` Pre-release):** Güncel APK dosyası doğrudan indirilebilir: [InvestiQ-v1.1.1-debug.apk](https://github.com/AhmetKanyilmaz/InvestiQ/releases/download/v1.1.1/InvestiQ-v1.1.1-debug.apk) (`15,86 MB` / `16.629.358 byte`, SHA-256: `04d29664c8048ea304987d8a803cfe9743c0452675ecaaf9553a614cc44a07bf`). Bu derleme **Debug / Pre-release APK** sürümüdür; cihazınızda `v1.0.0` release anahtarıyla imzalı APK kuruluysa verilerinizi koruyarak üzerine yükseltme yapabilmek için aynı release anahtarıyla imzalanmış sürümü bekleyin.

InvestiQ, bireysel yatırımlarınızı, gelir-gider akışınızı, aboneliklerinizi, kategori bazlı bütçelerinizi ve hane halkı portföylerinizi tek bir yerden takip etmeniz için **React, TypeScript, Vite, TailwindCSS, Capacitor ve SQLite** altyapısıyla geliştirilmiş yerel öncelikli (local-first) bir kişisel finans uygulamasıdır.

---

## Doğrulanmış Özellikler

- **📊 Finansal Kontrol Paneli (`DashboardView`)**: Dönem bazlı (Son 3/6 ay, 1/3/5 yıl, yıl/ay seçimi) gelir, harcama, net tasarruf, 6 aylık nakit akışı grafiği, bütçe uyarıları ve profil bazlı portföy dağılımı.
- **🇹🇷 Türkçe (`tr-TR`) Para ve Sayı Biçimlendirme**: Tüm parasal alanlarda canlı binlik ayırıcı (`.`), ondalık virgül (`,`), `₺25.000,00` gösterimi, Android sayısal klavye (`inputMode="decimal"`) uyumu ve kripto/hisse adetlerinde 8 ondalık basamağa kadar hassasiyet (veritabanında sayısal tip olarak saklanır).
- **📈 Yatırım ve Portföy Takibi (`InvestmentsView`)**: BIST hisse senetleri, kripto paralar, altın ve değerli metaller, döviz kurları, yatırım fonları ve halka arz (tavan günü projeksiyonu) takibi; kategori, sektör ve hisse dağılım grafikleri; fiyat kaynağı ve güncellik bilgisi.
- **💰 Gelir ve Gider Yönetimi (`IncomesView`, `ExpensesView`)**: Kategorize gelir/gider kaydı, harcama eklerken fırsat maliyeti analizi (sunucu modunda), aylık bütçe limitleri ve aboneliklerin aylık otomatik işlenmesi.
- **🏠 Hane Halkı Profil Yönetimi (`ProfilesView`)**: Ana portföye ek olarak farklı hane bireyleri için ayrı portföy profilleri oluşturma.
- **🔍 Piyasa Takip Listesi**: BIST 100 ve seçilen hisse/emtia/kripto sembolleri için kaynak ve son güncelleme zamanı etiketli izleme listesi.

---

## Finansal Veri Sağlayıcıları ve Sınırlamalar

InvestiQ yalnızca ücretsiz ve halka açık veri uç noktalarını kullanır; erişim kısıtlamalarını aşmaya çalışmaz ve veri alınamadığında sahte fiyat üretmez.

| Varlık Sınıfı | Birincil Sağlayıcı | Yedek / Dönüşüm | Veri Gecikmesi ve Sınırlamalar |
|---|---|---|---|
| **BIST Hisse & Endeks (`*.IS`)** | Yahoo Finance (`v8/finance/chart`) | `query2.finance.yahoo.com` | **Gecikmeli veri (~15 dk)**; gerçek zamanlı değildir. Mobilde Capacitor native HTTP, webde sunucu proxy üzerinden çekilir. |
| **Kripto (`BTCTRY`, `ETHTRY` vb.)** | Binance Spot API (`/api/v3/ticker/24hr`) | — | Canlı piyasa fiyatı ve 24 saatlik değişim. |
| **USD/TRY** | Yahoo Finance (`USDTRY=X`) | Frankfurter (ECB Günlük) → Binance (`USDTTRY Yaklaşık`) | Birincil kaynak gecikmeli USD/TRY paritesidir. Binance `USDTTRY` yalnızca yedek olarak kullanılır ve açıkça **"Yaklaşık"** olarak etiketlenir. |
| **EUR/TRY, GBP/TRY** | Yahoo Finance (`EURTRY=X`, `GBPTRY=X`) | Frankfurter (ECB günlük kur) | Gecikmeli veya günlük referans kur. |
| **Altın, Gümüş, Platin, Paladyum (Gram)** | Gold API (`XAU`, `XAG`, `XPT`, `XPD`) | USD/TRY × Ons / `31.1034768` | Gecikmeli spot ons fiyatından gram TL hesaplanır. |
| **Bakır (Gram)** | Yahoo Finance (`HG=F` COMEX) | USD/TRY × lb / `453.59237` | Gold API `XCU` desteklemediği için (HTTP 404) COMEX vadeli `USD/lb` fiyatı `g/TL`'ye çevrilir (gecikmeli). |

- Bir sağlayıcıya erişilemezse son bilinen önbellek fiyatı açıkça **"Eski Veri"** etiketiyle gösterilir.
- Önbellekte veri yoksa kullanıcıya açık hata/erişilemedi durumu gösterilir; eksik fiyatlar sıfır olarak değerlendirilmez (portföy toplamında maliyet bazlı değerleme yapılır ve uyarı gösterilir).

---

## Gerçek Depolama Teknolojileri ve Çevrimdışı Kullanım Sınırları

- **Android (Capacitor Native)**: `@capacitor-community/sqlite` ile cihaz içi kalıcı SQLite veritabanı (`PRAGMA foreign_keys = ON`, transaction ve cascade desteği). Eski sürümlerden gelen `localStorage` verileri uygulama açılışında kayıpsız ve idempotent olarak SQLite'a aktarılır; aktarım başarısız olursa mevcut `localStorage` verileri korunur.
- **Web Tarayıcı (Çevrimdışı Mod)**: `localStorage` tabanlı adaptör (`WebStorageAdapter`).
- **İsteğe Bağlı Sunucu Modu (Çevrimiçi)**: Node.js + Express + `better-sqlite3` (`server.ts`), kullanıcı kayıt/giriş (scrypt + HMAC-SHA256 bearer token) ve kullanıcı bazlı veri izolasyonu ile çalışır.
- **Çevrimdışı Sınırlar**:
  - Portföy, gelir, gider, bütçe ve abonelik kayıtları internet olmadan tamamen çalışır.
  - Güncel piyasa fiyatları için internet bağlantısı gerekir.
  - **Otomatik bulut senkronizasyonu yoktur**; çevrimdışı cihaz verileri ile isteğe bağlı sunucu verileri ayrıdır.

---

## Geliştirme Teknolojileri

- **Frontend**: React 19, TypeScript, Vite 6, TailwindCSS 4, Recharts, Motion, Lucide React
- **Mobil Paketleme**: Capacitor 8 (`@capacitor/core`, `@capacitor/android`, `@capacitor-community/sqlite`)
- **İsteğe Bağlı Sunucu**: Node.js, Express 4, `better-sqlite3`
- **Test ve CI**: Vitest, GitHub Actions (`.github/workflows/ci.yml`)

---

## Geliştirme Süreci, Katkılar ve Doğrulama

- **Geliştirici Tercihleri ve Katkıları**: Proje reposunun sahibi (`AhmetKanyilmaz`) tarafından uygulama fikri, arayüz tasarımı, BIST/halka arz/fırsat maliyeti ürün kurgusu, Android APK dağıtım hedefi ve performans/güvenilirlik iyileştirme öncelikleri belirlenmiştir.
- **Yapay Zekâ Destekli Geliştirme**: Performans optimizasyonları, merkezi veri sağlayıcı katmanı, modüler mimari ayrıştırma, Capacitor SQLite adaptörü, sunucu güvenlik sertleştirmesi, otomatik test paketi ve CI kalite kapısı yapay zekâ destekli mühendislik süreciyle geliştirilmiş ve yerel araçlarla doğrulanmıştır.

### Kurulum ve Doğrulama Komutları

```bash
# Bağımlılıkları kur
npm install

# TypeScript tip kontrolü
npm run typecheck

# Otomatik testleri çalıştır (Vitest)
npm test

# Üretim derlemesi (Vite)
npm run build

# Üretim bağımlılık güvenlik taraması
npm audit --omit=dev --audit-level=high

# Android projesini senkronize et ve Debug APK üret
npx cap sync android
cd android && ./gradlew assembleDebug
```

Sunucu modunu çalıştırmak için `.env.example` dosyasını `.env` olarak kopyalayıp `AUTH_SECRET` (üretimde en az 32 karakter) ve `CORS_ORIGINS` değerlerini tanımlayın, ardından `npm run dev` komutunu kullanın.

---

## Lisans

Bu proje MIT Lisansı altında lisanslanmıştır.
