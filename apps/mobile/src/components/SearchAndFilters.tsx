import { Bookmark, Search, SlidersHorizontal } from 'lucide-react-native';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

import { MotionPressable } from '@/components/ui/MotionPressable';
import type { EventFilters, EventSort } from '@/domain/models';
import { colors, fonts, radii, spacing } from '@/theme/tokens';

type SearchAndFiltersProps = {
  query: string;
  filters: EventFilters;
  sort: EventSort;
  savedOnly: boolean;
  resultCount: number;
  activeFilterCount: number;
  onQueryChange: (query: string) => void;
  onFiltersChange: (filters: EventFilters) => void;
  onSortChange: (sort: EventSort) => void;
  onSavedOnlyChange: (savedOnly: boolean) => void;
  onOpenFilters: () => void;
};

export function SearchAndFilters({
  query,
  filters,
  sort,
  savedOnly,
  resultCount,
  activeFilterCount,
  onQueryChange,
  onFiltersChange,
  onSortChange,
  onSavedOnlyChange,
  onOpenFilters,
}: SearchAndFiltersProps) {
  const chips = [
    {
      label: 'Saved',
      active: savedOnly,
      icon: <Bookmark color={savedOnly ? colors.surface : colors.ink} fill={savedOnly ? colors.surface : 'transparent'} size={15} />,
      toggle: () => onSavedOnlyChange(!savedOnly),
    },
    {
      label: 'Tonight',
      active: filters.dateWindow === 'tonight',
      icon: undefined,
      toggle: () => onFiltersChange({ ...filters, dateWindow: filters.dateWindow === 'tonight' ? undefined : 'tonight' }),
    },
    {
      label: 'Under 2 hr',
      active: filters.maxDurationMinutes === 120,
      icon: undefined,
      toggle: () => onFiltersChange({ ...filters, maxDurationMinutes: filters.maxDurationMinutes === 120 ? undefined : 120 }),
    },
    {
      label: 'Beginner',
      active: filters.difficulty === 'Easy to learn',
      icon: undefined,
      toggle: () => onFiltersChange({ ...filters, difficulty: filters.difficulty === 'Easy to learn' ? undefined : 'Easy to learn' }),
    },
    {
      label: '2+ seats',
      active: filters.minimumOpenSeats === 2,
      icon: undefined,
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
          accessibilityLabel={activeFilterCount ? `Open all filters, ${activeFilterCount} active` : 'Open all filters'}
          onPress={onOpenFilters}
          pressedScale={0.96}
          style={styles.filterButton}
        >
          <SlidersHorizontal size={20} color={colors.ink} strokeWidth={2.3} />
          {activeFilterCount ? <View style={styles.filterCount}><Text style={styles.filterCountText}>{activeFilterCount}</Text></View> : null}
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
            {chip.icon}
            <Text style={[styles.chipText, chip.active && styles.chipTextActive]}>{chip.label}</Text>
          </MotionPressable>
        ))}
      </ScrollView>

      <View style={styles.resultRow}>
        <Text accessibilityLiveRegion="polite" style={styles.resultCount}>{resultCount} {resultCount === 1 ? 'game' : 'games'}</Text>
        <Text style={styles.resultMeta}>{activeFilterCount ? `${activeFilterCount} active` : 'All nearby tables'}</Text>
      </View>
      <View accessibilityRole="tablist" style={styles.sortGroup}>
        {([
          { label: 'Soonest', value: 'soonest' },
          { label: 'Closest', value: 'closest' },
          { label: 'Open seats', value: 'openSeats' },
        ] as const).map((option) => {
          const selected = sort === option.value;
          return (
            <MotionPressable key={option.value} accessibilityRole="tab" accessibilityState={{ selected }} onPress={() => onSortChange(option.value)} pressedScale={0.98} style={[styles.sortChoice, selected && styles.sortChoiceActive]}>
              <Text style={[styles.sortText, selected && styles.sortTextActive]}>{option.label}</Text>
            </MotionPressable>
          );
        })}
      </View>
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
    position: 'relative',
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.ink,
    borderRadius: radii.medium,
    backgroundColor: colors.yellow,
  },
  filterCount: { position: 'absolute', top: -6, right: -6, minWidth: 22, height: 22, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5, borderWidth: 2, borderColor: colors.canvas, borderRadius: 11, backgroundColor: colors.coral },
  filterCountText: { color: colors.surface, fontFamily: fonts.bold, fontSize: 10 },
  chips: { gap: spacing.xs, paddingRight: spacing.md },
  chip: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingHorizontal: spacing.sm,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    borderRadius: radii.pill,
    backgroundColor: colors.surface,
  },
  chipActive: { borderColor: colors.ink, backgroundColor: colors.ink },
  chipText: { color: colors.ink, fontFamily: fonts.semibold, fontSize: 13 },
  chipTextActive: { color: colors.surface },
  resultRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  resultCount: { color: colors.ink, fontFamily: fonts.bold, fontSize: 13 },
  resultMeta: { color: colors.inkMuted, fontFamily: fonts.medium, fontSize: 12 },
  sortGroup: { minHeight: 44, flexDirection: 'row', overflow: 'hidden', borderWidth: 1, borderColor: colors.borderStrong, borderRadius: radii.medium, backgroundColor: colors.surface },
  sortChoice: { minWidth: 0, flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.xs },
  sortChoiceActive: { backgroundColor: colors.ink },
  sortText: { color: colors.ink, fontFamily: fonts.semibold, fontSize: 12 },
  sortTextActive: { color: colors.surface },
});