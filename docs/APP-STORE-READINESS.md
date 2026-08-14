# App Store Release Readiness

This packet prepares Pickup Games for an iPhone App Store candidate without inventing owner credentials, legal decisions, or production services. A passing repository preflight is necessary but is not approval to submit.

## Candidate Metadata

| Field | Draft |
| --- | --- |
| Name | Pickup Games |
| Subtitle | Find your next game night |
| Primary category | Social Networking |
| Secondary category | Entertainment |
| Keywords | board games,tabletop,meetups,local events,game night,players,Toronto |
| Version | 1.0.0 |
| Bundle ID | `com.xeraphix.pickupgames` |
| Price | Free; no purchases or subscriptions are implemented |

### Description

Pickup Games helps board game players find welcoming tables nearby, see what a session will be like, and commit with confidence.

Browse upcoming games by time, distance, difficulty, duration, and open seats. Save interesting tables, share plans, get directions, or add a session through your device's calendar editor. Each listing shows the host, venue area, teaching expectations, capacity, and commitment status.

Hosts can publish a table, recover an unfinished listing, approve join requests, manage attendees, and keep confirmed players coordinated in event chat. Exact meeting addresses stay hidden until a player is confirmed.

Built-in safety tools let players block another user, submit a private conduct report, leave a table with confirmation, and initiate account deletion from Account settings.

### Review Notes

- The app has no advertising, purchases, subscriptions, or cross-app tracking.
- The Calendar action opens the operating system's event editor and requests no Calendar or Reminders permission.
- Exact event addresses are available only to the host and confirmed players.
- Blocking is reciprocal for discovery and chat. Conduct reports are private.
- Put reviewer credentials and any one-time sign-in instructions in App Store Connect, never in this repository.
- Keep the production API and authentication provider available for the entire review window.

## Repository Preflight

Run from `apps/mobile`:

```powershell
npm ci
npm run assets:generate
npm run store:check
npm run check
npm run test:e2e
npx --yes eas-cli@21.5.0 config --platform ios --profile production
```

The store preflight verifies the opaque 1024px iOS icon, adaptive Android artwork, splash and favicon sizes, bundle identifier, phone layout, encryption declaration, no-tracking manifest, installed-library required-reason APIs, disabled Android backup, and removed Calendar permissions.

## App Privacy Starting Point

Confirm these answers against the deployed providers and an approved public privacy notice before entering them in App Store Connect. This is an engineering inventory, not legal advice.

| Apple data type | Product data | Linked to identity | Tracking | Purpose |
| --- | --- | --- | --- | --- |
| Contact Info: Name, Email Address | Profile name and Supabase Auth email | Yes | No | App functionality, authentication |
| Identifiers: User ID | Supabase subject and product profile ID | Yes | No | App functionality, security |
| Location: Coarse Location | Manually entered neighborhood and discovery area | Yes | No | App functionality |
| Location: Precise Location | Host-entered exact meeting address | Yes | No | App functionality; confirmed participants only |
| User Content: Other User Content | Event listings, profile bio, chat, blocks, and conduct reports | Yes | No | App functionality, safety |

Do not declare analytics, advertising, contacts, device location, photos, or Calendar data unless the shipped build begins collecting them. The current Calendar flow sends event details only to a user-initiated system editor.

## Blocking Owner Gates

- [ ] Enroll in the paid Apple Developer Program, authenticate EAS, and confirm access to `@lzqpns-team/boardgame-findr`.
- [ ] Confirm `com.xeraphix.pickupgames` is permanent, create the App Store Connect record, then add its real `ascAppId` to the production submit profile.
- [ ] Deploy the production API and Supabase project, configure all production EAS variables, and complete two-account privacy smoke tests.
- [ ] Publish an owner-approved privacy policy that names every runtime provider, collection purpose, retention rule, deletion process, and privacy contact. Add its public URL to App Store Connect and an easily accessible in-app link.
- [ ] Publish a monitored support contact in the app and Support URL. A public issue tracker is not suitable for personal, safety, or account data.
- [ ] Add preventative filtering for objectionable event, profile, and chat content; staff the report queue with a documented response process and community standards.
- [ ] Approve and implement full account deletion or anonymization, including Supabase Auth and user-generated content. State a completion timeframe and notify the user when processing finishes.
- [ ] Create a stable reviewer account or Apple-approved full demo mode, document non-obvious workflows, and keep backend services online during review.
- [ ] Test the production archive on physical iPhones, capture App Store screenshots with fictional data, and answer the age-rating questionnaire for chat and user-generated content.
- [ ] Add the public privacy, support, and App Store URLs to release metadata only after each destination is live and final.

## Build And Submission

EAS uses remote build numbers and production auto-increment, preventing duplicate App Store build numbers. After every owner gate is closed and the release commit is clean:

```powershell
Set-Location apps/mobile
npx --yes eas-cli@21.5.0 login
npx --yes eas-cli@21.5.0 whoami
npx --yes eas-cli@21.5.0 env:list --environment production
npx --yes eas-cli@21.5.0 build --platform ios --profile production
npx --yes eas-cli@21.5.0 submit --platform ios --profile production
```

The build creates the App Store archive. Submission uploads it to App Store Connect; release still requires processed screenshots, privacy answers, age rating, review access, and an explicit App Review submission.