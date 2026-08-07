# Closed Beta Operations Runbook

This runbook is intentionally provider-neutral. The owner must add the selected provider's exact console links, escalation contacts, backup settings, and rollback commands before inviting testers.

## Operating Rules

1. Keep production fail-closed. Never set `ALLOW_DEMO_AUTH=true` or switch the client to demo mode to work around an outage.
2. Treat exact addresses, private messages, auth sessions, reports, and deletion requests as sensitive.
3. Use request IDs to correlate failures. Do not copy tokens, request bodies, exact addresses, or report details into tickets.
4. Make one reversible operational change at a time and verify it before the next.
5. Preserve the previous API image and configuration version through the release window.
6. Do not mutate the remote schema outside reviewed migration files.

## Required Ownership

Before beta, assign named people or teams for:

- incident lead and backup;
- API hosting and DNS/TLS;
- Supabase database and Auth;
- EAS and store credentials;
- safety reports and account-deletion requests;
- private security reports and tester support; and
- privacy/retention decisions.

No on-call schedule, response target, recovery target, or data-loss tolerance is defined in this repository. The owner must approve and record them.

## First Response

For every incident:

1. Record detection time, reporter, affected environment, user-visible impact, release ID, API image digest, and known request IDs.
2. Decide whether sensitive data or account access may be involved. If yes, move coordination to the private security channel.
3. Stop the current rollout. Preserve relevant logs and provider events under the approved retention policy.
4. Check `/healthz`, API logs by request ID, the current image digest, configuration version, Supabase status, and migration history.
5. Contain with the smallest reversible action: route traffic to the prior healthy image, disable external traffic at the host, or stop beta distribution.
6. Verify the containment with the smoke tests in [DEPLOYMENT.md](DEPLOYMENT.md).
7. Communicate through the owner-approved support channel without exposing private data.

## API Unhealthy Or Startup Failure

1. Read the first startup error. Configuration validation and database/JWKS initialization happen before the server is considered usable.
2. Confirm required names exist without printing their values:
   - `APP_ENV`
   - `ALLOW_DEMO_AUTH`
   - `DATABASE_URL`
   - `SUPABASE_URL`
   - `SUPABASE_JWT_AUDIENCE`
   - `ALLOWED_ORIGINS`
   - `TRUSTED_PROXY_CIDRS`
3. Confirm `APP_ENV=production` and `ALLOW_DEMO_AUTH=false`.
4. Check database reachability from the API host and the Supabase JWKS endpoint at `$SUPABASE_URL/auth/v1/.well-known/jwks.json`.
5. If the new image or configuration caused the failure, redeploy the previous healthy digest/configuration pair.
6. Do not start an in-memory API against production traffic; production configuration already prevents an empty `DATABASE_URL`.

## Widespread 401 Responses

1. Confirm the app is using the intended Supabase project and API environment.
2. Confirm the API can reach `$SUPABASE_URL/auth/v1/.well-known/jwks.json`.
3. Inspect a token only in an approved private tool. Verify issuer, audience, expiry, and signing-key ID; never paste the token into a ticket.
4. Confirm the configured issuer is `$SUPABASE_URL/auth/v1` and the audience matches `SUPABASE_JWT_AUDIENCE`.
5. If a key or project changed, restore matching configuration or complete the key rotation. Do not accept `X-Demo-User` as a fallback.

## Browser CORS Failure

1. Capture the browser's exact `Origin` value.
2. Compare it to `ALLOWED_ORIGINS`. Entries are exact origins: scheme and host, with no wildcard, credentials, query, fragment, or path.
3. Send an OPTIONS request with the intended method and headers. Production allows `Authorization` and `Content-Type`; it does not allow `X-Demo-User`.
4. Add only the intended HTTPS origin, redeploy, and repeat the preflight and authenticated smoke tests.

## Elevated 429 Responses

The defaults are 120 requests per minute per IP with burst 30, and 60 per minute per authenticated subject with burst 20. Limiters are process-local.

1. Correlate request IDs, paths, status, and timing. The application log does not persist the rate-limit key.
2. Confirm `TRUSTED_PROXY_CIDRS` matches every current proxy hop and that the edge sanitizes `X-Forwarded-For`; untrusted socket peers are intentionally grouped by their socket IP.
3. Honor `Retry-After`; do not add mutation retries or an offline mutation queue.
4. Treat a limit change as a reviewed code/config release, not an incident-console toggle.

## Database Or Migration Failure

1. Stop the API rollout if the new code depends on an unapplied or failed migration.
2. Run `npx supabase@2.111.0 migration list` and compare it to `supabase/migrations`.
3. Do not run `db reset --linked`, delete migration files, or use `migration repair` as a schema rollback. `migration repair` changes history only.
4. Prefer a reviewed forward corrective migration.
5. If restore is the only safe option, invoke the approved provider restore procedure, state the expected data-loss window, isolate writes, and complete the restore verification below before reopening traffic.

## Sensitive Data Exposure

