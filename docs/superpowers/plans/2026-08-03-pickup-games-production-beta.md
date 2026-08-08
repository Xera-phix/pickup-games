# Pickup Games Production Beta Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Produce a fail-closed, credential-ready closed Toronto beta while preserving an explicit zero-configuration demo mode.

**Architecture:** Supabase Auth supplies production sessions to an app-level identity provider and bearer-aware HTTP client. The Go API validates JWTs before handlers, retains authorization in stores, and adds origin, throttling, logging, and configuration middleware. CI, EAS metadata, operational runbooks, safety workflows, and accessibility tests turn the existing MVP into a repeatable release candidate.

**Tech Stack:** Expo 57, Expo Router, Supabase JS, TanStack Query, Go 1.25.12, pgx, PostgreSQL/Supabase, Jest, Playwright, GitHub Actions, EAS.

## Global Constraints

- Production mode must fail closed; it must never fall back to `dev-user`, demo headers, or sample data.
- Demo mode must remain fully functional without network or cloud credentials and remain visibly labeled.
- Production identity comes only from a validated Supabase session/JWT subject.
- Production API URLs must use HTTPS; localhost and LAN HTTP remain available only outside production.
- Exact addresses remain physically separated from public event rows and authorized in both API and database paths.
- Mutations are not automatically retried.
- Preserve the existing interaction durations and the 1,400/1,100/240 ms loading contract.
- Preserve WCAG 2.2 AA-equivalent contrast, reduced motion, accessible names, and 44-point targets.
- Do not commit or expose database URLs, JWT secrets, OAuth secrets, service-role keys, or store credentials.
- Do not create git commits unless the user explicitly asks.

---

### Task 1: Explicit Runtime Configuration

**Files:**
- Create: `apps/mobile/src/config/runtime.ts`
- Create: `apps/mobile/src/config/runtime.test.ts`
- Modify: `apps/mobile/src/api/provider.tsx`
- Modify: `.env.example`

**Interfaces:**
- Produces: `RuntimeConfig` and `getRuntimeConfig(env)` with explicit `demo`, `development`, and `production` modes.
- Produces: a visible configuration error instead of implicit production fallback.

- [x] Write tests proving empty configuration selects demo only when `EXPO_PUBLIC_APP_ENV=demo`, production rejects missing Supabase/API fields, and production rejects non-HTTPS API URLs.
- [x] Run `npm test -- --runInBand src/config/runtime.test.ts` and verify RED.
- [x] Implement the parser and replace implicit empty-URL demo selection in `provider.tsx`.
- [x] Document `EXPO_PUBLIC_APP_ENV`, `EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY`, and production URL requirements.
- [x] Run the focused test and `npm run typecheck`; verify GREEN.

### Task 2: Session And Identity Foundation

**Files:**
- Create: `apps/mobile/src/auth/supabase.ts`
- Create: `apps/mobile/src/auth/AuthProvider.tsx`
- Create: `apps/mobile/src/auth/AuthProvider.test.tsx`
- Create: `apps/mobile/src/app/sign-in.tsx`
- Create: `apps/mobile/src/app/onboarding.tsx`
- Modify: `apps/mobile/src/app/_layout.tsx`
- Modify: `apps/mobile/src/api/httpClient.ts`
- Modify: `apps/mobile/src/api/httpClient.test.ts`
- Modify: `apps/mobile/package.json`
- Modify: `apps/mobile/package-lock.json`

**Interfaces:**
- Produces: `useIdentity()` returning `{ mode, userId, session, isReady, signOut }`.
- Produces: `HttpApiClient(baseUrl, getAccessToken, fetcher?)` using bearer authorization.
- Consumes: Task 1 `RuntimeConfig`.

- [x] Install `@supabase/supabase-js` using npm.
- [x] Write tests for demo identity, session restoration, auth-state changes, bearer injection, no demo header in production, and sign-out cache clearing.
- [x] Run focused tests and verify RED.
- [x] Implement secure AsyncStorage-backed Supabase session persistence and the identity provider.
- [x] Implement email magic link plus Google and Apple OAuth buttons, loading/error states, and profile-completion routing.
- [x] Replace production `X-Demo-User` behavior in `HttpApiClient` with dynamic bearer tokens.
- [x] Run focused tests, lint, and typecheck; verify GREEN.

### Task 3: Remove Hardcoded Viewer Identity

