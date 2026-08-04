import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createContext, type PropsWithChildren, useContext, useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { type Identity, useOptionalIdentity } from '@/auth/AuthProvider';
import { getBundledRuntimeConfig, getRuntimeConfig, RuntimeConfigError } from '@/config/runtime';
import { colors, fonts, spacing } from '@/theme/tokens';

import { DemoApiClient } from './demoClient';
import { HttpApiClient } from './httpClient';
import type { ApiClient } from './types';

type ApiContextValue = {
  client: ApiClient;
  isDemoMode: boolean;
};

export function createAppQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: { retry: 1, staleTime: 30_000 },
      mutations: { retry: 0, networkMode: 'always' },
    },
  });
}

const defaultQueryClient = createAppQueryClient();

const ApiContext = createContext<ApiContextValue | null>(null);

type ClientResolution =
  | { status: 'ready'; client: ApiClient; isDemoMode: boolean }
  | { status: 'error'; message: string };

type ClientIdentity = Pick<Identity, 'mode' | 'userId' | 'getAccessToken' | 'expireSession'>;

function createConfiguredClient(config: ReturnType<typeof getRuntimeConfig>, identity: ClientIdentity | null): ClientResolution {
  if (config.mode === 'demo') {
    return { status: 'ready', client: new DemoApiClient(), isDemoMode: true };
  }

  if (!identity || identity.mode !== config.mode) {
    return { status: 'error', message: `App configuration error: ${config.mode} mode requires a matching identity.` };
  }

  if (config.mode === 'development') {
    if (identity.userId !== 'dev-user') {
      return { status: 'error', message: 'App configuration error: Development mode requires the explicit dev-user identity.' };
    }
    return {
      status: 'ready',
      client: new HttpApiClient(config.apiUrl, { demoUserId: identity.userId }),
      isDemoMode: false,
    };
  }

  return {
    status: 'ready',
    client: new HttpApiClient(config.apiUrl, {
      getAccessToken: identity.getAccessToken,
      onSessionExpired: identity.expireSession,
    }),
    isDemoMode: false,
  };
}

function resolveConfiguredClient(config: ReturnType<typeof getRuntimeConfig> | undefined, identity: ClientIdentity | null): ClientResolution {
  try {
    return createConfiguredClient(config ?? getBundledRuntimeConfig(), identity);
  } catch (error) {
    const message =
      error instanceof RuntimeConfigError
        ? error.message
        : 'App configuration error: The app could not read its runtime settings.';
    return { status: 'error', message };
  }
}

export function ConfigurationErrorNotice({ message }: { message: string }) {
  return (
    <View accessible accessibilityLiveRegion="assertive" accessibilityRole="alert" style={styles.configurationScreen}>
      <View style={styles.configurationCopy}>
        <Text style={styles.configurationTitle}>App configuration required</Text>
        <Text style={styles.configurationBody}>{message}</Text>
      </View>
    </View>
  );
}

type AppProviderProps = PropsWithChildren<{
  client?: ApiClient;
  queryClient?: QueryClient;
  config?: ReturnType<typeof getRuntimeConfig>;
  identity?: Identity;
}>;

export function AppProvider({ children, client, queryClient = defaultQueryClient, config, identity }: AppProviderProps) {
  const contextIdentity = useOptionalIdentity();
  const activeIdentity = identity ?? contextIdentity;
  const identityMode = activeIdentity?.mode;
  const demoUserId = activeIdentity?.mode === 'development' ? activeIdentity.userId : undefined;
  const getAccessToken = activeIdentity?.getAccessToken;
  const expireSession = activeIdentity?.expireSession;
  const runtimeResolution = useMemo(() => {
    if (client) return null;

    const clientIdentity = identityMode && getAccessToken && expireSession
      ? { mode: identityMode, userId: demoUserId ?? null, getAccessToken, expireSession }
      : null;
    return resolveConfiguredClient(config, clientIdentity);
  }, [client, config, demoUserId, expireSession, getAccessToken, identityMode]);

  let activeClient = client;
  let isDemoMode = client instanceof DemoApiClient;

  if (!activeClient) {
    const resolution = runtimeResolution;
    if (!resolution || resolution.status === 'error') {
      return <ConfigurationErrorNotice message={resolution?.message ?? 'App configuration error: Runtime settings are unavailable.'} />;
    }

    activeClient = resolution.client;
    isDemoMode = resolution.isDemoMode;
  }

  return (
    <ApiContext.Provider value={{ client: activeClient, isDemoMode }}>
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    </ApiContext.Provider>
  );
}

export function useApi() {
  const value = useContext(ApiContext);
  if (!value) {
    throw new Error('useApi must be used inside AppProvider.');
  }
  return value;
}

const styles = StyleSheet.create({
  configurationScreen: {
    flex: 1,
    justifyContent: 'center',
    padding: spacing.lg,
    backgroundColor: colors.canvas,
  },
  configurationCopy: {
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
    gap: spacing.xs,
    paddingVertical: spacing.md,
    borderTopWidth: 3,
    borderTopColor: colors.danger,
  },
  configurationTitle: {
    color: colors.ink,
    fontFamily: fonts.displayBold,
    fontSize: 24,
    lineHeight: 30,
  },
  configurationBody: {
    color: colors.inkMuted,
    fontFamily: fonts.body,
    fontSize: 15,
    lineHeight: 22,
  },
});