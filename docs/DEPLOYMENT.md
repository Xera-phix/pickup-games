# Closed Beta Deployment

This runbook targets a credential-ready closed beta. It does not mean the app is ready for invitations: every owner gate below must be completed and evidenced first.

## Release Shape

- The Expo client uses exactly one explicit runtime mode: `demo`, `development`, or `production`.
- The Go API uses `development` or `production`. Production refuses missing database, authentication, or CORS configuration and refuses demo auth.
- Supabase provides Auth and the PostgreSQL environment expected by the migration.
- The Go API is the protected write boundary. Its database credential is server-only.
- EAS `preview` and `production` profiles load variables from EAS environments with the same names.

## Owner Gates

Complete these before using real beta data:

- [ ] Select the Supabase project and record its owner, region, project reference, public URL, and server database connection owner.
- [ ] Select the API host, region, immutable image registry, HTTPS origin, and rollback mechanism.
- [ ] Record the exact internal CIDRs of every TLS/reverse-proxy hop that sets `X-Forwarded-For`; do not trust public client networks.
- [ ] Select the web origin, if web is included, and list every exact HTTPS origin in `ALLOWED_ORIGINS`.
- [x] Link EAS project `@lzqpns-team/boardgame-findr` (`2c7f341b-752a-44ca-9fa3-bf6988e6f2e7`) and set `expo.owner` to its authoritative owner.
- [ ] Confirm the permanent native identifiers `com.xeraphix.pickupgames` before creating store records.
- [ ] Configure Apple and Google signing/store accounts for any platform being distributed.
- [ ] Configure and test the private security and beta-support channels described in `SECURITY.md` and `SUPPORT.md`.
- [ ] Choose database backup and retention settings and complete the restore drill in [RUNBOOK.md](RUNBOOK.md).
- [ ] Approve retention and account-deletion decisions in [PRIVACY-DATA-MAP.md](PRIVACY-DATA-MAP.md).
- [ ] Configure a disposable, migrated Supabase database as the GitHub `TEST_DATABASE_URL` secret if live persistence CI is required.

Do not use a production database for `TEST_DATABASE_URL`; the contract tests create and remove records.

## Environment Contract

| Target | Required mode | Required values | Guardrails |
| --- | --- | --- | --- |
| Local demo | `EXPO_PUBLIC_APP_ENV=demo` | None | Uses deterministic client data and no API. |
| Local API | `APP_ENV=development` | Set `ALLOW_DEMO_AUTH=true` only when header auth is needed. `DATABASE_URL` and Supabase auth are optional. | Empty `DATABASE_URL` selects `MemoryStore`. |
| Development client | `EXPO_PUBLIC_APP_ENV=development` | `EXPO_PUBLIC_API_URL` | HTTP is allowed for localhost, emulators, and LAN testing. |
| Preview build | EAS environment `preview`; app mode `production` | Public HTTPS API URL, Supabase URL, and anon/publishable key | Point to an isolated preview backend. Keep production auth rules. |
| Production API | `APP_ENV=production` | `DATABASE_URL`, `SUPABASE_URL`, `SUPABASE_JWT_AUDIENCE`, `ALLOWED_ORIGINS`, `TRUSTED_PROXY_CIDRS` | `ALLOW_DEMO_AUTH` must be false. Supabase and browser origins must be HTTPS. Trust only proxy networks that sanitize `X-Forwarded-For`. |
| Production app | EAS environment `production`; app mode `production` | Public HTTPS API URL, Supabase URL, and anon/publishable key | Every `EXPO_PUBLIC_*` value is readable from the client bundle. |

`APP_ENV` configures the API. `EXPO_PUBLIC_APP_ENV` configures the app. They are separate and neither has an implicit fallback.

## Credential-Free Preflight

Run from the repository root on a clean release candidate:

```powershell
npm --prefix apps/mobile ci
npm --prefix apps/mobile run check
npm --prefix apps/mobile run test:e2e

go -C services/api test ./... -count=1
go -C services/api vet ./...

docker compose config
docker build --tag pickup-games-api:verify services/api
```

CI also runs `go test -race ./...` on Linux. The local Docker and race commands require a working Linux container engine and CGO toolchain respectively.

## Database Migration

The migration uses Supabase roles and `auth.uid()`. Do not apply it to an ordinary PostgreSQL database presented as equivalent.

1. Authenticate and link the intended project from the repository root:

   ```powershell
   npx supabase@2.111.0 login
   npx supabase@2.111.0 link --project-ref $env:SUPABASE_PROJECT_REF
   ```

2. Compare local and remote migration history and preview the push:

   ```powershell
   npx supabase@2.111.0 migration list
   npx supabase@2.111.0 db push --dry-run
   ```

