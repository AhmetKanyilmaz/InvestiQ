# InvestiQ — Final QA Report

**Tarih:** 2026-12-21  
**Dal:** `feature/performance-reliability-improvements` (main dalına dokunulmadı; push/merge yapılmadı)

---

## 1. Kullanıcının Bildirdiği Sorunlar ve Doğrulanmış Kök Nedenler

| Bildirilen Sorun | Doğrulanmış Kök Neden | Yapılan Düzeltme |
|---|---|---|
| Bazı finansal veriler gelmiyor / API bağlantı sorunları | 1) Sabit uzak sunucu URL'si (`...run.app`) HTTP 404 döndürüyordu; mobilde çevrimdışı modda tüm hisseler buna düşüp sahte hash fiyat üretiyordu. 2) `localApi.getWatchlist()` tüm sembolleri `0 TL` döndürüyordu. 3) Gold API `XCU` (Bakır) 404 verip sahte `32 TL` dönüyordu. 4) Tarayıcı/WebView'da Yahoo Finance CORS engeline takılıyordu. | Merkezi `MarketDataService` + `server/marketProvider.ts` yazıldı. Sabit ölü URL ve tüm sahte fiyat/grafik üreticileri kaldırıldı. Mobilde `CapacitorHttp` native HTTP, webde sunucu proxy kullanıldı. `BAKIR_GRAM` için Yahoo Finance `HG=F` entegre edildi; kripto ve EUR/GBP desteği eklendi. Kaynak, saat, `Eski Veri` ve `Veri alınamadı` durumları UI'a eklendi. |
| Mobil uygulama kasıyor / akıcı değil | 1) `App.tsx` 2.742 satır monolitik yapıdaydı, memoization yoktu. 2) 895.46 kB tek JS chunk yükleniyordu. 3) Her işlemde 8 endpoint + tüm piyasa fiyatları sıfırdan çekiliyordu. 4) Android WebView'da ağır `blur-[120px]` ve 15+ `backdrop-blur-xl` katmanı + tekrarlanan 1000-1500ms Recharts animasyonları vardı. | `App.tsx` 285 satıra ayrıştırıldı; 5 görünüm `React.lazy` + `React.memo` + `useMemo` ile optimize edildi. `manualChunks` eklendi. GPU-ağır blur efektleri ve gereksiz grafik animasyonları kaldırıldı. Seçici `RefreshScope` yenileme ve `visibilitychange` arka plan/ön plan yönetimi eklendi. |
| Çift `DELETE` hatası | `App.tsx` içinde `deleteIncome` virgül operatörüyle aynı `DELETE /api/incomes/:id` isteğini iki kez gönderiyordu. | `src/services/apiClient.ts` içinde tek `DELETE` çağrısına düzeltildi. |
| Mobilde SQLite yerine `localStorage` | `localApi.ts` yalnızca senkron `localStorage` kullanıyordu. | `@capacitor-community/sqlite@8.1.1` ile native `SqliteStorageAdapter` (`PRAGMA foreign_keys = ON`, transaction) ve `localStorage`'dan kayıpsız/idempotent migration (`src/storage/migration.ts`) eklendi. Webde `WebStorageAdapter` korunur. |
| Sunucu güvenlik açıkları | `server.ts` kimlik doğrulamasız, kullanıcı izolasyonsuz, `CORS: *`, girdi doğrulamasız ve rate limitsizdi. | `src/server/auth.ts` ve `src/server/app.ts` ile `scrypt` + HMAC-SHA256 bearer token, tüm finansal endpoint'lerde `user_id` sahiplik kontrolü, CORS allowlist, runtime validation, rate limit ve üretimde zorunlu `AUTH_SECRET` (>=32 karakter) uygulandı. |
| Tarih ve finansal hesaplama hataları | `parseDate` ISO string sonuna tekrar `Z` ekleyip `Invalid Date` üretiyordu; eksik fiyatlar sessizce gizleniyor, IEEE-754 kayan nokta sapmaları ve kısa aylarda abonelik gün taşması (Şubat 31) oluşuyordu. | `src/utils/financialCalculations.ts` ile kuruş/minor-unit toplama, ondalık güvenli çarpma, ağırlıklı ortalama maliyet, eksik fiyatı sıfır saymayan portföy değerlendirmesi ve güvenli tarih/abonelik hesapları eklendi. |

---

## 2. Önceki ve Sonraki Performans Ölçümleri

