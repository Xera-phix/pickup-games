# Pickup Games Production Beta Design

**Date:** 2026-08-03
**Target:** Credentialed closed Toronto beta on TestFlight, internal Google Play testing, and an optional static web preview.

## Goal

Turn the current deterministic MVP into a fail-closed beta system with real user identity, authenticated API access, constrained network exposure, repeatable release checks, and honest operational gates. Preserve explicit demo mode for local evaluation without allowing demo identity behavior to leak into production.

## Release Principle

There are two supported runtime modes:

- `demo`: no cloud credentials, deterministic local data, visibly labeled as sample data.
- `production`: requires Supabase Auth, an HTTPS API URL, JWT verification, a migrated PostgreSQL database, and an explicit CORS allowlist. Missing production configuration stops startup or renders a configuration error; it never falls back to `dev-user`.

The first beta is intentionally closed. Public store release remains blocked until legal copy, moderation ownership, account-provider credentials, backup/restore verification, and store review metadata are supplied by the owner.

## Architecture

### Identity

Supabase Auth is the identity authority. The Expo client supports email magic links and provider-based Google and Apple sign-in through one session provider. The current session supplies both the viewer ID used by UI decisions and the bearer token used by `HttpApiClient`.

Production screens are gated behind a valid session and completed profile. Demo mode injects a named demo identity through the same app-level identity interface, but only the in-process `DemoApiClient` can consume it.

The Go API accepts `Authorization: Bearer <JWT>` in production. It validates issuer, audience, expiry, signature, and subject against the configured Supabase project. `X-Demo-User` is accepted only when an explicit development switch is enabled; there is no fallback identity.

### API Boundary

Production startup requires:

- `APP_ENV=production`
- `DATABASE_URL`
- `SUPABASE_URL`
- `SUPABASE_JWT_AUDIENCE=authenticated`
- `ALLOWED_ORIGINS`

The API applies request IDs, structured request logs, security headers, bounded request bodies, per-client throttling, and exact-origin CORS. Authentication runs before application handlers. Authorization remains in store operations so protected addresses, chat, roster management, and cancellation stay guarded even if a route is reused.

### Client Data And Failure Behavior

TanStack Query remains the server-state layer. Queries preserve useful cached data during transient failures and expose direct retry actions. Mutations remain non-retrying by default to avoid duplicate joins, messages, or event creation. Authentication expiry clears protected query state and returns to the sign-in surface.

All hardcoded `dev-user` decisions move behind `useIdentity()`. Demo mode retains deterministic behavior; production derives the subject from the Supabase session.

### Safety Baseline

Closed beta requires:

- protected exact addresses enforced by the API and schema;
- account sign-out and account-deletion request flow;
- user block and conduct-report API/UI paths;
- neutral conduct guidance and a reachable support contact;
- host-visible reliability context without public popularity scoring.

Attendance scoring, automatic waitlist promotion, realtime chat, and push delivery are beta follow-ups unless they are required for a store claim. Settings must not promise a notification channel that is not configured.

### Release And Operations

CI runs mobile lint, typecheck, Jest, static web export, Playwright, Go tests, race checks, migration checks, and the API Docker build. The production EAS profile uses environment-bound public configuration, explicit iOS/Android identifiers, and auto-incrementing build numbers.

Operational documentation covers deployment, environment validation, migrations, backup/restore verification, credential rotation, health/readiness checks, rollback, and incident response. Monitoring and crash reporting accept environment-provided DSNs; the app remains functional without analytics in demo mode.

## UX Finish

The existing bright, time-first product language remains unchanged. Finishing work prioritizes:

- a short, plain-spoken authentication/onboarding flow;
- disabled, loading, error, empty, offline, and expired-session states;
- long-name and text-scaling resilience;
- keyboard and focus behavior on web;
- accessibility checks against WCAG 2.2 AA-equivalent behavior;
- no artificial delays or decorative motion.

## Security Rules

- Production never sends or accepts `X-Demo-User`.
- Production never falls back to demo data after an API or auth failure.
- Public Expo variables contain only publishable URL/anon-key values.
- Database credentials and service-role keys remain server-only.
- CORS is an origin control, not authentication.
- All user-provided text is length-bounded on both client and server.
- Exact event addresses remain physically separated from public event rows.

## Testing Strategy

- Unit tests cover runtime configuration, identity-dependent domain behavior, auth-aware HTTP headers, and cache clearing.
- Go handler tests cover missing/invalid/expired tokens, explicit development auth, CORS allow/deny, throttling, and protected workflows.
- Playwright covers sign-in routing with a controlled auth adapter, profile completion, authenticated discovery, host/join/manage flows, sign-out, and accessibility scans on phone and desktop.
- PostgreSQL contract tests continue to verify concurrency and protected-address behavior against a migrated disposable database.

## External Launch Gates

The repository cannot create or approve these inputs autonomously:

1. Supabase project, OAuth provider credentials, and production database URL.
2. Apple Developer, App Store Connect, Google Play, and Expo/EAS accounts.
3. Final bundle identifiers, domains, support email, privacy-policy URL, and legal approval.
4. Production hosting region, DNS/TLS, backups, alert routing, and on-call owner.
5. Moderation owner and response process for conduct reports.

## Acceptance Criteria

The closed-beta codebase is ready for credentialed deployment when:

1. Production mode cannot render app content or serve protected API routes without a valid session.
2. Two distinct test users cannot impersonate one another and see only authorized protected data.
3. Demo mode still runs without network or cloud credentials and is visibly identified.
4. Every automated release gate passes from a clean checkout.
5. The API container starts with valid production configuration and refuses incomplete production configuration.
6. Deployment and rollback instructions are executable by someone other than the author.
7. Remaining external gates are documented with owners rather than represented as completed work.