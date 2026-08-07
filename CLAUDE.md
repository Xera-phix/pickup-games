# Pickup Games Agent Handoff

This file is the repository-level continuation guide for future agent sessions. Read it before changing deployment, authentication, persistence, CI, or EAS configuration. The mobile package has additional rules in `apps/mobile/AGENTS.md`; `apps/mobile/CLAUDE.md` delegates to that file.

Last updated: 2026-08-07

## Product And Architecture

Pickup Games is a board-game meetup app with an Expo/React Native client and a Go API.

```text
Expo client
  -> DemoApiClient when EXPO_PUBLIC_APP_ENV=demo
  -> HttpApiClient -> Go API -> MemoryStore or PostgresStore
                                   -> Supabase PostgreSQL in preview/production
```

Primary surfaces:

- `apps/mobile`: Expo Router application, tests, and EAS profiles.
- `services/api`: Go 1.25.12 API with fail-closed production configuration.
- `supabase/migrations/202608020001_initial_schema.sql`: reviewed Supabase schema, RLS, grants, helpers, and indexes.
- `render.yaml`: credential-free Render preview Blueprint.
- `.github/workflows/ci.yml`: mobile, browser, Go, image, persistence, and Render schema gates.
- `docs/DEPLOYMENT.md`: release procedure and immutable evidence.
- `docs/RUNBOOK.md`: incident response, rollback, and Render evidence checklist.

## Current Git State

Active implementation branch: `feat/render-preview`.

The branch was created in `.worktrees/render-preview` from local `main` and contains these Render commits:

- `6dab977` - `ci: validate Render preview blueprint`
- `597dfc0` - `docs: add Render preview operations`
- `9744245` - `docs: tighten render evidence checklist`
- `eeb4cb2` - `docs: clarify render preview identifiers`

Supporting commits already in the branch:

- `3e0e1a7` - Render preview design
- `4bc0768` - Render preview implementation plan
- `cee083f` - ignore local worktrees

The committed plan is `docs/superpowers/plans/2026-08-07-pickup-games-render-preview.md`. Tasks 1 and 2 are complete and independently approved. Task 3 is intentionally incomplete behind external security gates.

The plan-scoped SDD ledger and review artifacts live under `.superpowers/sdd/2026-08-07-pickup-games-render-preview/`. That directory is git-ignored and local-only; do not rely on it as the sole handoff, which is why this file exists.

## Verified Production Foundation

### Supabase

The owner-designated project `oaftwhkrkkxcsiggiyfs` in `us-east-2` is disposable preview/testing infrastructure, not production.

Verified evidence:

- The project reached top-level `ACTIVE_HEALTHY` before stable-catalog verification.
- Migration `202608020001_initial_schema` is recorded remotely.
- Reviewed SQL SHA-256: `8393AE458F20448330AE5D82A81356B69C4163BD54218E470979696DD9B25976`.
- All 11 product tables and `public.public_events` exist.
- RLS is enabled on every product table.
- Policy helper functions exist.
- `anon` and `authenticated` have no direct product-table access and cannot execute policy helpers.
- Go 1.25.12 passed every live `TestPostgresStore*` persistence, concurrency, and privilege contract.
- The temporary verification login inherited only `service_role` and was confirmed removed afterward.

Do not reapply or replace the migration casually. Provider command success is not enough: future migration work must verify top-level project health, stable catalog objects, grants/RLS, migration ledger, and reviewed artifact identity.

### API Security

Production configuration is fail-closed:

- `APP_ENV=production`.
- `ALLOW_DEMO_AUTH=false`.
- PostgreSQL is required.
- Supabase HTTPS/JWKS configuration is required.
- Exact HTTPS CORS origins are required.
- `TRUSTED_PROXY_CIDRS` is required.
- `X-Demo-User` is rejected.
- Forwarded client IP is accepted only from explicitly trusted proxy peers.

Never trust `0.0.0.0/0`, `::/0`, a public client network, an outbound provider range presented as an inbound proxy range, or any unverified guess.

### EAS

The mobile app is linked to:

- Project: `@lzqpns-team/boardgame-findr`
- Project ID: `2c7f341b-752a-44ca-9fa3-bf6988e6f2e7`

The authoritative owner and slug came from the immutable EAS project ID. Preview and production profiles validate, but no EAS environment variables or builds existed at the last check. Do not start a build until the hosted API and preview public values are ready.

### CI

GitHub Actions run `31147566860` completed successfully across all five jobs:

- Browser workflows
- Mobile
- Go API
- API image
- Live persistence contract wrapper

The mobile suite had 25 suites and 108 tests at the last full check. Local Playwright verification passed 24 tests across phone and desktop projects.

## Render Preview Work Completed

`render.yaml` defines one Ohio `starter` Docker web service named `pickup-games-api-preview`:

- Dockerfile: `services/api/Dockerfile`
- Docker context: `services/api`
- Health path: `/healthz`
- Port: `:10000`
- Auto-deploy: checks must pass
- One instance
- No Render database
- No migration hook
- No PR preview environments
- No committed credentials or project URLs

Committed non-secret invariants:

- `APP_ENV=production`
- `ALLOW_DEMO_AUTH=false`
- `API_ADDRESS=:10000`
- `SUPABASE_JWT_AUDIENCE=authenticated`

Render prompts for these deployment-specific values:

