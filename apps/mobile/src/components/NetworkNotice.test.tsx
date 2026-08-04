import { onlineManager } from '@tanstack/react-query';
import { render, waitFor } from '@testing-library/react-native';

import { NetworkNotice } from './NetworkNotice';

jest.mock('expo-network', () => {
  const useNetworkState = jest.fn();
  return { useNetworkState, mockUseNetworkState: useNetworkState };
});

const mockUseNetworkState = jest.requireMock('expo-network').mockUseNetworkState as jest.Mock;

describe('NetworkNotice', () => {
  beforeEach(() => {
    onlineManager.setOnline(true);
    mockUseNetworkState.mockReset().mockReturnValue({});
  });

  afterEach(() => {
    onlineManager.setOnline(true);
  });

  it('shows a notice and pauses network queries only for a definite offline state', async () => {
    mockUseNetworkState.mockReturnValue({ isConnected: false, isInternetReachable: false });

    const screen = await render(<NetworkNotice isDemoMode={false} sessionExpired={false} />);

    expect(screen.getByText("You're offline")).toBeTruthy();
    await waitFor(() => expect(onlineManager.isOnline()).toBe(false));
  });

  it('does not report unknown connectivity as offline', async () => {
    const screen = await render(<NetworkNotice isDemoMode={false} sessionExpired={false} />);

    expect(screen.queryByText("You're offline")).toBeNull();
    expect(onlineManager.isOnline()).toBe(true);
  });

  it('keeps local demo workflows online when the device has no connection', async () => {
    mockUseNetworkState.mockReturnValue({ isConnected: false, isInternetReachable: false });

    const screen = await render(<NetworkNotice isDemoMode sessionExpired={false} />);

    expect(screen.queryByText("You're offline")).toBeNull();
    expect(onlineManager.isOnline()).toBe(true);
  });

  it('announces an expired session above connectivity feedback', async () => {
    mockUseNetworkState.mockReturnValue({ isConnected: false, isInternetReachable: false });

    const screen = await render(<NetworkNotice isDemoMode={false} sessionExpired />);

    expect(screen.getByRole('alert')).toBeTruthy();
    expect(screen.getByText('Session expired')).toBeTruthy();
    expect(screen.queryByText("You're offline")).toBeNull();
  });
});