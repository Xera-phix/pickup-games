import type { QueryClient } from '@tanstack/react-query';
import type { Session } from '@supabase/supabase-js';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { createContext, type PropsWithChildren, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import type { RuntimeConfig } from '@/config/runtime';

import { createSupabaseAuthClient, type SupabaseAuthClient } from './supabase';

export type OAuthProvider = 'google' | 'apple';
type AuthFlow = 'email' | 'oauth';

export type Identity = {
  mode: RuntimeConfig['mode'];
  userId: string | null;
  session: Session | null;
  isReady: boolean;
  isAuthenticated: boolean;
  isOnboardingComplete: boolean;
  sessionExpired: boolean;
  getAccessToken: () => Promise<string | null>;
  signInWithEmail: (email: string) => Promise<void>;
  signInWithOAuth: (provider: OAuthProvider) => Promise<void>;
  exchangeCode: (code: string) => Promise<void>;
  completeOnboarding: () => Promise<void>;
  signOut: () => Promise<void>;
  expireSession: () => Promise<void>;
};

type AuthProviderProps = PropsWithChildren<{
  config: RuntimeConfig;
  client?: SupabaseAuthClient;
  queryClient?: QueryClient;
  clearCache?: () => void;
  redirectUrl?: string;
  openAuthSession?: typeof WebBrowser.openAuthSessionAsync;
}>;

const IdentityContext = createContext<Identity | null>(null);

function authFailure(error: { message: string } | null) {
  if (error) throw new Error(error.message);
}

export function AuthProvider({
  children,
  config,
  client,
  queryClient,
  clearCache,
  redirectUrl,
  openAuthSession = WebBrowser.openAuthSessionAsync,
}: AuthProviderProps) {
  const [authClient] = useState(() => (
    config.mode === 'production' ? client ?? createSupabaseAuthClient(config) : null
  ));

  const [session, setSession] = useState<Session | null>(null);
  const [sessionExpired, setSessionExpired] = useState(false);
  const [isReady, setIsReady] = useState(config.mode !== 'production');
  const sessionRef = useRef<Session | null>(null);
  const codeExchangesRef = useRef(new Map<string, Promise<void>>());

  const clearProtectedCache = useCallback(() => {
    if (clearCache) {
      clearCache();
    } else {
      queryClient?.clear();
    }
  }, [clearCache, queryClient]);

  const updateSession = useCallback((nextSession: Session | null) => {
    if (sessionRef.current?.user.id !== nextSession?.user.id) {
      clearProtectedCache();
    }
    if (nextSession) setSessionExpired(false);
    sessionRef.current = nextSession;
    setSession(nextSession);
  }, [clearProtectedCache]);

  const getAccessToken = useCallback(async () => sessionRef.current?.access_token ?? null, []);

  useEffect(() => {
    if (config.mode !== 'production') return;

    if (!authClient) return;
    const { auth } = authClient;
    let mounted = true;
    let authStateRevision = 0;

    const { data: { subscription } } = auth.onAuthStateChange((_event, nextSession) => {
      if (!mounted) return;
      authStateRevision += 1;
      updateSession(nextSession);
      setIsReady(true);
    });

    const restorationRevision = authStateRevision;
    void auth.getSession()
      .then(({ data, error }) => {
        if (!mounted || authStateRevision !== restorationRevision) return;
        updateSession(error ? null : data.session);
        setIsReady(true);
      })
      .catch(() => {
        if (!mounted || authStateRevision !== restorationRevision) return;
        updateSession(null);
        setIsReady(true);
      });

    function updateAutoRefresh(state: string) {
      if (state === 'active') {
        auth.startAutoRefresh();
      } else {
        auth.stopAutoRefresh();
      }
    }

    updateAutoRefresh(AppState.currentState);
    const appStateSubscription = AppState.addEventListener('change', updateAutoRefresh);

    return () => {
      mounted = false;
      subscription.unsubscribe();
      appStateSubscription.remove();
      auth.stopAutoRefresh();
    };
  }, [authClient, config.mode, updateSession]);

  function productionAuth() {
    const auth = authClient?.auth;
    if (config.mode !== 'production' || !auth) {
      throw new Error('Authentication is only available in production mode.');
    }
    return auth;
  }

  function callbackUrl(flow: AuthFlow) {
    const url = new URL(redirectUrl ?? Linking.createURL('auth/callback'));
    url.searchParams.set('flow', flow);
    return url.toString();
  }

  async function exchangeCode(code: string) {
    const normalizedCode = code.trim();
    if (!normalizedCode) throw new Error('The sign-in callback did not include a valid code.');
    const existingExchange = codeExchangesRef.current.get(normalizedCode);
    if (existingExchange) return existingExchange;

    const exchange = productionAuth()
      .exchangeCodeForSession(normalizedCode)
      .then(({ error }) => authFailure(error));
    codeExchangesRef.current.set(normalizedCode, exchange);

    try {
      await exchange;
    } catch (error) {
      codeExchangesRef.current.delete(normalizedCode);
      throw error;
    }
  }

  async function signInWithEmail(email: string) {
    const { error } = await productionAuth().signInWithOtp({
      email: email.trim(),
      options: { emailRedirectTo: callbackUrl('email') },
    });
    authFailure(error);
  }

  async function signInWithOAuth(provider: OAuthProvider) {
    const redirectTo = callbackUrl('oauth');
    const { data, error } = await productionAuth().signInWithOAuth({
      provider,
      options: { redirectTo, skipBrowserRedirect: true },
    });
    authFailure(error);
    if (!data.url) throw new Error('The sign-in provider did not return an authorization URL.');

    const result = await openAuthSession(data.url, redirectTo);
    if (result.type !== 'success') return;
    const code = new URL(result.url).searchParams.get('code');
    if (code) await exchangeCode(code);
  }

  async function completeOnboarding() {
    const { data, error } = await productionAuth().updateUser({
      data: { onboarding_complete: true },
    });
    authFailure(error);
    const currentSession = sessionRef.current;
    if (currentSession && data.user) {
      updateSession({ ...currentSession, user: data.user });
    }
  }

  async function signOut() {
    setSessionExpired(false);
    if (config.mode === 'production') {
      const { error } = await productionAuth().signOut();
      authFailure(error);
      updateSession(null);
    }
    clearProtectedCache();
  }

  const expireSession = useCallback(async () => {
    setSessionExpired(true);
    updateSession(null);
    if (!authClient) return;
    try {
      await authClient.auth.signOut({ scope: 'local' });
    } catch {
      // Local identity and protected state are already cleared.
    }
  }, [authClient, updateSession]);

  const isProduction = config.mode === 'production';
  const identity: Identity = {
    mode: config.mode,
    userId: isProduction ? session?.user.id ?? null : 'dev-user',
    session: isProduction ? session : null,
    isReady,
    isAuthenticated: isProduction ? Boolean(session) : true,
    isOnboardingComplete: isProduction ? session?.user.user_metadata?.onboarding_complete === true : true,
    sessionExpired,
    getAccessToken,
    signInWithEmail,
    signInWithOAuth,
    exchangeCode,
    completeOnboarding,
    signOut,
    expireSession,
  };

  return <IdentityContext.Provider value={identity}>{children}</IdentityContext.Provider>;
}

export function useIdentity() {
  const identity = useContext(IdentityContext);
  if (!identity) throw new Error('useIdentity must be used inside AuthProvider.');
  return identity;
}

export function useOptionalIdentity() {
  return useContext(IdentityContext);
}