import { act, render, screen, waitFor } from '@testing-library/react-native';
import type { AuthChangeEvent, Session } from '@supabase/supabase-js';
import { useEffect } from 'react';
import { Text } from 'react-native';

import type { RuntimeConfig } from '@/config/runtime';
import { createTestQueryClient } from '@/test-utils/queryClient';

import { AuthProvider, type Identity, useIdentity } from './AuthProvider';
import type { SupabaseAuthClient } from './supabase';

const productionConfig: RuntimeConfig = {
  mode: 'production',
  apiUrl: 'https://api.pickup.games',
  supabaseUrl: 'https://pickup.supabase.co',
  supabaseAnonKey: 'public-anon-key',
};

let capturedIdentity: Identity | null = null;

function IdentityProbe() {
  const identity = useIdentity();
  useEffect(() => {
    capturedIdentity = identity;
  }, [identity]);
  return (
    <Text>
      {identity.isReady ? 'ready' : 'loading'}:{identity.mode}:
      {identity.userId ?? 'none'}:{identity.isAuthenticated ? 'authenticated' : 'anonymous'}
    </Text>
  );
}

function currentIdentity() {
  if (!capturedIdentity) throw new Error('Identity probe has not rendered.');
  return capturedIdentity;
}

function session(userId: string, accessToken: string, onboardingComplete = false): Session {
  return {
    access_token: accessToken,
    refresh_token: `refresh-${userId}`,
    expires_in: 3600,
    expires_at: 2_000_000_000,
    token_type: 'bearer',
    user: {
      id: userId,
      app_metadata: { provider: 'email', providers: ['email'] },
      user_metadata: { onboarding_complete: onboardingComplete },
      aud: 'authenticated',
      created_at: '2026-08-03T12:00:00.000Z',
    },
  };
}

type SessionResult = {
  data: { session: Session | null };
  error: null;
};

function createAuthClient(getSession: () => Promise<SessionResult>) {
  let listener: ((event: AuthChangeEvent, session: Session | null) => void | Promise<void>) | undefined;
  const auth = {
    getSession: jest.fn(getSession),
    onAuthStateChange: jest.fn((nextListener: typeof listener) => {
      listener = nextListener;
      return { data: { subscription: { unsubscribe: jest.fn() } } };
    }),
    startAutoRefresh: jest.fn(),
    stopAutoRefresh: jest.fn(),
    exchangeCodeForSession: jest.fn().mockResolvedValue({ data: { session: null, user: null }, error: null }),
    signInWithOtp: jest.fn().mockResolvedValue({ data: { messageId: 'message-id' }, error: null }),
    signInWithOAuth: jest.fn().mockResolvedValue({ data: { provider: 'google', url: 'https://accounts.example.test' }, error: null }),
    signOut: jest.fn().mockResolvedValue({ error: null }),
  };

  return {
    client: { auth } as unknown as SupabaseAuthClient,
    auth,
    emit: async (event: AuthChangeEvent, nextSession: Session | null) => {
      if (!listener) throw new Error('Auth state listener is not registered.');
      await listener(event, nextSession);
    },
  };
}

