import { fireEvent, render, waitFor } from '@testing-library/react-native';

import { DemoApiClient } from '@/api/demoClient';
import { AppProvider } from '@/api/provider';
import OnboardingScreen from '@/app/onboarding';
import { createTestQueryClient } from '@/test-utils/queryClient';

const mockCompleteOnboarding = jest.fn();

jest.mock('@/auth/AuthProvider', () => ({
  useIdentity: () => ({ completeOnboarding: mockCompleteOnboarding }),
  useOptionalIdentity: () => null,
}));

describe('OnboardingScreen', () => {
  beforeEach(() => {
    mockCompleteOnboarding.mockReset().mockResolvedValue(undefined);
  });

  it('collects a profile, saves it through the API, then completes onboarding', async () => {
    const client = new DemoApiClient();
    const queryClient = createTestQueryClient();
    const screen = await render(
      <AppProvider client={client} queryClient={queryClient}>
        <OnboardingScreen />
      </AppProvider>,
    );

    await fireEvent.changeText(screen.getByLabelText('Display name'), 'Taylor');
    await fireEvent.changeText(screen.getByLabelText('Neighborhood'), 'The Junction');
    await fireEvent.changeText(screen.getByLabelText('About you'), 'Cooperative games and weeknight tables.');
    await fireEvent.press(screen.getByRole('button', { name: 'Finish profile' }));

    await waitFor(() => expect(mockCompleteOnboarding).toHaveBeenCalledTimes(1));
    await expect(client.getProfile()).resolves.toEqual(expect.objectContaining({
      displayName: 'Taylor',
      neighborhood: 'The Junction',
      bio: 'Cooperative games and weeknight tables.',
    }));
  });

  it('keeps focusable field errors on screen when required profile details are missing', async () => {
    const client = new DemoApiClient();
    const updateProfile = jest.spyOn(client, 'updateProfile');
    const screen = await render(
      <AppProvider client={client} queryClient={createTestQueryClient()}>
        <OnboardingScreen />
      </AppProvider>,
    );

    await fireEvent.press(screen.getByRole('button', { name: 'Finish profile' }));

    expect(screen.getByText('Enter a display name.')).toBeTruthy();
    expect(screen.getByText('Enter your neighborhood.')).toBeTruthy();
    expect(screen.getByText('Tell players a little about you.')).toBeTruthy();
    expect(updateProfile).not.toHaveBeenCalled();
    expect(mockCompleteOnboarding).not.toHaveBeenCalled();
  });

  it('explains that profile data may persist when account completion fails', async () => {
    const client = new DemoApiClient();
    mockCompleteOnboarding.mockRejectedValue(new Error('Metadata update failed.'));
    const screen = await render(
      <AppProvider client={client} queryClient={createTestQueryClient()}>
        <OnboardingScreen />
      </AppProvider>,
    );

    await fireEvent.changeText(screen.getByLabelText('Display name'), 'Taylor');
    await fireEvent.changeText(screen.getByLabelText('Neighborhood'), 'The Junction');
    await fireEvent.changeText(screen.getByLabelText('About you'), 'Cooperative games and weeknight tables.');
    await fireEvent.press(screen.getByRole('button', { name: 'Finish profile' }));

    await waitFor(() => expect(screen.getByText('Setup not finished')).toBeTruthy());
    expect(screen.getByText(/profile details may already be saved/i)).toBeTruthy();
    await expect(client.getProfile()).resolves.toEqual(expect.objectContaining({ displayName: 'Taylor' }));
  });
});