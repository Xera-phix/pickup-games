import AsyncStorage from '@react-native-async-storage/async-storage';

import type { HostEventDraft } from './draftStorage';
import { clearHostEventDraft, getHostEventDraft, saveHostEventDraft } from './draftStorage';

const draft: HostEventDraft = {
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
};

describe('host event draft storage', () => {
  beforeEach(async () => {
    await AsyncStorage.clear();
  });

  it('saves, restores, and clears an unfinished listing', async () => {
    await saveHostEventDraft({ ...draft, form: { ...draft.form, exactAddress: '600 Bloor St W' } });
    await expect(getHostEventDraft()).resolves.toEqual(draft);
    await expect(AsyncStorage.getItem('@pickup-games/host-draft')).resolves.not.toContain('600 Bloor St W');
    await clearHostEventDraft();
    await expect(getHostEventDraft()).resolves.toBeNull();
  });

  it('ignores malformed draft data', async () => {
    await AsyncStorage.setItem('@pickup-games/host-draft', JSON.stringify({ date: 42 }));
    await expect(getHostEventDraft()).resolves.toBeNull();
  });
});