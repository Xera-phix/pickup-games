import { validateHostEvent } from './validation';

describe('validateHostEvent', () => {
  it('returns specific recovery copy for missing and invalid event details', () => {
    expect(
      validateHostEvent({
        game: '',
        title: '',
        description: '',
        startsAt: '',
        durationMinutes: 15,
        neighborhood: '',
        venueName: '',
        exactAddress: '',
        capacity: 1,
        admissionPolicy: 'instant',
        difficulty: '',
        teachingLevel: '',
      }),
    ).toEqual({
      game: 'Choose a game.',
      title: 'Name this table.',
      description: 'Add a short table description.',
      startsAt: 'Choose a future date and time.',
      durationMinutes: 'Duration must be at least 30 minutes.',
      neighborhood: 'Enter the public neighborhood.',
      venueName: 'Enter the venue name.',
      exactAddress: 'Enter the exact meeting address.',
      capacity: 'Capacity must be at least 2.',
      difficulty: 'Choose a difficulty.',
      teachingLevel: 'Choose a teaching level.',
    });
  });
});