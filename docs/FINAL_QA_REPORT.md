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
- **Vitest (`npm test`)**: **4 test dosyası, 17/17 test BAŞARILI** (`2.41 s`)
  - `tests/marketData.test.ts` (7 test): Başarılı sorgu, erişilememe, timeout/abort, HTTP 429 rate limit, bozuk yanıt reddi, cache + eski veri fallback, request deduplication
  - `tests/financialCalculations.test.ts` (5 test): IEEE-754 hassasiyeti, ağırlıklı ortalama maliyet, eksik fiyatın sıfır sayılmaması, nakit akışı/bütçe/döviz dönüşümü, Şubat ayı abonelik gün sabitleme
  - `tests/serverSecurity.test.ts` (3 test): `AUTH_SECRET` zorunluluğu, 401 yetkisiz erişim engeli, kullanıcılar arası izolasyon ve IDOR engelleme
  - `tests/offlineStorageAndMigration.test.ts` (2 test): Çevrimdışı tam CRUD, kayıpsız/idempotent SQLite migration ve hata anında tam rollback
- **Production Build (`npm run build`)**: **BAŞARILI** (`8.46 s`)
- **Üretim Bağımlılık Güvenlik Taraması (`npm audit --omit=dev --audit-level=high`)**: **BAŞARILI (exit 0)**
  - Baseline: 25 açık (**5 critical**, **9 high**, 9 moderate, 2 low)
  - Final: **0 critical**, **0 high**, 1 moderate (Express 4 geçişli `qs` bağımlılığı)

---

## 5. Android Doğrulama ve APK Bilgileri

- `npx cap sync android`: **BAŞARILI** (`0.19 s`, `@capacitor-community/sqlite@8.1.1` algılandı)
- `android\gradlew.bat assembleDebug --no-daemon`: **BUILD SUCCESSFUL** (`5m 5s`, 127/127 görev başarılı)
- **Üretilen APK**: `android/app/build/outputs/apk/debug/app-debug.apk` (`16.626.326 byte` / `~15.86 MB`)
- **Gerçek Cihaz / Emülatör Runtime Testi**: Bu oturumda bağlı fiziksel cihaz yoktu ve GUI Android emülatörü başlatılıp etkileşimli UI akışları (soğuk açılış, ağ kesilmesi/geri gelmesi, arka plan/ön plan geçişi) cihaz üzerinde koşturulmadı. **Kaynak kodun ve APK'nın derlenmesi gerçek cihaz runtime testi yerine geçmez**; üretilen `app-debug.apk` dosyasının `Pixel` / `Pixel_3a` emülatörü veya fiziksel Android cihazda doğrulanması önerilir.

---

## 6. Kalan Teknik Borçlar ve Bilinen Sınırlamalar

1. **Çevrimiçi Sunucu Modu Giriş Arayüzü**: `src/services/apiClient.ts` içinde `login`/`register`/`logout` ve `Bearer` token desteği eklendi, ancak sunucu modunu kullanacak kullanıcılar için `SettingsModal` içine isteğe bağlı kullanıcı adı/şifre giriş formu eklenmesi sonraki iterasyonda tamamlanabilir (varsayılan çevrimdışı mod bundan etkilenmez).
2. **Express 4 -> Express 5 (`qs` moderate)**: Üretim taramasında kalan tek `moderate` açık Express 4'ün geçişli `qs` bağımlılığından gelmektedir; `high`/`critical` açık yoktur.
3. **Büyük Listeler İçin Sanallaştırma**: Mevcut gelir/gider tabloları normal hane kullanımında (onlarca-yüzlerce kayıt) akıcıdır; binlerce kayıtlı ekstrem senaryolarda `@tanstack/react-virtual` eklenebilir.
4. **Release APK İmzalama**: CI veya lokal release dağıtımı için Android keystore yapılandırması kullanıcıya aittir; kullanıcı onayı olmadan GitHub Release yayınlanmamıştır.
