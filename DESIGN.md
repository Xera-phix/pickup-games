# Pickup Games Design System

## Theme

A bright, practical mobile product for someone scanning nearby plans on a streetcar, at a cafe, or between errands. The light theme preserves outdoor legibility. Tabletop character comes from compact game-tile geometry, strong time labels, and a restrained four-color game-piece palette rather than decorative fantasy motifs.

## Color

Use OKLCH tokens in product code. Hex values are included only as references to the approved Lavish workshop.

| Role | Token | Value | Reference |
| --- | --- | --- | --- |
| Ink | `ink` | `oklch(0.27 0.05 264)` | `#16233f` |
| Muted ink | `inkMuted` | `oklch(0.43 0.04 264)` | `#45506a` |
| Canvas | `canvas` | `oklch(0.98 0.006 264)` | `#f7f8fb` |
| Surface | `surface` | `oklch(1 0 0)` | `#ffffff` |
| Border | `border` | `oklch(0.89 0.018 264)` | `#d9deea` |
| Primary yellow | `yellow` | `oklch(0.88 0.17 96)` | `#ffd84d` |
| Action coral | `coral` | `oklch(0.66 0.19 30)` | `#f05a47` |
| Information teal | `teal` | `oklch(0.53 0.10 194)` | `#087e8b` |
| Success green | `green` | `oklch(0.52 0.11 150)` | `#287a4b` |
| Focus blue | `blue` | `oklch(0.49 0.18 266)` | `#3157d5` |

Yellow identifies selection and discovery controls. Coral is reserved for the single strongest action on a screen. Teal communicates information and protected-location context. Green is only for confirmed or completed states.

## Typography

- Brand and screen headings: Bricolage Grotesque, weights 650 and 750.
- UI, body, labels, and data: Instrument Sans, weights 400 through 700.
- Native fallback: `Arial` only while downloadable fonts initialize; never mix fallback and loaded faces in the same rendered frame.
- Use fixed sizes: 32/36 for major screen titles, 24/29 for section titles, 18/23 for card titles, 15/22 for body, 13/18 for metadata, and 11/15 for compact labels.
- Letter spacing is always zero. Important time and seat data use weight and placement, not tracked capitals.

## Layout

- Phone-first, edge-to-edge app shell with safe-area padding and a persistent four-tab dock.
- Screen horizontal padding is 18 points; compact gaps follow 4, 8, 12, 18, 24, and 32.
- Controls and cards use radii from 6 to 8 points. Pills are reserved for filters, status, and seat counts.
- Event rows are dense two-column compositions: stable image geometry beside time-first information.
- Web preview centers a maximum 480-point app surface while allowing modal sheets to use the viewport safely.

## Signature

The Pickup mark is a slightly rotated two-by-two set of colored game tiles. It appears in the app header and loading state. It never becomes a repeating background decoration.

## Components

- `AppHeader`: Pickup mark, current area, and optional back/action controls.
- `SearchField`: search icon, real text input, and adjacent square filter action.
- `FilterChip`: selected and unselected states with minimum 44-point height.
- `EventCard`: image, distance, start time, seat status, title, duration, fit, and host history.
- `PrimaryButton`: coral fill, clear verb, loading/disabled/pressed/focus states.
- `SecondaryButton`: surface fill and ink border.
- `BottomTabs`: Games, Messages, Profile, Settings; labels remain visible.
- `StatusBanner`: full border and tinted background; no side-stripe treatment.
- `Sheet`: filters and confirmation details; keyboard-safe and dismissible.
- `Skeleton`: stable event-row geometry without a central spinner.

## Motion

Use 150-220 ms state transitions with ease-out curves. Animate filter selection, sheet entry, join confirmation, and list refresh only when they communicate state. Respect reduced-motion preferences by replacing movement with an immediate state change or short crossfade.

## Responsive And Inclusive Behavior

- Support 320-point phones through desktop Expo Web without horizontal overflow.
- Preserve 44-point targets and readable labels under system text scaling.
- Event cards may move from image-plus-copy to a stacked layout only below 350 points.
- Keyboard focus is visible in the web preview; all controls have labels and logical order.
- Empty, loading, offline, validation, success, full-table, and waitlist states use direct next-step copy.