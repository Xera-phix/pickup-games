import { useQuery } from '@tanstack/react-query';
import type { Href } from 'expo-router';
import { router } from 'expo-router';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useApi } from '@/api/provider';
import { useIdentity } from '@/auth/AuthProvider';
import { AppHeader } from '@/components/layout/AppHeader';
import { StateNotice } from '@/components/StateNotice';
import { LoadedContent, LoadingState } from '@/components/ui/LoadingState';
import { MotionPressable } from '@/components/ui/MotionPressable';
import { formatEventWindow } from '@/domain/events';
import { colors, fonts, radii, spacing } from '@/theme/tokens';

export default function ProfileScreen() {
  const { client } = useApi();
  const { userId } = useIdentity();
  const profileQuery = useQuery({ queryKey: ['profile'], queryFn: () => client.getProfile() });
  const eventsQuery = useQuery({ queryKey: ['events'], queryFn: () => client.listEvents() });
  const profile = profileQuery.data;
  const myGames = (eventsQuery.data ?? []).filter((event) => event.host.id === userId || event.membershipState === 'confirmed');

  return (
    <SafeAreaView edges={['top']} style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.content}>
        <AppHeader title="Profile" eyebrow="Your public player card" onEdit={() => router.push('/edit-profile' as Href)} />
        {profileQuery.isError ? <StateNotice tone="error" title="Profile could not load" body={profileQuery.error.message} /> : null}
        {profileQuery.isPending ? <LoadingState label="Loading your player card…" /> : null}
        {profile ? (
          <LoadedContent style={styles.loaded}>
            <View style={styles.identity}>
              <View style={styles.avatar}><Text style={styles.avatarText}>{profile.displayName.slice(0, 1)}</Text></View>
              <View style={styles.identityCopy}>
                <Text style={styles.name}>{profile.displayName}</Text>
                <Text style={styles.neighborhood}>{profile.neighborhood}</Text>
              </View>
            </View>
            <View style={styles.reliability}>
              <Text style={styles.reliabilityValue}>{profile.reliabilityPercent}%</Text>
              <View style={styles.reliabilityCopy}>
                <Text style={styles.sectionTitle}>Attendance reliability</Text>
                <Text style={styles.body}>Based on confirmed games, late cancellations, and no-shows.</Text>
              </View>
            </View>
            <View style={styles.stats}>
              <Stat value={profile.gamesPlayed} label="Played" />
              <Stat value={profile.gamesHosted} label="Hosted" />
              <Stat value={profile.noShows} label="No-shows" />
            </View>
            <View style={styles.about}>
              <Text style={styles.sectionTitle}>About</Text>
              <Text style={styles.body}>{profile.bio}</Text>
            </View>
            <StateNotice title="Feedback stays private" body="Hosts see your attendance reliability. Would-play-again responses and conduct reports are never public." />
            <View style={styles.about}>
              <Text style={styles.sectionTitle}>Your upcoming games</Text>
              {eventsQuery.isPending ? <LoadingState compact label="Loading your games…" /> : myGames.length ? myGames.map((event) => (
                <MotionPressable key={event.id} accessibilityRole="button" accessibilityLabel={`View ${event.title}`} onPress={() => router.push({ pathname: '/event/[id]', params: { id: event.id } } as Href)} pressedScale={0.99} style={styles.gameRow}>
                  <Text numberOfLines={1} style={styles.gameTitle}>{event.title}</Text>
                  <Text style={styles.gameMeta}>{formatEventWindow(event)} · {event.host.id === userId ? 'Hosting' : 'Going'}</Text>
                </MotionPressable>
              )) : <Text style={styles.body}>Games you join or host will appear here.</Text>}
            </View>
          </LoadedContent>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

function Stat({ value, label }: { value: number; label: string }) {
  return <View style={styles.stat}><Text style={styles.statValue}>{value}</Text><Text style={styles.statLabel}>{label}</Text></View>;
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.canvas },
  content: { flexGrow: 1, gap: spacing.lg, padding: spacing.md, paddingBottom: spacing.xl },
  loaded: { gap: spacing.lg },
  identity: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  avatar: { width: 72, height: 72, alignItems: 'center', justifyContent: 'center', borderRadius: 36, backgroundColor: colors.teal },
  avatarText: { color: colors.surface, fontFamily: fonts.displayBold, fontSize: 28 },
  identityCopy: { gap: 2 },
  name: { color: colors.ink, fontFamily: fonts.displayBold, fontSize: 22, lineHeight: 27 },
  neighborhood: { color: colors.inkMuted, fontFamily: fonts.body, fontSize: 14 },
  reliability: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md, borderWidth: 1, borderColor: colors.green, borderRadius: radii.medium, backgroundColor: colors.greenSoft },
  reliabilityValue: { color: colors.green, fontFamily: fonts.displayBold, fontSize: 28 },
  reliabilityCopy: { minWidth: 0, flex: 1, gap: 2 },
  stats: { flexDirection: 'row', borderWidth: 1, borderColor: colors.border, borderRadius: radii.medium, backgroundColor: colors.surface },
  stat: { minWidth: 0, flex: 1, alignItems: 'center', gap: 2, paddingVertical: spacing.md },
  statValue: { color: colors.ink, fontFamily: fonts.displayBold, fontSize: 21 },
  statLabel: { color: colors.inkMuted, fontFamily: fonts.medium, fontSize: 12 },
  about: { gap: spacing.xs },
  sectionTitle: { color: colors.ink, fontFamily: fonts.bold, fontSize: 15, lineHeight: 20 },
  body: { color: colors.inkMuted, fontFamily: fonts.body, fontSize: 14, lineHeight: 21 },
  gameRow: { gap: 3, paddingVertical: spacing.sm, borderBottomWidth: 1, borderBottomColor: colors.border },
  gameTitle: { color: colors.ink, fontFamily: fonts.semibold, fontSize: 14, lineHeight: 19 },
  gameMeta: { color: colors.inkMuted, fontFamily: fonts.body, fontSize: 12, lineHeight: 17 },
});