**Files:**
- Modify: `apps/mobile/src/app/event/[id].tsx`
- Modify: `apps/mobile/src/app/chat/[eventId].tsx`
- Modify: `apps/mobile/src/app/(tabs)/profile.tsx`
- Modify: `apps/mobile/src/app/(tabs)/messages.tsx`
- Create: `apps/mobile/src/app-tests/viewer-identity.test.tsx`
- Modify: `apps/mobile/playwright.config.ts`

**Interfaces:**
- Consumes: Task 2 `useIdentity()`.
- Preserves: demo behavior through the demo identity supplied by the provider.

- [x] Add screen-level integration assertions proving viewer-specific host, chat-author, upcoming-game, and conversation decisions use an injected non-demo identity.
- [x] Run the focused integration tests and verify RED.
- [x] Replace every screen-level `dev-user` comparison with `useIdentity().userId`.
- [x] Clear protected queries on subject change and sign-out.
- [x] Rerun focused integration tests, full E2E, Jest, export, lint, and typecheck; verify GREEN.

### Task 4: Go Authentication And Fail-Closed Configuration

**Files:**
- Create: `services/api/internal/auth/verifier.go`
- Create: `services/api/internal/auth/verifier_test.go`
- Create: `services/api/internal/config/config.go`
- Create: `services/api/internal/config/config_test.go`
- Modify: `services/api/internal/httpapi/router.go`
- Modify: `services/api/internal/httpapi/handlers_test.go`
- Modify: `services/api/cmd/server/main.go`
- Modify: `services/api/go.mod`
- Modify: `services/api/go.sum`

**Interfaces:**
- Produces: `auth.Verifier` with `Verify(ctx, rawToken) (subject string, error)`.
- Produces: request context identity consumed by `viewerID(request)`.
- Produces: explicit development header mode only when `ALLOW_DEMO_AUTH=true` outside production.

- [x] Write tests for valid subject, missing bearer token, malformed token, wrong issuer/audience/algorithm, expiry, and forbidden production demo auth.
- [x] Run `go test ./internal/auth ./internal/config ./internal/httpapi` and verify RED.
- [x] Implement Supabase-compatible JWT verification with issuer, audience, expiry, signature, and subject validation using a maintained JWT/JWKS dependency.
- [x] Add auth middleware and remove the fallback viewer ID.
- [x] Validate required production environment at process startup.
- [x] Run focused and full Go tests plus `go vet ./...`; verify GREEN.
- [ ] Run `go test -race ./...` on a CGO-capable CI runner; local Windows has no C compiler and the Docker engine is unavailable.

### Task 5: API Edge Security And Observability

**Files:**
- Create: `services/api/internal/httpapi/middleware.go`
- Create: `services/api/internal/httpapi/middleware_test.go`
- Modify: `services/api/internal/httpapi/router.go`
- Modify: `services/api/cmd/server/main.go`
- Modify: `.env.example`

**Interfaces:**
- Produces: exact-origin CORS, request IDs, structured request logs, security headers, body limits, and bounded in-memory rate limiting.
- Consumes: Task 4 authenticated subject context.

- [x] Write tests for allowed/disallowed origins, preflight headers, 429 with `Retry-After`, request IDs, body-size rejection, and security headers.
- [x] Run focused tests and verify RED.
- [x] Implement middleware with configurable origins and conservative per-IP/per-subject limits.
- [x] Add structured `slog` request completion records without tokens, bodies, or exact addresses.
- [x] Rerun focused and full Go tests; verify GREEN.

### Task 6: Account And Safety Baseline

**Files:**
- Modify: `services/api/internal/store/store.go`
- Modify: `services/api/internal/store/memory_workflows.go`
- Modify: `services/api/internal/store/postgres.go`
- Modify: `services/api/internal/httpapi/router.go`
- Create: `services/api/internal/httpapi/safety_handlers.go`
- Modify: `services/api/internal/httpapi/handlers_test.go`
- Create: `apps/mobile/src/app/safety.tsx`
- Create: `apps/mobile/src/app/account.tsx`
- Modify: `apps/mobile/src/app/(tabs)/settings.tsx`
- Modify: `apps/mobile/src/api/types.ts`
- Modify: `apps/mobile/src/api/demoClient.ts`
- Modify: `apps/mobile/src/api/httpClient.ts`
- Modify: `supabase/migrations/202608020001_initial_schema.sql`

**Interfaces:**
- Produces: block user, report conduct, list blocks, and account-deletion request APIs.
- Produces: settings navigation to safety/account controls.

