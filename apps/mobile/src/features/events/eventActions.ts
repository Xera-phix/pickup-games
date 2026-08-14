import * as Calendar from 'expo-calendar/legacy';
import { Linking, Platform, Share } from 'react-native';

import { formatEventWindow } from '@/domain/events';
import type { GameEvent } from '@/domain/models';

const PUBLIC_SITE_URL = 'https://xera-phix.github.io/pickup-games';

export function getPublicEventUrl(eventId: string) {
  return `${PUBLIC_SITE_URL}/event/${encodeURIComponent(eventId)}`;
}

export function getEventLocation(event: GameEvent) {
  return event.exactAddress
    ? `${event.venueName}, ${event.exactAddress}, ${event.neighborhood}, Toronto`
    : `${event.venueName}, ${event.neighborhood}, Toronto`;
}

export function buildEventShareMessage(event: GameEvent) {
  return `${event.title}\n${formatEventWindow(event)}\n${getEventLocation(event)}\n${getPublicEventUrl(event.id)}`;
}

export function buildDirectionsUrl(event: GameEvent) {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(getEventLocation(event))}`;
}

export function buildCalendarDetails(event: GameEvent) {
  const startDate = new Date(event.startsAt);
  return {
    title: event.title,
    startDate,
    endDate: new Date(startDate.getTime() + event.durationMinutes * 60 * 1000),
    location: getEventLocation(event),
    notes: `${event.description}\n\nPickup Games: ${getPublicEventUrl(event.id)}`,
    url: getPublicEventUrl(event.id),
  };
}

function compactUtc(date: Date) {
  return date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
}

export function buildWebCalendarUrl(event: GameEvent) {
  const details = buildCalendarDetails(event);
  const values = {
    action: 'TEMPLATE',
    text: details.title,
    dates: `${compactUtc(details.startDate)}/${compactUtc(details.endDate)}`,
    details: details.notes,
    location: details.location,
  };
  const query = Object.entries(values).map(([key, value]) => `${key}=${encodeURIComponent(value)}`).join('&');
  return `https://calendar.google.com/calendar/render?${query}`;
}

export async function shareEvent(event: GameEvent) {
  const url = getPublicEventUrl(event.id);
  await Share.share(
    Platform.OS === 'ios'
      ? { title: event.title, message: buildEventShareMessage(event), url }
      : { title: event.title, message: buildEventShareMessage(event) },
    { dialogTitle: `Share ${event.game}` },
  );
}

export function openEventDirections(event: GameEvent) {
  return Linking.openURL(buildDirectionsUrl(event));
}

export async function addEventToCalendar(event: GameEvent) {
  if (Platform.OS === 'web') {
    await Linking.openURL(buildWebCalendarUrl(event));
    return;
  }
  await Calendar.createEventInCalendarAsync(buildCalendarDetails(event));
}