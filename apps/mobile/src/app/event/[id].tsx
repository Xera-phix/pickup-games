import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Image } from 'expo-image';
import type { Href } from 'expo-router';
import { router, useLocalSearchParams } from 'expo-router';
import { Clock3, LockKeyhole, MapPin, MessageCircle, ShieldCheck, UsersRound } from 'lucide-react-native';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { queryKeys, updateEventCache } from '@/api/cache';
import { useApi } from '@/api/provider';
import { useIdentity } from '@/auth/AuthProvider';
import { AppHeader } from '@/components/layout/AppHeader';
import { StateNotice } from '@/components/StateNotice';
import { ActionButton } from '@/components/ui/ActionButton';
import { LoadingState } from '@/components/ui/LoadingState';
import { formatEventWindow, getCommitmentAction } from '@/domain/events';
import { getEventArtwork } from '@/fixtures/artwork';
import { getTorontoEventIds } from '@/fixtures/toronto';
import { colors, fonts, radii, spacing } from '@/theme/tokens';

export function generateStaticParams() {
  return getTorontoEventIds().map((id) => ({ id }));
}

export default function EventDetailsScreen() {
  const params = useLocalSearchParams<{ id: string }>();
  const eventId = Array.isArray(params.id) ? params.id[0] : params.id;
  const { client } = useApi();
  const { userId } = useIdentity();
  const queryClient = useQueryClient();
  const eventQuery = useQuery({ queryKey: queryKeys.event(eventId), queryFn: () => client.getEvent(eventId), enabled: Boolean(eventId) });
  const commitment = useMutation({
    mutationFn: async (operation: 'join' | 'leave') => operation === 'join' ? client.joinEvent(eventId) : client.leaveEvent(eventId),
    onSuccess: (event) => updateEventCache(queryClient, event),
  });
  const event = eventQuery.data;

  if (!event) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.header}><AppHeader title="Game details" onBack={router.back} /></View>
        <View style={styles.center}>
          {eventQuery.isError ? <StateNotice tone="error" title="Game could not load" body={eventQuery.error.message} actionLabel="Try again" onAction={eventQuery.refetch} /> : <LoadingState label="Setting up game details…" />}
        </View>
      </SafeAreaView>
    );
  }

  const action = getCommitmentAction(event, userId ?? '');
  const isHost = event.host.id === userId;
  const isCancelled = event.status === 'cancelled';
  const canChat = !isCancelled && (isHost || event.membershipState === 'confirmed');
  const openSeats = Math.max(0, event.capacity - event.confirmedCount);

  function handleCommitment() {
    if (action.operation === 'manage') {
      router.push({ pathname: '/manage/[id]', params: { id: eventId } } as Href);
      return;
    }
    commitment.mutate(action.operation);
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.header}><AppHeader title={event.game} eyebrow={event.neighborhood} onBack={router.back} /></View>
      <ScrollView contentContainerStyle={styles.content}>
        <Image source={getEventArtwork(event.imageKey)} contentFit="cover" loading="eager" style={styles.hero} accessibilityLabel={`${event.game} board game table`} />
        <View style={styles.titleBlock}>
          <Text style={styles.window}>{formatEventWindow(event)}</Text>
          <Text style={styles.title}>{event.title}</Text>
          <Text style={styles.description}>{event.description}</Text>
        </View>

        {isCancelled ? <StateNotice title="This game was cancelled" body="The host closed this table. No new joins, messages, or seat decisions are available." /> : null}
        {!isCancelled && action.notice ? <StateNotice tone="success" title={action.notice} body={event.membershipState === 'confirmed' || isHost ? 'The exact meeting point and table chat are unlocked.' : event.membershipState === 'pending' ? 'The host will review your seat request.' : "You'll be added automatically if an eligible seat opens. Reopen this game to check your status."} /> : null}
        {commitment.isError ? <StateNotice tone="error" title="Commitment not changed" body={commitment.error.message} /> : null}

        <View style={styles.facts}>
          <Fact icon={<Clock3 color={colors.teal} size={20} />} title={`${event.durationMinutes} minutes`} body={`${event.difficulty} · ${event.teachingLevel}`} />
          <Fact icon={<UsersRound color={colors.teal} size={20} />} title={`${event.confirmedCount} of ${event.capacity} seats filled`} body={openSeats === 0 ? 'Join the waitlist' : `${openSeats} ${openSeats === 1 ? 'seat' : 'seats'} still open`} />
          <Fact icon={<MapPin color={colors.teal} size={20} />} title={event.venueName} body={event.exactAddress ? `${event.exactAddress}, ${event.neighborhood}` : `${event.neighborhood} · ${event.distanceKm.toFixed(1)} km away`} />
        </View>

        {!event.exactAddress ? <StateNotice title="Exact address protected" body="The meeting address appears after your seat is confirmed." /> : null}

        <View style={styles.host}>
          <View style={styles.avatar}><Text style={styles.avatarText}>{event.host.name.slice(0, 1)}</Text></View>
          <View style={styles.hostCopy}>
            <Text style={styles.hostLabel}>Hosted by {event.host.name}</Text>
            <Text style={styles.hostMeta}>{event.host.gamesHosted} games hosted · {event.host.reliabilityPercent}% reliable</Text>
          </View>
          <ShieldCheck color={colors.green} size={20} strokeWidth={2.3} />
        </View>
      </ScrollView>
      {!isCancelled ? (
        <View style={styles.footer}>
          {canChat ? <View style={styles.footerButton}><ActionButton variant="secondary" label="Open chat" icon={<MessageCircle color={colors.ink} size={19} />} onPress={() => router.push({ pathname: '/chat/[eventId]', params: { eventId: event.id } } as Href)} /></View> : <LockKeyhole color={colors.teal} size={20} />}
          <View style={styles.footerButton}><ActionButton label={action.label} loading={commitment.isPending} onPress={handleCommitment} variant={action.operation === 'leave' ? 'secondary' : 'primary'} /></View>
        </View>
      ) : null}
    </SafeAreaView>
  );
}

