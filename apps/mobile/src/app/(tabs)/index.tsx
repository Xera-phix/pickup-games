import { useQuery } from '@tanstack/react-query';
import type { Href } from 'expo-router';
import { router } from 'expo-router';
import { useDeferredValue, useState } from 'react';
import { FlatList, RefreshControl, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useApi } from '@/api/provider';
import { AppHeader } from '@/components/layout/AppHeader';
import { EventCard } from '@/components/EventCard';
import { SearchAndFilters } from '@/components/SearchAndFilters';
import { StateNotice } from '@/components/StateNotice';
import { EventListSkeleton } from '@/components/ui/LoadingState';
import { countActiveFilters, filterEvents, sortEvents } from '@/domain/events';
import { useDiscoveryFilters } from '@/features/discovery/DiscoveryProvider';
import { useSavedEvents } from '@/features/saved-events/useSavedEvents';
import { colors, spacing } from '@/theme/tokens';

export default function GamesScreen() {
  const { client, isDemoMode } = useApi();
  const [query, setQuery] = useState('');
  const deferredQuery = useDeferredValue(query);
  const { filters, setFilters, sort, setSort, savedOnly, setSavedOnly } = useDiscoveryFilters();
  const { savedEventIds, isSaved, toggleSaved, togglingEventId } = useSavedEvents();
  const eventsQuery = useQuery({ queryKey: ['events'], queryFn: () => client.listEvents() });
  const filteredEvents = filterEvents(eventsQuery.data ?? [], { ...filters, query: deferredQuery });
  const events = sortEvents(savedOnly ? filteredEvents.filter((event) => savedEventIds.includes(event.id)) : filteredEvents, sort);
  const activeFilterCount = countActiveFilters(filters) + (savedOnly ? 1 : 0);

  function resetDiscovery() {
    setQuery('');
    setFilters({});
    setSavedOnly(false);
    setSort('soonest');
  }

  return (
    <SafeAreaView edges={['top']} style={styles.safeArea}>
      <FlatList
        data={events}
        keyExtractor={(event) => event.id}
        renderItem={({ item }) => (
          <EventCard event={item} saved={isSaved(item.id)} saving={togglingEventId === item.id} onToggleSaved={() => toggleSaved(item.id)} onPress={() => router.push({ pathname: '/event/[id]', params: { id: item.id } } as Href)} />
        )}
        refreshControl={<RefreshControl refreshing={eventsQuery.isRefetching} onRefresh={eventsQuery.refetch} tintColor={colors.teal} />}
        contentContainerStyle={styles.content}
        ItemSeparatorComponent={() => <View style={styles.separator} />}
        ListHeaderComponent={
          <View style={styles.headerContent}>
            <AppHeader title="Games near you" eyebrow="Toronto · within 5 km" onCreate={() => router.push('/host' as Href)} />
            {isDemoMode ? <StateNotice title="Play Store release pending" body="Stay tuned!" /> : null}
            {eventsQuery.isError && eventsQuery.data ? (
              <StateNotice tone="error" title="Games may be out of date" body={eventsQuery.error.message} actionLabel="Try again" onAction={eventsQuery.refetch} />
            ) : null}
            <SearchAndFilters query={query} filters={filters} sort={sort} savedOnly={savedOnly} resultCount={events.length} activeFilterCount={activeFilterCount} onQueryChange={setQuery} onFiltersChange={setFilters} onSortChange={setSort} onSavedOnlyChange={setSavedOnly} onOpenFilters={() => router.push('/filters' as Href)} />
          </View>
        }
        ListEmptyComponent={
          eventsQuery.isError ? (
            <StateNotice tone="error" title="Games could not load" body={eventsQuery.error.message} actionLabel="Try again" onAction={eventsQuery.refetch} />
          ) : eventsQuery.isPending ? (
            <EventListSkeleton />
          ) : (
            <StateNotice title={savedOnly ? 'No saved games match' : 'No matching games'} body={savedOnly ? 'Save a table or reset discovery to see all nearby games.' : 'Clear a filter or try another game or neighborhood.'} actionLabel="Reset discovery" onAction={resetDiscovery} />
          )
        }
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.canvas },
  content: { flexGrow: 1, paddingHorizontal: spacing.md, paddingTop: spacing.sm, paddingBottom: spacing.xl },
  headerContent: { gap: spacing.md, paddingBottom: spacing.md },
  separator: { height: spacing.sm },
});