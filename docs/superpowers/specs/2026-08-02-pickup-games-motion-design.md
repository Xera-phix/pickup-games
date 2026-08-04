# Pickup Games Motion Design

## Goal

Make movement between games, tabs, and task screens feel connected and responsive without slowing a mobile-first product. Motion communicates navigation direction, selected state, and tap acknowledgment; it does not decorate static content.

## Motion System

- Stack routes use a directional push lasting 220 ms. Filters, hosting, and profile editing enter from the bottom because they temporarily branch from the current task.
- Tab scenes shift for 190 ms. The selected icon lifts and scales slightly over the same interval.
- Shared navigation controls use a 90 ms press-in and 160 ms release. Event cards use a quieter scale than command buttons.
- Timing uses ease-out curves. Bounce, elastic motion, page-load choreography, and layout-property animation are excluded.

## Ownership

- `theme/motion.ts` owns durations, easing, and reduced-motion duration selection.
- `MotionPressable` owns consistent press feedback and preserves standard `Pressable` accessibility and event behavior.
- The root stack owns route and modal transitions.
- The shared tab navigator owns scene and active-icon transitions.
- Existing shared controls adopt `MotionPressable`; individual screens do not invent separate timings.

## Accessibility And Performance

- System reduced-motion preferences disable route and tab movement and make press feedback immediate.
- Animations use opacity and transforms only, stay under 250 ms, and never block input.
- The implementation must remain valid on Expo Web, iOS, and Android and preserve 44-point targets, focus behavior, and accessible names.

## Verification

- Unit tests lock the duration contract and reduced-motion behavior before production code is added.
- Component tests confirm animated pressables retain accessibility and invoke actions once.
- Playwright switches tabs, opens and closes a detail route, verifies destination content, and repeats the flow under reduced motion.
- Existing Jest, lint, typecheck, static export, and browser suites remain green.