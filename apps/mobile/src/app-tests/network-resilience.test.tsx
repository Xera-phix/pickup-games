import { render, waitFor } from '@testing-library/react-native';

import { queryKeys } from '@/api/cache';
import { DemoApiClient } from '@/api/demoClient';
import { AppProvider } from '@/api/provider';
import GamesScreen from '@/app/(tabs)/index';
import SettingsScreen from '@/app/(tabs)/settings';
import { DiscoveryProvider } from '@/features/discovery/DiscoveryProvider';
import { createTorontoEvents } from '@/fixtures/toronto';
import { createTestQueryClient } from '@/test-utils/queryClient';

jest.mock('expo-router', () => ({
  router: { push: jest.fn() },
}));

describe('network resilience', () => {
  it('keeps cached games visible and offers retry after a refetch failure', async () => {
    const client = new DemoApiClient();
    jest.spyOn(client, 'listEvents').mockRejectedValue(new Error('The request took too long.'));
    const queryClient = createTestQueryClient({ defaultOptions: { queries: { retry: false } } });
    queryClient.setQueryData(queryKeys.events, createTorontoEvents());

    const screen = await render(
      <AppProvider client={client} queryClient={queryClient}>
        <DiscoveryProvider>
          <GamesScreen />
        </DiscoveryProvider>
      </AppProvider>,
    );

    await waitFor(() => expect(screen.getByText('Games may be out of date')).toBeTruthy());
    expect(screen.getByText('Play Store release pending')).toBeTruthy();
    expect(screen.getByText('Stay tuned!')).toBeTruthy();
    expect(screen.queryByText('Local demo')).toBeNull();
    expect(screen.getByText('Cascadia after work')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeTruthy();
  });

  it('labels unconfigured reminder channels unavailable and disables their controls', async () => {
    const screen = await render(
      <AppProvider client={new DemoApiClient()} queryClient={createTestQueryClient()}>
        <SettingsScreen />
      </AppProvider>,
    );

    await waitFor(() => expect(screen.getByText('Discovery radius')).toBeTruthy());
    expect(screen.queryByText('Demo mode is on')).toBeNull();
    expect(screen.getAllByText('Unavailable in this beta')).toHaveLength(2);
    expect(screen.getByLabelText('Push reminders').props.disabled).toBe(true);
    expect(screen.getByLabelText('Weekly email').props.disabled).toBe(true);
  });
});