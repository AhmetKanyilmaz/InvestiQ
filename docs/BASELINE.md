# InvestiQ — Phase 1 Baseline & Root Cause Analysis

**Tarih:** 2026-12-21  
**Dal:** `feature/performance-reliability-improvements`  
**Ortam:** Windows 10 (10.0.19045), Node.js `v22.20.0`, npm `10.9.3`, OpenJDK `21.0.11`, Android SDK (`ANDROID_HOME` mevcut, `Pixel` ve `Pixel_3a` AVD kurulu, bağlı fiziksel cihaz yok)

---

## 1. Önceki Kaynak Kod Denetimi Bulgularının Doğrulanması

| Bulgu | Durum | Doğrulanan Kaynak Konumu |
|---|---|---|
| `src/App.tsx` ~2743 satır uzunluğunda | **Doğrulandı (2.742 satır)** | `src/App.tsx` (tüm API istemcisi, 6 bileşen, grafikler ve hesaplamalar tek dosyada) |
| `server.ts` endpoint'lerinde kimlik doğrulama ve sahiplik kontrolleri eksik | **Doğrulandı** | `server.ts:97-451` — tüm `/api/*` endpoint'leri tamamen açık, `Access-Control-Allow-Origin: *`, kullanıcı/oturum izolasyonu yok |
| Mobil çevrimdışı veri katmanı SQLite yerine `localStorage` kullanıyor | **Doğrulandı** | `src/lib/localApi.ts:3-26` — tüm tablolar senkron `localStorage` JSON olarak saklanıyor (`README.md`'de "Ionic, Capacitor ve SQLite" yazmasına rağmen Ionic de yok, mobil SQLite da yok) |
| Gelir silme fonksiyonunda aynı DELETE isteği iki kez çağrılıyor | **Doğrulandı** | `src/App.tsx:157-161` — virgül operatörü ile `customFetch('/api/incomes/' + id, { method: 'DELETE' })` ardı ardına iki kez çağrılıyor |
| API bağlantı yönetiminde sabit uzak sunucu adresi bulunuyor | **Doğrulandı** | `src/App.tsx:49` ve `src/App.tsx:318` — `https://ais-dev-jgezg7elcpnkz4o2kv5aq4-130856358189.europe-west3.run.app` (canlı testte **HTTP 404** döndürdü) |
| Otomatik iş mantığı testleri yetersiz | **Doğrulandı** | Projede hiçbir test dosyası veya test koşucusu (`vitest`/`jest`) bulunmuyor |

---

## 2. Ölçülen Baseline Metrikleri

### 2.1. Derleme (Build) ve TypeScript
- `npm run lint` (`tsc --noEmit`): **Başarılı (exit 0)**
- `npm run build` (`vite build`): **Başarılı (11.62s)** — ancak >500 kB chunk uyarısı veriyor:
  - `dist/index.html`: `0.44 kB` (gzip `0.31 kB`)
  - `dist/assets/index-CY4x7iLA.css`: `67.99 kB` (gzip `9.37 kB`)
  - `dist/assets/index-DW-Qk4Bf.js`: **`895.46 kB`** (gzip **`260.09 kB`**) — tek monolitik bundle (`recharts`, `motion`, `lucide-react`, 546 BIST hissesi ve tüm görünümler eager yükleniyor).

### 2.2. Yerel Express API Yanıt Süreleri (`server.ts`, boş `local.db`)
| Endpoint | HTTP | Süre (ms) | Boyut (byte) | Not |
|---|---|---|---|---|
| `GET /api/profiles` | 200 | 75 ms | 47 | İlk sorgu |
| `GET /api/assets` | 200 | 18 ms | 2 | |
| `GET /api/expenses` | 200 | 6 ms | 2 | |
| `GET /api/incomes` | 200 | 5 ms | 2 | |
| `GET /api/subscriptions` | 200 | 4 ms | 2 | |
| `GET /api/budgets` | 200 | 6 ms | 2 | |
| `GET /api/market/watchlist` | 200 | **653 ms** | 636 | 10 sembol için cache'siz paralel Yahoo çağrısı |
| `GET /api/market/THYAO.IS` | 200 | 106 ms | 63 | Cache yok, her çağrıda dış ağ isteği |

> **Önemli not:** `POST /api/expenses` her harcama eklemede 10 popüler BIST hissesi için zaman aşımı (timeout) ve önbellek olmadan Yahoo Finance'e paralel istek atar (`server.ts:174-185`).

### 2.3. Canlı Finansal Veri Sağlayıcıları Doğrulaması (2026-12-21)
| Sağlayıcı / İstek | HTTP | Süre (ms) | CORS (`ACAO`) | Durum / Bulgular |
|---|---|---|---|---|
| Binance `USDTTRY` (`ticker/price`) | 200 | 461 ms | `*` | Çalışıyor, ancak 24 saat değişim (`priceChangePercent`) alınmıyor (`change: 0` sabit) |
| Binance `USDTTRY` (`ticker/24hr`) | 200 | 364 ms | `*` | Çalışıyor, hem fiyat hem 24 saat % değişim mevcut |
| Binance `BTCUSDT` (`ticker/24hr`) | 200 | 290 ms | `*` | Çalışıyor (mevcut uygulamada kripto varlık desteği henüz yok) |
| Gold API `XAU` (Altın) | 200 | 657 ms | `*` | Çalışıyor (`price` USD/ons + `updatedAt`) |
| Gold API `XAG` (Gümüş) | 200 | 597 ms | `*` | Çalışıyor |
| Gold API `XPT` (Platin) | 200 | 201 ms | `*` | Çalışıyor |
| Gold API `XPD` (Paladyum) | 200 | 199 ms | `*` | Çalışıyor |
| Gold API `XCU` (Bakır / `BAKIR_GRAM`) | **404** | 200 ms | `*` | **Çalışmıyor** (`{"error": "Symbol not found"}`). Mevcut kod hatayı yutup **sahte `32` TL** döndürüyor! |
| Yahoo Finance `THYAO.IS` | 200 | 445 ms | `null` | Sunucu/native HTTP'den çalışıyor, tarayıcı/WebView `fetch` ile **CORS engeline takılıyor** |
| Yahoo Finance `XU100.IS` | 200 | 105 ms | `null` | Aynı şekilde WebView `fetch` ile CORS engelli |
| Yahoo Finance `USDTRY=X` | 200 | 107 ms | `null` | Aynı şekilde WebView `fetch` ile CORS engelli |
| Sabit Cloud Fallback URL (`/api/profiles`) | **404** | 255 ms | `null` | **Erişilemez/Ölü sunucu.** Mobilde çevrimdışı modda tüm hisse fiyatları buna düşüp **sahte hash tabanlı fiyat** üretiyor (`App.tsx:260-266`) |

### 2.4. Üretim Bağımlılık Güvenlik Taraması (`npm audit --omit=dev`)
- Toplam **25 güvenlik açığı**: **5 critical**, **9 high**, **9 moderate**, **2 low**
- Öne çıkan kritik/yüksek açıklar: `@capacitor/android` (<8.4.3 critical), `vite` (<=6.4.5 critical — gereksiz şekilde `dependencies` içinde), `proxy-addr` (critical), `cross-spawn` (critical), `body-parser` (high), `ws` (high), `brace-expansion` (high), `browserslist` (high), `source-map-js` (high).
- Kullanılmayan bağımlılık: `@google/genai` (kod tabanında hiçbir yerde import edilmiyor) ve `vite.config.ts` içinde istemciye enjekte edilen `process.env.GEMINI_API_KEY`.

### 2.5. Henüz Gerçek Cihazda Ölçülemeyen Metrikler
- İlk soğuk açılış süresi (Android cihaz), ekran geçiş FPS/jank profilleri, bellek (RAM) kullanımı ve gerçek Android WebView profil ölçümleri bu fazda statik/yerel sunucu analizleriyle sınırlandırılmıştır; gerçek ölçüm yapılamayan metrikler uydurulmamıştır. Android build ve emülatör/cihaz doğrulaması **Faz 9** kapsamında yürütülecektir.

---

## 3. Kullanıcı Şikayetlerinin Doğrulanmış Kök Nedenleri

### A. "Bazı finansal veriler gelmiyor / Veri yükleme ve API bağlantılarında sorunlar"
1. **Ölü uzak sunucu + Sahte fiyat üretimi (`src/App.tsx:49, 250-266`)**: Mobilde varsayılan mod `offline`. `getMarketPrice()` önce ölü Cloud Run URL'sine istek atıp 404 alıyor, ardından sembol adının hash'inden **uydurma fiyat** üretiyor.
2. **Çevrimdışı izleme listesi hep `0.00 TL` (`src/lib/localApi.ts:251`)**: `localApi.getWatchlist()` tüm sembolleri `{ symbol, price: 0, change: 0 }` döndürüyor ve `App.tsx` bunların fiyatlarını hiç çekmiyor.
3. **Bakır (`BAKIR_GRAM` / `XCU`) 404 hatası (`src/App.tsx:227, 238-246`)**: `api.gold-api.com/price/XCU` 404 dönüyor, catch bloğu sahte `32` TL döndürüyor.
4. **Hisse senedi / emtia eklerken eksik veri yönetimi**: Fiyat alınamadığında `marketPrices[symbol]?.price || asset.average_cost` sessizce maliyeti güncel fiyat gibi gösteriyor; kaynak, güncelleme zamanı ve hata durumu yok.
5. **Simüle edilmiş sahte 30 günlük grafik (`src/App.tsx:1297-1314`)**: `generateMockHistoricalData` rastgele gürültülü sahte veri çiziyor.

### B. "Mobil uygulama kasıyor / Genel deneyim akıcı değil"
1. **Aşırı GPU maliyeti (Android WebView)**: Arka planda iki dev `blur-[120px]` katmanı (`App.tsx:458-459`) ve tüm kartlarda/navbarda 15+ adet `backdrop-blur-xl` kullanımı düşük/orta segment Android WebView'larda ciddi FPS düşüşüne yol açar.
2. **Sıfır memoization + monolitik bileşen (`src/App.tsx`, 2.742 satır)**: `React.memo`, `useMemo`, `useCallback` hiç kullanılmamış. Her tuş vuruşunda `DashboardView` (aylık veriler, dönem seçenekleri, bütçe uyarıları) ve `InvestmentsView` (tüm varlık zenginleştirme, sektör/kategori/hisse dağılımı) baştan hesaplanıyor.
3. **Gereksiz tam yeniden yükleme (`fetchData`)**: Her küçük işlemde (izleme listesine sembol ekleme, gelir silme vb.) 8 API endpoint'i + tüm portföy sembollerinin piyasa fiyatları sıfırdan çekiliyor.
4. **Tekrarlanan ve önbelleksiz dış API çağrıları**: Örneğin 3 farklı emtia varlığı varsa `USDTTRY` paralel olarak 3 kez çekiliyor; timeout, retry, deduplication ve cache yok.
5. **Büyük tek JS paketi (`895.46 kB`)**: Kod bölme (code splitting) ve lazy loading olmadığı için ilk yüklemede tüm grafik kütüphanesi (`recharts`), animasyon kütüphanesi (`motion`) ve 546 hisselik liste tek seferde ayrıştırılıyor.
6. **Recharts animasyonlarının her render'da tetiklenmesi**: `isAnimationActive={true}` ve `1000-1500ms` animasyonlar etkileşim sırasında takılma yaratıyor.
7. **Arka plan/ön plan yönetimi yok**: Uygulama arka plana alındığında veya sekme gizlendiğinde ağ/yenileme yaşam döngüsü yönetilmiyor.

### C. Veri Bütünlüğü, Hesaplama ve Güvenlik Bulguları
1. **Çift DELETE hatası (`src/App.tsx:159-160`)**: Gelir silerken `DELETE /api/incomes/:id` iki kez gönderiliyor.
2. **Tarih ayrıştırma tutarsızlığı (`src/App.tsx:832-835, 2621`)**: `localStorage` ISO string (`...Z`) kaydederken `parseDate` sonuna tekrar `'Z'` ekliyor (`...ZZ` -> `Invalid Date`!), bu yüzden çevrimdışı modda bütçe harcamaları ve dönem filtreleri bozuluyor!
3. **Kayan nokta hassasiyeti ve `NaN`/`Infinity` riskleri**: Portföy toplam değeri `0` olduğunda `asset.totalValue / totalPortfolioValue * 100` `NaN` üretebiliyor; ondalıklı para/lot hesaplarında IEEE-754 kayan nokta yuvarlama hataları korunmamış.
4. **Sunucu güvenliği (`server.ts`)**: Kimlik doğrulama yok, çoklu kullanıcı izolasyonu yok, runtime girdi doğrulaması yok, rate limiting yok, `CORS: *`, `POST /api/assets` her sembole `.IS` ekliyor (`ALTIN_GRAM` -> `ALTIN_GRAM.IS` bozuluyor!).
