# Security Policy

## Supported Versions

Security fixes are applied on the active development branch (`feature/performance-reliability-improvements` and subsequently `main` after review/merge).

## Reporting a Vulnerability

If you discover a security vulnerability in InvestiQ, please **do not** open a public issue with exploit details. Instead, report it privately to the repository maintainer via GitHub Security Advisories or private contact, including:

- Description of the issue and affected component (client, Capacitor Android, or Express server)
- Reproduction steps
- Potential impact

## Security Controls Implemented

### Express Server (`src/server/app.ts`, `src/server/auth.ts`)
- **Authentication**: All user financial endpoints (`/api/profiles`, `/api/assets`, `/api/expenses`, `/api/incomes`, `/api/budgets`, `/api/subscriptions`, `/api/market/watchlist`) require a valid `Authorization: Bearer <token>` header.
- **Password Storage**: Salted `scrypt` password hashing (`crypto.scryptSync`) with constant-time verification (`crypto.timingSafeEqual`).
- **Secret Management**: No hardcoded or weak default secrets. Production mode (`NODE_ENV=production`) refuses to start unless `AUTH_SECRET` is explicitly configured with at least 32 characters.
- **User Isolation (IDOR Protection)**: Every database query and mutation filters by authenticated `user_id` and verifies parent ownership (e.g., `profile_id` on asset creation).
- **CORS**: Restricted to explicit allowlisted origins (`CORS_ORIGINS` + local Capacitor/dev origins); wildcard `*` is disabled.
- **Input Validation & SQL Safety**: Strict runtime validation on all payloads and route parameters; all SQLite queries use parameterized statements (`?`) with `PRAGMA foreign_keys = ON`.
- **Rate Limiting & Headers**: Sliding-window rate limiting on `/api/auth` and `/api`, `100kb` JSON body size cap, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, and non-leaky error responses.

### Client & Mobile Application
- No server secrets or API keys are bundled into the client (`GEMINI_API_KEY` injection removed from `vite.config.ts`).
- Hardcoded third-party fallback server URL removed; cloud server URL is strictly user-configured.
- Production dependencies are audited in CI via `npm audit --omit=dev --audit-level=high` (fails on high/critical vulnerabilities).
