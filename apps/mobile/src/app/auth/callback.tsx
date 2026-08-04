import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useEffectEvent, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useIdentity } from '@/auth/AuthProvider';
import { StateNotice } from '@/components/StateNotice';
import { LoadingState } from '@/components/ui/LoadingState';
import { colors, spacing } from '@/theme/tokens';

type CallbackState = 'waiting' | 'returning' | 'working' | 'complete' | 'error';
type ExchangeResult = { url: string; state: 'complete' | 'error' };

export default function AuthCallbackScreen() {
  const url = Linking.useLinkingURL();
  const { exchangeCode } = useIdentity();
  const [exchangeResult, setExchangeResult] = useState<ExchangeResult>();
  const exchangeCallbackCode = useEffectEvent((code: string) => exchangeCode(code));
  const queryParams = url ? Linking.parse(url).queryParams : undefined;
  const value = queryParams?.code;
  const code = Array.isArray(value) ? value[0] : value;
  const flowValue = queryParams?.flow;
  const flow = Array.isArray(flowValue) ? flowValue[0] : flowValue;
  const state: CallbackState = !url
    ? 'waiting'
    : typeof code !== 'string' || !code || (flow !== 'email' && flow !== 'oauth')
      ? 'error'
      : flow === 'oauth'
        ? 'returning'
      : exchangeResult?.url === url
        ? exchangeResult.state
        : 'working';

  useEffect(() => {
    WebBrowser.maybeCompleteAuthSession();
  }, []);

  useEffect(() => {
    if (!url || flow !== 'email' || typeof code !== 'string' || !code) return;

    let active = true;
    void exchangeCallbackCode(code)
      .then(() => {
        if (active) setExchangeResult({ url, state: 'complete' });
      })
      .catch(() => {
        if (active) setExchangeResult({ url, state: 'error' });
      });

    return () => {
      active = false;
    };
  }, [code, flow, url]);

  return (
    <SafeAreaView style={styles.safeArea}>
      <View accessibilityLiveRegion="polite" style={styles.content}>
        {state === 'waiting' ? <LoadingState label="Waiting for sign-in…" /> : null}
        {state === 'returning' ? <LoadingState label="Returning to Pickup Games…" /> : null}
        {state === 'working' ? <LoadingState label="Finishing sign-in…" /> : null}
        {state === 'complete' ? (
          <StateNotice tone="success" title="Sign-in complete" body="Opening your Pickup Games profile." />
        ) : null}
        {state === 'error' ? (
          <StateNotice
            tone="error"
            title="Sign-in could not finish"
            body="Start again from the sign-in screen. Sign-in links can only be used once and expire quickly."
          />
        ) : null}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.canvas },
  content: { width: '100%', maxWidth: 480, flex: 1, alignSelf: 'center', justifyContent: 'center', padding: spacing.md },
});