| Metrik | Baseline (Faz 1) | Final (Faz 10) | İyileşme |
|---|---|---|---|
| `src/App.tsx` satır sayısı | 2.742 satır | 285 satır | **-%89.6** (modüler mimari) |
| Giriş JS bundle (`index.js`) | `895.46 kB` (`260.09 kB` gzip) | `268.55 kB` (`84.59 kB` gzip) | **-%70.0** ham / **-%67.5** gzip |
| CSS bundle | `67.99 kB` (`9.37 kB` gzip) | `56.61 kB` (`8.72 kB` gzip) | **-%16.7** |
| Vite >500 kB chunk uyarısı | Var (`895.46 kB`) | **Yok** | Giderildi |
| Production build süresi | `11.62 s` | `8.46 s` | **-%27.2** |
| Mutasyon başına API çağrısı (örn. gelir silme) | 8 DB + N piyasa isteği (+ çift DELETE) | 1 hedef endpoint (`incomes`) | **~%88+ daha az istek** |
| Eşzamanlı aynı sembol sorguları | Deduplication yok | Tek in-flight HTTP isteği + 60 sn TTL cache | Tekrarlı ağ trafiği engellendi |

> **Dürüstlük Notu:** Gerçek Android fiziksel cihaz veya çalışan emülatör üzerinde soğuk açılış süresi (ms), ekran geçiş FPS'i ve RAM tüketimi ölçülmemiştir; bu nedenle uydurma cihaz metriği raporlanmamıştır.

---

## 3. Canlı Veri Sağlayıcıları Doğrulama Sonuçları (2026-12-21, max 15s timeout)

| Sembol / Tür | Durum | Kaynak | Yanıt Süresi |
|---|---|---|---|
| `THYAO.IS` (BIST) | **Çalışıyor** (`delayed`) | Yahoo Finance (Gecikmeli) | 489 ms |
| `XU100.IS` (BIST 100) | **Çalışıyor** (`delayed`) | Yahoo Finance (Gecikmeli) | 112 ms |
| `USDTRY` | **Çalışıyor** (`live`) | Binance (USDT/TRY) | 312 ms |
| `EURTRY` | **Çalışıyor** (`delayed`) | Yahoo Finance (Gecikmeli) | 180 ms |
| `ALTIN_GRAM` | **Çalışıyor** (`delayed`) | Gold API + Binance | 649 ms |
| `GUMUS_GRAM` | **Çalışıyor** (`delayed`) | Gold API + Binance | 601 ms |
| `PLATIN_GRAM` | **Çalışıyor** (`delayed`) | Gold API + Binance | 198 ms |
| `PALADYUM_GRAM` | **Çalışıyor** (`delayed`) | Gold API + Binance | 199 ms |
| `BAKIR_GRAM` | **Çalışıyor** (`delayed`) | Yahoo Finance (COMEX `HG=F`) | 99 ms |
| `BTCTRY` | **Çalışıyor** (`live`) | Binance | 285 ms |
| `ETHTRY` | **Çalışıyor** (`live`) | Binance | 288 ms |
| Gold API `XCU` (eski) | **Çalışmıyor (HTTP 404)** | Kaldırıldı, `HG=F` ile değiştirildi | — |
| Sabit Cloud Run URL (eski) | **Çalışmıyor (HTTP 404)** | Tamamen kaldırıldı | — |

---

## 4. Otomatik Test, Build ve Güvenlik Taraması Sonuçları

- **TypeScript (`npm run typecheck`)**: **BAŞARILI** (0 hata)
- **Vitest (`npm test`)**: **5 test dosyası, 25/25 test BAŞARILI** (`1.93 s`)
  - `tests/numberFormat.test.ts` (7 test): `tr-TR` para/sayı formatlama, ardışık klavye yazımı (`25000`, `1250000`, `25000,50`, `0,00001234`), imleç koruma, silme, US/TR yapıştırma ayrımı ve sayısal ayrıştırma
  - `tests/serverSecurity.test.ts` (4 test): `AUTH_SECRET` zorunluluğu, 401 yetkisiz erişim, kullanıcılar arası izolasyon/IDOR engelleme, HTTP üzerinden eski `user_id=0` devralmanın engellenmesi ve operatör yerel CLI (`claimLegacyData.ts`) ile yedekli/çakışma kontrollü aktarım
  - `tests/marketData.test.ts` (7 test): Başarılı sorgu, erişilememe, timeout/abort, HTTP 429 rate limit, bozuk yanıt reddi, cache + eski veri fallback, request deduplication, `Binance (USDT/TRY Yaklaşık)` etiketi
  - `tests/financialCalculations.test.ts` (5 test): IEEE-754 hassasiyeti, ağırlıklı ortalama maliyet, eksik fiyatın sıfır sayılmaması, nakit akışı/bütçe/döviz dönüşümü, Şubat ayı abonelik gün sabitleme
  - `tests/serverSecurity.test.ts` (3 test): `AUTH_SECRET` zorunluluğu, 401 yetkisiz erişim engeli, kullanıcılar arası izolasyon ve IDOR engelleme
  - `tests/offlineStorageAndMigration.test.ts` (2 test): Çevrimdışı tam CRUD, kayıpsız/idempotent SQLite migration ve hata anında tam rollback
