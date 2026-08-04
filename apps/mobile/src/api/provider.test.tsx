import { render } from '@testing-library/react-native';
import { useEffect } from 'react';
import { Text } from 'react-native';

import type { Identity } from '@/auth/AuthProvider';
import type { RuntimeConfig } from '@/config/runtime';

import { DemoApiClient } from './demoClient';
import { AppProvider, createAppQueryClient, useApi } from './provider';
import type { ApiClient } from './types';

const environmentKeys = [
  'EXPO_PUBLIC_APP_ENV',
  'EXPO_PUBLIC_API_URL',
  'EXPO_PUBLIC_SUPABASE_URL',
  'EXPO_PUBLIC_SUPABASE_ANON_KEY',
] as const;

const originalEnvironment = Object.fromEntries(environmentKeys.map((key) => [key, process.env[key]]));
let capturedClient: ApiClient | null = null;

function ApiModeLabel() {
  const { client, isDemoMode } = useApi();
  useEffect(() => {
    capturedClient = client;
  }, [client]);
  return <Text>{isDemoMode ? 'demo client ready' : 'network client ready'}</Text>;
}

function identity(mode: Identity['mode'], overrides: Partial<Identity> = {}): Identity {
  return {
    mode,
    userId: mode === 'production' ? 'production-user' : 'dev-user',
    session: null,
    isReady: true,
    isAuthenticated: true,
    isOnboardingComplete: true,
    sessionExpired: false,
    getAccessToken: async () => null,
    signInWithEmail: async () => {},
    signInWithOAuth: async () => {},
    exchangeCode: async () => {},
    completeOnboarding: async () => {},
    signOut: async () => {},
    expireSession: async () => {},
    ...overrides,
  };
}

const successfulFetch = (_url: string, _init: RequestInit) => Promise.resolve({
  ok: true,
  status: 200,
  json: async () => ({ events: [] }),
} as Response);

describe('AppProvider runtime configuration', () => {
  beforeEach(() => {
    capturedClient = null;
    for (const key of environmentKeys) {
      delete process.env[key];
    }
  });

  afterAll(() => {
    for (const key of environmentKeys) {
      const value = originalEnvironment[key];
      if (value === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = value;
      }
    }
  });

  it('renders a visible error instead of app content when configuration is invalid', async () => {
    const screen = await render(
      <AppProvider>
        <Text>protected app content</Text>
      </AppProvider>,
    );

    expect(screen.getByRole('alert')).toBeTruthy();
    expect(screen.getByText(/EXPO_PUBLIC_APP_ENV/)).toBeTruthy();
    expect(screen.queryByText('protected app content')).toBeNull();
  });

  it('shows a configuration error when a network mode has no identity', async () => {
    const config: RuntimeConfig = { mode: 'development', apiUrl: 'http://localhost:8080' };

    const screen = await render(
      <AppProvider config={config}>
        <Text>protected app content</Text>
      </AppProvider>,
    );

    expect(screen.getByRole('alert')).toBeTruthy();
    expect(screen.getByText(/identity/i)).toBeTruthy();
    expect(screen.queryByText('protected app content')).toBeNull();
  });

  it('configures development requests with only the explicit dev identity', async () => {
    const originalFetch = globalThis.fetch;
    const fetcher = jest.fn(successfulFetch);
    globalThis.fetch = fetcher as unknown as typeof fetch;

    try {
      const config: RuntimeConfig = { mode: 'development', apiUrl: 'http://localhost:8080' };
      const screen = await render(
        <AppProvider config={config} identity={identity('development')}>
          <ApiModeLabel />
        </AppProvider>,
      );

      expect(screen.getByText('network client ready')).toBeTruthy();
      await capturedClient?.listEvents();
      const request = fetcher.mock.calls[0]![1];
      expect(request.headers).toEqual(expect.objectContaining({ 'X-Demo-User': 'dev-user' }));
      expect(request.headers).not.toHaveProperty('Authorization');
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it('configures production requests with only the current bearer token', async () => {
    const originalFetch = globalThis.fetch;
    const fetcher = jest.fn(successfulFetch);
    globalThis.fetch = fetcher as unknown as typeof fetch;

    try {
      const config: RuntimeConfig = {
        mode: 'production',
        apiUrl: 'https://api.pickup.games',
        supabaseUrl: 'https://pickup.supabase.co',
        supabaseAnonKey: 'public-anon-key',
      };
      const screen = await render(
        <AppProvider config={config} identity={identity('production', { getAccessToken: async () => 'production-token' })}>
          <ApiModeLabel />
        </AppProvider>,
      );

      expect(screen.getByText('network client ready')).toBeTruthy();
      await capturedClient?.listEvents();
      const request = fetcher.mock.calls[0]![1];
      expect(request.headers).toEqual(expect.objectContaining({ Authorization: 'Bearer production-token' }));
      expect(request.headers).not.toHaveProperty('X-Demo-User');
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it('keeps the production client stable when the session subject changes', async () => {
    const config: RuntimeConfig = {
      mode: 'production',
      apiUrl: 'https://api.pickup.games',
      supabaseUrl: 'https://pickup.supabase.co',
      supabaseAnonKey: 'public-anon-key',
    };
    const getAccessToken = async () => 'current-token';
    const expireSession = async () => {};
    const rendered = await render(
      <AppProvider config={config} identity={identity('production', { userId: 'first-user', getAccessToken, expireSession })}>
        <ApiModeLabel />
      </AppProvider>,
    );
    const firstClient = capturedClient;

    await rendered.rerender(
      <AppProvider config={config} identity={identity('production', { userId: 'next-user', getAccessToken, expireSession })}>
        <ApiModeLabel />
      </AppProvider>,
    );

    expect(capturedClient).toBe(firstClient);
  });

  it('allows an injected client to bypass invalid ambient configuration', async () => {
    process.env.EXPO_PUBLIC_APP_ENV = 'unknown';

    const screen = await render(
      <AppProvider client={new DemoApiClient()}>
        <ApiModeLabel />
      </AppProvider>,
    );

    expect(screen.getByText('demo client ready')).toBeTruthy();
  });

  it('runs mutations immediately so offline work fails instead of being queued', () => {
    const queryClient = createAppQueryClient();

    expect(queryClient.getDefaultOptions().mutations?.networkMode).toBe('always');
    expect(queryClient.getDefaultOptions().mutations?.retry).toBe(0);
  });

  it('expires the active identity when the API rejects its session', async () => {
    const originalFetch = globalThis.fetch;
    const expireSession = jest.fn().mockResolvedValue(undefined);
    globalThis.fetch = jest.fn().mockResolvedValue({
      ok: false,
      status: 401,
      json: async () => ({ code: 'invalid_token', message: 'Your session is no longer valid.' }),
    }) as unknown as typeof fetch;

    try {
      const config: RuntimeConfig = {
        mode: 'production',
        apiUrl: 'https://api.pickup.games',
        supabaseUrl: 'https://pickup.supabase.co',
        supabaseAnonKey: 'public-anon-key',
      };
      await render(
        <AppProvider
          config={config}
          identity={identity('production', {
            getAccessToken: async () => 'expired-token',
            expireSession,
          })}
        >
          <ApiModeLabel />
        </AppProvider>,
      );

      await expect(capturedClient?.listEvents()).rejects.toMatchObject({ status: 401 });
      expect(expireSession).toHaveBeenCalledTimes(1);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});