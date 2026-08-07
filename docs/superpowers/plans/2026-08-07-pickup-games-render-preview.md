# Pickup Games Render Preview Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Define, validate, and document a fail-closed Render preview API, then connect EAS preview only after the hosted endpoint passes the production-auth and privacy gates.

**Architecture:** A root Render Blueprint creates one Ohio `starter` Docker web service from `services/api` and prompts for all environment-specific values. GitHub CI validates the Blueprint against Render's current schema before building the same Docker context. Cloud provisioning and EAS environment changes remain a final credential-gated task with recorded evidence and no production promotion.

**Tech Stack:** Render Blueprint, Docker, Go 1.25.12, Supabase PostgreSQL/Auth, GitHub Actions, `check-jsonschema` 0.37.4, EAS CLI 21.5.0, PowerShell 5.1.

## Global Constraints

- Use the current Supabase project only for disposable preview/testing data.
- Keep `APP_ENV=production` and `ALLOW_DEMO_AUTH=false` on Render.
- Never commit, print, or route database credentials, bearer tokens, provider tokens, or full database URLs through chat.
- Never set `TRUSTED_PROXY_CIDRS` to `0.0.0.0/0`, `::/0`, a public client network, or an unverified guess.
- Do not add a Render database, automatic migration hook, PR preview environment, or production EAS value.
- Preserve migration `202608020001_initial_schema` and its reviewed SQL hash.
- EAS preview may be configured only after hosted health, auth, CORS, proxy, and privacy checks pass.

---

### Task 1: Render Blueprint And CI Contract

**Files:**
- Create: `render.yaml`
- Modify: `.github/workflows/ci.yml`

**Interfaces:**
- Consumes: `services/api/Dockerfile`, `GET /healthz`, and the production environment contract in `services/api/internal/config/config.go`.
- Produces: one schema-valid `pickup-games-api-preview` Docker web service and a recurring credential-free Blueprint validation gate.

- [ ] **Step 1: Add the failing CI validation step**

Add this step to the `api-image` job after checkout and before the Docker build:

```yaml
      - name: Validate Render Blueprint
        run: >-
          pipx run --spec check-jsonschema==0.37.4
          check-jsonschema
          --schemafile https://render.com/schema/render.yaml.json
          render.yaml
```

- [ ] **Step 2: Run the validator to verify the missing Blueprint fails**

Run from the repository root:

```powershell
pipx run --spec check-jsonschema==0.37.4 check-jsonschema --schemafile https://render.com/schema/render.yaml.json render.yaml
```

Expected: non-zero exit because `render.yaml` does not exist.

- [ ] **Step 3: Add the minimal Blueprint**

Create `render.yaml` with this exact service contract:

```yaml
# yaml-language-server: $schema=https://render.com/schema/render.yaml.json
services:
  - type: web
    name: pickup-games-api-preview
    runtime: docker
    plan: starter
    region: ohio
    dockerfilePath: ./services/api/Dockerfile
    dockerContext: ./services/api
    healthCheckPath: /healthz
    autoDeployTrigger: checksPass
    numInstances: 1
    maxShutdownDelaySeconds: 30
    buildFilter:
      paths:
        - render.yaml
        - services/api/**
    envVars:
      - key: APP_ENV
        value: production
      - key: ALLOW_DEMO_AUTH
        value: "false"
      - key: API_ADDRESS
        value: :10000
      - key: SUPABASE_JWT_AUDIENCE
        value: authenticated
      - key: DATABASE_URL
        sync: false
      - key: SUPABASE_URL
        sync: false
      - key: ALLOWED_ORIGINS
        sync: false
      - key: TRUSTED_PROXY_CIDRS
        sync: false
```

Do not add `previews`, `preDeployCommand`, `databases`, `branch`, hardcoded project URLs, or credential values.

- [ ] **Step 4: Run focused Blueprint and API boundary checks**

Run:

```powershell
pipx run --spec check-jsonschema==0.37.4 check-jsonschema --schemafile https://render.com/schema/render.yaml.json render.yaml
go -C services/api test ./internal/config -run '^TestLoad' -count=1
go -C services/api test ./internal/httpapi -run '^Test(Health|TrustedProxy|UntrustedPeer|CORS)' -count=1
```

Expected: schema validation reports `ok`; both Go commands pass.

- [ ] **Step 5: Build the configured Docker context**

Run:

```powershell
docker build --tag pickup-games-api:render-preview services/api
```

Expected: the pinned multi-stage image builds successfully.

- [ ] **Step 6: Check the changes for accidental credentials and formatting errors**

Run:

