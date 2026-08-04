import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { ChevronRight, CircleUserRound, ShieldCheck } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useApi } from '@/api/provider';
import type { Preferences } from '@/api/types';
import { AppHeader } from '@/components/layout/AppHeader';
import { StateNotice } from '@/components/StateNotice';
import { LoadedContent, LoadingState } from '@/components/ui/LoadingState';
import { MotionPressable } from '@/components/ui/MotionPressable';
import { colors, fonts, radii, spacing } from '@/theme/tokens';

export default function SettingsScreen() {
  const { client, isDemoMode } = useApi();
  const queryClient = useQueryClient();
  const preferencesQuery = useQuery({ queryKey: ['preferences'], queryFn: () => client.getPreferences() });
  const updatePreferences = useMutation({
    mutationFn: (input: Partial<Preferences>) => client.updatePreferences(input),
    onMutate: async (input) => {
      await queryClient.cancelQueries({ queryKey: ['preferences'] });
      const previous = queryClient.getQueryData<Preferences>(['preferences']);
      queryClient.setQueryData<Preferences>(['preferences'], (current) => current ? { ...current, ...input } : current);
      return { previous };
    },
    onError: (_error, _input, context) => queryClient.setQueryData(['preferences'], context?.previous),
    onSuccess: (preferences) => queryClient.setQueryData(['preferences'], preferences),
  });
  const preferences = preferencesQuery.data;

  return (
    <SafeAreaView edges={['top']} style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.content}>
        <AppHeader title="Settings" eyebrow="Discovery and reminders" />
        {isDemoMode ? <StateNotice title="Demo mode is on" body="Set EXPO_PUBLIC_API_URL to use your local or deployed Go API." /> : null}
        {preferencesQuery.isError ? <StateNotice tone="error" title="Settings could not load" body={preferencesQuery.error.message} /> : null}
        {preferencesQuery.isPending ? <LoadingState label="Loading your preferences…" /> : null}
        {preferences ? (
          <LoadedContent>
            <View style={styles.group}>
              <SettingRow label="Push reminders" body="Unavailable in this beta" value={preferences.pushReminders} disabled onChange={(value) => updatePreferences.mutate({ pushReminders: value })} />
              <View style={styles.divider} />
              <SettingRow label="Weekly email" body="Unavailable in this beta" value={preferences.emailSummaries} disabled onChange={(value) => updatePreferences.mutate({ emailSummaries: value })} />
              <View style={styles.divider} />
              <View style={styles.choiceRow}>
                <View style={styles.rowCopy}><Text style={styles.label}>Discovery radius</Text><Text style={styles.body}>How far to look from your area.</Text></View>
                <SettingChoices label="Discovery radius" value={preferences.radiusKm} options={[2, 5, 10, 20]} format={(value) => `${value} km`} onChange={(radiusKm) => updatePreferences.mutate({ radiusKm })} />
              </View>
              <View style={styles.divider} />
              <View style={styles.choiceRow}>
                <View style={styles.rowCopy}><Text style={styles.label}>Reminder time</Text><Text style={styles.body}>How early to nudge you before a game.</Text></View>
                <SettingChoices label="Reminder time" value={preferences.reminderMinutes} options={[30, 60, 120]} format={(value) => value < 60 ? `${value} min` : `${value / 60} hr`} onChange={(reminderMinutes) => updatePreferences.mutate({ reminderMinutes })} />
              </View>
            </View>
          </LoadedContent>
        ) : null}
        {updatePreferences.isError ? <StateNotice tone="error" title="Change not saved" body={updatePreferences.error.message} /> : null}
        <View style={styles.group}>
          <NavigationRow
            icon={<ShieldCheck color={colors.teal} size={21} strokeWidth={2.3} />}
            label="Safety"
            body="Block players or send a private conduct report."
            accessibilityLabel="Open safety controls"
            onPress={() => router.push('/safety')}
          />
          <View style={styles.divider} />
          <NavigationRow
            icon={<CircleUserRound color={colors.teal} size={21} strokeWidth={2.3} />}
            label="Account"
            body="Sign out or request account deletion."
            accessibilityLabel="Open account controls"
            onPress={() => router.push('/account')}
          />
        </View>
        <StateNotice title="Location privacy" body="Discovery uses your area and radius. Exact event addresses unlock only after confirmation." />
      </ScrollView>
    </SafeAreaView>
  );
}

function NavigationRow({ icon, label, body, accessibilityLabel, onPress }: { icon: ReactNode; label: string; body: string; accessibilityLabel: string; onPress: () => void }) {
  return (
    <MotionPressable accessibilityRole="button" accessibilityLabel={accessibilityLabel} onPress={onPress} pressedScale={0.985} style={styles.navigationRow}>
      <View style={styles.navigationIcon}>{icon}</View>
      <View style={styles.rowCopy}><Text style={styles.label}>{label}</Text><Text style={styles.body}>{body}</Text></View>
      <ChevronRight color={colors.inkMuted} size={20} strokeWidth={2.2} />
    </MotionPressable>
  );
}

function SettingChoices({ label, value, options, format, onChange }: { label: string; value: number; options: number[]; format: (value: number) => string; onChange: (value: number) => void }) {
  return (
    <View accessibilityLabel={label} style={styles.choices}>
      {options.map((option) => {
        const selected = option === value;
        return <MotionPressable key={option} accessibilityRole="button" accessibilityState={{ selected }} onPress={() => onChange(option)} pressedScale={0.97} style={[styles.choice, selected && styles.choiceSelected]}><Text style={[styles.choiceText, selected && styles.choiceTextSelected]}>{format(option)}</Text></MotionPressable>;
      })}
    </View>
  );
}

function SettingRow({ label, body, value, disabled = false, onChange }: { label: string; body: string; value: boolean; disabled?: boolean; onChange: (value: boolean) => void }) {
  return (
    <View style={styles.row}>
      <View style={styles.rowCopy}><Text style={styles.label}>{label}</Text><Text style={styles.body}>{body}</Text></View>
      <Switch accessibilityLabel={label} disabled={disabled} value={value} onValueChange={onChange} trackColor={{ false: colors.borderStrong, true: colors.teal }} thumbColor={colors.surface} />
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.canvas },
  content: { flexGrow: 1, gap: spacing.lg, padding: spacing.md, paddingBottom: spacing.xl },
  group: { overflow: 'hidden', borderWidth: 1, borderColor: colors.border, borderRadius: radii.medium, backgroundColor: colors.surface },
  row: { minHeight: 76, flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.sm },
  choiceRow: { gap: spacing.sm, padding: spacing.sm },
  rowCopy: { minWidth: 0, flex: 1, gap: 3 },
  label: { color: colors.ink, fontFamily: fonts.semibold, fontSize: 15, lineHeight: 20 },
  body: { color: colors.inkMuted, fontFamily: fonts.body, fontSize: 13, lineHeight: 18 },
  divider: { height: 1, marginLeft: spacing.sm, backgroundColor: colors.border },
  navigationRow: { minHeight: 76, flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: spacing.sm },
  navigationIcon: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center', borderRadius: radii.small, backgroundColor: colors.tealSoft },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  choice: { minHeight: 44, justifyContent: 'center', paddingHorizontal: spacing.sm, borderWidth: 1, borderColor: colors.borderStrong, borderRadius: radii.pill, backgroundColor: colors.canvas },
  choiceSelected: { borderColor: colors.ink, backgroundColor: colors.ink },
  choiceText: { color: colors.ink, fontFamily: fonts.semibold, fontSize: 12 },
  choiceTextSelected: { color: colors.surface },
});