- [x] Write store/handler tests proving users can block/report others, cannot target themselves, blocked users do not appear in discovery/chat, and deletion requests are auditable.
- [x] Run focused Go tests and verify RED.
- [x] Implement MemoryStore and PostgresStore behavior with existing blocks/reports tables plus a deletion-request table.
- [x] Add authenticated handlers and client methods.
- [x] Build direct, accessible safety/account screens with confirmation and success/error states.
- [x] Run Go, Jest, typecheck, and focused E2E tests; verify GREEN.

### Task 7: Honest Preferences And Network Resilience

**Files:**
- Modify: `apps/mobile/src/app/(tabs)/settings.tsx`
- Modify: `apps/mobile/src/api/provider.tsx`
- Modify: `apps/mobile/src/api/httpClient.ts`
- Modify: `apps/mobile/src/components/StateNotice.tsx`
- Create: `apps/mobile/src/components/NetworkNotice.tsx`
- Create: `apps/mobile/src/components/NetworkNotice.test.tsx`

**Interfaces:**
- Produces: explicit online/offline/expired-session notices and retry behavior.
- Preserves: mutation retry count of zero.

- [x] Write tests for timeout errors, 401 session expiry, cached-query display during refetch errors, and notification settings being labeled unavailable when delivery is not configured.
- [x] Run focused tests and verify RED.
- [x] Add request timeouts with abort handling and typed status-aware API errors.
- [x] Add app-level network/session notices without introducing an offline mutation queue.
- [x] Hide or disable reminder toggles unless a configured delivery capability exists.
- [x] Run focused tests, lint, and typecheck; verify GREEN.

### Task 8: CI, EAS, And Release Metadata

**Files:**
- Create: `.github/workflows/ci.yml`
- Create: `apps/mobile/eas.json`
- Modify: `apps/mobile/app.json`
- Modify: `apps/mobile/package.json`
- Create: `SECURITY.md`
- Create: `SUPPORT.md`

**Interfaces:**
- Produces: one CI gate for mobile, Go, web export, E2E, migration validation, and API image build.
- Produces: preview and production EAS profiles with environment-bound secrets.

- [x] Add explicit iOS bundle ID, Android package, build numbers, repository-owner metadata, and environment-driven EAS profiles.
- [x] Add CI jobs using Node 22.13+, Go 1.25.12, Chromium, and a migrated PostgreSQL/Supabase-compatible test path where available.
- [x] Add dependency caching, test artifacts, and Docker build verification.
- [x] Add vulnerability disclosure and support documents without inventing final contact addresses; keep unconfigured owner channels as explicit launch gates.
- [x] Validate workflow YAML, Expo config, package scripts, and Compose locally; API image build and race execution await the first Linux CI run because the local Docker engine and CGO toolchain are unavailable.

### Task 9: Deployment And Incident Runbooks

**Files:**
- Create: `docs/DEPLOYMENT.md`
- Create: `docs/RUNBOOK.md`
- Create: `docs/PRIVACY-DATA-MAP.md`
- Modify: `README.md`
- Modify: `.env.example`

**Interfaces:**
- Produces: executable deploy, migrate, verify, rollback, backup/restore, credential-rotation, and incident procedures.

- [x] Document environment classes and startup validation.
- [x] Document Supabase linking/migrations, API deployment, EAS preview builds, smoke tests, and rollback.
- [x] Document backup enablement plus a required restore drill before inviting beta users.
- [x] Map each collected field, purpose, storage location, visibility, retention decision, and deletion behavior.
- [x] List owner-supplied launch gates with no false completion claims.
- [x] Run every locally available credential-free command in the docs and correct discrepancies; the API image build remains assigned to Linux CI because the local Docker engine is unavailable.

### Task 10: Accessibility And Extreme-State Hardening

**Files:**
- Modify: `apps/mobile/e2e/pickup-games.spec.ts`
- Modify: `apps/mobile/playwright.config.ts`
- Modify: `apps/mobile/package.json`
- Modify: `apps/mobile/package-lock.json`
- Modify: affected mobile components discovered by the audit

**Interfaces:**
- Produces: automated accessibility checks and long-content/responsive regressions on phone and desktop.

- [x] Install `@axe-core/playwright`.
- [x] Add tests for keyboard focus, accessible names, automated serious/critical Axe findings, 200% text zoom, 320-point width, long names/titles, reduced motion, and no horizontal overflow.
- [x] Run tests and verify RED against real defects.
- [x] Fix only observed defects using existing design-system patterns.
- [x] Rerun the focused accessibility and responsive suite; verify GREEN on phone and desktop Chromium.

### Task 11: Final Release Gate And Independent Review

**Files:**
- Modify: `docs/superpowers/plans/2026-08-03-pickup-games-production-beta.md`

