# Pickup Games Render Preview Design

**Date:** 2026-08-07
**Target:** A credentialed preview API on Render that uses the migrated disposable Supabase project and production authentication rules.

## Goal

Create the first hosted API environment without turning disposable infrastructure into production. The preview must expose a stable HTTPS endpoint for native EAS preview builds, preserve the API's fail-closed configuration, and provide enough operational evidence to decide whether the same deployment shape should later be promoted to a separate production project.

## Hosting Decision

Use a committed Render Blueprint rather than dashboard-only configuration or a Render API/Terraform stack.

- A Blueprint keeps the service shape, health check, region, build context, and deploy policy reviewable in source control.
- Dashboard-only provisioning is faster initially but allows production-sensitive settings to drift outside the repository.
- API-driven infrastructure is unnecessary until a Render workspace and service have been validated through one preview cycle.

The service uses Render's `starter` plan in Ohio. Ohio is the closest available Render region to the Toronto audience and the current Supabase `us-east-2` project. A paid always-on instance avoids free-tier sleep during authentication and workflow smoke tests.

## Service Shape

The Blueprint defines one Docker web service named `pickup-games-api-preview`:

- Dockerfile: `services/api/Dockerfile`
- Docker context: `services/api`
- health check: `/healthz`
- application address: `:10000`, matching Render's default web-service port
- deploy trigger: only after linked commit checks pass
- instances: one
- PR preview environments: disabled
- schema migration hooks: none

Render builds the existing pinned, non-root scratch image. The service does not create a Render PostgreSQL database because the API depends on Supabase Auth roles, helpers, and migration semantics.

## Environment Contract

The Blueprint commits only non-secret invariants:

- `APP_ENV=production`
- `ALLOW_DEMO_AUTH=false`
- `API_ADDRESS=:10000`
- `SUPABASE_JWT_AUDIENCE=authenticated`

Render must prompt for environment-specific values during initial Blueprint creation:

- `DATABASE_URL`
- `SUPABASE_URL`
- `ALLOWED_ORIGINS`
- `TRUSTED_PROXY_CIDRS`

The current migrated Supabase project is preview-only. `DATABASE_URL` uses a dedicated server login that inherits only the existing `service_role`; it does not use the provider's master password. The credential is stored only in Render and rotated before any production promotion.

For native-only preview, `ALLOWED_ORIGINS` allows only the service's own HTTPS origin so browser origins remain denied. If a web preview is later hosted, its exact HTTPS origin is added explicitly.

`TRUSTED_PROXY_CIDRS` is set only after Render's actual TLS proxy network is verified from authoritative platform information or deployment evidence. Public networks and catch-all CIDRs remain forbidden. The service is not considered ready while this value is guessed or empty.

## Deployment Flow

1. Commit and validate `render.yaml` without credentials.
2. Connect the GitHub repository to a Render Blueprint.
3. Enter the four prompted environment values in Render.
4. Provision the dedicated preview database login and place its URL directly in Render.
5. Wait for GitHub checks and the Render health check to pass.
6. Probe `/healthz`, unauthenticated rejection, JWT acceptance, CORS denial, proxy-aware rate-limit isolation, and protected event/chat/address behavior.
7. Record the immutable Git commit and Render deploy ID used by the smoke test.
8. Configure EAS `preview` variables only after the HTTPS API endpoint passes those checks.

The Blueprint does not auto-promote to production and does not configure EAS production values.

## Failure And Rollback

- Missing environment values cause API startup failure; the service must not fall back to memory storage or demo auth.
- A failed `/healthz` check prevents the new deploy from receiving preview traffic.
- The previous healthy Render deploy remains the rollback target until the authenticated workflow smoke test passes.
- Database migrations remain a separate reviewed operation. Render deploys never mutate schema automatically.
- If credential exposure is suspected, revoke the dedicated database login, rotate the Render value, revoke affected Supabase sessions, and redeploy from a reviewed commit.

## Verification

Repository checks:

- validate `render.yaml` against Render's current Blueprint schema;
- build the configured Docker context;
- run the API configuration and startup tests;
- run `docker compose config`, actionlint, gitleaks, and `git diff --check`.

Hosted checks:

- `GET /healthz` returns HTTP 200 over Render HTTPS;
- missing, malformed, and expired bearer tokens cannot reach `/v1` handlers;
- valid preview Supabase tokens resolve the correct subject;
- unapproved browser origins receive no CORS authorization;
- two clients behind the Render proxy receive independent rate-limit buckets;
- host, member, blocked-user, exact-address, and chat privacy behavior matches the live store contract;
- Render logs contain no bearer tokens, database URLs, or request bodies.

## External Gates

Repository work can define and validate the Blueprint, but deployment still requires:

1. A Render account with GitHub repository access and permission to create a paid preview service.
2. An authoritative Render proxy CIDR for `TRUSTED_PROXY_CIDRS`.
3. Direct entry of the dedicated preview `DATABASE_URL` in Render without routing it through chat, source control, or shell history.
4. A reviewed Render HTTPS service URL before EAS preview configuration.

## Acceptance Criteria

1. The Blueprint is schema-valid and contains no credentials.
2. Render builds the existing API Dockerfile from the correct monorepo context.
3. Deploys occur only after GitHub checks pass and must satisfy `/healthz`.
4. The hosted API runs `APP_ENV=production` with demo authentication disabled.
5. The disposable Supabase project is used only for preview/testing data.
6. Proxy trust, CORS, authentication, and protected-data smoke tests pass over the real Render endpoint.
7. EAS preview points to the verified endpoint; EAS production remains unchanged.
8. The deploy commit, Render deploy ID, test evidence, and rollback target are recorded.