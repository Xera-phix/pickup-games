import { render, waitFor } from '@testing-library/react-native';

import { DemoApiClient } from '@/api/demoClient';
import { AppProvider } from '@/api/provider';
import MessagesScreen from '@/app/(tabs)/messages';
import ProfileScreen from '@/app/(tabs)/profile';
import ChatScreen from '@/app/chat/[eventId]';
import EventDetailsScreen from '@/app/event/[id]';
import type { GameEvent } from '@/domain/models';
import { createTorontoEvents } from '@/fixtures/toronto';
import { createTestQueryClient } from '@/test-utils/queryClient';

const viewerId = 'viewer-42';

jest.mock('expo-router', () => ({
  router: { back: jest.fn(), push: jest.fn() },
  useLocalSearchParams: () => ({ id: 'viewer-event', eventId: 'viewer-event' }),
}));

jest.mock('@/auth/AuthProvider', () => ({
  useIdentity: () => ({ userId: viewerId }),
  useOptionalIdentity: () => null,
}));

function hostedEvent(): GameEvent {
  return {
    ...createTorontoEvents(new Date('2026-08-03T16:00:00.000Z'))[0],
    id: 'viewer-event',
    title: 'Viewer hosted table',
    host: {
      id: viewerId,
      name: 'Taylor Morgan',
      gamesHosted: 7,
      reliabilityPercent: 98,
    },
    membershipState: 'none',
    attendeeIds: [viewerId],
  };
}

describe('viewer-specific screens', () => {
  it('shows host controls when the signed-in viewer owns the event', async () => {
    const client = new DemoApiClient();
    jest.spyOn(client, 'getEvent').mockResolvedValue(hostedEvent());

    const screen = await render(
      <AppProvider client={client} queryClient={createTestQueryClient()}>
        <EventDetailsScreen />
      </AppProvider>,
    );

    await waitFor(() => expect(screen.getByRole('button', { name: 'Manage game' })).toBeTruthy());
    expect(screen.getByRole('button', { name: 'Open chat' })).toBeTruthy();
  });

  it('explains automatic promotion without promising a notification', async () => {
    const client = new DemoApiClient();
    jest.spyOn(client, 'getEvent').mockResolvedValue({
      ...hostedEvent(),
      host: { id: 'host-42', name: 'Morgan Lee', gamesHosted: 3, reliabilityPercent: 96 },
      membershipState: 'waitlisted',
      exactAddress: undefined,
      confirmedCount: 5,
      capacity: 5,
      attendeeIds: ['host-42', 'player-2', 'player-3', 'player-4', 'player-5'],
    });

    const screen = await render(
      <AppProvider client={client} queryClient={createTestQueryClient()}>
        <EventDetailsScreen />
      </AppProvider>,
    );

    await waitFor(() => expect(screen.getByText("You're on the waitlist")).toBeTruthy());
    expect(screen.getByText("You'll be added automatically if an eligible seat opens. Reopen this game to check your status.")).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Open chat' })).toBeNull();
  });

  it('labels messages from the signed-in viewer as their own', async () => {
    const client = new DemoApiClient();
    jest.spyOn(client, 'getEvent').mockResolvedValue(hostedEvent());
    jest.spyOn(client, 'listMessages').mockResolvedValue([
      {
        id: 'viewer-message',
        eventId: 'viewer-event',
        authorId: viewerId,
        author: 'Taylor Morgan',
        body: 'I will bring the game.',
        createdAt: '2026-08-03T17:00:00.000Z',
      },
    ]);

    const screen = await render(
      <AppProvider client={client} queryClient={createTestQueryClient()}>
        <ChatScreen />
      </AppProvider>,
    );

    await waitFor(() => expect(screen.getByText('I will bring the game.')).toBeTruthy());
    expect(screen.getByText('You')).toBeTruthy();
  });

  it('includes games hosted by the signed-in viewer on their profile', async () => {
    const client = new DemoApiClient();
    jest.spyOn(client, 'listEvents').mockResolvedValue([hostedEvent()]);

    const screen = await render(
      <AppProvider client={client} queryClient={createTestQueryClient()}>
        <ProfileScreen />
      </AppProvider>,
    );

    await waitFor(() => expect(screen.getByText('Viewer hosted table')).toBeTruthy());
    expect(screen.getByText(/Hosting$/)).toBeTruthy();
  });

  it('includes conversations for games hosted by the signed-in viewer', async () => {
    const client = new DemoApiClient();
    jest.spyOn(client, 'listEvents').mockResolvedValue([hostedEvent()]);

    const screen = await render(
      <AppProvider client={client} queryClient={createTestQueryClient()}>
        <MessagesScreen />
      </AppProvider>,
    );

    await waitFor(() => expect(screen.getByRole('button', { name: 'Open chat for Viewer hosted table' })).toBeTruthy());
  });
});