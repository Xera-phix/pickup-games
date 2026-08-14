import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { queryKeys } from '@/api/cache';
import { useApi } from '@/api/provider';
import { useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ActionButton } from '@/components/ui/ActionButton';
import { AppHeader } from '@/components/layout/AppHeader';
import { MotionPressable } from '@/components/ui/MotionPressable';
import type { EventFilters } from '@/domain/models';
import { filterEvents } from '@/domain/events';
import { useDiscoveryFilters } from '@/features/discovery/DiscoveryProvider';
import { colors, fonts, radii, spacing } from '@/theme/tokens';

export default function FiltersScreen() {
  const { client } = useApi();
  const { filters, setFilters } = useDiscoveryFilters();
  const [draft, setDraft] = useState<EventFilters>(filters);
  const eventsQuery = useQuery({ queryKey: queryKeys.events, queryFn: () => client.listEvents() });
  const resultCount = eventsQuery.data ? filterEvents(eventsQuery.data, draft).length : undefined;

  function applyFilters() {
    setFilters(draft);
    router.back();
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.header}><AppHeader title="Filters" eyebrow="Narrow nearby games" onBack={router.back} /></View>
      <ScrollView contentContainerStyle={styles.content}>
        <ChoiceGroup
          title="When"
          value={draft.dateWindow}
          options={[
            { label: 'Any day', value: undefined },
            { label: 'Tonight', value: 'tonight' },
            { label: 'Tomorrow', value: 'tomorrow' },
            { label: 'Weekend', value: 'weekend' },
          ]}
          onChange={(dateWindow) => setDraft({ ...draft, dateWindow })}
        />
        <ChoiceGroup
          title="Maximum table time"
          value={draft.maxDurationMinutes}
          options={[
            { label: 'Any length', value: undefined },
            { label: '90 min', value: 90 },
            { label: '2 hours', value: 120 },
            { label: '3 hours', value: 180 },
          ]}
          onChange={(maxDurationMinutes) => setDraft({ ...draft, maxDurationMinutes })}
        />
        <ChoiceGroup
          title="Difficulty"
          value={draft.difficulty}
          options={[
            { label: 'Any level', value: undefined },
            { label: 'Easy to learn', value: 'Easy to learn' },
            { label: 'Moderate', value: 'Moderate' },
            { label: 'Heavy strategy', value: 'Heavy strategy' },
          ]}
          onChange={(difficulty) => setDraft({ ...draft, difficulty })}
        />
        <ChoiceGroup
          title="Teaching"
          value={draft.teachingLevel}
          options={[
            { label: 'Any table', value: undefined },
            { label: 'Rules taught', value: 'Rules taught' },
            { label: 'First play welcome', value: 'First play welcome' },
            { label: 'Know the rules', value: 'Know the rules' },
          ]}
          onChange={(teachingLevel) => setDraft({ ...draft, teachingLevel })}
        />
        <ChoiceGroup
          title="Open seats"
          value={draft.minimumOpenSeats}
          options={[
            { label: 'Any table', value: undefined },
            { label: '1+ seat', value: 1 },
            { label: '2+ seats', value: 2 },
          ]}
          onChange={(minimumOpenSeats) => setDraft({ ...draft, minimumOpenSeats })}
        />
      </ScrollView>
      <View style={styles.footer}>
        <MotionPressable accessibilityRole="button" onPress={() => setDraft({})} pressedScale={0.97} style={styles.clear}><Text style={styles.clearText}>Clear all</Text></MotionPressable>
        <View style={styles.apply}><ActionButton label={resultCount === undefined ? 'Show games' : `Show ${resultCount} ${resultCount === 1 ? 'game' : 'games'}`} onPress={applyFilters} /></View>
      </View>
    </SafeAreaView>
  );
}

type Choice<T extends string | number> = { label: string; value: T | undefined };

function ChoiceGroup<T extends string | number>({ title, value, options, onChange }: { title: string; value: T | undefined; options: Choice<T>[]; onChange: (value: T | undefined) => void }) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{title}</Text>
      <View style={styles.choices}>
        {options.map((option) => {
          const selected = option.value === value;
          return (
            <MotionPressable
              key={option.label}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              onPress={() => onChange(option.value)}
              pressedScale={0.97}
              style={[styles.choice, selected && styles.choiceSelected]}
            >
              <Text style={[styles.choiceText, selected && styles.choiceTextSelected]}>{option.label}</Text>
            </MotionPressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.canvas },
  header: { paddingHorizontal: spacing.md, paddingTop: spacing.xs },
  content: { gap: spacing.xl, padding: spacing.md, paddingBottom: spacing.xl },
  section: { gap: spacing.sm },
  sectionTitle: { color: colors.ink, fontFamily: fonts.displayMedium, fontSize: 18, lineHeight: 23 },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  choice: { minHeight: 44, justifyContent: 'center', paddingHorizontal: spacing.sm, borderWidth: 1, borderColor: colors.borderStrong, borderRadius: radii.pill, backgroundColor: colors.surface },
  choiceSelected: { borderColor: colors.ink, backgroundColor: colors.ink },
  choiceText: { color: colors.ink, fontFamily: fonts.semibold, fontSize: 13 },
  choiceTextSelected: { color: colors.surface },
  footer: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: spacing.md, borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: colors.surface },
  clear: { minHeight: 50, justifyContent: 'center', paddingHorizontal: spacing.sm },
  clearText: { color: colors.ink, fontFamily: fonts.bold, fontSize: 14 },
  apply: { flex: 1 },
});