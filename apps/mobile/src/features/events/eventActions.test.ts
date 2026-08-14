import * as Calendar from 'expo-calendar/legacy';
import { Linking, Share } from 'react-native';

import type { GameEvent } from '@/domain/models';

import { addEventToCalendar, buildDirectionsUrl, buildEventShareMessage, buildWebCalendarUrl, openEventDirections, shareEvent } from './eventActions';

jest.mock('expo-calendar/legacy', () => ({
  CalendarDialogResultActions: { saved: 'saved' },
  createEventInCalendarAsync: jest.fn(),
}));

const event: GameEvent = {
  id: 'wingspan',
  game: 'Wingspan',
  title: 'Wingspan at Snakes & Lattes',
  description: 'Beginner-friendly table.',
  imageKey: 'wingspan',
  host: { id: 'maya', name: 'Maya Chen', gamesHosted: 8, reliabilityPercent: 96 },
  startsAt: '2026-08-15T19:00:00-04:00',
  durationMinutes: 90,
  neighborhood: 'The Annex',
  venueName: 'Snakes & Lattes',
  exactAddress: '600 Bloor St W',
  distanceKm: 1.2,
  capacity: 5,
  confirmedCount: 3,
  admissionPolicy: 'instant',
  difficulty: 'Easy to learn',
  teachingLevel: 'Rules taught',
  status: 'open',
  membershipState: 'confirmed',
  attendeeIds: ['maya', 'dev-user'],
};

describe('event utility actions', () => {
  beforeEach(() => {
    jest.restoreAllMocks();
  });

  it('builds share, direction, and calendar details from only visible event data', () => {
    expect(buildEventShareMessage(event)).toContain('https://xera-phix.github.io/pickup-games/event/wingspan');
    expect(buildDirectionsUrl(event)).toContain(encodeURIComponent('600 Bloor St W'));
    expect(buildWebCalendarUrl(event)).toContain('dates=20260815T230000Z%2F20260816T003000Z');
  });

  it('hands sharing and directions to the operating system', async () => {
    const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: Share.sharedAction });
    const openURL = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);

    await shareEvent(event);
    await openEventDirections(event);

    expect(share).toHaveBeenCalledWith(expect.objectContaining({ title: event.title }), expect.any(Object));
    expect(openURL).toHaveBeenCalledWith(buildDirectionsUrl(event));
  });

  it('opens the native calendar editor', async () => {
    jest.mocked(Calendar.createEventInCalendarAsync).mockResolvedValue({ action: Calendar.CalendarDialogResultActions.saved, id: 'calendar-event' });

    await addEventToCalendar(event);

    expect(Calendar.createEventInCalendarAsync).toHaveBeenCalledWith(expect.objectContaining({ title: event.title }));
  });
});