import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { queryKeys } from '@/api/cache';

import { getSavedEventIds, toggleSavedEvent } from './storage';

export function useSavedEvents() {
  const queryClient = useQueryClient();
  const savedQuery = useQuery({ queryKey: queryKeys.savedEvents, queryFn: getSavedEventIds });
  const toggleMutation = useMutation({
    mutationFn: toggleSavedEvent,
    onSuccess: (eventIds) => queryClient.setQueryData(queryKeys.savedEvents, eventIds),
  });
  const savedEventIds = savedQuery.data ?? [];

  return {
    savedEventIds,
    isSaved: (eventId: string) => savedEventIds.includes(eventId),
    toggleSaved: toggleMutation.mutate,
    togglingEventId: toggleMutation.isPending ? toggleMutation.variables : undefined,
  };
}