# Pickup Games Motion Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add fast, accessible motion to route changes, tab switches, and the shared controls used to navigate Pickup Games.

**Architecture:** A small motion token module supplies durations and reduced-motion behavior. A reusable Reanimated pressable owns tactile feedback, while Expo Router's shared stack and tab navigators own spatial transitions so individual screens do not duplicate choreography.

**Tech Stack:** Expo Router 57, React Native 0.86, React Native Reanimated 4.5, Jest Expo, React Native Testing Library, Playwright.

## Global Constraints

- Stack transitions last 220 ms, tabs last 190 ms, press-in lasts 90 ms, and press release lasts 160 ms.
- Use ease-out timing, opacity, and transforms only; do not add bounce, elastic, layout animation, or page-load choreography.
- Respect the system reduced-motion preference by disabling route/tab movement and making press feedback immediate.
- Preserve existing accessible names, 44-point targets, focus behavior, and cross-platform behavior.
- Do not create a git commit unless the user explicitly requests one.

---

### Task 1: Motion Contract And Press Feedback

**Files:**
- Create: `apps/mobile/src/theme/motion.test.ts`
- Create: `apps/mobile/src/theme/motion.ts`
- Create: `apps/mobile/src/components/ui/MotionPressable.test.tsx`
- Create: `apps/mobile/src/components/ui/MotionPressable.tsx`

**Interfaces:**
- Produces: `motionDurations`, `motionEasing`, and `getMotionDuration(reducedMotion, duration)`.
- Produces: `MotionPressable`, accepting standard press events plus `pressedScale`, `pressedOpacity`, and static `ViewStyle` values.

- [x] **Step 1: Write failing tests for timing and accessibility behavior**

```tsx
expect(motionDurations).toEqual({ pressIn: 90, pressOut: 160, tab: 190, screen: 220 });
expect(getMotionDuration(true, motionDurations.screen)).toBe(0);
await fireEvent.press(screen.getByRole('button', { name: 'Open game' }));
expect(onPress).toHaveBeenCalledTimes(1);
```

- [x] **Step 2: Run focused tests and verify RED**

Run: `npm test -- --runInBand src/theme/motion.test.ts src/components/ui/MotionPressable.test.tsx`

Expected: FAIL because the motion modules do not exist.

- [x] **Step 3: Implement timing tokens and `MotionPressable`**

Use `useSharedValue`, `useAnimatedStyle`, and `withTiming` with `ReduceMotion.System`. Press-in moves to the supplied scale/opacity over 90 ms; release returns to rest over 160 ms. Forward `onPressIn`, `onPressOut`, `disabled`, accessibility props, and `onPress` unchanged.

- [x] **Step 4: Run focused tests and verify GREEN**

Run: `npm test -- --runInBand src/theme/motion.test.ts src/components/ui/MotionPressable.test.tsx`

Expected: both suites pass.

---

### Task 2: Navigation And Shared Control Motion

**Files:**
- Create: `apps/mobile/src/components/navigation/AppTabs.test.tsx`
- Modify: `apps/mobile/src/components/navigation/AppTabs.tsx`
- Modify: `apps/mobile/src/app/_layout.tsx`
- Modify: `apps/mobile/src/components/ui/ActionButton.tsx`
- Modify: `apps/mobile/src/components/EventCard.tsx`
- Modify: `apps/mobile/src/components/layout/AppHeader.tsx`
- Modify: `apps/mobile/src/components/SearchAndFilters.tsx`
- Modify: `apps/mobile/src/components/StateNotice.tsx`
- Modify: `apps/mobile/src/app/(tabs)/messages.tsx`
- Modify: `apps/mobile/src/app/(tabs)/profile.tsx`
- Modify: `apps/mobile/src/app/(tabs)/settings.tsx`
- Modify: `apps/mobile/src/app/filters.tsx`
- Modify: `apps/mobile/src/app/host.tsx`
- Modify: `apps/mobile/src/app/chat/[eventId].tsx`
- Modify: `apps/mobile/src/app/manage/[id].tsx`
- Modify: `apps/mobile/e2e/pickup-games.spec.ts`

**Interfaces:**
- Consumes: Task 1's `motionDurations`, `motionEasing`, `getMotionDuration`, and `MotionPressable`.
- Produces: `getTabTransitionOptions(reducedMotion)` with a 190 ms shift or no animation.
- Produces: explicit 220 ms stack pushes, bottom-up modal entry, and active-tab icon feedback.

- [x] **Step 1: Write the failing navigation configuration test**

```tsx
expect(getTabTransitionOptions(false)).toMatchObject({
  animation: 'shift',
  transitionSpec: { animation: 'timing', config: { duration: 190 } },
});
expect(getTabTransitionOptions(true)).toEqual({ animation: 'none' });
```

- [x] **Step 2: Run the focused test and verify RED**

Run: `npm test -- --runInBand src/components/navigation/AppTabs.test.tsx`

Expected: FAIL because `getTabTransitionOptions` does not exist.

- [x] **Step 3: Implement navigator motion and adopt shared press feedback**

Configure tabs with `animation: 'shift'`, a 190 ms timing transition, and a small transform on the focused icon. Configure stack routes with a directional push and modal routes with bottom entry. Use `useReducedMotion` to select `none` when requested. Replace opacity-only presses in the shared action, event card, header, filter action, and filter chips with `MotionPressable`.

- [x] **Step 4: Extend browser coverage**

Add a flow that switches through Messages, Profile, Settings, and Games, then opens and returns from an event detail. Repeat the tab route check with Playwright reduced-motion emulation and assert that content remains reachable and horizontal overflow stays absent.

- [x] **Step 5: Run focused and complete verification**

Run:

```powershell
npm test -- --runInBand
npm run lint
npm run typecheck
npm run test:e2e
npm run export:web
```

Expected:  all Jest and Playwright tests pass, lint and TypeScript are clean, and all static routes export.