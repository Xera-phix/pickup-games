import { Easing } from 'react-native';

export const motionDurations = {
  pressIn: 90,
  pressOut: 160,
  tab: 190,
  screen: 220,
} as const;

export const loadingDurations = {
  pulse: 1400,
  spinner: 1100,
  reveal: 240,
} as const;

export const motionBezier = [0.22, 1, 0.36, 1] as const;
export const motionEasing = Easing.bezier(...motionBezier);

export function getMotionDuration(reducedMotion: boolean, duration: number) {
  return reducedMotion ? 0 : duration;
}

export function getStackTransitionOptions(reducedMotion: boolean, mode: 'push' | 'modal') {
  return {
    animation: reducedMotion ? 'none' as const : mode === 'modal' ? 'slide_from_bottom' as const : 'slide_from_right' as const,
    animationDuration: getMotionDuration(reducedMotion, motionDurations.screen),
  };
}