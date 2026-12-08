# Security

How TripKhata protects people's trips and money. To report a problem, open an issue
without exploit details and ask for a private contact.

## Accounts and sessions

- **No passwords are stored.** People sign in with Google (OAuth, scopes `openid email profile`)
  or as a guest with just a name, so there is no password to leak or hash.
- Sessions are signed JWT cookies issued by Auth.js: `HttpOnly`, `SameSite=Lax`, and `Secure`
  with the `__Secure-` prefix in production. `AUTH_SECRET` signs them and lives only in the server's settings.
- A session whose user no longer exists is treated as signed out ([`src/server/session.ts`](src/server/session.ts)).
- Sign-in redirects only go to paths inside the app (`safeRedirect` in
  [`src/server/actions/auth.ts`](src/server/actions/auth.ts)), so there are no open redirects.

## Access control

- Every server action and API route that touches a trip checks, on the server, that the caller is
  signed in and a **member of that trip** (`assertMember`, `getTripAccess`, `loadTripView`). Admin-only
  actions (removing people, changing roles, closing a trip) also check the role. The browser is never trusted.
- Trip ids are random UUIDs. A trip you're not part of returns "not found", so nothing confirms that it exists.
- Joining needs the trip's 6-character code (31⁶ ≈ 890 million combinations), which an admin can regenerate at any time.

## Input and data

- Every action validates its input with **zod** schemas: lengths, formats, enums and date ranges
  ([`src/lib/validation.ts`](src/lib/validation.ts)).
- **Money is recomputed on the server.** Splits, currency conversion and balances come from integer
  code in [`src/lib/money`](src/lib/money). Totals and shares sent by the browser are ignored.
- **SQL** goes through Drizzle's parameterised queries. There are no string-built queries.
- **Output** is rendered by React, which escapes it. The app has no `dangerouslySetInnerHTML`.
  AI suggestions are shown as plain text and validated against a schema first.
- **Edits are safe when several people make them at once.** Version checks refuse a save based on stale
  data instead of silently overwriting someone else's change.

## Abuse limits

- **Guest sign-in:** 20 per network per 10 minutes, because each creates a user row.
- **Join codes:** previewing and joining share a limit of 30 tries per network per 10 minutes, so codes can't be brute-forced.
- **AI ideas:** 20 new lookups per person per day and 300 for the site, with a shared 30-day cache.
- The limits live in memory ([`src/lib/rate-limit.ts`](src/lib/rate-limit.ts)), which is enough because
  the app runs as one instance. With more instances they would move to the database.

## Transport and browser

- HTTPS only (App Service `httpsOnly`, HSTS) and TLS 1.2 or newer. Database connections use TLS with channel binding.
- Response headers on every page ([`next.config.ts`](next.config.ts)):
  - `Strict-Transport-Security`
  - `X-Content-Type-Options: nosniff`
  - `X-Frame-Options: DENY`, plus CSP `frame-ancestors 'none'`, `object-src 'none'` and `base-uri 'self'`
  - `Referrer-Policy: strict-origin-when-cross-origin`
  - a `Permissions-Policy` that turns off camera, microphone, location and payment
  - no `X-Powered-By`
- Server actions accept only same-origin requests (a Next.js built-in check).

## Secrets and privacy

- **No secrets are in the repository.** `.env*` files are ignored, except `.env.example`.
  - In production, secrets are App Service settings.
  - The deploy package refuses to build if a `.env` file would be included.
  - Deploys sign in with Azure AD; FTP and password publishing are disabled.
- **What reaches Anthropic:** only stop names, coordinates and the trip's first and last stop names, never people or amounts.
- The privacy page ([`/privacy`](src/app/privacy/page.tsx)) lists everything that is stored.
- **Dependencies:** `npm audit --omit=dev` reports 0 known vulnerabilities (8 Dec 2026). CI runs lint, type checks, tests and the build on every push.
