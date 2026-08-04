import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { updateProfileCache } from '@/api/cache';
import { useApi } from '@/api/provider';
import { useIdentity } from '@/auth/AuthProvider';
import { PickupMark } from '@/components/brand/PickupMark';
import { FormField } from '@/components/forms/FormField';
import { StateNotice } from '@/components/StateNotice';
import { ActionButton } from '@/components/ui/ActionButton';
import { colors, fonts, spacing } from '@/theme/tokens';

type ProfileForm = {
  displayName: string;
  neighborhood: string;
  bio: string;
};

export default function OnboardingScreen() {
  const { client } = useApi();
  const { completeOnboarding } = useIdentity();
  const queryClient = useQueryClient();
  const [form, setForm] = useState<ProfileForm>({ displayName: '', neighborhood: '', bio: '' });
  const [errors, setErrors] = useState<Partial<Record<keyof ProfileForm, string>>>({});
  const saveProfile = useMutation({
    mutationFn: async () => {
      const profile = await client.updateProfile({
        displayName: form.displayName.trim(),
        neighborhood: form.neighborhood.trim(),
        bio: form.bio.trim(),
      });
      await completeOnboarding();
      return profile;
    },
    onSuccess: (profile) => updateProfileCache(queryClient, profile),
  });

  function update(field: keyof ProfileForm, value: string) {
    setForm((current) => ({ ...current, [field]: value }));
    if (errors[field]) setErrors((current) => ({ ...current, [field]: undefined }));
  }

  function submit() {
    const nextErrors = {
      displayName: form.displayName.trim() ? undefined : 'Enter a display name.',
      neighborhood: form.neighborhood.trim() ? undefined : 'Enter your neighborhood.',
      bio: form.bio.trim() ? undefined : 'Tell players a little about you.',
    };
    setErrors(nextErrors);
    if (Object.values(nextErrors).some(Boolean)) return;
    saveProfile.mutate();
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.keyboard}>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
          <View style={styles.brand}>
            <PickupMark size={34} />
            <Text style={styles.brandName}>Pickup Games</Text>
          </View>
          <View style={styles.intro}>
            <Text accessibilityRole="header" style={styles.title}>Set up your player card.</Text>
            <Text style={styles.body}>Hosts use this to recognize who is joining their table. You can edit it later.</Text>
          </View>
          <View style={styles.form}>
            <FormField
              label="Display name"
              value={form.displayName}
              error={errors.displayName}
              onChangeText={(value) => update('displayName', value)}
              autoCapitalize="words"
              autoComplete="name"
              maxLength={80}
            />
            <FormField
              label="Neighborhood"
              hint="The Toronto area other players will see."
              value={form.neighborhood}
              error={errors.neighborhood}
              onChangeText={(value) => update('neighborhood', value)}
              autoCapitalize="words"
              maxLength={80}
            />
            <FormField
              label="About you"
              hint="Share the games and table style you enjoy."
              value={form.bio}
              error={errors.bio}
              onChangeText={(value) => update('bio', value)}
              multiline
              maxLength={400}
            />
          </View>
          {saveProfile.isError ? (
            <StateNotice
              tone="error"
              title="Setup not finished"
              body="Your profile details may already be saved. Try again to finish setting up your account."
            />
          ) : null}
          <ActionButton label="Finish profile" loading={saveProfile.isPending} onPress={submit} />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.canvas },
  keyboard: { flex: 1 },
  content: { width: '100%', maxWidth: 480, flexGrow: 1, alignSelf: 'center', gap: spacing.lg, padding: spacing.md, paddingVertical: spacing.lg },
  brand: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  brandName: { color: colors.ink, fontFamily: fonts.displayBold, fontSize: 18, lineHeight: 23 },
  intro: { gap: spacing.xs },
  title: { color: colors.ink, fontFamily: fonts.displayBold, fontSize: 28, lineHeight: 34 },
  body: { color: colors.inkMuted, fontFamily: fonts.body, fontSize: 15, lineHeight: 22 },
  form: { gap: spacing.md },
});