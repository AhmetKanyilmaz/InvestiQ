# Changelog

All notable changes to InvestiQ are documented in this file.

## [1.1.1] — `feature/performance-reliability-improvements`

### Fixed
- Separated live keyboard formatting (`formatLiveNumericInputTR`) from paste parsing (`formatPastedNumericInputTR`) so sequential typing (`2` → `25` → `250` → `2.500` → `25.000`, `1.250.000`, `25.000,50`, `0,00001234`) never misinterprets existing thousand-separator dots as decimal points.
- Added safe, explicit, transactional legacy `user_id = 0` data claim endpoints (`GET /api/auth/legacy-status`, `POST /api/auth/claim-legacy-data`) restricted to the primary server owner (`MIN(id)`) with `{ confirm: true }`, preventing legacy server records from becoming inaccessible or being assigned to arbitrary accounts.
- Aligned server-side (`src/server/marketProvider.ts`) FX and crypto fallback chains with client-side (`src/services/marketData.ts`) behavior (Yahoo Finance → Frankfurter ECB → Binance USDT/TRY Yaklaşık, plus `*USDT` crypto TRY conversion).

## [1.1.0] — `feature/performance-reliability-improvements`

### Added
- Standardized Turkish (`tr-TR`) currency and number formatting (`src/utils/numberFormat.ts`, `src/components/TurkishNumberInput.tsx`) with live thousand separators (`.`), comma decimals (`,`), caret preservation, Android `inputMode="decimal"` keyboard support, and up to 8 decimal places for crypto/investment quantities (stored as numeric values in SQLite/DB).
- Explicit quote status badges (`Güncel`, `Gecikmeli`, `Eski Veri`, `Erişilemedi`) across Watchlist and Portfolio views.
- Android `network_security_config.xml` enforcing HTTPS globally while permitting local emulator/loopback (`10.0.2.2`, `localhost`, `127.0.0.1`) HTTP via `CapacitorHttp`.
- Centralized, type-safe market data layer (`src/services/marketData.ts`, `src/server/marketProvider.ts`) with timeout, bounded retry with exponential backoff, rate-limit cooldown, in-flight request deduplication, TTL + persistent stale-price caching, `AbortSignal` cancellation, and runtime response schema validation.
- Capacitor native HTTP transport (`CapacitorHttp`) for Android/iOS to fetch Yahoo Finance BIST/FX/commodity quotes without WebView CORS failures.
- Cryptocurrency (`CRYPTO`) and additional FX (`EURTRY`, `GBPTRY`) support; replaced broken Gold API `XCU` (404) with Yahoo Finance COMEX `HG=F` for `BAKIR_GRAM`.
- Source name, last update timestamp, stale-data (`Eski Veri`) badge, and explicit unavailable-data UI states across Watchlist and Portfolio views.
- Capacitor SQLite offline storage adapter (`src/storage/sqliteAdapter.ts`) with `PRAGMA foreign_keys = ON`, cascade deletes, and lossless, idempotent, transactional migration from legacy `localStorage` (`src/storage/migration.ts`).
- Decimal-safe financial calculation module (`src/utils/financialCalculations.ts`) using minor-unit integer summation and controlled decimal rounding.
- Express server authentication (`/api/auth/register`, `/api/auth/login`, `/api/auth/me`), per-user ownership isolation, restricted CORS allowlist, input validation, rate limiting, and `/api/health` endpoint.
- Automated Vitest test suite (`tests/`: 4 files, 17 tests) and GitHub Actions quality gate (`.github/workflows/ci.yml`).
- Baseline (`docs/BASELINE.md`) and final QA (`docs/FINAL_QA_REPORT.md`) reports.

### Changed
- Refactored 2,742-line `src/App.tsx` into a 285-line shell with lazy-loaded, memoized views (`DashboardView`, `InvestmentsView`, `IncomesView`, `ExpensesView`, `ProfilesView`, `SettingsModal`) and modular `apiClient`.
- Split Vite production bundle with `manualChunks` + route-level `React.lazy`, reducing initial entry JS chunk from `895.46 kB` (`260.09 kB` gzip) to `268.55 kB` (`84.59 kB` gzip).
- Removed heavy mobile GPU `blur-[120px]` background layers, `backdrop-blur-xl` card filters, and repeated Recharts re-animations; added pre-indexed `StockAutocomplete`, selective scope-based data refresh, and `visibilitychange` foreground/background refresh throttling.
- Upgraded `@capacitor/core`, `@capacitor/android`, and `@capacitor/cli` to `8.4.3`, removed unused `@google/genai`, and moved `vite` to `devDependencies`.

### Fixed
- Duplicate `DELETE /api/incomes/:id` request caused by comma operator in `deleteIncome`.
- Dead hardcoded Cloud Run fallback URL (`HTTP 404`) and fake hash-based / hardcoded (`2500`, `32`) fallback prices.
- Fake simulated 30-day random chart (`generateMockHistoricalData`) removed.
- Offline watchlist previously returning `0.00 TL` for all symbols.
- Date parsing bug (`...ZZ` -> `Invalid Date`) affecting offline budget calculations and period filters.
- `POST /api/assets` blindly appending `.IS` to commodities/FX/crypto symbols.
- Subscription next billing date overflow on short months (e.g., billing day 31 in February).

### Security
- Resolved all critical and high production dependency vulnerabilities (`npm audit --omit=dev`: reduced from 5 critical, 9 high to **0 critical, 0 high**).
- Enforced authentication and cross-user isolation on all Express API financial endpoints.
- Removed `process.env.GEMINI_API_KEY` client bundle injection in `vite.config.ts`.
