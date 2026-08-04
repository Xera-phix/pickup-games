# Pickup Games MVP Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a runnable Expo mobile/web app, Go policy API, and Supabase schema for the complete Pickup Games Toronto beta loop.

**Architecture:** A TypeScript Expo Router client consumes a narrow API interface and can fall back to deterministic demo data. A Go HTTP service owns all seat, privacy, and chat policy behind a repository interface; memory and Postgres implementations share the same contract. Supabase migrations provide the production data and security shape without making credentials a local-development prerequisite.

**Tech Stack:** Expo, React Native, Expo Router, TypeScript, TanStack Query, Jest Expo, Go standard library, pgx, Supabase Postgres, Playwright.

## Global Constraints

- Preserve the Games, Messages, Profile, and Settings bottom tabs from the approved workshop.
- Use the exact OKLCH tokens and type roles in `DESIGN.md`.
- Public discovery never returns an exact address; only hosts and confirmed attendees can receive it.
- Each event chooses `instant` or `approval` admission.
- Public reputation is attendance reliability; would-play-again and conduct feedback remain private.
- Local startup requires no paid service or cloud credential.
- Keep 44-point touch targets, reduced-motion support, accessible names, and WCAG 2.2 AA-equivalent contrast.
- Do not add payments, social feeds, clubs, tournaments, venue management, or recommendation algorithms.

---

### Task 1: Monorepo Foundation And Shared Domain

**Files:**
- Create: `package.json`, `.gitignore`, `.env.example`
- Create: `apps/mobile/**` through Create Expo App
- Create: `apps/mobile/src/domain/models.ts`
- Create: `apps/mobile/src/domain/events.ts`
- Test: `apps/mobile/src/domain/events.test.ts`

**Interfaces:**
- Produces: `GameEvent`, `MembershipState`, `AdmissionPolicy`, `EventFilters`, `filterEvents(events, filters, now)`, `formatEventWindow(event)`, and `canRevealAddress(event, viewerId)`.

- [ ] **Step 1: Scaffold configuration and install dependencies**

Run Create Expo App in `apps/mobile`, add Expo Router, TanStack Query, Lucide React Native, Expo Google Fonts, Async Storage, Jest Expo, React Native Testing Library, and root workspace scripts.

- [ ] **Step 2: Write failing domain tests**

```ts
expect(filterEvents(events, { maxDurationMinutes: 120 }, now).map((event) => event.id)).toEqual(["wingspan"]);
expect(canRevealAddress(event, "stranger")).toBe(false);
expect(canRevealAddress(event, event.host.id)).toBe(true);
expect(formatEventWindow(event)).toContain("Ends 8:30 PM");
```

- [ ] **Step 3: Run the focused test and verify RED**

Run: `npm --workspace apps/mobile test -- src/domain/events.test.ts --runInBand`
Expected: FAIL because `events.ts` exports do not exist.

- [ ] **Step 4: Implement the minimal domain functions and verify GREEN**

Run the same command and require all assertions to pass before adding UI code.

### Task 2: Go Policy API

**Files:**
- Create: `services/api/go.mod`
- Create: `services/api/cmd/server/main.go`
- Create: `services/api/internal/domain/models.go`
- Create: `services/api/internal/store/store.go`
- Create: `services/api/internal/store/memory.go`
- Create: `services/api/internal/httpapi/router.go`
- Create: `services/api/internal/httpapi/handlers.go`
- Test: `services/api/internal/httpapi/handlers_test.go`

**Interfaces:**
- Consumes: the data states and privacy decisions from the spec.
- Produces: the `/healthz` and `/v1` JSON API, `Store` interface, and deterministic Toronto seed records.

- [ ] **Step 1: Write failing HTTP tests**

```go
func TestPublicEventHidesExactAddress(t *testing.T) {}
func TestInstantJoinConfirmsAndConsumesSeat(t *testing.T) {}
func TestApprovalJoinCreatesPendingRequest(t *testing.T) {}
func TestFullEventCreatesWaitlistMembership(t *testing.T) {}
func TestChatRejectsUnconfirmedPlayer(t *testing.T) {}
```

