import { fireEvent, render, waitFor } from '@testing-library/react-native';

import { DemoApiClient } from '@/api/demoClient';
import { AppProvider } from '@/api/provider';
import HostEventScreen from '@/app/host';
import { getHostEventDraft, saveHostEventDraft } from '@/features/hosting/draftStorage';
import { createTestQueryClient } from '@/test-utils/queryClient';

jest.mock('expo-router', () => ({
  router: { back: jest.fn(), replace: jest.fn() },
}));

describe('host event draft recovery', () => {
  it('restores and autosaves an unfinished listing', async () => {
    await saveHostEventDraft({
      date: '2026-08-20',
      time: '19:00',
      form: {
        game: 'Wingspan',
        title: 'Thursday Wingspan',
        description: 'New players welcome.',
        startsAt: '2026-08-20T23:00:00.000Z',
        durationMinutes: 90,
        neighborhood: 'The Annex',
        venueName: 'Snakes & Lattes',
        capacity: 4,
        admissionPolicy: 'instant',
        difficulty: 'Easy to learn',
        teachingLevel: 'Rules taught',
      },
    });

    const screen = await render(
      <AppProvider client={new DemoApiClient()} queryClient={createTestQueryClient()}>
        <HostEventScreen />
      </AppProvider>,
    );

    await waitFor(() => expect(screen.getByText('Draft restored')).toBeTruthy());
    expect(screen.getByDisplayValue('Thursday Wingspan')).toBeTruthy();
    expect(screen.getByPlaceholderText('600 Bloor St W').props.value).toBe('');
    await fireEvent.changeText(screen.getByDisplayValue('Thursday Wingspan'), 'Friday Wingspan');
    await waitFor(() => expect(screen.getByText('Draft saved')).toBeTruthy(), { timeout: 2000 });
    await expect(getHostEventDraft()).resolves.toEqual(expect.objectContaining({ form: expect.objectContaining({ title: 'Friday Wingspan' }) }));
  });
});