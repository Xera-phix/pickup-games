import AsyncStorage from '@react-native-async-storage/async-storage';

const SAVED_EVENT_IDS_KEY = '@pickup-games/saved-event-ids';

function normalizeEventIds(value: unknown) {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.filter((id): id is string => typeof id === 'string' && Boolean(id.trim())))];
}

export async function getSavedEventIds() {
  try {
    const value = await AsyncStorage.getItem(SAVED_EVENT_IDS_KEY);
    return value ? normalizeEventIds(JSON.parse(value)) : [];
  } catch {
    return [];
  }
}

export async function toggleSavedEvent(eventId: string) {
  const current = await getSavedEventIds();
  const next = current.includes(eventId)
    ? current.filter((id) => id !== eventId)
    : [...current, eventId];
  await AsyncStorage.setItem(SAVED_EVENT_IDS_KEY, JSON.stringify(next));
  return next;
}