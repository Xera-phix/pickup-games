import { fireEvent, render, waitFor } from '@testing-library/react-native';

import { DemoApiClient } from '@/api/demoClient';
import { AppProvider } from '@/api/provider';
import SettingsScreen from '@/app/(tabs)/settings';
import AccountScreen from '@/app/account';
import SafetyScreen from '@/app/safety';
import { createTestQueryClient } from '@/test-utils/queryClient';

jest.mock('expo-router', () => ({
  router: { back: jest.fn(), push: jest.fn() },
  useLocalSearchParams: () => ({}),
}));

jest.mock('@/auth/AuthProvider', () => {
  const signOut = jest.fn().mockResolvedValue(undefined);
  return {
    mockSignOut: signOut,
    useIdentity: () => ({ userId: 'dev-user', signOut }),
    useOptionalIdentity: () => null,
  };
});

const mockRouter = jest.requireMock('expo-router').router as { back: jest.Mock; push: jest.Mock };
const mockSignOut = jest.requireMock('@/auth/AuthProvider').mockSignOut as jest.Mock;

async function renderWithClient(element: React.ReactElement, client = new DemoApiClient()) {
  return {
    client,
    screen: await render(
      <AppProvider
        client={client}
        queryClient={createTestQueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })}
      >
        {element}
      </AppProvider>,
    ),
  };
}

describe('safety and account screens', () => {
  beforeEach(() => {
    mockRouter.back.mockClear();
    mockRouter.push.mockClear();
    mockSignOut.mockClear();
  });

  it('opens safety and account controls from settings', async () => {
    const { screen } = await renderWithClient(<SettingsScreen />);

    await waitFor(() => expect(screen.getByText('Discovery radius')).toBeTruthy());
    await fireEvent.press(screen.getByRole('button', { name: 'Open safety controls' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Open account controls' }));

    expect(mockRouter.push).toHaveBeenNthCalledWith(1, '/safety');
    expect(mockRouter.push).toHaveBeenNthCalledWith(2, '/account');
  });

  it('blocks and unblocks a player with an updated visible list', async () => {
    const { screen } = await renderWithClient(<SafetyScreen />);

    await fireEvent.changeText(screen.getByLabelText('Player ID to block'), 'maya');
    await fireEvent.press(screen.getByRole('button', { name: 'Block player' }));

    await waitFor(() => expect(screen.getByText('Maya Chen')).toBeTruthy());
    await fireEvent.press(screen.getByRole('button', { name: 'Unblock Maya Chen' }));
    await waitFor(() => expect(screen.queryByText('Maya Chen')).toBeNull());
    expect(screen.getByText('Player unblocked')).toBeTruthy();
  });

  it('validates and sends a private conduct report', async () => {
    const { screen } = await renderWithClient(<SafetyScreen />);

    await fireEvent.press(screen.getByRole('button', { name: 'Send private report' }));
    expect(screen.getByText('Enter the player ID.')).toBeTruthy();

    await fireEvent.changeText(screen.getByLabelText('Player ID to report'), 'maya');
    await fireEvent.changeText(screen.getByLabelText('Game ID (optional)'), 'wingspan');
    await fireEvent.changeText(screen.getByLabelText('What happened?'), 'Repeated hostile comments during the game.');
    await fireEvent.press(screen.getByRole('button', { name: 'Send private report' }));

    await waitFor(() => expect(screen.getByText('Report received')).toBeTruthy());
  });

  it('requires confirmation before requesting deletion and supports sign-out', async () => {
    const { screen } = await renderWithClient(<AccountScreen />);

    await waitFor(() => expect(screen.getByRole('button', { name: 'Request account deletion' })).toBeTruthy());
    await fireEvent.press(screen.getByRole('button', { name: 'Request account deletion' }));
    expect(screen.getByRole('button', { name: 'Send deletion request' })).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Send deletion request' }));

    await waitFor(() => expect(screen.getByText('Deletion request received')).toBeTruthy());
    await fireEvent.press(screen.getByRole('button', { name: 'Sign out' }));
    await waitFor(() => expect(mockSignOut).toHaveBeenCalledTimes(1));
  });
});