3. Confirm the backup gate and target project in the command output. Only one operator should push migrations at a time.

4. Apply and re-check history:

   ```powershell
   npx supabase@2.111.0 db push
   npx supabase@2.111.0 migration list
   ```

5. Against a disposable migrated target, run the live store contract:

   ```powershell
   $env:TEST_DATABASE_URL = $env:DISPOSABLE_TEST_DATABASE_URL
   go -C services/api test ./internal/store -run '^TestPostgresStore' -count=1
   Remove-Item Env:TEST_DATABASE_URL
   ```

Never run `supabase db reset --linked` against production. Do not edit the remote schema directly after adopting migrations.

### Recorded Migration Evidence

On 2026-08-07, the owner-designated disposable project `oaftwhkrkkxcsiggiyfs` in `us-east-2` reached top-level `ACTIVE_HEALTHY` before migration verification. The stable `postgres` database then produced this evidence:

- Migration `202608020001_initial_schema` is recorded with reviewed SQL SHA-256 `8393AE458F20448330AE5D82A81356B69C4163BD54218E470979696DD9B25976`.
- All 11 expected product tables and `public.public_events` exist; every product table has RLS enabled.
- `public.can_discover_event(uuid)`, `public.can_access_event(uuid)`, and `public.set_updated_at()` exist.
- `anon` and `authenticated` have no direct product-table access and cannot execute the policy-helper functions.
- Go 1.25.12 passed every live `TestPostgresStore*` persistence, concurrency, and client-privilege contract in `29.353s`.
- The test used a random login valid for 30 minutes, inherited only `service_role`, kept its password and `TEST_DATABASE_URL` in-process, and was independently confirmed absent after cleanup.

This closes the one-time migrated-Supabase release evidence gate. It does not configure the optional recurring GitHub `TEST_DATABASE_URL` secret or replace a backup/restore drill.

## API Deployment

1. Build once, push to the owner-selected registry, and record the registry-reported digest:

   ```powershell
   $imageTag = "${env:IMAGE_REPOSITORY}:$env:RELEASE_ID"
   docker build --tag $imageTag services/api
   docker push $imageTag
   docker buildx imagetools inspect $imageTag
   ```

   Record the `Digest: sha256:...` value and deploy `${env:IMAGE_REPOSITORY}@sha256:...`, not the mutable tag.

2. Put these values in the API host's secret/configuration system, not in the image or repository:

   - `APP_ENV=production`
   - `ALLOW_DEMO_AUTH=false`
   - `DATABASE_URL`
   - `SUPABASE_URL`
   - `SUPABASE_JWT_AUDIENCE=authenticated`, unless the owner has deliberately configured another audience
   - `ALLOWED_ORIGINS`
   - `TRUSTED_PROXY_CIDRS`, containing only the host's internal proxy networks
   - `API_ADDRESS`, when the host does not use `:8080`

3. Deploy the recorded digest through the selected host. The process must pass `/healthz` before receiving beta traffic.

4. Keep the previous healthy digest deployable until smoke tests and the beta workflow pass.

The API derives its JWKS URL as `$SUPABASE_URL/auth/v1/.well-known/jwks.json`. No JWT signing secret belongs in the API environment.

## Render Preview

The disposable Supabase project reference `oaftwhkrkkxcsiggiyfs` is preview infrastructure, not production. Keep Render service and deploy identifiers separate when recording preview operations.

1. Create a GitHub-linked Render Blueprint from `render.yaml`; do not enable PR previews.
2. Enter `DATABASE_URL`, `SUPABASE_URL`, `ALLOWED_ORIGINS`, and `TRUSTED_PROXY_CIDRS` directly in Render.
3. Use a dedicated login that inherits only `service_role`; never use `/cli/login-role` or the provider master login.
4. Obtain the running service's socket peer network from authoritative Render support or controlled deployment evidence. Narrow it to the smallest CIDR, verify Render sanitizes `X-Forwarded-For`, then set `TRUSTED_PROXY_CIDRS`.
5. Stop before EAS if the proxy network cannot be verified without a catch-all/public/unverified trust network such as `0.0.0.0/0` or `::/0`.
6. Record the Git commit, Render service ID, deploy ID, endpoint origin, database login name, proxy evidence source, smoke-test result, and rollback deploy ID without recording secrets.

```powershell
pipx run --spec check-jsonschema==0.37.4 check-jsonschema --schemafile https://render.com/schema/render.yaml.json render.yaml
```

EAS preview remains gated until hosted health, auth, CORS, trusted-proxy, rate-limit isolation, privacy, and log checks pass.

