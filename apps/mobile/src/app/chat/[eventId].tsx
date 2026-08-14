import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { Send } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Platform, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { queryKeys } from '@/api/cache';
import { useApi } from '@/api/provider';
import type { ChatMessage } from '@/api/types';
import { useIdentity } from '@/auth/AuthProvider';
import { AppHeader } from '@/components/layout/AppHeader';
import { StateNotice } from '@/components/StateNotice';
import { LoadingState } from '@/components/ui/LoadingState';
import { MotionPressable } from '@/components/ui/MotionPressable';
import { getTorontoEventIds } from '@/fixtures/toronto';
import { colors, fonts, radii, spacing } from '@/theme/tokens';

const timeFormatter = new Intl.DateTimeFormat('en-CA', { hour: 'numeric', minute: '2-digit' });

export function generateStaticParams() {
  return getTorontoEventIds().map((eventId) => ({ eventId }));
}

export default function ChatScreen() {
  const params = useLocalSearchParams<{ eventId: string }>();
  const eventId = Array.isArray(params.eventId) ? params.eventId[0] : params.eventId;
  const { client } = useApi();
  const { userId } = useIdentity();
  const queryClient = useQueryClient();
  const listRef = useRef<FlatList<ChatMessage>>(null);
  const [draft, setDraft] = useState('');
  const eventQuery = useQuery({ queryKey: queryKeys.event(eventId), queryFn: () => client.getEvent(eventId), enabled: Boolean(eventId) });
  const messagesQuery = useQuery({
    queryKey: queryKeys.messages(eventId),
    queryFn: () => client.listMessages(eventId),
    enabled: Boolean(eventId),
    retry: false,
    refetchInterval: 5_000,
  });
  const sendMessage = useMutation({
    mutationFn: () => client.sendMessage(eventId, draft),
    onSuccess: (message) => {
      queryClient.setQueryData<ChatMessage[]>(queryKeys.messages(eventId), (messages) => {
        if (messages?.some((candidate) => candidate.id === message.id)) return messages;
        return [...(messages ?? []), message];
      });
      setDraft('');
    },
  });
  const canSend = draft.trim().length > 0 && !sendMessage.isPending && !messagesQuery.isError;

  return (
    <SafeAreaView style={styles.safeArea}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.keyboard}>
        <View style={styles.header}>
          <AppHeader title={eventQuery.data?.game ?? 'Table chat'} eyebrow={eventQuery.data?.venueName ?? 'Confirmed players only'} onBack={router.back} />
        </View>
        {messagesQuery.isError ? (
          <View style={styles.state}>
            <StateNotice tone="error" title="Chat is locked" body={messagesQuery.error.message} actionLabel="Go back" onAction={router.back} />
          </View>
        ) : (
          <FlatList
            ref={listRef}
            data={messagesQuery.data ?? []}
            keyExtractor={(message) => message.id}
            renderItem={({ item }) => <MessageBubble message={item} mine={item.authorId === userId} />}
            contentContainerStyle={styles.messages}
            ItemSeparatorComponent={() => <View style={styles.separator} />}
            ListEmptyComponent={messagesQuery.isPending ? <LoadingState compact label="Opening table chat…" /> : <Text style={styles.empty}>No messages yet. Start the table chat.</Text>}
            onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: false })}
          />
        )}
        {sendMessage.isError ? <View style={styles.inlineError}><Text style={styles.errorText}>{sendMessage.error.message}</Text></View> : null}
        <View style={styles.composer}>
          <TextInput
            accessibilityLabel="Message the table"
            value={draft}
            onChangeText={setDraft}
            placeholder="Message the table"
            placeholderTextColor={colors.inkMuted}
            multiline
            maxLength={1000}
            style={styles.input}
          />
          <MotionPressable
            accessibilityRole="button"
            accessibilityLabel="Send message"
            accessibilityState={{ disabled: !canSend, busy: sendMessage.isPending }}
            disabled={!canSend}
            onPress={() => sendMessage.mutate()}
            pressedScale={0.94}
            style={[styles.send, !canSend && styles.disabled]}
          >
            <Send color={colors.surface} size={20} strokeWidth={2.5} />
          </MotionPressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function MessageBubble({ message, mine }: { message: ChatMessage; mine: boolean }) {
  return (
    <View style={[styles.bubbleWrap, mine && styles.bubbleWrapMine]}>
      <Text style={styles.author}>{mine ? 'You' : message.author}</Text>
      <View style={[styles.bubble, mine && styles.bubbleMine]}>
        <Text style={[styles.messageBody, mine && styles.messageBodyMine]}>{message.body}</Text>
      </View>
      <Text style={styles.time}>{timeFormatter.format(new Date(message.createdAt))}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.canvas },
  keyboard: { flex: 1 },
  header: { paddingHorizontal: spacing.md, paddingTop: spacing.xs, borderBottomWidth: 1, borderBottomColor: colors.border },
  state: { flex: 1, justifyContent: 'center', padding: spacing.md },
  messages: { flexGrow: 1, justifyContent: 'flex-end', padding: spacing.md },
  separator: { height: spacing.sm },
  empty: { paddingVertical: spacing.xl, textAlign: 'center', color: colors.inkMuted, fontFamily: fonts.body, fontSize: 14 },
  bubbleWrap: { maxWidth: '82%', alignSelf: 'flex-start', gap: 3 },
  bubbleWrapMine: { alignSelf: 'flex-end', alignItems: 'flex-end' },
  author: { color: colors.inkMuted, fontFamily: fonts.medium, fontSize: 11 },
  bubble: { paddingHorizontal: spacing.sm, paddingVertical: 10, borderWidth: 1, borderColor: colors.border, borderRadius: radii.medium, backgroundColor: colors.surface },
  bubbleMine: { borderColor: colors.teal, backgroundColor: colors.teal },
  messageBody: { color: colors.ink, fontFamily: fonts.body, fontSize: 14, lineHeight: 20 },
  messageBodyMine: { color: colors.surface },
  time: { color: colors.inkMuted, fontFamily: fonts.body, fontSize: 10 },
  inlineError: { paddingHorizontal: spacing.md, paddingTop: spacing.xs },
  errorText: { color: colors.danger, fontFamily: fonts.medium, fontSize: 12 },
  composer: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.xs, padding: spacing.sm, borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: colors.surface },
  input: { minHeight: 48, maxHeight: 112, flex: 1, paddingHorizontal: spacing.sm, paddingVertical: 11, borderWidth: 1, borderColor: colors.borderStrong, borderRadius: radii.medium, backgroundColor: colors.canvas, color: colors.ink, fontFamily: fonts.body, fontSize: 15, textAlignVertical: 'top' },
  send: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center', borderRadius: radii.medium, backgroundColor: colors.coral },
  disabled: { opacity: 0.42 },
});