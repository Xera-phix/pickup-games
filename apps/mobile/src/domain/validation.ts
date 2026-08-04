import type { CreateEventInput } from '@/api/types';

export type HostEventErrors = Partial<Record<keyof CreateEventInput, string>>;

export function validateHostEvent(input: CreateEventInput, now = new Date()): HostEventErrors {
  const errors: HostEventErrors = {};

  if (!input.game.trim()) errors.game = 'Choose a game.';
  if (!input.title.trim()) errors.title = 'Name this table.';
  if (!input.description.trim()) errors.description = 'Add a short table description.';
  if (!input.startsAt || new Date(input.startsAt) <= now) errors.startsAt = 'Choose a future date and time.';
  if (input.durationMinutes < 30) errors.durationMinutes = 'Duration must be at least 30 minutes.';
  if (!input.neighborhood.trim()) errors.neighborhood = 'Enter the public neighborhood.';
  if (!input.venueName.trim()) errors.venueName = 'Enter the venue name.';
  if (!input.exactAddress.trim()) errors.exactAddress = 'Enter the exact meeting address.';
  if (input.capacity < 2) errors.capacity = 'Capacity must be at least 2.';
  if (!input.difficulty.trim()) errors.difficulty = 'Choose a difficulty.';
  if (!input.teachingLevel.trim()) errors.teachingLevel = 'Choose a teaching level.';

  return errors;
}