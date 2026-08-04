import { getAuthGate } from './gate';

describe('getAuthGate', () => {
  it('waits while identity restoration is incomplete', () => {
    expect(getAuthGate({ mode: 'production', isReady: false, isAuthenticated: false, isOnboardingComplete: false })).toBe('loading');
  });

  it.each(['demo', 'development'] as const)('opens the app directly in %s mode', (mode) => {
    expect(getAuthGate({ mode, isReady: true, isAuthenticated: true, isOnboardingComplete: false })).toBe('app');
  });

  it('sends anonymous production users to sign in', () => {
    expect(getAuthGate({ mode: 'production', isReady: true, isAuthenticated: false, isOnboardingComplete: false })).toBe('sign-in');
  });

  it('sends authenticated production users with incomplete profiles to onboarding', () => {
    expect(getAuthGate({ mode: 'production', isReady: true, isAuthenticated: true, isOnboardingComplete: false })).toBe('onboarding');
  });

  it('opens the app for authenticated production users with complete profiles', () => {
    expect(getAuthGate({ mode: 'production', isReady: true, isAuthenticated: true, isOnboardingComplete: true })).toBe('app');
  });
});