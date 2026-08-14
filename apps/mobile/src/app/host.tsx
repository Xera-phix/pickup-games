import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { Href } from 'expo-router';
import { router } from 'expo-router';
import { Minus, Plus } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { queryKeys, updateEventCache } from '@/api/cache';
import { useApi } from '@/api/provider';
import type { CreateEventInput } from '@/api/types';
import { FormField } from '@/components/forms/FormField';
import { AppHeader } from '@/components/layout/AppHeader';
import { StateNotice } from '@/components/StateNotice';
import { ActionButton } from '@/components/ui/ActionButton';
import { MotionPressable } from '@/components/ui/MotionPressable';
import type { GameEvent } from '@/domain/models';
import { type HostEventErrors, validateHostEvent } from '@/domain/validation';
import { clearHostEventDraft, getHostEventDraft, type HostEventDraft, saveHostEventDraft } from '@/features/hosting/draftStorage';
import { colors, fonts, radii, spacing } from '@/theme/tokens';

function initialDate() {
  const date = new Date();
  date.setDate(date.getDate() + 1);
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
}

function toIsoDate(date: string, time: string) {
  const value = new Date(`${date}T${time}:00`);
  return Number.isNaN(value.getTime()) ? '' : value.toISOString();
}

function createInitialDraft(): Omit<HostEventDraft, 'form'> & { form: CreateEventInput } {
  const date = initialDate();
  const time = '19:00';
  return {
    date,
    time,
    form: {
      game: '',
      title: '',
      description: '',
      startsAt: toIsoDate(date, time),
      durationMinutes: 90,
      neighborhood: 'The Annex',
      venueName: '',
      exactAddress: '',
      capacity: 4,
      admissionPolicy: 'instant',
      difficulty: 'Easy to learn',
      teachingLevel: 'Rules taught',
    },
  };
}

