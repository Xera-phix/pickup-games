import { fireEvent, render } from '@testing-library/react-native';

import type { GameEvent } from '@/domain/models';

import { EventCard } from './EventCard';

const event: GameEvent = {
  id: 'wingspan',
  game: 'Wingspan',
  title: 'Wingspan at Snakes & Lattes',
  description: 'Beginner-friendly table with a full rules teach.',
  imageKey: 'wingspan',
  host: { id: 'maya', name: 'Maya Chen', gamesHosted: 8, reliabilityPercent: 96 },
  startsAt: '2026-08-02T19:00:00-04:00',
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
  membershipState: 'none',
  attendeeIds: ['maya', 'jordan', 'sam'],
};

describe('EventCard', () => {
  it('makes time, end time, and open seats scannable without exposing the address', async () => {
    const screen = await render(
      <EventCard event={event} now={new Date('2026-08-02T16:00:00-04:00')} onPress={jest.fn()} />,
    );

    expect(screen.getByText('Tonight, 7:00 PM')).toBeTruthy();
    expect(screen.getByText('Ends 8:30 PM')).toBeTruthy();
    expect(screen.getByText('2 seats')).toBeTruthy();
    expect(screen.getByText('Wingspan at Snakes & Lattes')).toBeTruthy();
    expect(screen.queryByText('600 Bloor St W')).toBeNull();
  });

  it('exposes a descriptive accessible action', async () => {
    const onPress = jest.fn();
    const screen = await render(
      <EventCard event={event} now={new Date('2026-08-02T16:00:00-04:00')} onPress={onPress} />,
    );

    await fireEvent.press(screen.getByRole('button', { name: 'View Wingspan at Snakes & Lattes' }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });
});