1. Restrict affected external traffic at the hosting layer and stop beta distribution if needed.
2. Move details to the private security channel from `SECURITY.md`.
3. Preserve request IDs, image/config versions, migration versions, access events, and the minimum evidence required.
4. Rotate potentially exposed credentials using the sequence below.
5. Verify exact-address, chat, block, report, and deletion-request boundaries with two controlled accounts before reopening access.
6. Notify affected testers only through an owner-approved process and after reviewing the content for further disclosure.

## Render Preview Operations

A deploy is healthy only after Render reports `/healthz` passing and hosted smoke tests pass.

1. Inspect Events and logs by immutable deploy ID; do not copy environment values or authorization headers.
2. For startup failure, verify environment variable names, port `10000`, database reachability, and JWKS reachability without printing values.
3. For widespread 429s, compare the observed socket peer to `TRUSTED_PROXY_CIDRS`; never broaden to a catch-all/public/unverified trust network such as `0.0.0.0/0` or `::/0`.
4. Roll back with Render's `Rollback` action to the recorded healthy deploy, then repeat health, unauthenticated, CORS, and authenticated checks.
5. Revoke the dedicated preview database login before deleting the Render service.

## Render Preview Evidence Checklist

- [ ] Service ID and deploy ID recorded.
- [ ] Git commit recorded.
- [ ] Endpoint origin recorded.
- [ ] Dedicated database login name recorded (name only; never credentials).
- [ ] Proxy evidence source recorded.
- [ ] `/healthz` passed.
- [ ] Hosted smoke-test result recorded.
- [ ] Unauthenticated request rejected.
- [ ] Valid JWT subject verified.
- [ ] CORS denial verified for an unauthorized origin.
- [ ] Rate-limit isolation verified against the observed socket peer.
- [ ] Protected-data checks passed.
- [ ] Logs reviewed by immutable deploy ID.
- [ ] Rollback target recorded.
- [ ] EAS handoff blocked until hosted verification completed.

## Safety And Deletion Queues

The app records conduct reports and account-deletion requests, but no moderation console, purge worker, or completed-deletion workflow exists.

1. Review `reports` and `account_deletion_requests` only with a server/admin database role through an approved private interface.
2. Never place report details in public tickets or ordinary application logs.
3. Record each status transition and operator under the owner-approved procedure.
4. Do not mark a deletion request `completed` until the approved purge/anonymization steps, Supabase Auth action, backup implications, and verification are all complete.
5. Escalate blocked or overdue work through the owner-defined safety/privacy channel. This repository defines no completion promise.

## Credential Rotation

Use overlap where the provider supports it: create the replacement, deploy it, verify it, then revoke the old value.

| Credential | Rotation sequence |
| --- | --- |
| Database credential | Create a least-privilege replacement in the provider, update `DATABASE_URL`, deploy and smoke-test, then revoke the old credential. |
| Supabase public anon/publishable key | Create/identify the replacement, update both EAS environments, build and test new clients, then revoke the old key when supported. It remains public client configuration. |
| Supabase JWT signing key | Follow the Supabase key-rotation procedure, verify JWKS exposes the active key, and test old/new session behavior before retiring the prior key. |
| OAuth provider secret | Rotate in the identity provider and Supabase Auth configuration, then test PKCE sign-in and callback handling for that provider. |
| GitHub, Supabase, or Expo automation token | Replace the repository/environment secret, run the narrow workflow, then revoke the old token. Never expose it through `EXPO_PUBLIC_*`. |
| Store signing credential | Follow the store's recovery/rotation process and record ownership. Do not regenerate signing identity during an outage without confirming update continuity. |

## Backup And Restore Gate

The repository does not configure backups and does not know the selected plan's capabilities. A schema dump is not a complete data backup. Before beta invitations:

1. The owner must enable a provider-supported backup or point-in-time recovery mechanism.
2. Record the provider, responsible owner, included databases/schemas, encryption/access controls, retention, backup frequency, recovery target, and acceptable data-loss window.
3. Create a fresh backup under that configuration.
4. Restore it into an isolated disposable target, never over production.
5. Confirm migration history with `npx supabase@2.111.0 migration list` against the restored target.
6. Point `TEST_DATABASE_URL` only at the disposable restored target and run:

   ```powershell
   go -C services/api test ./internal/store -run '^TestPostgresStore' -count=1
   ```

7. Run the authenticated privacy smoke tests from [DEPLOYMENT.md](DEPLOYMENT.md).
8. Record backup identifier/time, restore target, operator, start/end times, test evidence, gaps, and target destruction.

The gate remains open until a real restore succeeds. A configured backup without a restore drill is not sufficient evidence.

## After The Incident

- Confirm the released image/configuration and migration state.
- Confirm no temporary access, credentials, test accounts, or restored databases remain.
- Reconcile safety and deletion queues affected during the incident.
- Write a private timeline, root cause, user impact, data impact, corrective actions, owners, and verification evidence.
- Update this runbook only with procedures that were actually validated.