- [ ] **Step 2: Run tests and verify RED**

Run: `go test ./internal/httpapi -run 'Test(Public|Instant|Approval|Full|Chat)'`
Expected: FAIL because the router and handlers are absent.

- [ ] **Step 3: Implement store and handlers**

Use `net/http` routing, typed JSON helpers, stable error codes, a mutex-protected atomic membership transition, and viewer-aware event serialization.

- [ ] **Step 4: Verify focused and full Go suites GREEN**

Run: `go test ./... -race`

### Task 3: API Client, Demo Fallback, And App Shell

**Files:**
- Create: `apps/mobile/src/api/types.ts`
- Create: `apps/mobile/src/api/httpClient.ts`
- Create: `apps/mobile/src/api/demoClient.ts`
- Create: `apps/mobile/src/api/provider.tsx`
- Create: `apps/mobile/src/fixtures/toronto.ts`
- Create: `apps/mobile/src/components/brand/PickupMark.tsx`
- Create: `apps/mobile/src/components/navigation/AppTabs.tsx`
- Modify: `apps/mobile/app/_layout.tsx`
- Create: `apps/mobile/app/(tabs)/_layout.tsx`
- Test: `apps/mobile/src/api/demoClient.test.ts`

**Interfaces:**
- Consumes: `GameEvent` and API response types.
- Produces: `ApiClient`, query provider, mutation invalidation, demo-mode banner state, and accessible tab navigation.

- [ ] **Step 1: Write failing demo-client tests**

```ts
await expect(client.listEvents()).resolves.toHaveLength(6);
await expect(client.joinEvent("wingspan", "instant")).resolves.toMatchObject({ membershipState: "confirmed" });
await expect(client.joinEvent("ark-nova", "approval")).resolves.toMatchObject({ membershipState: "pending" });
```

- [ ] **Step 2: Verify RED, implement minimal clients, then verify GREEN**

Run: `npm --workspace apps/mobile test -- src/api/demoClient.test.ts --runInBand` before and after implementation.

- [ ] **Step 3: Install the root providers and tabs**

Load Bricolage Grotesque and Instrument Sans, safe areas, query state, and the four approved tab routes. Keep the splash screen visible until fonts initialize.

- [ ] **Step 4: Typecheck the app shell**

Run: `npm --workspace apps/mobile run typecheck`.

### Task 4: Discovery And Event Commitment

**Files:**
- Create: `apps/mobile/src/theme/tokens.ts`
- Create: `apps/mobile/src/components/EventCard.tsx`
- Create: `apps/mobile/src/components/SearchAndFilters.tsx`
- Create: `apps/mobile/src/components/StateNotice.tsx`
- Create: `apps/mobile/app/(tabs)/index.tsx`
- Create: `apps/mobile/app/event/[id].tsx`
- Create: `apps/mobile/app/filters.tsx`
- Test: `apps/mobile/src/components/EventCard.test.tsx`
- Test: `apps/mobile/src/components/SearchAndFilters.test.tsx`

**Interfaces:**
- Consumes: query provider and event-domain helpers.
- Produces: searchable event feed, filter sheet, detail screen, join/request/waitlist/leave states, and protected-location rendering.

- [ ] **Step 1: Write failing component tests**

```tsx
expect(getByText("Tonight, 7:00 PM")).toBeTruthy();
expect(getByText("Ends 8:30 PM")).toBeTruthy();
expect(queryByText("600 Bloor St W")).toBeNull();
fireEvent.press(getByRole("button", { name: "Join game" }));
```

- [ ] **Step 2: Verify RED and build the discovery components**

Run the two focused test files, implement only the behavior they require, and rerun to GREEN.

- [ ] **Step 3: Build event detail and commitment state**

Show exact location and chat action only after confirmed membership. Use "Request a seat" for approval events and "Join waitlist" at capacity.

- [ ] **Step 4: Verify tests and typecheck**

Run component tests and `npm --workspace apps/mobile run typecheck`.

### Task 5: Hosting, Messaging, Profile, And Settings

