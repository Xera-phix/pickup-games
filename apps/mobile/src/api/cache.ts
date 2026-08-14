import type { QueryClient } from '@tanstack/react-query';

import type { Profile } from '@/api/types';
import type { GameEvent } from '@/domain/models';

export const queryKeys = {
  events: ['events'] as const,
  event: (eventId: string) => ['event', eventId] as const,
  memberships: (eventId: string) => ['memberships', eventId] as const,
  messages: (eventId: string) => ['messages', eventId] as const,
  profile: ['profile'] as const,
  preferences: ['preferences'] as const,
  blocks: ['blocks'] as const,
  accountDeletion: ['account-deletion'] as const,
  savedEvents: ['saved-events'] as const,
};

export function updateEventCache(queryClient: QueryClient, event: GameEvent) {
  queryClient.setQueryData(queryKeys.event(event.id), event);
  queryClient.setQueryData<GameEvent[]>(queryKeys.events, (events) =>
    events?.map((candidate) => candidate.id === event.id ? event : candidate),
  );
}

export function updateProfileCache(queryClient: QueryClient, profile: Profile) {
  const updateHost = (event: GameEvent | undefined) => event?.host.id === profile.id ? {
    ...event,
    host: {
      ...event.host,
      name: profile.displayName,
      gamesHosted: profile.gamesHosted,
      reliabilityPercent: profile.reliabilityPercent,
    },
  } : event;

  queryClient.setQueryData(queryKeys.profile, profile);
  queryClient.setQueryData<GameEvent[]>(queryKeys.events, (events) => events?.map((event) => updateHost(event)!));
  queryClient.setQueriesData<GameEvent>({ queryKey: ['event'] }, updateHost);
}