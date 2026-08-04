import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { LogOut, Trash2 } from 'lucide-react-native';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { queryKeys } from '@/api/cache';
import { useApi } from '@/api/provider';
import { useIdentity } from '@/auth/AuthProvider';
import { AppHeader } from '@/components/layout/AppHeader';
import { StateNotice } from '@/components/StateNotice';
import { ActionButton } from '@/components/ui/ActionButton';
import { LoadingState } from '@/components/ui/LoadingState';
import { colors, fonts, radii, spacing } from '@/theme/tokens';

export default function AccountScreen() {
  const { client } = useApi();
  const identity = useIdentity();
  const queryClient = useQueryClient();
  const [confirmingDeletion, setConfirmingDeletion] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState<string>();
  const deletionQuery = useQuery({
    queryKey: queryKeys.accountDeletion,
    queryFn: () => client.getAccountDeletionRequest(),
  });
  const requestDeletion = useMutation({
    mutationFn: () => client.requestAccountDeletion(),
    onSuccess: (deletionRequest) => {
      queryClient.setQueryData(queryKeys.accountDeletion, deletionRequest);
      setConfirmingDeletion(false);
    },
  });

  async function signOut() {
    setSigningOut(true);
    setSignOutError(undefined);
    try {
      await identity.signOut();
    } catch (error) {
      setSignOutError(error instanceof Error ? error.message : 'Sign out could not be completed.');
      setSigningOut(false);
    }
  }

  const deletionRequest = deletionQuery.data;

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.header}><AppHeader title="Account" eyebrow="Session and data" onBack={router.back} /></View>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.section}>
          <View style={styles.sectionCopy}>
            <Text style={styles.sectionTitle}>Current session</Text>
            <Text style={styles.sectionBody}>Sign out on this device without changing your profile or games.</Text>
          </View>
          {signOutError ? <StateNotice tone="error" title="Sign out failed" body={signOutError} /> : null}
          <ActionButton variant="secondary" label="Sign out" icon={<LogOut color={colors.ink} size={19} />} loading={signingOut} onPress={() => void signOut()} />
        </View>

        <View style={styles.rule} />

        <View style={styles.section}>
          <View style={styles.sectionCopy}>
            <Text style={styles.sectionTitle}>Delete account</Text>
            <Text style={styles.sectionBody}>A deletion request starts a review to remove your account and associated personal data. It is not immediate.</Text>
          </View>
          {deletionQuery.isPending ? <LoadingState compact label="Checking deletion status…" /> : null}
          {deletionQuery.isError ? <StateNotice tone="error" title="Deletion status could not load" body={deletionQuery.error.message} actionLabel="Try again" onAction={() => void deletionQuery.refetch()} /> : null}
          {deletionRequest ? (
            <StateNotice
              tone="success"
              title="Deletion request received"
              body={`Status: ${deletionRequest.status}. Requested ${formatRequestDate(deletionRequest.requestedAt)}.`}
            />
          ) : null}
          {requestDeletion.isError ? <StateNotice tone="error" title="Deletion request not sent" body={requestDeletion.error.message} /> : null}
          {!deletionQuery.isPending && !deletionRequest && !confirmingDeletion ? (
            <ActionButton variant="secondary" label="Request account deletion" icon={<Trash2 color={colors.ink} size={18} />} onPress={() => setConfirmingDeletion(true)} />
          ) : null}
          {confirmingDeletion ? (
            <View accessibilityRole="summary" style={styles.confirmation}>
              <View style={styles.sectionCopy}>
                <Text style={styles.confirmationTitle}>Send a deletion request?</Text>
                <Text style={styles.sectionBody}>You can keep using Pickup Games while the request is pending. The beta team must verify and process it.</Text>
              </View>
              <View style={styles.confirmationActions}>
                <View style={styles.action}><ActionButton variant="secondary" label="Keep account" onPress={() => setConfirmingDeletion(false)} /></View>
                <View style={styles.action}><ActionButton variant="danger" label="Send deletion request" loading={requestDeletion.isPending} onPress={() => requestDeletion.mutate()} /></View>
              </View>
            </View>
          ) : null}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function formatRequestDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'recently';
  return date.toLocaleDateString('en-CA', { year: 'numeric', month: 'short', day: 'numeric' });
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.canvas },
  header: { paddingHorizontal: spacing.md, paddingTop: spacing.xs },
  content: { gap: spacing.xl, padding: spacing.md, paddingBottom: spacing.xxl },
  section: { gap: spacing.md },
  sectionCopy: { gap: spacing.xs },
  sectionTitle: { color: colors.ink, fontFamily: fonts.displayMedium, fontSize: 20, lineHeight: 25 },
  sectionBody: { maxWidth: 560, color: colors.inkMuted, fontFamily: fonts.body, fontSize: 14, lineHeight: 20 },
  rule: { height: 1, backgroundColor: colors.border },
  confirmation: { gap: spacing.md, padding: spacing.md, borderWidth: 1, borderColor: colors.danger, borderRadius: radii.medium, backgroundColor: colors.coralSoft },
  confirmationTitle: { color: colors.ink, fontFamily: fonts.bold, fontSize: 16, lineHeight: 21 },
  confirmationActions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  action: { minWidth: 180, flex: 1 },
});