```powershell
git diff --check
git diff -- render.yaml .github/workflows/ci.yml
```

Confirm that only environment variable names and non-secret invariants appear.

- [ ] **Step 7: Commit the Blueprint contract**

```powershell
git add render.yaml .github/workflows/ci.yml
git commit -m "ci: validate Render preview blueprint"
```

---

### Task 2: Render Operations And Evidence Gates

**Files:**
- Modify: `docs/DEPLOYMENT.md`
- Modify: `docs/RUNBOOK.md`

**Interfaces:**
- Consumes: the Task 1 Blueprint and the existing provider-neutral release process.
- Produces: an exact initial provisioning sequence, a proxy-verification stop condition, hosted smoke checks, rollback steps, and a release evidence record.

- [ ] **Step 1: Add the Render preview deployment procedure**

In `docs/DEPLOYMENT.md`, add a `## Render Preview` section immediately before `## EAS Environments And Builds`. It must state:

1. The current project `oaftwhkrkkxcsiggiyfs` is disposable preview infrastructure, not production.
2. Create a GitHub-linked Render Blueprint from `render.yaml`; do not enable PR previews.
3. Enter `DATABASE_URL`, `SUPABASE_URL`, `ALLOWED_ORIGINS`, and `TRUSTED_PROXY_CIDRS` directly in Render.
4. Use a dedicated login that inherits only `service_role`; never use `/cli/login-role` or the provider master login.
5. Obtain the running service's socket peer network from authoritative Render support or controlled deployment evidence. Narrow it to the smallest CIDR, verify Render sanitizes `X-Forwarded-For`, then set `TRUSTED_PROXY_CIDRS`.
6. Stop before EAS if the proxy network cannot be verified without a catch-all CIDR.
7. Record the Git commit, Render service ID, deploy ID, endpoint origin, database login name, proxy evidence source, smoke-test result, and rollback deploy ID without recording secrets.

Include this credential-free validation command:

```powershell
pipx run --spec check-jsonschema==0.37.4 check-jsonschema --schemafile https://render.com/schema/render.yaml.json render.yaml
```

- [ ] **Step 2: Add Render-specific response and rollback instructions**

In `docs/RUNBOOK.md`, add a `## Render Preview Operations` section before `## After The Incident`. Include these exact controls:

- A deploy is healthy only after Render reports `/healthz` passing and hosted smoke tests pass.
- Inspect Events and logs by immutable deploy ID; do not copy environment values or authorization headers.
- For startup failure, verify environment variable names, port `10000`, database reachability, and JWKS reachability without printing values.
- For widespread 429s, compare the observed socket peer to `TRUSTED_PROXY_CIDRS`; never broaden to a catch-all network.
- Roll back with Render's `Rollback` action to the recorded healthy deploy, then repeat health, unauthenticated, CORS, and authenticated checks.
- Revoke the dedicated preview database login before deleting the Render service.

Add an unchecked evidence checklist for service/deploy identifiers, proxy evidence, health, auth rejection, valid JWT subject, CORS denial, rate-limit isolation, protected-data checks, log review, rollback target, and EAS handoff.

- [ ] **Step 3: Validate documentation commands and boundaries**

Run:

```powershell
Select-String -Path docs/DEPLOYMENT.md,docs/RUNBOOK.md -Pattern '0\.0\.0\.0/0|::/0|cli/login-role|TRUSTED_PROXY_CIDRS|EAS' -Context 1,1
git diff --check
```

Expected: catch-all CIDRs and `/cli/login-role` appear only in explicit prohibitions; EAS remains gated on hosted verification.

- [ ] **Step 4: Commit the operations contract**

```powershell
git add docs/DEPLOYMENT.md docs/RUNBOOK.md
git commit -m "docs: add Render preview operations"
```

---

### Task 3: Credential-Gated Deploy And EAS Handoff

**Files:**
- Modify after successful hosted verification: `docs/DEPLOYMENT.md`
- Do not modify: `apps/mobile/eas.json`

**Interfaces:**
- Consumes: a Render workspace, the Task 1 Blueprint, a dedicated preview database login, an authoritative proxy CIDR, and preview Supabase public client values.
- Produces: a verified Render HTTPS endpoint, recorded deployment evidence, and EAS `preview` environment values. EAS `production` remains unchanged.

- [ ] **Step 1: Enforce the external preconditions**

Proceed only when all of these exist outside source control:

- a Render workspace with GitHub access and permission to create the `starter` service;
- the dedicated preview database login entered directly into Render;
- authoritative or controlled evidence for the Render proxy socket-peer CIDR;
- the preview Supabase URL and public anon/publishable key;
- two controlled preview accounts for viewer-boundary tests.

