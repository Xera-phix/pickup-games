import { fireEvent, render, waitFor } from '@testing-library/react-native';

import SignInScreen from '@/app/sign-in';

const mockSignInWithEmail = jest.fn();
const mockSignInWithOAuth = jest.fn();

jest.mock('@/auth/AuthProvider', () => ({
  useIdentity: () => ({
    signInWithEmail: mockSignInWithEmail,
    signInWithOAuth: mockSignInWithOAuth,
  }),
}));

describe('SignInScreen', () => {
  beforeEach(() => {
    mockSignInWithEmail.mockReset().mockResolvedValue(undefined);
    mockSignInWithOAuth.mockReset().mockResolvedValue(undefined);
  });

  it('offers email, Google, and Apple sign-in with accessible controls', async () => {
    const screen = await render(<SignInScreen />);

    expect(screen.getByLabelText('Email address')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Email me a sign-in link' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Continue with Google' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Continue with Apple' })).toBeTruthy();
  });

  it('confirms that a magic link was sent without exposing credentials', async () => {
    const screen = await render(<SignInScreen />);

    await fireEvent.changeText(screen.getByLabelText('Email address'), '  player@example.com  ');
    await fireEvent.press(screen.getByRole('button', { name: 'Email me a sign-in link' }));

    await waitFor(() => expect(screen.getByText('Check your email')).toBeTruthy());
    expect(screen.getByText(/player@example.com/)).toBeTruthy();
    expect(mockSignInWithEmail).toHaveBeenCalledWith('player@example.com');
  });

  it('shows a useful safe error when email sign-in fails', async () => {
    mockSignInWithEmail.mockRejectedValue(new Error('service_role=do-not-render'));
    const screen = await render(<SignInScreen />);

    await fireEvent.changeText(screen.getByLabelText('Email address'), 'player@example.com');
    await fireEvent.press(screen.getByRole('button', { name: 'Email me a sign-in link' }));

    await waitFor(() => expect(screen.getByText('Sign-in link not sent')).toBeTruthy());
    expect(screen.getByText(/Try again in a moment/)).toBeTruthy();
    expect(screen.queryByText(/service_role/)).toBeNull();
  });
});