describe('AuthProvider', () => {
  beforeEach(() => {
    capturedIdentity = null;
  });

  it.each<RuntimeConfig>([
    { mode: 'demo' },
    { mode: 'development', apiUrl: 'http://localhost:8080' },
  ])('provides an explicit dev-user identity without a bearer token in $mode mode', async (config) => {
    await render(
      <AuthProvider config={config}>
        <IdentityProbe />
      </AuthProvider>,
    );

    expect(screen.getByText(`ready:${config.mode}:dev-user:authenticated`)).toBeTruthy();
    await expect(currentIdentity().getAccessToken()).resolves.toBeNull();
    expect(currentIdentity().session).toBeNull();
  });

  it('waits for production session restoration before becoming ready', async () => {
    let resolveSession!: (value: SessionResult) => void;
    const restoredSession = session('restored-user', 'restored-token');
    const authClient = createAuthClient(
      () => new Promise((resolve) => {
        resolveSession = resolve;
      }),
    );

    await render(
      <AuthProvider config={productionConfig} client={authClient.client}>
        <IdentityProbe />
      </AuthProvider>,
    );

    expect(screen.getByText('loading:production:none:anonymous')).toBeTruthy();

    await act(async () => {
      resolveSession({ data: { session: restoredSession }, error: null });
    });

    await waitFor(() => expect(screen.getByText('ready:production:restored-user:authenticated')).toBeTruthy());
    await expect(currentIdentity().getAccessToken()).resolves.toBe('restored-token');
  });

  it('tracks auth state changes and returns the latest access token', async () => {
    const initialSession = session('first-user', 'first-token');
    const nextSession = session('next-user', 'next-token', true);
    const authClient = createAuthClient(async () => ({ data: { session: initialSession }, error: null }));
    const queryClient = createTestQueryClient();

    await render(
      <AuthProvider config={productionConfig} client={authClient.client} queryClient={queryClient}>
        <IdentityProbe />
      </AuthProvider>,
    );
    await waitFor(() => expect(screen.getByText('ready:production:first-user:authenticated')).toBeTruthy());
    queryClient.setQueryData(['private-profile'], { displayName: 'First user' });

    await act(async () => {
      await authClient.emit('SIGNED_IN', nextSession);
    });

    expect(screen.getByText('ready:production:next-user:authenticated')).toBeTruthy();
    expect(currentIdentity().isOnboardingComplete).toBe(true);
    expect(queryClient.getQueryData(['private-profile'])).toBeUndefined();
    await expect(currentIdentity().getAccessToken()).resolves.toBe('next-token');
  });

  it('clears protected query data when Supabase signs the current user out', async () => {
    const authClient = createAuthClient(async () => ({
      data: { session: session('signed-in-user', 'access-token') },
      error: null,
    }));
    const queryClient = createTestQueryClient();

    await render(
      <AuthProvider config={productionConfig} client={authClient.client} queryClient={queryClient}>
        <IdentityProbe />
      </AuthProvider>,
    );
    await waitFor(() => expect(screen.getByText('ready:production:signed-in-user:authenticated')).toBeTruthy());
    queryClient.setQueryData(['private-profile'], { displayName: 'Taylor' });

    await act(async () => {
      await authClient.emit('SIGNED_OUT', null);
    });

    expect(screen.getByText('ready:production:none:anonymous')).toBeTruthy();
    expect(queryClient.getQueryData(['private-profile'])).toBeUndefined();
  });

  it('becomes ready and anonymous when session restoration rejects', async () => {
    const authClient = createAuthClient(async () => {
      throw new Error('Storage is unavailable.');
    });

    await render(
      <AuthProvider config={productionConfig} client={authClient.client}>
        <IdentityProbe />
      </AuthProvider>,
    );

    await waitFor(() => expect(screen.getByText('ready:production:none:anonymous')).toBeTruthy());
  });

  it('does not let delayed session restoration overwrite a newer auth event', async () => {
    let resolveSession!: (value: SessionResult) => void;
    const authClient = createAuthClient(
      () => new Promise((resolve) => {
        resolveSession = resolve;
      }),
    );
    const signedInSession = session('live-user', 'live-token');

    await render(
      <AuthProvider config={productionConfig} client={authClient.client}>
        <IdentityProbe />
      </AuthProvider>,
    );

    await act(async () => {
      await authClient.emit('SIGNED_IN', signedInSession);
    });
    expect(screen.getByText('ready:production:live-user:authenticated')).toBeTruthy();

    await act(async () => {
      resolveSession({ data: { session: null }, error: null });
    });

    expect(screen.getByText('ready:production:live-user:authenticated')).toBeTruthy();
    await expect(currentIdentity().getAccessToken()).resolves.toBe('live-token');
  });

  it('exchanges a one-time PKCE callback code only once across competing handlers', async () => {
    const authClient = createAuthClient(async () => ({ data: { session: null }, error: null }));

    await render(
      <AuthProvider config={productionConfig} client={authClient.client}>
        <IdentityProbe />
      </AuthProvider>,
    );
    await waitFor(() => expect(screen.getByText('ready:production:none:anonymous')).toBeTruthy());

    await act(async () => {
      await Promise.all([
        currentIdentity().exchangeCode('one-time-code'),
        currentIdentity().exchangeCode('one-time-code'),
      ]);
      await currentIdentity().exchangeCode('one-time-code');
    });

    expect(authClient.auth.exchangeCodeForSession).toHaveBeenCalledTimes(1);
    expect(authClient.auth.exchangeCodeForSession).toHaveBeenCalledWith('one-time-code');
  });

  it('assigns distinct callback owners to email and OAuth sign-in flows', async () => {
    const authClient = createAuthClient(async () => ({ data: { session: null }, error: null }));
    const openAuthSession = jest.fn().mockResolvedValue({
      type: 'success',
      url: 'pickupgames://auth/callback?flow=oauth&code=oauth-code',
    });

    await render(
      <AuthProvider
        config={productionConfig}
        client={authClient.client}
        redirectUrl="pickupgames://auth/callback"
        openAuthSession={openAuthSession}
      >
        <IdentityProbe />
      </AuthProvider>,
    );
    await waitFor(() => expect(screen.getByText('ready:production:none:anonymous')).toBeTruthy());

    await act(async () => {
      await currentIdentity().signInWithEmail('player@example.test');
      await currentIdentity().signInWithOAuth('google');
    });

    expect(authClient.auth.signInWithOtp).toHaveBeenCalledWith(expect.objectContaining({
      options: { emailRedirectTo: 'pickupgames://auth/callback?flow=email' },
    }));
    expect(authClient.auth.signInWithOAuth).toHaveBeenCalledWith(expect.objectContaining({
      options: expect.objectContaining({ redirectTo: 'pickupgames://auth/callback?flow=oauth' }),
    }));
    expect(openAuthSession).toHaveBeenCalledWith(
      'https://accounts.example.test',
      'pickupgames://auth/callback?flow=oauth',
    );
    expect(authClient.auth.exchangeCodeForSession).toHaveBeenCalledTimes(1);
    expect(authClient.auth.exchangeCodeForSession).toHaveBeenCalledWith('oauth-code');
  });

  it('clears protected query data when signing out', async () => {
    const authClient = createAuthClient(async () => ({
      data: { session: session('signed-in-user', 'access-token') },
      error: null,
    }));
    const queryClient = createTestQueryClient();
    queryClient.setQueryData(['private-profile'], { displayName: 'Taylor' });

    await render(
      <AuthProvider config={productionConfig} client={authClient.client} queryClient={queryClient}>
        <IdentityProbe />
      </AuthProvider>,
    );
    await waitFor(() => expect(screen.getByText('ready:production:signed-in-user:authenticated')).toBeTruthy());
    queryClient.setQueryData(['private-profile'], { displayName: 'Taylor' });

    await act(async () => {
      await currentIdentity().signOut();
    });

    expect(queryClient.getQueryData(['private-profile'])).toBeUndefined();
  });

  it('expires the local session and clears protected data even when auth cleanup fails', async () => {
    const authClient = createAuthClient(async () => ({
      data: { session: session('expired-user', 'expired-token') },
      error: null,
    }));
    authClient.auth.signOut.mockRejectedValue(new Error('Network unavailable.'));
    const queryClient = createTestQueryClient();

    await render(
      <AuthProvider config={productionConfig} client={authClient.client} queryClient={queryClient}>
        <IdentityProbe />
      </AuthProvider>,
    );
    await waitFor(() => expect(screen.getByText('ready:production:expired-user:authenticated')).toBeTruthy());
    queryClient.setQueryData(['private-profile'], { displayName: 'Expired user' });

    await act(async () => {
      await currentIdentity().expireSession();
    });

    expect(screen.getByText('ready:production:none:anonymous')).toBeTruthy();
    expect(currentIdentity().sessionExpired).toBe(true);
    expect(queryClient.getQueryData(['private-profile'])).toBeUndefined();
    expect(authClient.auth.signOut).toHaveBeenCalledWith({ scope: 'local' });
  });
});