- **Production Build (`npm run build`)**: **BAŞARILI** (`8.46 s`)
- **Üretim Bağımlılık Güvenlik Taraması (`npm audit --omit=dev`)**: **BAŞARILI (exit 0 — 0 güvenlik açığı)**
  - Baseline: 25 açık (**5 critical**, **9 high**, 9 moderate, 2 low)
  - Final: **0 critical**, **0 high**, **0 moderate**, **0 low** (`package.json` içinde semver-uyumlu `"overrides": { "qs": "^6.16.3" }` ile kalan moderate `qs` açığı zorla major güncelleme yapılmadan giderildi).

---

## 5. Gerçek Android Emülatör Runtime Doğrulaması ve APK Bilgileri

**Test Ortamı:** `Pixel_3a` AVD, Android 15 (API 35, `sdk_gphone16k_x86_64`), 4 GB RAM, host GPU (`NVIDIA GeForce GTX 1650`), ADB + WebView Chrome DevTools Protocol (CDP).

### 5.1. APK ve Uyumluluk Bilgileri
- **APK Türü:** **Debug APK** (`android/app/build/outputs/apk/debug/app-debug.apk`, Taslak Release asset adı: `InvestiQ-v1.1.1-debug.apk`)
- **Boyut:** `16.629.358 byte` (`~15,86 MB`)
- **SHA-256:** `04d29664c8048ea304987d8a803cfe9743c0452675ecaaf9553a614cc44a07bf`
- **Uyumluluk (`main` / `v1.0.0` ile karşılaştırma):**
  - `applicationId`: `com.kanyilmazemirhan.investiq` (korundu)
  - `versionCode`: `1` → **`3`**, `versionName`: `1.0` → **`1.1.1`**
  - **İmzalama ve Yükseltme Notu:** Mevcut APK debug anahtarı ile imzalıdır. Cihazda önceden `v1.0.0` release anahtarıyla imzalanmış APK kuruluysa, mevcut kullanıcı verilerini silmeden üzerine kurulum (`in-place upgrade`) için aynı release keystore ile imzalanması gerekir. Emülatörde `versionCode 2` → `versionCode 3` üzerine kurulum (`adb install -r`) mevcut SQLite verilerini koruyarak ve canlı `2 → 25 → 250 → 2.500 → 25.000` girişini doğrulayarak test edilmiştir.

### 5.2. Ölçülen Android Runtime Metrikleri
> Önceki sürüm için aynı koşullarda cihaz/emülatör ölçümü bulunmadığından uydurma öncesi/sonrası karşılaştırma yapılmamıştır; yalnızca mevcut derlemenin gerçek ölçümleri raporlanmaktadır.

- **Soğuk Açılış (`adb shell am start -W`):** İlk açılış (ART profili öncesi) `6495 ms`; sonraki soğuk açılışlar `1869 ms – 2939 ms` (ortalama `~2.33 s`).
- **Bellek (`adb shell dumpsys meminfo`):** `TOTAL PSS: 112.184 KB (~109,6 MB)`, `Java Heap: 13,2 MB`, `Native Heap: 18,9 MB`, `Swap: 0 KB`. (Not: Emülatör varsayılan 2 GB RAM ile açıldığında Android 15 sistem servisleri nedeniyle `lowmemorykiller` tetiklenmiştir; 4 GB RAM ile kararlı çalışmıştır.)
- **Kare Süreleri (`adb shell dumpsys gfxinfo`, etkileşimli oturum):** `Total frames: 101`, `50th percentile: 27 ms`, `90th percentile: 36 ms`, `95th percentile: 44 ms`, `99th percentile: 81 ms`.
- **Çökme / ANR / JS Konsol Hataları:** Tüm doğrulama senaryolarında **0 çökme, 0 ANR, 0 JS konsol hatası**.

