# Pickup Games MVP Design

## Status

Approved for implementation from the Lavish product workshop on 2026-08-02. This document makes the workshop decisions durable and resolves its final open reputation question with the recommended option.

## Goal

Ship a runnable, mobile-first Toronto beta candidate that proves the complete loop: discover a nearby board game, confirm a seat safely, coordinate in event chat, attend, and leave reliability feedback. It must run in a browser today and remain an Expo React Native codebase suitable for iOS TestFlight.

## Product Scope

### Players can

- Use a seeded local demo identity or sign in through Supabase when configured.
- Browse Toronto events ordered by time and distance.
- Search by game, neighborhood, venue summary, or host.
- Filter by date window, maximum duration, difficulty, available seats, and teaching level.
- Inspect event details without seeing a protected exact address.
- Instantly join eligible events or request host approval according to the event policy.
- Leave a confirmed event or join a waitlist when full.
- Read and send messages in confirmed event chat.
- View their upcoming and hosted games, attendance reliability, and private-feedback explanation.
- Update notification and location preferences.

### Hosts can

- Create an event with game, date/time, expected duration, neighborhood, exact address, capacity, difficulty, teaching level, expectations, and admission policy.
- Review pending seat requests and approve or decline them.
- See confirmed attendees and waitlisted players.
- Cancel an event and record attendance outcomes.

### Safety behavior

- Public event payloads expose neighborhood and approximate distance, never exact address.
- Exact location and event chat unlock only for the host and confirmed attendees.
- Profiles show completed games, late cancellations, and confirmed no-shows after sufficient history.
- Post-game "Would play again?" feedback is private; conduct reports are private moderation data.
- Blocking and reporting are available from profiles and event membership surfaces.

## Information Architecture

The persistent tabs are Games, Messages, Profile, and Settings. Hosting is a prominent action from Games rather than a fifth tab. The navigation stack contains Event Details, Host Event, Filter, Event Chat, Attendee Management, and Edit Profile routes.

## Architecture

### Expo client

Expo Router and React Native provide iOS, Android, and web from one TypeScript codebase. The app consumes an `ApiClient` interface. `HttpApiClient` talks to the Go service; `DemoApiClient` provides deterministic offline data if the service is unavailable or `EXPO_PUBLIC_DEMO_MODE=true`.

TanStack Query owns server state and cache invalidation. Small UI preferences use React context. Domain filtering and event-state transitions remain pure functions with unit tests.

### Go service

A Go HTTP service owns capacity, admission, waitlist, address visibility, chat authorization, attendance, and feedback policy. Handlers depend on a `Store` interface. `MemoryStore` makes local development zero-config; `PostgresStore` is selected by `DATABASE_URL` and targets the supplied Supabase migration.

The API uses JSON, `/v1` routes, bearer identity compatible with Supabase access tokens, and a documented `X-Demo-User` development header when auth is not configured. Mutations are idempotent where a repeated mobile request could otherwise duplicate a seat or message.

### Supabase

Supabase provides production Auth, Postgres, Realtime, and Storage. The repository includes SQL migrations and row-level-security policies, but local demo mode does not require a Supabase account. Realtime chat can initially use focused polling through the Go API; adopting Supabase Realtime later does not change the domain contract.

## Core Data

- `profiles`: identity, display name, avatar, neighborhood, bio, accessibility notes, hosting history.
- `events`: host, game metadata, start/end, capacity, admission policy, public neighborhood, protected address, status.
- `memberships`: player, event, state (`pending`, `confirmed`, `waitlisted`, `declined`, `left`), timestamps.
- `messages`: confirmed event chat entries.
- `attendance`: attended, late-cancelled, or no-show outcome.
- `feedback`: private would-play-again response and optional conduct category.
- `blocks` and `reports`: safety boundaries and moderation records.
- `preferences`: push, email, reminder timing, radius, and default area.

## API Contract

- `GET /healthz`
- `GET /v1/bootstrap`
- `GET /v1/events`
- `GET /v1/events/{id}`
- `POST /v1/events`
- `POST /v1/events/{id}/join`
- `POST /v1/events/{id}/leave`
- `POST /v1/events/{id}/requests/{membershipId}/decision`
- `GET /v1/events/{id}/messages`
- `POST /v1/events/{id}/messages`
- `GET /v1/profile`
- `PATCH /v1/profile`
- `GET /v1/preferences`
- `PATCH /v1/preferences`

Errors use `{ "code": "stable_code", "message": "actionable sentence" }`. Capacity-changing operations execute atomically inside the store.

## Error And Offline Behavior

The app begins with stable skeleton geometry. If the API cannot be reached and demo fallback is allowed, it shows a dismissible "Using sample Toronto games" banner and remains fully explorable. Validation errors stay beside the responsible field. Failed mutations preserve user input and offer an explicit retry. Empty searches show which filters to clear. Full events offer waitlisting rather than a dead end.

## Testing

- TypeScript unit tests cover filtering, duration/end-time display, exact-location visibility, and admission-state copy.
- React Native component tests cover event cards, filters, join/request states, form validation, and tab accessibility.
- Go unit and HTTP tests cover public serialization, capacity races, instant admission, approval, waitlisting, chat authorization, and validation.
- A Playwright browser pass checks mobile and desktop layouts, critical navigation, host creation, and join flows against the running Expo Web app.

## Delivery Boundaries

The first implementation includes a complete local demo and production-shaped Supabase assets. It does not include payments, ticketing, subscriptions, clubs, tournaments, venue management, identity verification vendors, algorithmic recommendations, nationwide discovery, or App Store submission. Apple Developer credentials, Supabase credentials, push certificates, and a production map-provider key remain deployment inputs rather than source-code requirements.