- `DATABASE_URL`
- `SUPABASE_URL`
- `ALLOWED_ORIGINS`
- `TRUSTED_PROXY_CIDRS`

CI validates the Blueprint with `check-jsonschema==0.37.4` against Render's live schema before the API image build.

Task 1 and Task 2 received independent spec and quality approvals. The final whole-branch review initially found an identifier-label error and imprecise catch-all CIDR wording; commit `eeb4cb2` fixed both. The scoped final re-review verdict was `Ready to merge: Yes` with no findings.

## Final Credential-Free Verification

The exact feature-branch head passed:

```powershell
pipx run --spec check-jsonschema==0.37.4 check-jsonschema --schemafile https://render.com/schema/render.yaml.json render.yaml
go -C services/api test ./... -count=1
go -C services/api vet ./...
docker compose config
docker build --tag pickup-games-api:render-preview services/api
git diff --check
```

Results:

- Render schema: `ok -- validation done`.
- All Go packages passed.
- Go vet passed.
- Compose configuration resolved successfully.
- Docker build completed all 15/15 steps.
- Full-range diff checks passed.
- The feature worktree was clean before this handoff update.

Windows tool notes:

- Verified Go 1.25.12 exists at `%LOCALAPPDATA%\pickup-games-tools\go\bin\go.exe`.
- Docker Desktop can be started with `docker desktop start`.
- `pipx` was installed user-scoped with Python 3.12.
- SDD Bash helpers had CRLF/WSL worktree compatibility issues. For this Windows linked worktree, use Git for Windows Bash and normalize CRLF in memory rather than editing installed skill files.

## Task 3: Secure External Gate

Do not provision Render or configure EAS preview until every item below exists outside source control:

- A Render workspace with GitHub repository access and permission to create the paid `starter` service.
- Render authentication and the workspace ID.
- A dedicated preview database login entered directly in Render. It must inherit only `service_role`; do not use the provider master login or `/cli/login-role` for the hosted service.
- Authoritative Render support information or controlled deployment evidence for the actual inbound TLS proxy socket-peer CIDR.
- Evidence that Render sanitizes `X-Forwarded-For` before the API trusts that proxy network.
- Preview Supabase public URL and anon/publishable key.
- Two controlled preview accounts for viewer-boundary, block, address, and chat checks.

At the last precondition check, none of the Render credential/workspace variables, hosted endpoint, Render CLI, or authoritative proxy CIDR evidence was available. Therefore no Render service, guessed CIDR, hosted evidence record, EAS environment mutation, or EAS build was created. That is the correct fail-closed state.

## Exact Resume Sequence

1. Confirm the branch and clean state:

   ```powershell
   git switch feat/render-preview
   git status --short --branch
   ```

2. Re-run credential-free validation and confirm the committed Blueprint is unchanged.

3. Authenticate Render without printing or persisting its token in repository files or chat.

4. Validate the committed Blueprint with the Render CLI and the target workspace.

5. Create or sync the Blueprint. Enter the four prompted values directly in Render.

6. Establish the real proxy chain. Measure the service socket peer, obtain authoritative confirmation, narrow to the smallest CIDR, and verify forwarded-header sanitization. Stop if this cannot be done without catch-all or public trust.

7. Wait for commit checks and Render `/healthz` to pass. Record immutable service/deploy IDs, commit SHA, endpoint origin, dedicated database login name, proxy evidence source, smoke result, and rollback deploy ID. Never record secret values.

8. Run hosted checks in this order:

   - `/healthz` returns `status=ok`.
   - Protected route rejects unauthenticated requests with 401.
   - Unauthorized origin receives no CORS authorization.
   - Valid JWT resolves its own subject.
   - Malformed and expired JWTs return 401.
   - Two forwarded client IPs receive independent rate-limit buckets.
   - Exact addresses and private chat remain viewer-bound.
   - Blocked pairs cannot discover, join, or chat.
   - Logs contain request IDs but no tokens, database URLs, exact addresses, chat bodies, report bodies, or authorization headers.

9. If and only if all hosted checks pass, configure the EAS `preview` environment. Do not modify EAS `production`.

10. Build the EAS preview client, run the full closed-beta workflow, and commit only the credential-free evidence record in `docs/DEPLOYMENT.md`.

## Non-Negotiable Guardrails

- Never commit, print, or route database credentials, bearer tokens, provider tokens, full database URLs, or private account data through chat.
- Do not use Render outbound IP ranges as inbound proxy trust.
- Do not weaken production auth or use memory storage to make a hosted preview deploy.
- Do not add automatic migrations, a Render database, PR preview clones, or production EAS values.
- Do not treat the Supabase project reference as a Render workspace, service, or deploy identifier.
- Do not run EAS preview configuration before hosted auth, CORS, proxy, rate-limit, privacy, and log gates pass.
- Keep the current Supabase project disposable and preview-only.
- Preserve unrelated user changes in dirty worktrees.

## Useful References

- `docs/superpowers/specs/2026-08-07-pickup-games-render-preview-design.md`
- `docs/superpowers/plans/2026-08-07-pickup-games-render-preview.md`
- `docs/DEPLOYMENT.md`
- `docs/RUNBOOK.md`
- `SECURITY.md`
- `SUPPORT.md`
- `docs/PRIVACY-DATA-MAP.md`
- `apps/mobile/AGENTS.md`
