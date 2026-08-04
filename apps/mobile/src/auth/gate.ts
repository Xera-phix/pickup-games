import type { RuntimeConfig } from '@/config/runtime';

export type AuthGate = 'loading' | 'sign-in' | 'onboarding' | 'app';

type GateIdentity = {
  mode: RuntimeConfig['mode'];
  isReady: boolean;
  isAuthenticated: boolean;
  isOnboardingComplete: boolean;
};

export function getAuthGate(identity: GateIdentity): AuthGate {
  if (!identity.isReady) return 'loading';
  if (identity.mode !== 'production') return 'app';
  if (!identity.isAuthenticated) return 'sign-in';
  if (!identity.isOnboardingComplete) return 'onboarding';
  return 'app';
}