### 5.3. Doğrulanan Fonksiyonel Senaryolar (Android 15 Emülatör)
| Senaryo | Sonuç | Gözlenen Kanıt |
|---|---|---|
| İlk açılış, ekran geçişleri ve grafikler | **BAŞARILI** | 5 sekme (`Özet`, `Yatırımlar`, `Gelirler`, `Harcamalar`, `Hane`) geçişleri akıcı; Dashboard'da 4 Recharts SVG yüzeyi çizildi. (Uygulamada kamera özelliği veya `CAMERA` izni bulunmamaktadır.) |
| BIST, Döviz, Altın, Gümüş, Bakır, Kripto verileri | **BAŞARILI** | `THYAO` (`₺339,5`, Yahoo Finance Gecikmeli), `USDTRY` (`₺51,41`, Binance), `EURTRY` (`₺55,07`, Yahoo Finance), `ALTIN_GRAM` (`₺5.983,55`, Gold API + Binance), `GUMUS_GRAM` (`₺69,58`, Gold API + Binance), `BAKIR_GRAM` (`₺0,62`, Yahoo Finance COMEX), `BTCTRY` (`₺2.303.031`, Binance). |
| Watchlist birim, kaynak ve güncelleme zamanı | **BAŞARILI** | `BIST 100`, `THYAO`, `EREGL`, `ASELS`, `TUPRS` kartlarında `₺` fiyat, `%` değişim, `Yahoo Finance (Gecikmeli)` kaynağı ve `HH:mm` zamanı doğrulandı. |
| Portföy oluşturma ve finansal işlemler + SQLite kalıcılığı | **BAŞARILI** | Varlık, gelir, gider ve profil eklendi; `am force-stop` sonrası yeniden açılışta tüm kayıtlar `/data/data/.../databases/investiq_localSQLite.db` üzerinden korundu. |
| Sentetik `localStorage` -> SQLite kayıpsız migration | **BAŞARILI** | Sentetik eski `localStorage` kayıtları (`Eski LocalStorage Profili`, `ASELS.IS`, `Legacy LS Gelir`, `Legacy LS Harcama`, bütçe, abonelik) tek `BEGIN TRANSACTION` içinde kayıpsız taşındı (`~294 ms`). |
| İnternet kesilmesi ve yeniden bağlanma | **BAŞARILI** | `svc wifi disable` + `svc data disable` altında izleme listesi son bilinen fiyatları **`Eski`** etiketiyle gösterdi; çökme veya sahte fiyat oluşmadı; ağ açılınca normal akışa döndü. |
| Sunucu bağlantısı, giriş ve kullanıcı veri izolasyonu | **BAŞARILI** | Android WebView -> `http://10.0.2.2:3000`: yetkisiz erişim `401`, kayıt `201`, giriş `200`, Kullanıcı 2'nin Kullanıcı 1 verilerini görmesi `0` kayıt, IDOR silme denemesi `404`. |

### 5.4. Android Runtime Doğrulaması Sırasında Yakalanan ve Düzeltilen Gerçek Hatalar
1. **`InvestmentsView` stale fiyat sızıntısı (`src/views/InvestmentsView.tsx`):** Sembol veya varlık tipi değiştiğinde 500 ms debounce süresince önceki sembolün fiyatı ekranda kalıyordu -> `useEffect` başında `setLiveQuote(null)` ile giderildi ve 7 sembolde yeniden doğrulandı.
2. **Android WebView Mixed Content engeli (`src/services/apiClient.ts`, `src/components/SettingsModal.tsx`, `network_security_config.xml`):** Uygulama `https://localhost` üzerinde çalıştığı için yerel `http://10.0.2.2:3000` sunucusuna `window.fetch` çağrıları Mixed Content hatasıyla engelleniyordu -> Native platformda `CapacitorHttp` kullanımı ve yalnızca `10.0.2.2`/`localhost`/`127.0.0.1` için izin veren (dış trafikte HTTPS zorunlu) `network_security_config.xml` eklenerek giderildi ve yeniden doğrulandı.

---

## 6. Kalan Teknik Borçlar ve Bilinen Sınırlamalar

1. **Çevrimiçi Sunucu Modu Giriş Arayüzü**: `src/services/apiClient.ts` içinde `login`/`register`/`logout` ve `Bearer` token desteği eklendi, ancak sunucu modunu kullanacak kullanıcılar için `SettingsModal` içine isteğe bağlı kullanıcı adı/şifre giriş formu eklenmesi sonraki iterasyonda tamamlanabilir (varsayılan çevrimdışı mod bundan etkilenmez).
2. **Express 4 -> Express 5 (`qs` moderate)**: Üretim taramasında kalan tek `moderate` açık Express 4'ün geçişli `qs` bağımlılığından gelmektedir; `high`/`critical` açık yoktur.
3. **Büyük Listeler İçin Sanallaştırma**: Mevcut gelir/gider tabloları normal hane kullanımında (onlarca-yüzlerce kayıt) akıcıdır; binlerce kayıtlı ekstrem senaryolarda `@tanstack/react-virtual` eklenebilir.
4. **Release APK İmzalama**: CI veya lokal release dağıtımı için Android keystore yapılandırması kullanıcıya aittir; kullanıcı onayı olmadan GitHub Release yayınlanmamıştır.
