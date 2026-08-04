import { onlineManager } from '@tanstack/react-query';
import { useNetworkState } from 'expo-network';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';

import { StateNotice } from '@/components/StateNotice';
import { spacing } from '@/theme/tokens';

type NetworkNoticeProps = {
  isDemoMode: boolean;
  sessionExpired: boolean;
};

export function NetworkNotice({ isDemoMode, sessionExpired }: NetworkNoticeProps) {
  const networkState = useNetworkState();
  const isOffline = !isDemoMode && (
    networkState.isConnected === false || networkState.isInternetReachable === false
  );

  useEffect(() => {
    onlineManager.setOnline(!isOffline);
    return () => onlineManager.setOnline(true);
  }, [isOffline]);

  if (sessionExpired) {
    return (
      <View style={styles.notice}>
        <StateNotice
          accessibilityRole="alert"
          tone="error"
          title="Session expired"
          body="Your sign-in is no longer valid. Sign in again to continue."
        />
      </View>
    );
  }

  if (!isOffline) return null;

  return (
    <View style={styles.notice}>
      <StateNotice
        title="You're offline"
        body="Cached information remains available. New changes cannot be saved until you're back online."
      />
    </View>
  );
}

const styles = StyleSheet.create({
  notice: { paddingHorizontal: spacing.md, paddingTop: spacing.sm },
});