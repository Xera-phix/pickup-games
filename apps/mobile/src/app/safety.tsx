import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { LockOpen, Send, ShieldBan } from 'lucide-react-native';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { queryKeys } from '@/api/cache';
import { useApi } from '@/api/provider';
import type { ConductReportInput, UserBlock } from '@/api/types';
import { FormField } from '@/components/forms/FormField';
import { AppHeader } from '@/components/layout/AppHeader';
import { StateNotice } from '@/components/StateNotice';
import { ActionButton } from '@/components/ui/ActionButton';
import { LoadingState } from '@/components/ui/LoadingState';
import { MotionPressable } from '@/components/ui/MotionPressable';
import type { GameEvent } from '@/domain/models';
import { colors, fonts, radii, spacing } from '@/theme/tokens';

const reportCategories = [
  { label: 'Unsafe conduct', value: 'unsafe_conduct' },
  { label: 'Harassment', value: 'harassment' },
  { label: 'Discrimination', value: 'discrimination' },
  { label: 'Other', value: 'other' },
] as const;

function firstParam(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] ?? '' : value ?? '';
}

export default function SafetyScreen() {
  const params = useLocalSearchParams<{ userId?: string; eventId?: string; displayName?: string }>();
  const initialUserID = firstParam(params.userId);
  const { client } = useApi();
  const queryClient = useQueryClient();
  const blocksQuery = useQuery({ queryKey: queryKeys.blocks, queryFn: () => client.listBlocks() });
  const [blockTarget, setBlockTarget] = useState(initialUserID);
  const [report, setReport] = useState<ConductReportInput>({
    reportedUserId: initialUserID,
    eventId: firstParam(params.eventId),
    category: 'unsafe_conduct',
    details: '',
  });
  const [blockError, setBlockError] = useState<string>();
  const [reportErrors, setReportErrors] = useState<{ reportedUserId?: string; details?: string }>({});
  const [notice, setNotice] = useState<'blocked' | 'unblocked' | 'reported'>();

  const blockUser = useMutation({
    mutationFn: () => client.blockUser(blockTarget.trim()),
    onSuccess: (block) => {
      queryClient.setQueryData<UserBlock[]>(queryKeys.blocks, (blocks) => [
        ...(blocks ?? []).filter((candidate) => candidate.blockedUserId !== block.blockedUserId),
        block,
      ]);
      queryClient.setQueryData<GameEvent[]>(queryKeys.events, (events) =>
        events?.filter((event) => event.host.id !== block.blockedUserId),
      );
      queryClient.removeQueries({ queryKey: ['event'] });
      queryClient.removeQueries({ queryKey: ['messages'] });
      setBlockTarget('');
      setBlockError(undefined);
      setNotice('blocked');
    },
  });
  const unblockUser = useMutation({
    mutationFn: (targetUserId: string) => client.unblockUser(targetUserId),
    onSuccess: (_value, targetUserId) => {
      queryClient.setQueryData<UserBlock[]>(queryKeys.blocks, (blocks) =>
        blocks?.filter((block) => block.blockedUserId !== targetUserId),
      );
      void queryClient.invalidateQueries({ queryKey: queryKeys.events });
      setNotice('unblocked');
    },
  });
  const createReport = useMutation({
    mutationFn: () => client.createConductReport({
      ...report,
      reportedUserId: report.reportedUserId.trim(),
      eventId: report.eventId?.trim() || undefined,
      details: report.details.trim(),
    }),
    onSuccess: () => {
      setReport((current) => ({ ...current, details: '' }));
      setReportErrors({});
      setNotice('reported');
    },
  });

  function submitBlock() {
    if (!blockTarget.trim()) {
      setBlockError('Enter the player ID.');
      return;
    }
    setNotice(undefined);
    blockUser.mutate();
  }

  function submitReport() {
    const errors = {
      reportedUserId: report.reportedUserId.trim() ? undefined : 'Enter the player ID.',
      details: report.details.trim() ? undefined : 'Describe what happened.',
    };
    setReportErrors(errors);
    if (Object.values(errors).some(Boolean)) return;
    setNotice(undefined);
    createReport.mutate();
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.keyboard}>
        <View style={styles.header}><AppHeader title="Safety" eyebrow="Private player controls" onBack={router.back} /></View>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
          {firstParam(params.displayName) ? <StateNotice title={`Player: ${firstParam(params.displayName)}`} body="The player and game context were carried here from the table." /> : null}
          {notice === 'blocked' ? <StateNotice tone="success" title="Player blocked" body="Their hosted games and chat messages are now hidden." /> : null}
          {notice === 'unblocked' ? <StateNotice tone="success" title="Player unblocked" body="Their future games and messages can appear again after discovery refreshes." /> : null}
          {notice === 'reported' ? <StateNotice tone="success" title="Report received" body="The details were stored privately for moderation review." /> : null}

          <View style={styles.section}>
            <View style={styles.sectionCopy}>
              <Text style={styles.sectionTitle}>Block a player</Text>
              <Text style={styles.sectionBody}>You will no longer see each other&apos;s hosted games or chat messages.</Text>
            </View>
            <FormField
              label="Player ID to block"
              placeholder="maya"
              autoCapitalize="none"
              autoCorrect={false}
              maxLength={128}
              value={blockTarget}
              error={blockError}
              onChangeText={(value) => { setBlockTarget(value); setBlockError(undefined); }}
            />
            {blockUser.isError ? <StateNotice tone="error" title="Player not blocked" body={blockUser.error.message} /> : null}
            <ActionButton variant="secondary" label="Block player" icon={<ShieldBan color={colors.ink} size={19} />} loading={blockUser.isPending} onPress={submitBlock} />
          </View>

          <View style={styles.section}>
            <View style={styles.sectionCopy}>
              <Text style={styles.sectionTitle}>Blocked players</Text>
              <Text style={styles.sectionBody}>Unblocking restores future discovery after it refreshes.</Text>
            </View>
            {blocksQuery.isPending ? <LoadingState label="Loading blocked players…" compact /> : null}
            {blocksQuery.isError ? <StateNotice tone="error" title="Blocked players could not load" body={blocksQuery.error.message} actionLabel="Try again" onAction={() => void blocksQuery.refetch()} /> : null}
            {blocksQuery.data?.length === 0 ? <StateNotice title="No blocked players" body="Players you block will appear here." /> : null}
            {blocksQuery.data?.length ? (
              <View style={styles.blockList}>
                {blocksQuery.data.map((block, index) => (
                  <View key={block.blockedUserId} style={[styles.blockRow, index > 0 && styles.blockDivider]}>
                    <View style={styles.blockCopy}>
                      <Text style={styles.blockName}>{block.displayName}</Text>
                      <Text style={styles.blockID}>{block.blockedUserId}</Text>
                    </View>
                    <MotionPressable
                      accessibilityRole="button"
                      accessibilityLabel={`Unblock ${block.displayName}`}
                      disabled={unblockUser.isPending}
                      onPress={() => unblockUser.mutate(block.blockedUserId)}
                      pressedScale={0.96}
                      style={styles.unblockButton}
                    >
                      <LockOpen color={colors.ink} size={17} strokeWidth={2.3} />
                      <Text style={styles.unblockText}>Unblock</Text>
                    </MotionPressable>
                  </View>
                ))}
              </View>
            ) : null}
            {unblockUser.isError ? <StateNotice tone="error" title="Player not unblocked" body={unblockUser.error.message} /> : null}
          </View>

          <View style={styles.section}>
            <View style={styles.sectionCopy}>
              <Text style={styles.sectionTitle}>Report conduct</Text>
              <Text style={styles.sectionBody}>Reports are private. Include enough detail for a fair review.</Text>
            </View>
            <FormField
              label="Player ID to report"
              placeholder="maya"
              autoCapitalize="none"
              autoCorrect={false}
              maxLength={128}
              value={report.reportedUserId}
              error={reportErrors.reportedUserId}
              onChangeText={(reportedUserId) => setReport((current) => ({ ...current, reportedUserId }))}
            />
            <FormField
              label="Game ID (optional)"
              placeholder="wingspan"
              autoCapitalize="none"
              autoCorrect={false}
              value={report.eventId}
              onChangeText={(eventId) => setReport((current) => ({ ...current, eventId }))}
            />
            <View style={styles.categoryField}>
              <Text style={styles.fieldLabel}>Category</Text>
              <View accessibilityLabel="Report category" style={styles.categories}>
                {reportCategories.map((category) => {
                  const selected = category.value === report.category;
                  return (
                    <MotionPressable key={category.value} accessibilityRole="button" accessibilityState={{ selected }} onPress={() => setReport((current) => ({ ...current, category: category.value }))} pressedScale={0.97} style={[styles.category, selected && styles.categorySelected]}>
                      <Text style={[styles.categoryText, selected && styles.categoryTextSelected]}>{category.label}</Text>
                    </MotionPressable>
                  );
                })}
              </View>
            </View>
            <FormField
              label="What happened?"
              hint="Do not include passwords, payment details, or unrelated personal information."
              placeholder="Describe the conduct and when it happened."
              multiline
              maxLength={4000}
              value={report.details}
              error={reportErrors.details}
              onChangeText={(details) => setReport((current) => ({ ...current, details }))}
            />
            {createReport.isError ? <StateNotice tone="error" title="Report not sent" body={createReport.error.message} /> : null}
            <ActionButton label="Send private report" icon={<Send color={colors.surface} size={18} />} loading={createReport.isPending} onPress={submitReport} />
          </View>

          <StateNotice title="Immediate danger" body="Contact local emergency services when someone is in immediate danger." />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.canvas },
  keyboard: { flex: 1 },
  header: { paddingHorizontal: spacing.md, paddingTop: spacing.xs },
  content: { gap: spacing.xl, padding: spacing.md, paddingBottom: spacing.xxl },
  section: { gap: spacing.md },
  sectionCopy: { gap: spacing.xs },
  sectionTitle: { color: colors.ink, fontFamily: fonts.displayMedium, fontSize: 20, lineHeight: 25 },
  sectionBody: { maxWidth: 560, color: colors.inkMuted, fontFamily: fonts.body, fontSize: 14, lineHeight: 20 },
  blockList: { overflow: 'hidden', borderWidth: 1, borderColor: colors.border, borderRadius: radii.medium, backgroundColor: colors.surface },
  blockRow: { minHeight: 68, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: spacing.sm },
  blockDivider: { borderTopWidth: 1, borderTopColor: colors.border },
  blockCopy: { minWidth: 0, flex: 1, gap: 2 },
  blockName: { color: colors.ink, fontFamily: fonts.semibold, fontSize: 15, lineHeight: 20 },
  blockID: { color: colors.inkMuted, fontFamily: fonts.body, fontSize: 12, lineHeight: 17 },
  unblockButton: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: spacing.sm, borderWidth: 1, borderColor: colors.borderStrong, borderRadius: radii.medium, backgroundColor: colors.canvas },
  unblockText: { color: colors.ink, fontFamily: fonts.semibold, fontSize: 13 },
  categoryField: { gap: 5 },
  fieldLabel: { color: colors.ink, fontFamily: fonts.semibold, fontSize: 14, lineHeight: 19 },
  categories: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  category: { minHeight: 44, justifyContent: 'center', paddingHorizontal: spacing.sm, borderWidth: 1, borderColor: colors.borderStrong, borderRadius: radii.pill, backgroundColor: colors.surface },
  categorySelected: { borderColor: colors.ink, backgroundColor: colors.ink },
  categoryText: { color: colors.ink, fontFamily: fonts.semibold, fontSize: 13 },
  categoryTextSelected: { color: colors.surface },
});