# Privacy Data Map

This map describes the implemented closed-beta code and initial migration. It is not a legal-basis assessment or a retention policy. No automatic retention or account-purge job exists; owner decisions are listed below.

## Visibility Terms

- **Client database access:** the migration grants neither `anon` nor `authenticated` direct access to product tables or policy helper functions. The app uses Supabase for Auth and sends product data through the Go API.
- **Authenticated API:** `/v1/*` requires a valid bearer token in production. Development header auth is allowed only when explicitly enabled outside production.
- **Server/admin:** the API database role and database administrators can bypass client-facing RLS boundaries and must be controlled separately.

## Data Inventory

| Data and fields | Storage | Purpose | Implemented visibility | Implemented deletion/retention behavior |
| --- | --- | --- | --- | --- |
| Auth identity: Supabase user ID, email, identity-provider attributes | Supabase Auth | Email-link, Google, or Apple sign-in; JWT subject used as the product user ID | Managed by Supabase Auth; email is not returned by the Go product API | Controlled by Supabase Auth configuration. App sign-out removes the local session but does not delete the Auth user. Owner must define Auth deletion and retention. |
| Auth metadata: `onboarding_complete` | Supabase Auth user metadata | Gate first-run onboarding | Current signed-in user through the Supabase session | Updated when onboarding completes. Removed only through the owner-defined Auth deletion process. |
| Session: access token, refresh token, expiry and associated session/user object | Device `AsyncStorage` through Supabase Auth; token sent transiently as `Authorization: Bearer` | Persist and refresh production sessions; authenticate API requests | Local app and Supabase Auth. API verifies the token and does not log its value | Supabase client clears local session state on sign-out; a 401 clears protected app state before best-effort local sign-out. Provider-side expiry/retention is owner-controlled. |
| Profile: `id`, `display_name`, `neighborhood`, `bio`, `games_played`, `games_hosted`, `reliability_percent`, `late_cancellations`, `no_shows`, `created_at`, `updated_at` | `public.profiles` | Identity, discovery context, host/member summaries, reliability context | No direct client grant. The API returns the current user's full profile and selected identity/reliability fields in event or membership views | No automatic expiry. A profile delete cascades some related rows but is restricted by hosted events, authored messages, and recorded attendance. No implemented account purge resolves those references. |
| Event public fields: `id`, `host_id`, `game`, `title`, `description`, `image_key`, `starts_at`, `duration_minutes`, `neighborhood`, `venue_name`, `distance_km`, `capacity`, `confirmed_count`, `admission_policy`, `difficulty`, `teaching_level`, `status`, `created_at`, `updated_at` | `public.events`; safe projection in `public.public_events` | Discover, host, join, and manage game sessions | No direct client grant. Authenticated API reads exclude cancelled events and events with a reciprocal block between the viewer and a confirmed participant. Exact address is not in this table | Cancellation changes `status`; it does not delete the row. No automatic expiry. Deleting an event cascades private details, memberships, messages, attendance, and feedback, but no API event-delete route exists. |
| Exact address: `event_id`, `exact_address`, `created_at`, `updated_at` | Physically separate `public.event_private_details` | Give the host and confirmed players the meeting location | No direct client grant. The API applies confirmed-membership and participant-block rules before returning an event | Retained with the event. Cascades only if the event is deleted; cancellation alone retains it. Owner must set retention for completed/cancelled events. |
| Membership: `event_id`, `user_id`, `state`, `joined_at`, `updated_at` | `public.memberships` | Pending/confirmed/waitlisted/declined/left workflow and capacity | No direct client grant. The API exposes a viewer's own state and exposes the event membership list to the host | State changes are retained. Rows cascade on event deletion or profile deletion, subject to other profile restrictions. No automatic expiry. |
| Message: `id`, `event_id`, `author_id`, `body`, `created_at` | `public.messages` | Confirmed event chat | No direct client grant. API read requires the host or a confirmed member with no participant conflict; the host retains complete history for management and moderation | Retained with the event. Event deletion cascades messages. Profile deletion is restricted while authored messages remain. No message-delete route or retention job exists. |
| Block: `blocker_id`, `blocked_id`, `created_at` | `public.blocks` | Hide reciprocal discovery and prevent join/chat interaction | No direct client grant. The API returns only the current user's block list; server/admin can access all rows | Unblock deletes the row immediately. Profile deletion cascades related block rows. |
| Conduct report: `id`, `reporter_id`, `reported_user_id`, optional `event_id`, `category`, `details`, `status`, `created_at`, `updated_at` | `public.reports` | Private safety review | No client table grant or read policy. Authenticated API accepts a report and returns receipt metadata; `details` is excluded from JSON. Server/admin can access details | No automated review, purge, or retention period. Deleting a reporter profile cascades reports; deleting a reported profile or event sets that reference to null where allowed. Owner must define moderation access and retention. |
| Preferences: `user_id`, `radius_km`, `push_reminders`, `email_summaries`, `reminder_minutes`, `created_at`, `updated_at` | `public.preferences` | Discovery radius and reserved reminder preferences | No direct client grant. API read is limited to the current user | Retained until profile deletion. Push/email delivery is disabled in this beta and no delivery provider consumes these flags. |
| Account-deletion request: `id`, `user_id`, `status`, `requested_at`, `updated_at` | `public.account_deletion_requests` | Record a user's request and processing state | No direct client grant. API read is limited to the requester; server/admin can process | Repeated requests are idempotent. The implementation records `pending`; it does not delete product data or the Supabase Auth user. Row cascades if a profile is eventually deleted. |
| Attendance: `id`, `event_id`, `user_id`, `recorded_by`, `status`, `created_at`, `updated_at` | `public.attendance` | Reserved schema for attended/late/no-show/excused reliability input | No direct client grant and no current API route or app collection flow | Not currently collected through the product UI/API. If activated, event/profile foreign keys govern deletion and an owner-approved retention policy is required first. |
| Feedback: `id`, `event_id`, `author_id`, `subject_id`, `rating`, `body`, `created_at`, `updated_at` | `public.feedback` | Reserved schema for private post-event feedback | No client grant/read policy and no current API route or app collection flow | Not currently collected. If activated, event/profile deletion cascades rows and an owner-approved retention/moderation policy is required first. |
| API request metadata: request ID, method, URL path, status, response bytes, duration | API structured logs; retention belongs to selected host | Reliability, incident correlation, abuse diagnosis | Hosting/logging operators. Paths may contain event or user identifiers. Bodies, bearer tokens, subject, and remote IP are not intentionally logged by application middleware | Code defines no log sink or retention. Owner must configure access, redaction, location, and retention at the host. |
| Rate-limit keys: remote IP and authenticated subject | API process memory | Enforce per-IP and per-subject limits | API process only | Not persisted by application code. Entries are process-local and may be evicted; no durable history is created. Host/proxy logs are outside this code and must be mapped separately. |
| Demo records and product query cache | Client memory; API `MemoryStore` process memory in development | Deterministic demos and local development | Local process/user | Lost when the process/cache is cleared. Demo mode must not be used as a production fallback. |
| Backup copies | Owner-selected database backup system, not configured here | Disaster recovery | Owner/provider administrators under future access policy | No mechanism, retention, or deletion propagation is configured. The owner must map backup retention and how completed deletions age out of backups. |
| Future support/security submissions | Owner-selected private channels, not configured here | Tester support and vulnerability handling | Future authorized operators | Channel, fields, retention, and deletion behavior must be added to this map before collection starts. |

