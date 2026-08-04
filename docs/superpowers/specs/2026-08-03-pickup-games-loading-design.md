# Pickup Games Loading Design

## Goal

Make unavoidable waits feel calm, coherent, and premium without delaying real work or turning product loading into page choreography.

## Direction

Loading has two tempos:

- Data loading is ambient. Stable content-shaped skeletons and the Pickup tile mark use a slow 1,400 ms breathing cycle.
- Mutations stay responsive. Buttons acknowledge immediately, then use a restrained 1,100 ms progress rotation while the request is active.

No loader imposes a minimum duration. Cached data appears immediately, and completed requests resolve as soon as their content is available.

## Shared Components

`LoadingPulse` owns the slow opacity cycle and reduced-motion branch. It never animates layout properties.

`LoadingState` presents the Pickup mark, contextual copy, and a progressbar accessibility role for blocking data loads.

`EventListSkeleton` preserves the real event-row geometry with image, time, title, metadata, and host placeholders. It replaces the current blank white rows.

`LoadingIndicator` replaces the platform-default button spinner with a slower, consistent inline indicator.

## Screen Behavior

- Games: show three full event-row skeletons beneath the existing search/header controls.
- Messages: show compact conversation-row skeletons instead of flashing the empty state.
- Event details: show the Pickup mark and “Setting up game details…” beneath the real header.
- Chat: show the Pickup mark and “Opening table chat…” while messages load.
- Profile and edit profile: show “Loading your player card…” rather than a blank body.
- Settings: show “Loading your preferences…” rather than a blank body.
- Manage table: show “Loading the table roster…” until both event and membership data settle.
- Buttons: preserve the original label and busy accessibility state while showing the calmer inline indicator.

## Timing

- Ambient pulse cycle: 1,400 ms total.
- Inline progress rotation: 1,100 ms.
- Loaded-content fade: 240 ms ease-out quint.
- Existing press, tab, and route timings remain 90/160/190/220 ms.

## Accessibility And Performance

- System reduced motion disables pulse, rotation, and content movement; stable loading geometry remains visible.
- Blocking loading states expose an accessible progressbar label.
- Decorative marks and skeleton fragments remain hidden from screen readers.
- Animation uses opacity and transform only.
- Loading never blocks navigation longer than the underlying request.

## Validation

- Component tests verify accessible labels, stable skeleton row counts, and button busy behavior.
- Existing Jest, TypeScript, lint, static export, and Playwright suites remain green.
- Browser inspection covers phone and desktop geometry with no horizontal overflow.
