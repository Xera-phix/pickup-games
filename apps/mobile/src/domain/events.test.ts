import { canRevealAddress, countActiveFilters, filterEvents, formatEventWindow, getCommitmentAction, sortEvents } from './events';
import type { EventFilters, GameEvent } from './models';

const now = new Date('2026-08-02T16:00:00-04:00');

const events: GameEvent[] = [
  {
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
  },
  {
    id: 'ark-nova',
    game: 'Ark Nova',
    title: 'Ark Nova for experienced players',
    description: 'A focused strategy table for players who know the rules.',
    imageKey: 'arkNova',
    host: { id: 'liam', name: 'Liam Ortiz', gamesHosted: 12, reliabilityPercent: 98 },
    startsAt: '2026-08-03T18:30:00-04:00',
    durationMinutes: 240,
    neighborhood: 'Kensington Market',
    venueName: 'Moonbean Coffee',
    exactAddress: '30 St Andrew St',
    distanceKm: 2.4,
    capacity: 4,
    confirmedCount: 4,
    admissionPolicy: 'approval',
    difficulty: 'Heavy strategy',
    teachingLevel: 'Know the rules',
    status: 'open',
    membershipState: 'none',
    attendeeIds: ['liam', 'priya', 'alex', 'noah'],
  },
];

describe('filterEvents', () => {
  it('excludes events longer than the selected duration', () => {
    const filters: EventFilters = { maxDurationMinutes: 120 };

    expect(filterEvents(events, filters, now).map((event) => event.id)).toEqual(['wingspan']);
  });

  it('matches game, neighborhood, venue, and host text without case sensitivity', () => {
    expect(filterEvents(events, { query: 'MAYA' }, now).map((event) => event.id)).toEqual([
      'wingspan',
    ]);
    expect(filterEvents(events, { query: 'kensington' }, now).map((event) => event.id)).toEqual([
      'ark-nova',
    ]);
  });

  it('requires the selected number of open seats', () => {
    expect(filterEvents(events, { minimumOpenSeats: 2 }, now).map((event) => event.id)).toEqual([
      'wingspan',
    ]);
  });
});

describe('location privacy', () => {
  it('reveals an address only to the host or a confirmed attendee', () => {
    expect(canRevealAddress(events[0], 'stranger')).toBe(false);
    expect(canRevealAddress(events[0], 'maya')).toBe(true);
    expect(canRevealAddress(events[0], 'jordan')).toBe(true);
  });
});

describe('formatEventWindow', () => {
  it('puts a realistic end time next to the start time', () => {
    expect(formatEventWindow(events[0], now)).toBe('Tonight, 7:00 PM · Ends 8:30 PM');
  });
});

describe('commitment actions', () => {
  it('distinguishes instant admission, approval, and a full table', () => {
    expect(getCommitmentAction(events[0], 'dev-user')).toMatchObject({
      label: 'Join game',
      operation: 'join',
    });
    expect(getCommitmentAction({ ...events[0], admissionPolicy: 'approval' }, 'dev-user').label).toBe(
      'Request a seat',
    );
    expect(getCommitmentAction(events[1], 'dev-user').label).toBe('Join waitlist');
  });

  it('makes an existing commitment reversible', () => {
    expect(getCommitmentAction({ ...events[0], membershipState: 'confirmed' }, 'dev-user')).toMatchObject({
      label: 'Leave game',
      notice: "You're in",
      operation: 'leave',
    });
    expect(getCommitmentAction({ ...events[0], membershipState: 'pending' }, 'dev-user').label).toBe(
      'Cancel request',
    );
    expect(getCommitmentAction({ ...events[0], membershipState: 'waitlisted' }, 'dev-user')).toMatchObject({
      label: 'Leave waitlist',
      notice: "You're on the waitlist",
      operation: 'leave',
    });
  });
});

describe('discovery ordering', () => {
  it('sorts by time, distance, or available seats without mutating the source', () => {
    expect(sortEvents(events, 'soonest').map((event) => event.id)).toEqual(['wingspan', 'ark-nova']);
    expect(sortEvents(events, 'closest').map((event) => event.id)).toEqual(['wingspan', 'ark-nova']);
    expect(sortEvents([...events].reverse(), 'openSeats').map((event) => event.id)).toEqual(['wingspan', 'ark-nova']);
    expect(events.map((event) => event.id)).toEqual(['wingspan', 'ark-nova']);
  });

  it('counts only filters with active values', () => {
    expect(countActiveFilters({ dateWindow: 'tonight', maxDurationMinutes: undefined, difficulty: 'Moderate' })).toBe(2);
  });
});