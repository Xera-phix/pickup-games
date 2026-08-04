import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { queryKeys, updateProfileCache } from '@/api/cache';
import { useApi } from '@/api/provider';
import type { Profile } from '@/api/types';
import { FormField } from '@/components/forms/FormField';
import { AppHeader } from '@/components/layout/AppHeader';
import { StateNotice } from '@/components/StateNotice';
import { ActionButton } from '@/components/ui/ActionButton';
import { LoadingState } from '@/components/ui/LoadingState';
import { colors, spacing } from '@/theme/tokens';

export default function EditProfileScreen() {
  const { client } = useApi();
  const profileQuery = useQuery({ queryKey: queryKeys.profile, queryFn: () => client.getProfile() });

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.header}><AppHeader title="Edit profile" eyebrow="Public player details" onBack={router.back} /></View>
      {profileQuery.data ? <ProfileForm profile={profileQuery.data} /> : <View style={styles.state}>{profileQuery.isError ? <StateNotice tone="error" title="Profile could not load" body={profileQuery.error.message} /> : <LoadingState label="Loading your player card…" />}</View>}
    </SafeAreaView>
  );
}

function ProfileForm({ profile }: { profile: Profile }) {
  const { client } = useApi();
  const queryClient = useQueryClient();
  const [form, setForm] = useState({ displayName: profile.displayName, neighborhood: profile.neighborhood, bio: profile.bio });
  const [errors, setErrors] = useState<Partial<Record<keyof typeof form, string>>>({});
  const updateProfile = useMutation({
    mutationFn: () => client.updateProfile(form),
    onSuccess: (updatedProfile) => {
      updateProfileCache(queryClient, updatedProfile);
      router.back();
    },
  });

  function submit() {
    const nextErrors = {
      displayName: form.displayName.trim() ? undefined : 'Enter a display name.',
      neighborhood: form.neighborhood.trim() ? undefined : 'Enter your neighborhood.',
      bio: form.bio.trim() ? undefined : 'Tell players a little about you.',
    };
    setErrors(nextErrors);
    if (Object.values(nextErrors).some(Boolean)) return;
    updateProfile.mutate();
  }

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.keyboard}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
        <FormField label="Display name" value={form.displayName} error={errors.displayName} onChangeText={(displayName) => setForm((current) => ({ ...current, displayName }))} />
        <FormField label="Neighborhood" value={form.neighborhood} error={errors.neighborhood} onChangeText={(neighborhood) => setForm((current) => ({ ...current, neighborhood }))} />
        <FormField label="About you" hint="Share the games and table style you enjoy." value={form.bio} error={errors.bio} onChangeText={(bio) => setForm((current) => ({ ...current, bio }))} multiline maxLength={400} />
        {updateProfile.isError ? <StateNotice tone="error" title="Profile not saved" body={updateProfile.error.message} /> : null}
        <ActionButton label="Save profile" loading={updateProfile.isPending} onPress={submit} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.canvas },
  keyboard: { flex: 1 },
  header: { paddingHorizontal: spacing.md, paddingTop: spacing.xs },
  content: { gap: spacing.lg, padding: spacing.md, paddingBottom: spacing.xl },
  state: { flex: 1, justifyContent: 'center', padding: spacing.md },
});