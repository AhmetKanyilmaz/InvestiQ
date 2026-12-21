# Changelog

All notable changes to InvestiQ are documented in this file.

## [Unreleased] — `feature/performance-reliability-improvements`

### Added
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
