import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { Check, ShieldCheck, X } from 'lucide-react-native';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { queryKeys, updateEventCache } from '@/api/cache';
import { useApi } from '@/api/provider';
import type { EventMembership, MembershipDecision } from '@/api/types';
import { AppHeader } from '@/components/layout/AppHeader';
import { StateNotice } from '@/components/StateNotice';
import { ActionButton } from '@/components/ui/ActionButton';
import { LoadingState } from '@/components/ui/LoadingState';
import { MotionPressable } from '@/components/ui/MotionPressable';
import { formatEventWindow } from '@/domain/events';
import { getTorontoEventIds } from '@/fixtures/toronto';
import { colors, fonts, radii, spacing } from '@/theme/tokens';

export function generateStaticParams() {
  return getTorontoEventIds().map((id) => ({ id }));
}

export default function ManageEventScreen() {
  const params = useLocalSearchParams<{ id: string }>();
  const eventId = Array.isArray(params.id) ? params.id[0] : params.id;
  const { client } = useApi();
  const queryClient = useQueryClient();
  const [confirmingCancel, setConfirmingCancel] = useState(false);
  const eventQuery = useQuery({ queryKey: queryKeys.event(eventId), queryFn: () => client.getEvent(eventId), enabled: Boolean(eventId) });
  const membershipsQuery = useQuery({ queryKey: queryKeys.memberships(eventId), queryFn: () => client.listEventMemberships(eventId), enabled: Boolean(eventId), retry: false });
  const decideRequest = useMutation({
    mutationFn: ({ memberId, decision }: { memberId: string; decision: MembershipDecision }) => client.decideEventRequest(eventId, memberId, decision),
    onSuccess: async (event) => {
      updateEventCache(queryClient, event);
      await queryClient.invalidateQueries({ queryKey: queryKeys.memberships(eventId) });
    },
  });
  const cancelEvent = useMutation({
    mutationFn: () => client.cancelEvent(eventId),
    onSuccess: (cancelledEvent) => {
      updateEventCache(queryClient, cancelledEvent);
      setConfirmingCancel(false);
    },
  });
  const event = eventQuery.data;
  const memberships = membershipsQuery.data ?? [];
  const pending = memberships.filter((membership) => membership.state === 'pending');
  const confirmed = memberships.filter((membership) => membership.state === 'confirmed');
  const waitlisted = memberships.filter((membership) => membership.state === 'waitlisted');

  if (eventQuery.isPending || membershipsQuery.isPending) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.header}><AppHeader title="Manage table" eyebrow={event?.game ?? 'Host tools'} onBack={router.back} /></View>
        <LoadingState label="Loading the table roster…" />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.header}><AppHeader title="Manage table" eyebrow={event?.game ?? 'Host tools'} onBack={router.back} /></View>
      <ScrollView contentContainerStyle={styles.content}>
        {event ? (
          <View style={styles.eventSummary}>
            <Text style={styles.eventTitle}>{event.title}</Text>
            <Text style={styles.eventMeta}>{formatEventWindow(event)} · {event.confirmedCount}/{event.capacity} confirmed</Text>
          </View>
        ) : null}
        {event?.status === 'cancelled' ? <StateNotice title="Game cancelled" body="Players can still review the table details, but no new commitments or seat decisions are accepted." /> : null}
        {membershipsQuery.isError ? <StateNotice tone="error" title="Table roster unavailable" body={membershipsQuery.error.message} actionLabel="Try again" onAction={membershipsQuery.refetch} /> : null}
        {decideRequest.isError ? <StateNotice tone="error" title="Request not changed" body={decideRequest.error.message} /> : null}
        {cancelEvent.isError ? <StateNotice tone="error" title="Game not cancelled" body={cancelEvent.error.message} /> : null}

        <RosterSection title={`Seat requests · ${pending.length}`} empty="No pending requests.">
          {pending.map((membership) => (
            <MemberRow key={membership.userId} membership={membership}>
              <MotionPressable
                accessibilityRole="button"
                accessibilityLabel={`Decline ${membership.displayName}`}
                disabled={decideRequest.isPending || event?.status !== 'open'}
                onPress={() => decideRequest.mutate({ memberId: membership.userId, decision: 'decline' })}
                pressedScale={0.94}
                style={styles.declineButton}
              >
                <X color={colors.danger} size={19} strokeWidth={2.5} />
              </MotionPressable>
              <MotionPressable
                accessibilityRole="button"
                accessibilityLabel={`Approve ${membership.displayName}`}
                disabled={decideRequest.isPending || event?.status !== 'open'}
                onPress={() => decideRequest.mutate({ memberId: membership.userId, decision: 'approve' })}
                pressedScale={0.94}
                style={styles.approveButton}
              >
                <Check color={colors.surface} size={19} strokeWidth={2.7} />
              </MotionPressable>
            </MemberRow>
          ))}
        </RosterSection>

        <RosterSection title={`Confirmed · ${confirmed.length}`} empty="No confirmed players yet.">
          {confirmed.map((membership) => <MemberRow key={membership.userId} membership={membership} />)}
        </RosterSection>

        {waitlisted.length ? (
          <RosterSection title={`Waitlist · ${waitlisted.length}`} empty="">
            {waitlisted.map((membership) => <MemberRow key={membership.userId} membership={membership} />)}
          </RosterSection>
        ) : null}

        <StateNotice title="Private host context" body="Reliability helps you make a seat decision. Would-play-again feedback and conduct reports are never shown here." />

        {event?.status === 'open' ? (
          <View style={styles.cancelSection}>
            <Text style={styles.sectionTitle}>Cancel this game</Text>
            {confirmingCancel ? (
              <>
                <StateNotice tone="error" title="Cancel for everyone?" body="The game will leave discovery and stop accepting players. This cannot be undone." />
                <View style={styles.cancelActions}>
                  <View style={styles.cancelAction}><ActionButton variant="secondary" label="Keep game" onPress={() => setConfirmingCancel(false)} /></View>
                  <View style={styles.cancelAction}><ActionButton variant="danger" label="Cancel game" loading={cancelEvent.isPending} onPress={() => cancelEvent.mutate()} /></View>
                </View>
              </>
            ) : <ActionButton variant="secondary" label="Cancel game" onPress={() => setConfirmingCancel(true)} />}
          </View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

function RosterSection({ title, empty, children }: { title: string; empty: string; children: React.ReactNode }) {
  const hasChildren = Array.isArray(children) ? children.length > 0 : Boolean(children);
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {hasChildren ? <View style={styles.roster}>{children}</View> : <Text style={styles.empty}>{empty}</Text>}
    </View>
  );
}

function MemberRow({ membership, children }: { membership: EventMembership; children?: React.ReactNode }) {
  return (
    <View style={styles.memberRow}>
      <View style={styles.avatar}><Text style={styles.avatarText}>{membership.displayName.slice(0, 1)}</Text></View>
      <View style={styles.memberCopy}>
        <Text numberOfLines={1} style={styles.memberName}>{membership.displayName}</Text>
        <View style={styles.reliability}><ShieldCheck color={colors.green} size={14} strokeWidth={2.4} /><Text style={styles.memberMeta}>{membership.reliabilityPercent}% reliable</Text></View>
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.canvas },
  header: { paddingHorizontal: spacing.md, paddingTop: spacing.xs },
  content: { gap: spacing.lg, padding: spacing.md, paddingBottom: spacing.xl },
  eventSummary: { gap: 4, paddingBottom: spacing.sm, borderBottomWidth: 1, borderBottomColor: colors.border },
  eventTitle: { color: colors.ink, fontFamily: fonts.displayBold, fontSize: 20, lineHeight: 25 },
  eventMeta: { color: colors.inkMuted, fontFamily: fonts.body, fontSize: 13, lineHeight: 18 },
  section: { gap: spacing.sm },
  sectionTitle: { color: colors.ink, fontFamily: fonts.displayMedium, fontSize: 18, lineHeight: 23 },
  roster: { overflow: 'hidden', borderWidth: 1, borderColor: colors.border, borderRadius: radii.medium, backgroundColor: colors.surface },
  empty: { color: colors.inkMuted, fontFamily: fonts.body, fontSize: 14, lineHeight: 20 },
  memberRow: { minHeight: 68, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: spacing.sm, borderBottomWidth: 1, borderBottomColor: colors.border },
  avatar: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 20, backgroundColor: colors.tealSoft },
  avatarText: { color: colors.teal, fontFamily: fonts.bold, fontSize: 15 },
  memberCopy: { minWidth: 0, flex: 1, gap: 3 },
  memberName: { color: colors.ink, fontFamily: fonts.semibold, fontSize: 14, lineHeight: 19 },
  reliability: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  memberMeta: { color: colors.inkMuted, fontFamily: fonts.body, fontSize: 12 },
  declineButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.danger, borderRadius: radii.medium, backgroundColor: colors.surface },
  approveButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: radii.medium, backgroundColor: colors.green },
  cancelSection: { gap: spacing.sm, paddingTop: spacing.sm, borderTopWidth: 1, borderTopColor: colors.border },
  cancelActions: { flexDirection: 'row', gap: spacing.sm },
  cancelAction: { flex: 1 },
});