**Files:**
- Create: `apps/mobile/app/host.tsx`
- Create: `apps/mobile/app/chat/[eventId].tsx`
- Create: `apps/mobile/app/(tabs)/messages.tsx`
- Create: `apps/mobile/app/(tabs)/profile.tsx`
- Create: `apps/mobile/app/(tabs)/settings.tsx`
- Create: `apps/mobile/src/components/forms/FormField.tsx`
- Create: `apps/mobile/src/domain/validation.ts`
- Test: `apps/mobile/src/domain/validation.test.ts`
- Test: `apps/mobile/src/components/forms/FormField.test.tsx`

**Interfaces:**
- Consumes: `ApiClient` mutations and shared visual primitives.
- Produces: validated host form, event chat, conversation list, reliability profile, preferences, loading/error/empty/success states.

- [ ] **Step 1: Write and run failing validation tests**

```ts
expect(validateHostEvent({ game: "", capacity: 1 })).toMatchObject({ game: "Choose a game.", capacity: "Capacity must be at least 2." });
```

- [ ] **Step 2: Implement validation and form controls to GREEN**

Preserve values after API errors and move accessibility focus to the first invalid field.

- [ ] **Step 3: Implement the four workflow surfaces**

Use real Toronto fixture content, working local mutations, reliable empty states, and navigation to event details or chat.

- [ ] **Step 4: Verify focused tests and full frontend suite**

Run: `npm --workspace apps/mobile test -- --runInBand`.

### Task 6: Supabase Persistence And Deployment Assets

**Files:**
- Create: `supabase/migrations/202608020001_initial_schema.sql`
- Create: `services/api/internal/store/postgres.go`
- Test: `services/api/internal/store/postgres_test.go`
- Create: `services/api/Dockerfile`
- Create: `docker-compose.yml`
- Modify: `.env.example`
- Modify: `README.md`

**Interfaces:**
- Consumes: `Store` and API domain models.
- Produces: Supabase-compatible schema/RLS, pgx-backed store, container build, local startup instructions, and documented deployment inputs.

- [ ] **Step 1: Write a failing store contract test**

Run the same membership and privacy contract against `MemoryStore`; gate Postgres integration with `TEST_DATABASE_URL` while keeping schema parsing testable without credentials.

- [ ] **Step 2: Implement migration and Postgres store**

Use transactions plus row locking for capacity changes. Enable RLS for client-readable profile/event projections while all protected writes continue through Go.

- [ ] **Step 3: Verify Go tests and container build**

Run: `go test ./... -race` and `docker build -t pickup-games-api services/api` when Docker is available.

### Task 7: Browser Integration And Quality Gate

**Files:**
- Create: `apps/mobile/playwright.config.ts`
- Create: `apps/mobile/e2e/pickup-games.spec.ts`
- Modify: `README.md`

**Interfaces:**
- Consumes: the completed web app and API.
- Produces: critical-flow browser evidence and documented commands for web, iPhone device testing, TestFlight, and Supabase setup.

- [ ] **Step 1: Write critical-flow Playwright tests**

```ts
await page.getByPlaceholder("Game, neighborhood, or host").fill("Wingspan");
await expect(page.getByText("Wingspan at Snakes & Lattes")).toBeVisible();
await page.getByText("Wingspan at Snakes & Lattes").click();
await page.getByRole("button", { name: "Join game" }).click();
await expect(page.getByText("You're in")).toBeVisible();
```

- [ ] **Step 2: Run and verify the mobile viewport**

Run at 390 by 844 and assert no horizontal document overflow, accessible tab labels, working host creation, and commitment-state changes.

- [ ] **Step 3: Inspect desktop and mobile screenshots**

Read screenshots at 390 by 844 and 1280 by 900, compare against `DESIGN.md`, repair material hierarchy, overlap, overflow, contrast, or state defects, then rerun.

- [ ] **Step 4: Run the final gate**

Run frontend tests, frontend typecheck, Expo web export, Go tests with race detection, API container build when available, and Playwright. Only report completion from fresh zero-exit results.