## Enforced Boundaries

- Exact addresses are absent from `events` and `public_events` and live in a separate relation.
- Event details, discovery, joins, approvals, exact-address access, and chat apply reciprocal confirmed-participant block checks in the stores; schema RLS remains defense in depth.
- Report details have no client grants and are omitted from API receipts.
- Feedback and reports have no direct client read policy or table grant.
- Product tables and policy helper functions have no direct Supabase client grants; all product reads and writes remain behind the Go API.
- API responses set `Cache-Control: no-store` on `/v1/*`.
- Request bodies are limited to 1 MiB by default.
- A server database role can bypass RLS, so service credentials and handler/store authorization remain security boundaries.

## Account Deletion Gap

The current workflow is a request ledger, not deletion. A complete owner-approved implementation must decide and verify:

- deletion or anonymization of profile fields and public host history;
- treatment of hosted events and exact addresses;
- authored messages and attendance recorded by the user, whose foreign keys currently restrict profile deletion;
- memberships, blocks, feedback, reports, and report evidence required for safety;
- Supabase Auth user/session deletion;
- request-ledger retention after completion;
- log, support, and security-record handling; and
- propagation into backups after the approved backup retention window.

Do not tell a user their account is deleted merely because the request status is `pending`.

## Owner Decisions Before Beta

- [ ] Approve purpose and retention for every active row above.
- [x] Expose no product-table rows or policy helper functions to anonymous database clients.
- [ ] Define the legal basis and privacy notice outside this engineering map.
- [ ] Implement and test the account purge/anonymization procedure.
- [ ] Define moderation access, report retention, and evidence preservation.
- [ ] Configure host log redaction, access, region, and retention.
- [ ] Configure backup retention and document deletion propagation.
- [ ] Map selected support/security channels before they collect data.
- [ ] Re-run the two-account privacy smoke test and live PostgreSQL contract after any policy change.