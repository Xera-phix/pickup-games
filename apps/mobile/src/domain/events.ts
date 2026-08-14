import type { EventFilters, EventSort, GameEvent } from './models';

const TORONTO_TIME_ZONE = 'America/Toronto';

const timeFormatter = new Intl.DateTimeFormat('en-US', {
  hour: 'numeric',
  minute: '2-digit',
  hour12: true,
  timeZone: TORONTO_TIME_ZONE,
});

const weekdayFormatter = new Intl.DateTimeFormat('en-US', {
  weekday: 'short',
  timeZone: TORONTO_TIME_ZONE,
});

function dateKey(date: Date) {
  return new Intl.DateTimeFormat('en-CA', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    timeZone: TORONTO_TIME_ZONE,
  }).format(date);
}

function isInDateWindow(event: GameEvent, dateWindow: EventFilters['dateWindow'], now: Date) {
  if (!dateWindow) {
    return true;
  }

  const startsAt = new Date(event.startsAt);
  const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000);

  if (dateWindow === 'tonight') {
    return dateKey(startsAt) === dateKey(now);
  }

  if (dateWindow === 'tomorrow') {
    return dateKey(startsAt) === dateKey(tomorrow);
  }

  const day = Number(
    new Intl.DateTimeFormat('en-US', {
      weekday: 'short',
      timeZone: TORONTO_TIME_ZONE,
    })
      .format(startsAt)
      .replace(/Sun|Mon|Tue|Wed|Thu|Fri|Sat/, (value) =>
        String(['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(value)),
      ),
  );

  return day === 0 || day === 6;
}

export function filterEvents(events: GameEvent[], filters: EventFilters, now = new Date()) {
  const query = filters.query?.trim().toLocaleLowerCase();

  return events.filter((event) => {
    const searchableText = [
      event.game,
      event.title,
      event.neighborhood,
      event.venueName,
      event.host.name,
    ]
      .join(' ')
      .toLocaleLowerCase();
    const openSeats = event.capacity - event.confirmedCount;

    return (
      event.status === 'open' &&
      new Date(event.startsAt) >= now &&
      (!query || searchableText.includes(query)) &&
      (!filters.maxDurationMinutes || event.durationMinutes <= filters.maxDurationMinutes) &&
      (!filters.minimumOpenSeats || openSeats >= filters.minimumOpenSeats) &&
      (!filters.difficulty || event.difficulty === filters.difficulty) &&
      (!filters.teachingLevel || event.teachingLevel === filters.teachingLevel) &&
      isInDateWindow(event, filters.dateWindow, now)
    );
  });
}

export function canRevealAddress(event: GameEvent, viewerId: string) {
  return event.host.id === viewerId || event.attendeeIds.includes(viewerId);
}

export type CommitmentAction = {
  label: string;
  operation: 'join' | 'leave' | 'manage';
  notice?: string;
};

export function getCommitmentAction(event: GameEvent, viewerId: string): CommitmentAction {
  if (event.host.id === viewerId) {
    return { label: 'Manage game', operation: 'manage', notice: "You're hosting" };
  }

  if (event.membershipState === 'confirmed') {
    return { label: 'Leave game', operation: 'leave', notice: "You're in" };
  }
  if (event.membershipState === 'pending') {
    return { label: 'Cancel request', operation: 'leave', notice: 'Request sent' };
  }
  if (event.membershipState === 'waitlisted') {
    return { label: 'Leave waitlist', operation: 'leave', notice: "You're on the waitlist" };
  }
  if (event.confirmedCount >= event.capacity) {
    return { label: 'Join waitlist', operation: 'join' };
  }
  if (event.admissionPolicy === 'approval') {
    return { label: 'Request a seat', operation: 'join' };
  }
  return { label: 'Join game', operation: 'join' };
}

export function formatEventWindow(event: GameEvent, now = new Date()) {
  const startsAt = new Date(event.startsAt);
  const endsAt = new Date(startsAt.getTime() + event.durationMinutes * 60 * 1000);
  const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000);

  let dayLabel = weekdayFormatter.format(startsAt);
  if (dateKey(startsAt) === dateKey(now)) {
    dayLabel = 'Tonight';
  } else if (dateKey(startsAt) === dateKey(tomorrow)) {
    dayLabel = 'Tomorrow';
  }

  return `${dayLabel}, ${timeFormatter.format(startsAt)} · Ends ${timeFormatter.format(endsAt)}`;
}

export function sortEvents(events: GameEvent[], sort: EventSort) {
  return [...events].sort((left, right) => {
    if (sort === 'closest') return left.distanceKm - right.distanceKm;
    if (sort === 'openSeats') {
      const seatDifference = (right.capacity - right.confirmedCount) - (left.capacity - left.confirmedCount);
      return seatDifference || new Date(left.startsAt).getTime() - new Date(right.startsAt).getTime();
    }
    return new Date(left.startsAt).getTime() - new Date(right.startsAt).getTime();
  });
}

export function countActiveFilters(filters: EventFilters) {
  return Object.values(filters).filter((value) => value !== undefined && value !== '').length;
}