export default function HostEventScreen() {
  const { client } = useApi();
  const queryClient = useQueryClient();
  const [initialDraft] = useState(createInitialDraft);
  const [date, setDate] = useState(initialDraft.date);
  const [time, setTime] = useState(initialDraft.time);
  const [errors, setErrors] = useState<HostEventErrors>({});
  const [draftDirty, setDraftDirty] = useState(false);
  const [draftStatus, setDraftStatus] = useState<'loading' | 'idle' | 'restored' | 'saved' | 'error'>('loading');
  const fieldRefs = useRef<Partial<Record<keyof CreateEventInput, TextInput | null>>>({});
  const [form, setForm] = useState<CreateEventInput>(initialDraft.form);
  const createEvent = useMutation({
    mutationFn: async () => {
      const event = await client.createEvent(form);
      await clearHostEventDraft().catch(() => undefined);
      return event;
    },
    onSuccess: (event) => {
      setDraftDirty(false);
      queryClient.setQueryData<GameEvent[]>(queryKeys.events, (events) => [...(events ?? []), event]);
      updateEventCache(queryClient, event);
      router.replace({ pathname: '/event/[id]', params: { id: event.id } } as Href);
    },
  });

  useEffect(() => {
    let active = true;
    void getHostEventDraft().then((draft) => {
      if (!active) return;
      if (draft) {
        setDate(draft.date);
        setTime(draft.time);
        setForm({ ...draft.form, exactAddress: '' });
        setDraftStatus('restored');
      } else {
        setDraftStatus('idle');
      }
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!draftDirty) return;
    const timer = setTimeout(() => {
      void saveHostEventDraft({ date, time, form })
        .then(() => setDraftStatus('saved'))
        .catch(() => setDraftStatus('error'));
    }, 500);
    return () => clearTimeout(timer);
  }, [date, draftDirty, form, time]);

  function update<K extends keyof CreateEventInput>(key: K, value: CreateEventInput[K]) {
    setForm((current) => ({ ...current, [key]: value }));
    setDraftDirty(true);
    setDraftStatus('idle');
    if (errors[key]) setErrors((current) => ({ ...current, [key]: undefined }));
  }

  function discardDraft() {
    const next = createInitialDraft();
    setDate(next.date);
    setTime(next.time);
    setForm(next.form);
    setErrors({});
    setDraftDirty(false);
    setDraftStatus('idle');
    void clearHostEventDraft();
  }

  function updateStart(nextDate: string, nextTime: string) {
    setDate(nextDate);
    setTime(nextTime);
    update('startsAt', toIsoDate(nextDate, nextTime));
  }

  function submit() {
    const nextErrors = validateHostEvent(form);
    setErrors(nextErrors);
    const firstInvalid = Object.keys(nextErrors)[0] as keyof CreateEventInput | undefined;
    if (firstInvalid) {
      fieldRefs.current[firstInvalid]?.focus();
      return;
    }
    createEvent.mutate();
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.keyboard}>
        <View style={styles.header}><AppHeader title="Host a game" eyebrow="Create a Toronto table" onBack={router.back} /></View>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
          {draftStatus === 'restored' || draftStatus === 'saved' ? <StateNotice title={draftStatus === 'restored' ? 'Draft restored' : 'Draft saved'} body="Your unfinished listing stays on this device." actionLabel="Start over" onAction={discardDraft} /> : null}
          {draftStatus === 'error' ? <StateNotice tone="error" title="Draft not saved" body="Keep this screen open while you finish your listing." /> : null}
          <FormField ref={(field) => { fieldRefs.current.game = field; }} label="Game" placeholder="Wingspan" value={form.game} error={errors.game} onChangeText={(value) => update('game', value)} />
          <FormField ref={(field) => { fieldRefs.current.title = field; }} label="Table name" placeholder="Wingspan at Snakes & Lattes" value={form.title} error={errors.title} onChangeText={(value) => update('title', value)} />
          <FormField ref={(field) => { fieldRefs.current.description = field; }} label="What should players expect?" placeholder="New players are welcome. I will teach the base game." value={form.description} error={errors.description} onChangeText={(value) => update('description', value)} multiline maxLength={400} />

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Date and time</Text>
            <View style={styles.dateRow}>
              <View style={styles.dateField}><FormField ref={(field) => { fieldRefs.current.startsAt = field; }} label="Date" hint="YYYY-MM-DD" value={date} error={errors.startsAt} onChangeText={(value) => updateStart(value, time)} /></View>
              <View style={styles.timeField}><FormField label="Start" hint="24-hour time" value={time} onChangeText={(value) => updateStart(date, value)} /></View>
            </View>
          </View>

          <ChoiceField title="Expected duration" value={form.durationMinutes} options={[{ label: '60 min', value: 60 }, { label: '90 min', value: 90 }, { label: '2 hours', value: 120 }, { label: '3 hours', value: 180 }]} onChange={(value) => update('durationMinutes', value)} error={errors.durationMinutes} />

          <FormField ref={(field) => { fieldRefs.current.neighborhood = field; }} label="Public neighborhood" hint="Shown before a player joins." value={form.neighborhood} error={errors.neighborhood} onChangeText={(value) => update('neighborhood', value)} />
          <FormField ref={(field) => { fieldRefs.current.venueName = field; }} label="Venue" placeholder="Snakes & Lattes" value={form.venueName} error={errors.venueName} onChangeText={(value) => update('venueName', value)} />
          <FormField ref={(field) => { fieldRefs.current.exactAddress = field; }} label="Exact meeting address" hint="Only confirmed players can see this." placeholder="600 Bloor St W" value={form.exactAddress} error={errors.exactAddress} onChangeText={(value) => update('exactAddress', value)} />

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Total seats</Text>
            <View style={styles.stepper}>
              <MotionPressable accessibilityRole="button" accessibilityLabel="Decrease capacity" disabled={form.capacity <= 2} onPress={() => update('capacity', Math.max(2, form.capacity - 1))} pressedScale={0.94} style={[styles.stepButton, form.capacity <= 2 && styles.disabled]}><Minus color={colors.ink} size={20} /></MotionPressable>
              <Text accessibilityLiveRegion="polite" style={styles.stepValue}>{form.capacity}</Text>
              <MotionPressable accessibilityRole="button" accessibilityLabel="Increase capacity" onPress={() => update('capacity', Math.min(20, form.capacity + 1))} pressedScale={0.94} style={styles.stepButton}><Plus color={colors.ink} size={20} /></MotionPressable>
            </View>
            {errors.capacity ? <Text style={styles.error}>{errors.capacity}</Text> : null}
          </View>

          <ChoiceField title="How players join" value={form.admissionPolicy} options={[{ label: 'Instant confirmation', value: 'instant' }, { label: 'Host approval', value: 'approval' }]} onChange={(value) => update('admissionPolicy', value)} />
          <ChoiceField title="Difficulty" value={form.difficulty} options={[{ label: 'Easy to learn', value: 'Easy to learn' }, { label: 'Moderate', value: 'Moderate' }, { label: 'Heavy strategy', value: 'Heavy strategy' }]} onChange={(value) => update('difficulty', value)} error={errors.difficulty} />
          <ChoiceField title="Teaching" value={form.teachingLevel} options={[{ label: 'Rules taught', value: 'Rules taught' }, { label: 'First play welcome', value: 'First play welcome' }, { label: 'Know the rules', value: 'Know the rules' }]} onChange={(value) => update('teachingLevel', value)} error={errors.teachingLevel} />

          {createEvent.isError ? <StateNotice tone="error" title="Game not created" body={createEvent.error.message} actionLabel="Try again" onAction={submit} /> : null}
          <ActionButton label="Publish game" loading={createEvent.isPending} onPress={submit} />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

type ChoiceOption<T extends string | number> = { label: string; value: T };

function ChoiceField<T extends string | number>({ title, value, options, onChange, error }: { title: string; value: T; options: ChoiceOption<T>[]; onChange: (value: T) => void; error?: string }) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{title}</Text>
      <View style={styles.choices}>
        {options.map((option) => {
          const selected = option.value === value;
          return <MotionPressable key={option.label} accessibilityRole="button" accessibilityState={{ selected }} onPress={() => onChange(option.value)} pressedScale={0.97} style={[styles.choice, selected && styles.choiceSelected]}><Text style={[styles.choiceText, selected && styles.choiceTextSelected]}>{option.label}</Text></MotionPressable>;
        })}
      </View>
      {error ? <Text style={styles.error}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.canvas },
  keyboard: { flex: 1 },
  header: { paddingHorizontal: spacing.md, paddingTop: spacing.xs },
  content: { gap: spacing.lg, padding: spacing.md, paddingBottom: spacing.xxl },
  section: { gap: spacing.sm },
  sectionTitle: { color: colors.ink, fontFamily: fonts.semibold, fontSize: 14, lineHeight: 19 },
  dateRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  dateField: { minWidth: 0, flex: 1.25 },
  timeField: { minWidth: 0, flex: 0.75 },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  choice: { minHeight: 44, justifyContent: 'center', paddingHorizontal: spacing.sm, borderWidth: 1, borderColor: colors.borderStrong, borderRadius: radii.pill, backgroundColor: colors.surface },
  choiceSelected: { borderColor: colors.ink, backgroundColor: colors.ink },
  choiceText: { color: colors.ink, fontFamily: fonts.semibold, fontSize: 13 },
  choiceTextSelected: { color: colors.surface },
  stepper: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', overflow: 'hidden', borderWidth: 1, borderColor: colors.borderStrong, borderRadius: radii.medium, backgroundColor: colors.surface },
  stepButton: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  stepValue: { minWidth: 56, textAlign: 'center', color: colors.ink, fontFamily: fonts.displayBold, fontSize: 20 },
  error: { color: colors.danger, fontFamily: fonts.medium, fontSize: 12, lineHeight: 17 },
  disabled: { opacity: 0.35 },
});