## EAS Environments And Builds

Linking EAS and entering values requires the owner account. `EXPO_PUBLIC_*` values are public even when an environment service masks them.

1. Authenticate and confirm ownership:

   ```powershell
   Set-Location apps/mobile
   npx eas-cli@21.5.0 login
   npx eas-cli@21.5.0 whoami
   npx eas-cli@21.5.0 config --platform android --profile preview
   ```

2. In both `preview` and `production`, set `EXPO_PUBLIC_APP_ENV` to `production`. Set each environment's own HTTPS API URL, Supabase URL, and public anon/publishable key:

   ```powershell
   npx eas-cli@21.5.0 env:set --name EXPO_PUBLIC_APP_ENV --value production --environment preview --visibility plaintext
   npx eas-cli@21.5.0 env:set --name EXPO_PUBLIC_API_URL --value $env:PREVIEW_API_URL --environment preview --visibility plaintext
   npx eas-cli@21.5.0 env:set --name EXPO_PUBLIC_SUPABASE_URL --value $env:PREVIEW_SUPABASE_URL --environment preview --visibility plaintext
   npx eas-cli@21.5.0 env:set --name EXPO_PUBLIC_SUPABASE_ANON_KEY --value $env:PREVIEW_SUPABASE_ANON_KEY --environment preview --visibility plaintext

   npx eas-cli@21.5.0 env:set --name EXPO_PUBLIC_APP_ENV --value production --environment production --visibility plaintext
   npx eas-cli@21.5.0 env:set --name EXPO_PUBLIC_API_URL --value $env:PRODUCTION_API_URL --environment production --visibility plaintext
   npx eas-cli@21.5.0 env:set --name EXPO_PUBLIC_SUPABASE_URL --value $env:PRODUCTION_SUPABASE_URL --environment production --visibility plaintext
   npx eas-cli@21.5.0 env:set --name EXPO_PUBLIC_SUPABASE_ANON_KEY --value $env:PRODUCTION_SUPABASE_ANON_KEY --environment production --visibility plaintext
   ```

3. Verify names without printing values into release notes:

   ```powershell
   npx eas-cli@21.5.0 env:list --environment preview
   npx eas-cli@21.5.0 env:list --environment production
   ```

4. Build preview first from a committed release state:

   ```powershell
   npx eas-cli@21.5.0 build --platform all --profile preview
   ```

5. After preview smoke tests pass, build the store candidate:

   ```powershell
   npx eas-cli@21.5.0 build --platform all --profile production
   ```

The repository does not auto-submit a public release. Submission credentials, store metadata, privacy answers, tester groups, and review promotion remain owner actions.

## Smoke Tests

Use owner-supplied values. Do not put bearer tokens in shell history, screenshots, or issue reports.

```powershell
$health = Invoke-RestMethod "$env:API_URL/healthz"
if ($health.status -ne "ok") { throw "API health check failed" }

try {
  Invoke-WebRequest "$env:API_URL/v1/events" -ErrorAction Stop
  throw "Protected route accepted an unauthenticated request"
} catch {
  if ($_.Exception.Response.StatusCode.value__ -ne 401) { throw }
}

$preflight = Invoke-WebRequest "$env:API_URL/v1/events" -Method Options -Headers @{
  Origin = $env:WEB_ORIGIN
  "Access-Control-Request-Method" = "GET"
  "Access-Control-Request-Headers" = "Authorization"
}
if ($preflight.StatusCode -ne 204) { throw "CORS preflight failed" }
```

Then use two real beta accounts to verify:

- sign-in link or configured OAuth completes and a local session survives one restart;
- an unrelated player cannot see an exact address;
- a confirmed player and the host can see the exact address;
- a blocked pair cannot discover, join, or exchange chat messages until unblocked;
- a conduct report returns a receipt without returning its private details;
- an account-deletion request reaches `pending` without claiming that deletion has completed;
- an expired session clears protected local data and returns to sign-in; and
- offline mutations fail visibly and are not replayed later.

## Rollback

- **API:** redeploy the previous healthy image digest with the same validated production configuration, then repeat health, unauthenticated, CORS, and authenticated smoke tests.
- **Mobile:** stop promoting the candidate and keep testers on the previous store build. Native binaries cannot be recalled by changing EAS configuration.
- **Database:** do not improvise destructive down migrations. Prefer a reviewed forward corrective migration. Use a provider restore only under the owner-approved restore procedure, with the data-loss window understood and recorded.
- **Configuration:** restore the last known-good secret version, redeploy, verify, and only then revoke the failed value.

Record the release ID, commit, image digest, migration versions, EAS build URLs, smoke-test operator, results, and every accepted open gate.