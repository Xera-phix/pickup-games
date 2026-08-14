# Pickup Games

Pickup Games is an Expo app and Go API for finding and hosting nearby board-game tables. It runs with deterministic demo data or a zero-configuration in-memory API, and includes a Supabase/PostgreSQL production persistence path.

**Recruiter demo:** [Open Pickup Games](https://xera-phix.github.io/pickup-games/)

The public web demo uses deterministic on-device data. It requires no account, stores no real user data, and is rebuilt from `main` by the [Recruiter demo workflow](.github/workflows/pages.yml).

## Architecture

```text
Expo (web/iOS/Android)
	-> ApiClient
		 -> DemoApiClient (no API URL)
		 -> HttpApiClient -> Go HTTP API -> Store
																			-> MemoryStore (default)
																			-> PostgresStore (DATABASE_URL)
```

- `apps/mobile`: Expo Router client with its own npm lockfile.
- `services/api`: Go 1.25.13 HTTP service and Store implementations.
- `supabase/migrations`: Supabase schema, constraints, indexes, grants, and RLS.
- `docker-compose.yml`: API-only local container stack. It deliberately does not label ordinary PostgreSQL as Supabase.

## Prerequisites

- Node.js 20 or newer and npm.
- Go 1.25.13 or newer for local API development.
- Docker Desktop or Docker Engine with Compose for container use.
- A Supabase project and Supabase CLI only for the production database path.

## Demo Web

Demo mode needs no API or cloud account. It is enabled only when `EXPO_PUBLIC_APP_ENV` is exactly `demo`; there is no implicit fallback.

Windows PowerShell:

```powershell
Set-Location apps/mobile
npm ci
$env:EXPO_PUBLIC_APP_ENV = "demo"
npm run web
```

macOS/Linux:

```bash
cd apps/mobile
npm ci
EXPO_PUBLIC_APP_ENV=demo npm run web
```

To build and preview the static demo without relying on shell-specific environment syntax:

```bash
cd apps/mobile
npm run export:web:demo
npx serve dist
```

The demo export clears Metro's transform cache before bundling so a previous development or production build cannot reuse JavaScript compiled for a different environment.

### Publish The Recruiter Demo

GitHub Pages publishes the demo at <https://xera-phix.github.io/pickup-games/> after each push to `main`. The workflow sets the Expo base path, runs the mobile security and source checks, generates concrete pages for every fixture event, and uploads the static export. It does not deploy the Go API or use Supabase.

For a fork, enable **Settings > Pages > Source > GitHub Actions**, update `EXPO_BASE_URL` in `.github/workflows/pages.yml` to the fork's repository name, and update the demo URL above.

## Go API

With no `DATABASE_URL`, the API starts with `MemoryStore` and seeded Toronto data.

Windows PowerShell:

```powershell
Set-Location services/api
$env:API_ADDRESS = ":8080"
$env:APP_ENV = "development"
$env:ALLOW_DEMO_AUTH = "true"
Remove-Item Env:DATABASE_URL -ErrorAction SilentlyContinue
go run ./cmd/server
```

macOS/Linux:

```bash
cd services/api
APP_ENV=development ALLOW_DEMO_AUTH=true API_ADDRESS=:8080 go run ./cmd/server
```

Check it from another terminal:

```text
GET http://localhost:8080/healthz
```

## Connect Expo To The API

Start the Go API first, then set the public base URL in the mobile-package shell.

Windows PowerShell:

```powershell
Set-Location apps/mobile
$env:EXPO_PUBLIC_APP_ENV = "development"
$env:EXPO_PUBLIC_API_URL = "http://localhost:8080"
npm run web
```

macOS/Linux:

```bash
cd apps/mobile
EXPO_PUBLIC_APP_ENV=development EXPO_PUBLIC_API_URL=http://localhost:8080 npm run web
```

Use `http://10.0.2.2:8080` from the Android emulator. A physical phone must use the development machine's LAN address, for example `http://192.168.1.42:8080`, not `localhost`.

Find the address with `ipconfig` on Windows, `ipconfig getifaddr en0` on macOS, or `hostname -I` on Linux. Keep `API_ADDRESS=:8080`, put both devices on the same network, and allow inbound TCP 8080 through the host firewall. Restart Expo after changing an `EXPO_PUBLIC_*` variable.

For persistent mobile configuration, place `EXPO_PUBLIC_API_URL=...` in `apps/mobile/.env.local`; the root `.env.example` is documentation and Compose input, not an Expo-loaded file from that package directory.

## Supabase Persistence

The migration at [supabase/migrations/202608020001_initial_schema.sql](supabase/migrations/202608020001_initial_schema.sql) targets Supabase's PostgreSQL environment, including its `anon` and `authenticated` roles and `auth.uid()` helper. It is not presented as a vanilla local-PostgreSQL bootstrap.

From the repository root:

```bash
npx supabase@2.111.0 login
npx supabase@2.111.0 link --project-ref YOUR_PROJECT_REF
npx supabase@2.111.0 db push
```

Required deployment inputs:

- Supabase project reference and database password for migration deployment.
- A server-only PostgreSQL connection/pooler URL as `DATABASE_URL`.
- A public HTTPS API origin as `EXPO_PUBLIC_API_URL` in the Expo build environment.
- Hosting region, domain/TLS, production auth configuration, and allowed CORS origins.

Use the database connection string, not the Supabase project API URL or anon key, for `DATABASE_URL`. Never ship it in Expo code. Once the migration is applied:

Windows PowerShell:

```powershell
Set-Location services/api
$env:DATABASE_URL = "postgresql://..."
go run ./cmd/server
```

macOS/Linux:

```bash
cd services/api
DATABASE_URL='postgresql://...' go run ./cmd/server
```

Production starts only with PostgreSQL, Supabase JWT, exact HTTPS CORS configuration, and `TRUSTED_PROXY_CIDRS` present. It validates bearer tokens against Supabase's remote JWKS endpoint, accepts `X-Forwarded-For` only from those proxy networks, and rejects `X-Demo-User`. Development header auth is available only when `ALLOW_DEMO_AUTH=true`.

## Docker

The default Compose service needs no paid or cloud credentials and uses in-memory persistence:

```bash
docker compose up --build
```

It exposes `http://localhost:8080` and health-checks `/healthz`. To use an already-migrated Supabase database, set `DATABASE_URL` in the shell or a root `.env` before starting Compose. No PostgreSQL container is included because that would not reproduce Supabase Auth roles and RLS helpers.

Stop and remove the container with:

```bash
docker compose down
```

## Tests And Checks

Go API:

```bash
cd services/api
go test ./...
go test -race ./...
```

The race detector may require a supported C toolchain on the host. To run the live persistence contract, apply the migration to a disposable Supabase database and set `TEST_DATABASE_URL` before `go test ./...`. Without it, the live test is skipped while the migration/privacy contract still runs.

Mobile:

```bash
cd apps/mobile
npm ci
npm run check
npm run test:e2e
```

The commands above are the repository interfaces; run results depend on the installed local toolchains and credentials.

## Privacy Boundaries

- Public `events` never stores an exact address. Exact addresses live in `event_private_details` and are omitted from the explicit `public_events` projection.
- The Go store returns an exact address only to the host or a confirmed member. Pending, waitlisted, left, anonymous, and unrelated viewers receive an empty address.
- RLS remains defense in depth; physical separation prevents public event rows from containing exact addresses.
- Supabase client roles have no product-table or policy-helper grants. The app uses Supabase for Auth and sends all product reads and writes through the Go service.
- Event chat requires the host or a confirmed membership. Hosts retain complete event chat history for management and moderation.
- A server database role can bypass client RLS, so the Go authorization checks remain mandatory.

## EAS And TestFlight

The app defines native identifier `com.xeraphix.pickupgames`, initial local build numbers, and environment-bound `preview` and `production` EAS profiles. The owner must confirm the Expo account and permanent identifiers before creating store records, then configure EAS environment values and signing credentials.

From `apps/mobile`, the standard setup flow is:

```bash
npx eas-cli@21.5.0 login
npx eas-cli@21.5.0 whoami
npx eas-cli@21.5.0 env:list --environment production
npx eas-cli@21.5.0 build --platform ios --profile production
npx eas-cli@21.5.0 submit --platform ios --id YOUR_REVIEWED_EAS_BUILD_ID
```

TestFlight processing and review happen in App Store Connect after upload. Keep the production runtime and all public URLs on HTTPS. See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md), [docs/RUNBOOK.md](docs/RUNBOOK.md), and [docs/PRIVACY-DATA-MAP.md](docs/PRIVACY-DATA-MAP.md) before building for testers.

## Inexpensive Deployment Options

- Supabase for managed Postgres/Auth, starting on its entry tier and moving up when uptime or quotas require it.
- Fly.io, Render, Railway, or Google Cloud Run for the small Go container; compare sleep behavior, regions, egress, and managed TLS rather than assuming a free tier is permanent.
- Cloudflare Pages, Netlify, or Vercel for the static Expo web export.

Place the API and database in nearby regions, enable backups before real events are stored, and add monitoring before relying on the service for time-sensitive game coordination.