If any precondition is absent, leave Task 3 unchecked and do not weaken configuration.

- [ ] **Step 2: Validate and deploy the exact committed Blueprint**

After authenticating the Render CLI without exposing its token, run:

```powershell
render blueprints validate render.yaml --workspace $env:RENDER_WORKSPACE_ID
```

Create or sync the Blueprint in Render, enter the four prompted values directly, and wait for the commit checks and `/healthz` deployment check. Record the service ID, deploy ID, commit SHA, endpoint origin, and prior healthy deploy ID in the Render Preview evidence section of `docs/DEPLOYMENT.md`.

- [ ] **Step 3: Run credential-free hosted edge checks**

Set `API_URL` to the exact HTTPS Render origin, then run:

```powershell
$health = Invoke-RestMethod "$env:API_URL/healthz"
if ($health.status -ne "ok") { throw "API health check failed" }

try {
  Invoke-WebRequest "$env:API_URL/v1/events" -ErrorAction Stop
  throw "Protected route accepted an unauthenticated request"
} catch {
  if ($_.Exception.Response.StatusCode.value__ -ne 401) { throw }
}

$denied = Invoke-WebRequest "$env:API_URL/v1/events" -Method Options -Headers @{
  Origin = "https://unapproved.invalid"
  "Access-Control-Request-Method" = "GET"
  "Access-Control-Request-Headers" = "Authorization"
}
if ($denied.Headers["Access-Control-Allow-Origin"]) { throw "Unapproved origin received CORS authorization" }
```

Expected: health is `ok`, the protected request is 401, and the unapproved origin receives no CORS authorization.

- [ ] **Step 4: Run authenticated proxy and privacy checks**

Using private tooling that does not persist bearer tokens, verify:

- a valid preview Supabase token resolves its own subject;
- malformed and expired tokens return 401;
- two client IPs behind Render receive independent IP rate-limit buckets;
- unrelated users cannot see exact addresses or private chat;
- confirmed members and hosts see only authorized protected data;
- blocked pairs cannot discover, join, or exchange chat;
- Render logs contain request IDs but no bearer tokens, database URLs, exact addresses, chat bodies, or report bodies.

If rate-limit isolation fails, stop. Re-measure the socket peer and proxy chain; do not broaden trust.

- [ ] **Step 5: Configure only the EAS preview environment**

After Steps 3 and 4 pass, run from `apps/mobile`:

```powershell
npx eas-cli@21.5.0 env:set --name EXPO_PUBLIC_APP_ENV --value production --environment preview --visibility plaintext
npx eas-cli@21.5.0 env:set --name EXPO_PUBLIC_API_URL --value $env:API_URL --environment preview --visibility plaintext
npx eas-cli@21.5.0 env:set --name EXPO_PUBLIC_SUPABASE_URL --value $env:PREVIEW_SUPABASE_URL --environment preview --visibility plaintext
npx eas-cli@21.5.0 env:set --name EXPO_PUBLIC_SUPABASE_ANON_KEY --value $env:PREVIEW_SUPABASE_ANON_KEY --environment preview --visibility plaintext
npx eas-cli@21.5.0 env:list --environment preview
npx eas-cli@21.5.0 config --platform android --profile preview
```

Confirm names and resolved app configuration without including values in release notes. Do not run any `--environment production` command.

- [ ] **Step 6: Build and smoke-test the preview client**

Run from `apps/mobile` at the committed deploy SHA:

```powershell
npx eas-cli@21.5.0 build --platform all --profile preview
```

Install the internal builds and repeat sign-in, discovery, host/join/manage, exact-address, chat/block, offline mutation, session expiry, and account-request checks. Record EAS build URLs and pass/fail evidence in `docs/DEPLOYMENT.md`.

- [ ] **Step 7: Commit only the evidence record**

```powershell
git add docs/DEPLOYMENT.md
git commit -m "docs: record Render preview verification"
```

Do not commit environment exports, logs containing sensitive values, or generated credential files.

---

## Final Verification

Run from the repository root after all available tasks:

```powershell
pipx run --spec check-jsonschema==0.37.4 check-jsonschema --schemafile https://render.com/schema/render.yaml.json render.yaml
go -C services/api test ./... -count=1
go -C services/api vet ./...
docker compose config
docker build --tag pickup-games-api:render-preview services/api
git diff --check
git status --short
```

Task 3 may remain open when cloud credentials or authoritative proxy evidence are unavailable. That is a secure external gate, not a reason to substitute demo auth, memory storage, guessed CIDRs, or production data.