function Fact({ icon, title, body }: { icon: React.ReactNode; title: string; body: string }) {
  return <View style={styles.fact}>{icon}<View style={styles.factCopy}><Text style={styles.factTitle}>{title}</Text><Text style={styles.factBody}>{body}</Text></View></View>;
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.canvas },
  header: { paddingHorizontal: spacing.md, paddingTop: spacing.xs },
  center: { flex: 1, justifyContent: 'center', padding: spacing.md },
  content: { gap: spacing.lg, paddingHorizontal: spacing.md, paddingTop: spacing.sm, paddingBottom: spacing.xl },
  hero: { width: '100%', aspectRatio: 16 / 9, borderRadius: radii.medium, backgroundColor: colors.tealSoft },
  titleBlock: { gap: spacing.xs },
  window: { color: colors.coralDark, fontFamily: fonts.bold, fontSize: 14, lineHeight: 19 },
  title: { color: colors.ink, fontFamily: fonts.displayBold, fontSize: 25, lineHeight: 30 },
  description: { color: colors.inkMuted, fontFamily: fonts.body, fontSize: 15, lineHeight: 22 },
  facts: { gap: spacing.md },
  fact: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  factCopy: { minWidth: 0, flex: 1, gap: 2 },
  factTitle: { color: colors.ink, fontFamily: fonts.semibold, fontSize: 14, lineHeight: 19 },
  factBody: { color: colors.inkMuted, fontFamily: fonts.body, fontSize: 13, lineHeight: 18 },
  host: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.sm, borderTopWidth: 1, borderTopColor: colors.border },
  avatar: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 22, backgroundColor: colors.teal },
  avatarText: { color: colors.surface, fontFamily: fonts.bold, fontSize: 16 },
  hostCopy: { minWidth: 0, flex: 1, gap: 2 },
  hostLabel: { color: colors.ink, fontFamily: fonts.semibold, fontSize: 14 },
  hostMeta: { color: colors.inkMuted, fontFamily: fonts.body, fontSize: 12 },
  footer: { minHeight: 78, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: spacing.sm, borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: colors.surface },
  footerButton: { flex: 1 },
});