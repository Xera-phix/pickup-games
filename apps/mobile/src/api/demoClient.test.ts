import { DemoApiClient } from './demoClient';

describe('DemoApiClient', () => {
  it('starts with six realistic Toronto events', async () => {
    const client = new DemoApiClient(new Date('2026-08-02T16:00:00-04:00'));

    await expect(client.listEvents()).resolves.toHaveLength(6);
  });

  it('applies instant, approval, and waitlist admission policies', async () => {
    const client = new DemoApiClient(new Date('2026-08-02T16:00:00-04:00'));

    await expect(client.joinEvent('wingspan')).resolves.toMatchObject({
      membershipState: 'confirmed',
      exactAddress: '600 Bloor St W',
    });
    await expect(client.joinEvent('ark-nova')).resolves.toMatchObject({
      membershipState: 'pending',
      exactAddress: undefined,
    });
    await expect(client.joinEvent('heat')).resolves.toMatchObject({
      membershipState: 'waitlisted',
      exactAddress: undefined,
    });
  });

  it('releases a confirmed seat when the player leaves', async () => {
    const client = new DemoApiClient(new Date('2026-08-02T16:00:00-04:00'));
    await client.joinEvent('wingspan');

    await expect(client.leaveEvent('wingspan')).resolves.toMatchObject({
      membershipState: 'left',
      confirmedCount: 3,
      exactAddress: undefined,
    });
  });

  it('creates a hosted event with the host confirmed', async () => {
    const client = new DemoApiClient(new Date('2026-08-02T16:00:00-04:00'));

    const event = await client.createEvent({
      game: 'Cascadia',
      title: 'Cascadia after work',
      description: 'Quiet table; new players welcome.',
      startsAt: '2026-08-05T18:30:00-04:00',
      durationMinutes: 90,
      neighborhood: 'Leslieville',
      venueName: 'Boxcar Social',
      exactAddress: '4 Boulton Ave',
      capacity: 4,
      admissionPolicy: 'approval',
      difficulty: 'Easy to learn',
      teachingLevel: 'Rules taught',
    });

    expect(event).toMatchObject({
      game: 'Cascadia',
      membershipState: 'confirmed',
      exactAddress: '4 Boulton Ave',
    });
    await expect(client.listEvents()).resolves.toHaveLength(7);
  });

  it('allows chat only after a seat is confirmed', async () => {
    const client = new DemoApiClient(new Date('2026-08-02T16:00:00-04:00'));

    await expect(client.listMessages('wingspan')).rejects.toThrow('Confirm a seat');
    await client.joinEvent('wingspan');
    await client.sendMessage('wingspan', 'I can bring the Oceania expansion.');

    await expect(client.listMessages('wingspan')).resolves.toEqual(
      expect.arrayContaining([
        expect.objectContaining({ body: 'I can bring the Oceania expansion.' }),
      ]),
    );
  });

  it('persists profile and preference changes for the session', async () => {
    const client = new DemoApiClient(new Date('2026-08-02T16:00:00-04:00'));

    await client.updateProfile({ displayName: 'Luke', neighborhood: 'Roncesvalles' });
    await client.updatePreferences({ radiusKm: 8, pushReminders: false });

    await expect(client.getProfile()).resolves.toMatchObject({
      displayName: 'Luke',
      neighborhood: 'Roncesvalles',
    });
    await expect(client.getPreferences()).resolves.toMatchObject({
      radiusKm: 8,
      pushReminders: false,
    });
  });

  it('lets a host review and approve a pending seat request', async () => {
    const client = new DemoApiClient(new Date('2026-08-02T16:00:00-04:00'));

    await expect(client.listEventMemberships('cascadia')).resolves.toEqual(
      expect.arrayContaining([
        expect.objectContaining({ userId: 'priya', state: 'pending' }),
      ]),
    );

    await expect(client.decideEventRequest('cascadia', 'priya', 'approve')).resolves.toMatchObject({
      confirmedCount: 3,
    });
    await expect(client.listEventMemberships('cascadia')).resolves.toEqual(
      expect.arrayContaining([
        expect.objectContaining({ userId: 'priya', state: 'confirmed' }),
      ]),
    );
  });

  it('allows only the host to cancel a game', async () => {
    const client = new DemoApiClient(new Date('2026-08-02T16:00:00-04:00'));

    await expect(client.cancelEvent('wingspan')).rejects.toThrow('Only the host');
    await expect(client.cancelEvent('cascadia')).resolves.toMatchObject({ status: 'cancelled' });
  });

  it('applies block visibility and restores it after unblock', async () => {
  const client = new DemoApiClient(new Date('2026-08-02T16:00:00-04:00'));

  await expect(client.blockUser('maya')).resolves.toMatchObject({ blockedUserId: 'maya' });
  await expect(client.listEvents()).resolves.not.toEqual(
    expect.arrayContaining([expect.objectContaining({ host: expect.objectContaining({ id: 'maya' }) })]),
  );
  await expect(client.getEvent('wingspan')).rejects.toThrow('no longer available');
  await expect(client.listBlocks()).resolves.toEqual([
    expect.objectContaining({ blockedUserId: 'maya', displayName: expect.any(String) }),
  ]);

  await client.unblockUser('maya');
  await expect(client.getEvent('wingspan')).resolves.toMatchObject({ id: 'wingspan' });
  });

  it('rejects self-targeted safety actions and records a private report', async () => {
  const client = new DemoApiClient(new Date('2026-08-02T16:00:00-04:00'));

  await expect(client.blockUser('dev-user')).rejects.toThrow('another player');
  await expect(client.createConductReport({
    reportedUserId: 'dev-user', category: 'other', details: 'Self target',
  })).rejects.toThrow('another player');
  await expect(client.createConductReport({
    reportedUserId: 'maya', eventId: 'wingspan', category: 'harassment', details: 'Private report details',
  })).resolves.toMatchObject({ id: expect.any(String), reportedUserId: 'maya', status: 'open' });
  });

  it('keeps one auditable account deletion request', async () => {
  const client = new DemoApiClient(new Date('2026-08-02T16:00:00-04:00'));

  await expect(client.getAccountDeletionRequest()).resolves.toBeNull();
  const first = await client.requestAccountDeletion();
  await expect(client.requestAccountDeletion()).resolves.toEqual(first);
  await expect(client.getAccountDeletionRequest()).resolves.toEqual(first);
  });
});