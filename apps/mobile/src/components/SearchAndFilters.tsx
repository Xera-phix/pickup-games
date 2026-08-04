import { Search, SlidersHorizontal } from 'lucide-react-native';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { MotionPressable } from '@/components/ui/MotionPressable';
import type { EventFilters } from '@/domain/models';
import { colors, fonts, radii, spacing } from '@/theme/tokens';

type SearchAndFiltersProps = {
  query: string;
  filters: EventFilters;
  onQueryChange: (query: string) => void;
  onFiltersChange: (filters: EventFilters) => void;
  onOpenFilters: () => void;
};

export function SearchAndFilters({
  query,
  filters,
  onQueryChange,
  onFiltersChange,
  onOpenFilters,
}: SearchAndFiltersProps) {
  const chips = [
    {
      label: 'Tonight',
      active: filters.dateWindow === 'tonight',
      toggle: () => onFiltersChange({ ...filters, dateWindow: filters.dateWindow === 'tonight' ? undefined : 'tonight' }),
    },
    {
      label: 'Under 2 hr',
      active: filters.maxDurationMinutes === 120,
      toggle: () => onFiltersChange({ ...filters, maxDurationMinutes: filters.maxDurationMinutes === 120 ? undefined : 120 }),
    },
    {
      label: 'Beginner',
      active: filters.difficulty === 'Easy to learn',
      toggle: () => onFiltersChange({ ...filters, difficulty: filters.difficulty === 'Easy to learn' ? undefined : 'Easy to learn' }),
    },
    {
      label: '2+ seats',
      active: filters.minimumOpenSeats === 2,
      toggle: () => onFiltersChange({ ...filters, minimumOpenSeats: filters.minimumOpenSeats === 2 ? undefined : 2 }),
    },
  ];

  return (
    <View style={styles.wrap}>
      <View style={styles.searchRow}>
        <View style={styles.searchField}>
          <Search size={19} color={colors.inkMuted} strokeWidth={2.2} />
          <TextInput
            accessibilityLabel="Search games"
            value={query}
            onChangeText={onQueryChange}
            placeholder="Game, neighborhood, or host"
            placeholderTextColor={colors.inkMuted}
            returnKeyType="search"
            style={styles.input}
          />
        </View>
        <MotionPressable
          accessibilityRole="button"
          accessibilityLabel="Open all filters"
          onPress={onOpenFilters}
          pressedScale={0.96}
          style={styles.filterButton}
        >
          <SlidersHorizontal size={20} color={colors.ink} strokeWidth={2.3} />
        </MotionPressable>
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
        {chips.map((chip) => (
          <MotionPressable
            key={chip.label}
            accessibilityRole="button"
            accessibilityState={{ selected: chip.active }}
            accessibilityLabel={chip.label}
            onPress={chip.toggle}
            pressedScale={0.97}
            style={[styles.chip, chip.active && styles.chipActive]}
          >
            <Text style={[styles.chipText, chip.active && styles.chipTextActive]}>{chip.label}</Text>
          </MotionPressable>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.sm },
  searchRow: { flexDirection: 'row', gap: spacing.xs },
  searchField: {
    minWidth: 0,
    height: 48,
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.sm,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radii.medium,
    backgroundColor: colors.surface,
  },
  input: { minWidth: 0, flex: 1, color: colors.ink, fontFamily: fonts.body, fontSize: 15 },
  filterButton: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.ink,
    borderRadius: radii.medium,
    backgroundColor: colors.yellow,
  },
  chips: { gap: spacing.xs, paddingRight: spacing.md },
  chip: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: spacing.sm,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radii.pill,
    backgroundColor: colors.surface,
  },
  chipActive: { borderColor: colors.ink, backgroundColor: colors.ink },
  chipText: { color: colors.ink, fontFamily: fonts.semibold, fontSize: 13 },
  chipTextActive: { color: colors.surface },
});