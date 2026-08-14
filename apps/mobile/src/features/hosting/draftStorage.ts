import AsyncStorage from '@react-native-async-storage/async-storage';

import type { CreateEventInput } from '@/api/types';

const HOST_DRAFT_KEY = '@pickup-games/host-draft';

type SavedHostEventForm = Omit<CreateEventInput, 'exactAddress'>;

export type HostEventDraft = {
  date: string;
  time: string;
  form: SavedHostEventForm;
};

function isHostEventDraft(value: unknown): value is HostEventDraft {
  if (!value || typeof value !== 'object') return false;
  const draft = value as Partial<HostEventDraft>;
  if (typeof draft.date !== 'string' || typeof draft.time !== 'string' || !draft.form || typeof draft.form !== 'object') return false;
  const form = draft.form as Partial<SavedHostEventForm>;
  return typeof form.game === 'string'
    && typeof form.title === 'string'
    && typeof form.description === 'string'
    && typeof form.startsAt === 'string'
    && typeof form.durationMinutes === 'number'
    && typeof form.neighborhood === 'string'
    && typeof form.venueName === 'string'
    && typeof form.capacity === 'number'
    && (form.admissionPolicy === 'instant' || form.admissionPolicy === 'approval')
    && typeof form.difficulty === 'string'
    && typeof form.teachingLevel === 'string';
}

function withoutPrivateAddress(form: CreateEventInput | SavedHostEventForm): SavedHostEventForm {
  return {
    game: form.game,
    title: form.title,
    description: form.description,
    startsAt: form.startsAt,
    durationMinutes: form.durationMinutes,
    neighborhood: form.neighborhood,
    venueName: form.venueName,
    capacity: form.capacity,
    admissionPolicy: form.admissionPolicy,
    difficulty: form.difficulty,
    teachingLevel: form.teachingLevel,
  };
}

export async function getHostEventDraft() {
  try {
    const value = await AsyncStorage.getItem(HOST_DRAFT_KEY);
    if (!value) return null;
    const parsed: unknown = JSON.parse(value);
    return isHostEventDraft(parsed) ? { ...parsed, form: withoutPrivateAddress(parsed.form) } : null;
  } catch {
    return null;
  }
}

export function saveHostEventDraft(draft: Omit<HostEventDraft, 'form'> & { form: CreateEventInput | SavedHostEventForm }) {
  return AsyncStorage.setItem(HOST_DRAFT_KEY, JSON.stringify({ ...draft, form: withoutPrivateAddress(draft.form) }));
}

export function clearHostEventDraft() {
  return AsyncStorage.removeItem(HOST_DRAFT_KEY);
}