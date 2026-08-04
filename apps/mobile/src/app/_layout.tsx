import {
  BricolageGrotesque_600SemiBold,
  BricolageGrotesque_700Bold,
} from '@expo-google-fonts/bricolage-grotesque';
import {
  InstrumentSans_400Regular,
  InstrumentSans_500Medium,
  InstrumentSans_600SemiBold,
  InstrumentSans_700Bold,
} from '@expo-google-fonts/instrument-sans';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import Head from 'expo-router/head';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { useReducedMotion } from 'react-native-reanimated';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import '@/global.css';

import { AppProvider, ConfigurationErrorNotice, createAppQueryClient, useApi } from '@/api/provider';
import { AuthProvider, useIdentity } from '@/auth/AuthProvider';
import { NetworkNotice } from '@/components/NetworkNotice';
import { getAuthGate } from '@/auth/gate';
import { getBundledRuntimeConfig, RuntimeConfigError, type RuntimeConfig } from '@/config/runtime';
import { DiscoveryProvider } from '@/features/discovery/DiscoveryProvider';
import { getStackTransitionOptions } from '@/theme/motion';
import { colors } from '@/theme/tokens';

SplashScreen.preventAutoHideAsync();
SplashScreen.setOptions({ duration: 220, fade: true });

const queryClient = createAppQueryClient();

type RuntimeResolution =
  | { status: 'ready'; config: RuntimeConfig }
  | { status: 'error'; message: string };

function resolveRuntime(): RuntimeResolution {
  try {
    return { status: 'ready', config: getBundledRuntimeConfig() };
  } catch (error) {
    return {
      status: 'error',
      message: error instanceof RuntimeConfigError
        ? error.message
        : 'App configuration error: The app could not read its runtime settings.',
    };
  }
}

const runtime = resolveRuntime();

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    BricolageGrotesque_600SemiBold,
    BricolageGrotesque_700Bold,
    InstrumentSans_400Regular,
    InstrumentSans_500Medium,
    InstrumentSans_600SemiBold,
    InstrumentSans_700Bold,
  });

  if (!fontsLoaded && !fontError) {
    return null;
  }

  return (
    <>
      <Head><title>Pickup Games</title></Head>
      {runtime.status === 'error' ? (
        <ConfigurationRoot message={runtime.message} />
      ) : (
        <SafeAreaProvider>
          <AuthProvider config={runtime.config} queryClient={queryClient}>
            <AppProvider config={runtime.config} queryClient={queryClient}>
              <DiscoveryProvider>
                <AppShell />
              </DiscoveryProvider>
            </AppProvider>
          </AuthProvider>
        </SafeAreaProvider>
      )}
    </>
  );
}

function AppShell() {
  const { isDemoMode } = useApi();
  const identity = useIdentity();

  return (
    <View style={styles.appShell}>
      <NetworkNotice isDemoMode={isDemoMode} sessionExpired={identity.sessionExpired} />
      <View style={styles.navigator}><AppNavigator /></View>
    </View>
  );
}

function ConfigurationRoot({ message }: { message: string }) {
  useEffect(() => {
    SplashScreen.hide();
  }, []);

  return (
    <SafeAreaProvider>
      <ConfigurationErrorNotice message={message} />
    </SafeAreaProvider>
  );
}

function AppNavigator() {
  const reducedMotion = useReducedMotion();
  const identity = useIdentity();
  const gate = getAuthGate(identity);

  useEffect(() => {
    if (identity.isReady) SplashScreen.hide();
  }, [identity.isReady]);

  if (gate === 'loading') return null;

  return (
    <Stack screenOptions={{ ...getStackTransitionOptions(reducedMotion, 'push'), headerShown: false, contentStyle: { backgroundColor: colors.canvas } }}>
      <Stack.Protected guard={gate === 'sign-in'}>
        <Stack.Screen name="sign-in" />
        <Stack.Screen name="auth/callback" />
      </Stack.Protected>

      <Stack.Protected guard={gate === 'onboarding'}>
        <Stack.Screen name="onboarding" />
      </Stack.Protected>

      <Stack.Protected guard={gate === 'app'}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="filters" options={{ ...getStackTransitionOptions(reducedMotion, 'modal'), presentation: 'modal' }} />
        <Stack.Screen name="host" options={{ ...getStackTransitionOptions(reducedMotion, 'modal'), presentation: 'modal' }} />
        <Stack.Screen name="edit-profile" options={{ ...getStackTransitionOptions(reducedMotion, 'modal'), presentation: 'modal' }} />
        <Stack.Screen name="event/[id]" />
        <Stack.Screen name="manage/[id]" />
        <Stack.Screen name="chat/[eventId]" />
        <Stack.Screen name="safety" />
        <Stack.Screen name="account" />
      </Stack.Protected>
    </Stack>
  );
}

const styles = StyleSheet.create({
  appShell: { flex: 1, backgroundColor: colors.canvas },
  navigator: { flex: 1 },
});
