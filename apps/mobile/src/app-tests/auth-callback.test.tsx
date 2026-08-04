import { render, waitFor } from '@testing-library/react-native';

import AuthCallbackScreen from '@/app/auth/callback';

const mockExchangeCode = jest.fn();
const mockGetExchangeCode = jest.fn();
const mockUseLinkingURL = jest.fn();
const mockMaybeCompleteAuthSession = jest.fn();

jest.mock('@/auth/AuthProvider', () => ({
  useIdentity: () => ({ exchangeCode: mockGetExchangeCode() }),
}));

jest.mock('expo-linking', () => ({
  useLinkingURL: () => mockUseLinkingURL(),
  parse: (url: string) => {
    const parsed = new URL(url);
    return { queryParams: Object.fromEntries(parsed.searchParams.entries()) };
  },
}));

jest.mock('expo-web-browser', () => ({
  maybeCompleteAuthSession: () => mockMaybeCompleteAuthSession(),
}));

describe('AuthCallbackScreen', () => {
  beforeEach(() => {
    mockExchangeCode.mockReset().mockResolvedValue(undefined);
    mockGetExchangeCode.mockReset().mockReturnValue(mockExchangeCode);
    mockUseLinkingURL.mockReset().mockReturnValue('pickupgames://auth/callback?flow=email&code=pkce-code');
    mockMaybeCompleteAuthSession.mockClear();
  });

  it('exchanges the PKCE code and completes the browser auth session', async () => {
    const screen = await render(<AuthCallbackScreen />);

    await waitFor(() => expect(screen.getByText('Sign-in complete')).toBeTruthy());
    expect(mockExchangeCode).toHaveBeenCalledWith('pkce-code');
    expect(mockMaybeCompleteAuthSession).toHaveBeenCalled();
  });

  it('does not exchange the same callback URL again when identity actions rerender', async () => {
    const screen = await render(<AuthCallbackScreen />);
    await waitFor(() => expect(screen.getByText('Sign-in complete')).toBeTruthy());

    const replacementExchange = jest.fn().mockResolvedValue(undefined);
    mockGetExchangeCode.mockReturnValue(replacementExchange);
    await screen.rerender(<AuthCallbackScreen />);

    expect(mockExchangeCode).toHaveBeenCalledTimes(1);
    expect(replacementExchange).not.toHaveBeenCalled();
  });

  it('does not expose callback details when code exchange fails', async () => {
    mockExchangeCode.mockRejectedValue(new Error('code=secret-pkce-code'));
    const screen = await render(<AuthCallbackScreen />);

    await waitFor(() => expect(screen.getByText('Sign-in could not finish')).toBeTruthy());
    expect(screen.getByText(/Start again from the sign-in screen/)).toBeTruthy();
    expect(screen.queryByText(/secret-pkce-code/)).toBeNull();
  });

  it('returns OAuth callbacks to the opener without exchanging its one-time code', async () => {
    mockUseLinkingURL.mockReturnValue('pickupgames://auth/callback?flow=oauth&code=oauth-code');
    const screen = await render(<AuthCallbackScreen />);

    expect(screen.getByText('Returning to Pickup Games…')).toBeTruthy();
    expect(mockMaybeCompleteAuthSession).toHaveBeenCalled();
    expect(mockExchangeCode).not.toHaveBeenCalled();
  });

  it('rejects callback URLs without an explicit flow owner', async () => {
    mockUseLinkingURL.mockReturnValue('pickupgames://auth/callback?code=unowned-code');
    const screen = await render(<AuthCallbackScreen />);

    expect(screen.getByText('Sign-in could not finish')).toBeTruthy();
    expect(mockExchangeCode).not.toHaveBeenCalled();
  });
});