**Interfaces:**
- Consumes: all prior tasks.
- Produces: verified release-candidate evidence and an explicit external-gate ledger.

- [x] Run mobile Jest, lint, typecheck, static export, Expo Doctor, and all Playwright projects.
- [x] Run credential-free Go tests, vet, static migration/privacy tests, and exact-toolchain vulnerability scanning.
- [x] Obtain Linux race and API container-runtime evidence from required CI/external environments.
- [x] Obtain live migrated-Supabase evidence from a disposable external environment.
- [x] Run secret scanning, dependency audit, workflow validation, Compose validation, and `git diff --check`.
- [x] Exercise demo mode and production fail-closed mode in fresh browser sessions.
- [x] Dispatch independent whole-repository production reviews and resolve all reproducible Critical/High findings within scope.
- [x] Record completed evidence and external credentials/decisions still blocking invitation or store submission.

#### Credential-Free Evidence

- `npm run check` passed TypeScript, lint, 25 Jest suites / 108 tests, Expo public config, and static web export. Test-owned TanStack Query clients use infinite query/mutation garbage-collection windows so Jest exits without a five-minute timer tail.
- Expo Doctor passed 17/17 checks. All 24 Playwright tests passed in phone and desktop Chromium projects.
- A fresh production-mode browser with API/Supabase public configuration removed rendered only the fail-closed configuration alert; it did not enter demo mode.
- Go 1.25.12 `govulncheck` reported no vulnerabilities. All API packages passed tests using the documented Windows Defender workaround, followed by clean `go vet` and `go mod tidy -diff` results.
- The shared store contract covers attendee-wide reciprocal blocks before join, after confirmation, during approval, and across event/chat access. Hosts retain complete event chat for management and moderation.
- The migration contract denies product-table reads/writes and policy-helper execution to Supabase client roles. A live privilege contract is present and gated by `TEST_DATABASE_URL`.
- Compatible lockfile patches resolve `nanoid` GHSA-2v37-7h3g-55p8. The fail-closed `npm run security:audit` gate accepts only `image-size` GHSA-w3rx-r6r6-pgpr and GHSA-5p2g-fcmc-qvqq through 2026-09-08: both are unpatched build-time Metro parser findings, and the app accepts no user-supplied image files. Any new High/Critical cause or an expired review date fails CI; npm's proposed forced fix is an unsupported Expo 53 downgrade.
- Pinned gitleaks reported no leaks. Pinned actionlint, Compose rendering, mutable-reference searches, and `git diff --check` passed.
- Two final independent read-only audits found no reproducible Critical or High code blockers after remediation of participant-block access, host evidence retention, client database grants, and proxy-aware rate limiting.
- GitHub Actions runs `30934187338` and `30937489382` passed Mobile, Go API with the Linux race detector, Browser workflows, and API image build/start/healthcheck jobs. The live-persistence wrapper passed but skipped its database contract because `TEST_DATABASE_URL` is not configured.
- The API image also built locally on Docker Desktop Linux and passed both its executable in-container healthcheck and an HTTP `200` probe through the host port.
- EAS project `@lzqpns-team/boardgame-findr` (`2c7f341b-752a-44ca-9fa3-bf6988e6f2e7`) is linked, and preview/production profiles resolve for Android and iOS. Neither EAS environment currently contains the required public runtime variables.
- Supabase project `oaftwhkrkkxcsiggiyfs` reached top-level `ACTIVE_HEALTHY`, then its stable catalog verified migration `202608020001_initial_schema` at SHA-256 `8393AE458F20448330AE5D82A81356B69C4163BD54218E470979696DD9B25976`: 11/11 product tables exist with RLS, the safe view and three helper functions exist, and client roles have no unexpected table or helper-function privileges.
- Go 1.25.12 passed every live `TestPostgresStore*` contract against that migrated database in `29.353s`. A random 30-minute login inherited only `service_role`; its password and URL stayed in-process, and independent cleanup verification confirmed the role was removed.

#### External Release Gates

- Add a disposable migrated Supabase `TEST_DATABASE_URL` GitHub secret only if every default-branch run must repeat the live persistence gate; the one-time release evidence is complete.
- Configure the real TLS proxy chain, exact `TRUSTED_PROXY_CIDRS`, CORS origins, production secrets, monitoring, and immutable image digest; then repeat authenticated privacy/rate-limit smoke tests.
- Configure EAS preview/production runtime variables, OAuth redirects, signing credentials, native preview builds, store metadata, and explicit reviewed build-ID submission.
- Complete the backup/restore drill and owner decisions for privacy notice, retention, account purge, moderation, legal/store copy, and private support/security channels.
