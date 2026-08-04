import { useQuery } from '@tanstack/react-query';
import type { Href } from 'expo-router';
import { router } from 'expo-router';
import { MessageCircle } from 'lucide-react-native';
import { FlatList, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useApi } from '@/api/provider';
import { useIdentity } from '@/auth/AuthProvider';
import { AppHeader } from '@/components/layout/AppHeader';
import { StateNotice } from '@/components/StateNotice';
import { ConversationListSkeleton } from '@/components/ui/LoadingState';
import { MotionPressable } from '@/components/ui/MotionPressable';
import { formatEventWindow } from '@/domain/events';
import { colors, fonts, radii, spacing } from '@/theme/tokens';

export default function MessagesScreen() {
  const { client } = useApi();
  const { userId } = useIdentity();
  const eventsQuery = useQuery({ queryKey: ['events'], queryFn: () => client.listEvents() });
  const conversations = (eventsQuery.data ?? []).filter((event) => event.membershipState === 'confirmed' || event.host.id === userId);

  return (
    <SafeAreaView edges={['top']} style={styles.safeArea}>
      <FlatList
        data={conversations}
        keyExtractor={(event) => event.id}
        contentContainerStyle={styles.content}
        ListHeaderComponent={<AppHeader title="Messages" eyebrow="Confirmed game chats" />}
        ListEmptyComponent={
          <View style={styles.empty}>
            {eventsQuery.isError ? (
              <StateNotice tone="error" title="Conversations could not load" body={eventsQuery.error.message} actionLabel="Try again" onAction={eventsQuery.refetch} />
            ) : eventsQuery.isPending ? (
              <ConversationListSkeleton />
            ) : (
              <StateNotice title="No conversations yet" body="Join a game to open its private table chat." />
            )}
          </View>
        }
        renderItem={({ item }) => (
          <MotionPressable accessibilityRole="button" accessibilityLabel={`Open chat for ${item.title}`} onPress={() => router.push({ pathname: '/chat/[eventId]', params: { eventId: item.id } } as Href)} pressedScale={0.99} style={styles.row}>
            <View style={styles.icon}><MessageCircle color={colors.teal} size={22} strokeWidth={2.2} /></View>
            <View style={styles.rowCopy}>
              <Text numberOfLines={1} style={styles.title}>{item.title}</Text>
              <Text numberOfLines={1} style={styles.meta}>{formatEventWindow(item)}</Text>
            </View>
          </MotionPressable>
        )}
        ItemSeparatorComponent={() => <View style={styles.separator} />}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.canvas },
  content: { flexGrow: 1, gap: spacing.lg, padding: spacing.md, paddingBottom: spacing.xl },
  empty: { marginTop: spacing.lg },
  row: { minHeight: 72, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: spacing.sm, borderWidth: 1, borderColor: colors.border, borderRadius: radii.medium, backgroundColor: colors.surface },
  icon: { width: 42, height: 42, alignItems: 'center', justifyContent: 'center', borderRadius: 21, backgroundColor: colors.tealSoft },
  rowCopy: { minWidth: 0, flex: 1, gap: 3 },
  title: { color: colors.ink, fontFamily: fonts.displayMedium, fontSize: 16, lineHeight: 21 },
  meta: { color: colors.inkMuted, fontFamily: fonts.body, fontSize: 12, lineHeight: 17 },
  separator: { height: spacing.sm },
});