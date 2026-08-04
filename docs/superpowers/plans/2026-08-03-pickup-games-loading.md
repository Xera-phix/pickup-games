# Pickup Games Loading Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace inconsistent loading text, blank bodies, and default spinners with calm, accessible loading states that do not delay real work.

**Architecture:** A shared loading module owns ambient pulse timing, branded blocking states, stable skeleton geometry, and inline progress. Query-driven screens consume those primitives at their existing async boundaries; request and cache behavior remains unchanged.

**Tech Stack:** Expo 57, React Native 0.86, React Native Reanimated 4.5, TanStack Query, Jest Expo, React Native Testing Library, Playwright.

## Global Constraints

- Ambient pulse cycle is 1,400 ms; inline progress rotation is 1,100 ms; loaded-content fade is 240 ms.
- Do not add artificial request delays or minimum loading durations.
- Animate opacity and transforms only; no bounce, elastic, or layout animation.
- Preserve the existing 90/160/190/220 ms interaction and navigation contract.
- System reduced motion disables cycling and movement while retaining stable loading geometry.
- Preserve accessible labels, busy states, 44-point targets, and cross-platform behavior.
- Do not create a git commit unless the user explicitly requests one.

---

### Task 1: Shared Loading Primitives

**Files:**
- Create: `apps/mobile/src/components/ui/LoadingState.test.tsx`
- Create: `apps/mobile/src/components/ui/LoadingState.tsx`
- Modify: `apps/mobile/src/theme/motion.ts`
- Modify: `apps/mobile/jest.setup.js`

**Interfaces:**
- Produces: `loadingDurations` with `pulse: 1400`, `spinner: 1100`, and `reveal: 240`.
- Produces: `LoadingState({ label, compact? })`, `EventListSkeleton({ rows? })`, `ConversationListSkeleton({ rows? })`, and `LoadingIndicator({ color?, size? })`.

- [x] **Step 1: Write failing component and timing tests**

Verify that blocking states expose a named `progressbar`, event and conversation skeletons render the requested number of stable rows, and loading durations match the contract.

- [x] **Step 2: Run focused tests and verify RED**

Run: `npm test -- --runInBand src/theme/motion.test.ts src/components/ui/LoadingState.test.tsx`

Expected: FAIL because the loading primitives and duration tokens do not exist.

- [x] **Step 3: Implement the loading primitives**

Use Reanimated shared values with `withRepeat` and `withTiming`. Branch before starting repeat animations when `useReducedMotion()` is true, and cancel active animations on unmount. Hide decorative fragments from accessibility while keeping the container named.

- [x] **Step 4: Run focused tests and verify GREEN**

Run: `npm test -- --runInBand src/theme/motion.test.ts src/components/ui/LoadingState.test.tsx`

Expected: both suites pass.

---

### Task 2: Screen And Action Adoption

**Files:**
- Modify: `apps/mobile/src/components/ui/ActionButton.tsx`
- Modify: `apps/mobile/src/app/(tabs)/index.tsx`
- Modify: `apps/mobile/src/app/(tabs)/messages.tsx`
- Modify: `apps/mobile/src/app/(tabs)/profile.tsx`
- Modify: `apps/mobile/src/app/(tabs)/settings.tsx`
- Modify: `apps/mobile/src/app/event/[id].tsx`
- Modify: `apps/mobile/src/app/chat/[eventId].tsx`
- Modify: `apps/mobile/src/app/edit-profile.tsx`
- Modify: `apps/mobile/src/app/manage/[id].tsx`

**Interfaces:**
- Consumes: Task 1 loading primitives and duration tokens.
- Preserves: all TanStack Query keys, retry behavior, mutations, cache updates, navigation, and accessible names.

- [x] **Step 1: Replace each existing loading branch**

Use content-shaped skeletons for lists and contextual branded states for blocking detail/forms. Ensure empty states only render after the relevant query has settled.

- [x] **Step 2: Replace the default action spinner**

Use `LoadingIndicator` inside `ActionButton` while preserving the label, disabled state, and `accessibilityState.busy` value.

- [x] **Step 3: Run focused validation**

Run: `npm run typecheck` and `npm test -- --runInBand src/components/ui/LoadingState.test.tsx src/components/ui/MotionPressable.test.tsx`

Expected: TypeScript and both component suites pass.

- [x] **Step 4: Run the complete quality gate**

Run:

```powershell
npm test -- --runInBand
npm run lint
npm run typecheck
npm run export:web
npm run test:e2e
```

Expected: all Jest and Playwright tests pass, lint and TypeScript are clean, and all static routes export.

- [x] **Step 5: Inspect phone and desktop loading geometry**

Verify stable row dimensions, readable loading copy, no horizontal overflow, no blocked navigation, and a static reduced-motion branch.
