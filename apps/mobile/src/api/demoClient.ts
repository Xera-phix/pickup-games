import type { GameEvent } from '@/domain/models';
import { createTorontoEvents } from '@/fixtures/toronto';

import type {
  AccountDeletionRequest,
  ApiClient,
  ChatMessage,
  ConductReport,
  ConductReportInput,
  CreateEventInput,
  EventMembership,
  MembershipDecision,
  Preferences,
  Profile,
  UserBlock,
} from './types';

const DEMO_USER_ID = 'dev-user';

export class DemoApiClient implements ApiClient {
  private events: GameEvent[];
  private messages = new Map<string, ChatMessage[]>();
  private memberships = new Map<string, EventMembership[]>();
  private blocks = new Map<string, UserBlock>();
  private reports: ConductReport[] = [];
  private deletionRequest: AccountDeletionRequest | null = null;
  private profile: Profile = {
    id: DEMO_USER_ID,
    displayName: 'Avery Morgan',
    neighborhood: 'The Annex',
    bio: 'Usually bringing a medium-weight strategy game and always happy to teach.',
    gamesPlayed: 18,
    gamesHosted: 4,
    reliabilityPercent: 97,
    lateCancellations: 1,
    noShows: 0,
  };
  private preferences: Preferences = {
    radiusKm: 5,
    pushReminders: true,
    emailSummaries: false,
    reminderMinutes: 60,
  };

  constructor(now = new Date()) {
    this.events = createTorontoEvents(now);
    const hostedEvent = this.requireEvent('cascadia');
    hostedEvent.host = {
      id: DEMO_USER_ID,
      name: this.profile.displayName,
      gamesHosted: this.profile.gamesHosted,
      reliabilityPercent: this.profile.reliabilityPercent,
    };
    hostedEvent.confirmedCount = 2;
    hostedEvent.membershipState = 'confirmed';
    hostedEvent.attendeeIds = [DEMO_USER_ID, 'alex'];
    this.memberships.set('cascadia', [
      { userId: DEMO_USER_ID, displayName: this.profile.displayName, state: 'confirmed', reliabilityPercent: this.profile.reliabilityPercent },
      { userId: 'alex', displayName: 'Alex Kim', state: 'confirmed', reliabilityPercent: 95 },
      { userId: 'priya', displayName: 'Priya Shah', state: 'pending', reliabilityPercent: 100 },
    ]);
    this.messages.set('wingspan', [
      {
        id: 'message-1',
        eventId: 'wingspan',
        authorId: 'maya',
        author: 'Maya',
        body: 'I have the base game set up. See you by the front window!',
        createdAt: new Date(now.getTime() + 60 * 60 * 1000).toISOString(),
      },
    ]);
  }

  async listEvents() {
    return this.events
      .filter((event) => !this.blocks.has(event.host.id))
      .map((event) => this.visibleEvent(event));
  }

  async getEvent(eventId: string) {
    return this.visibleEvent(this.requireEvent(eventId));
  }

  async createEvent(input: CreateEventInput) {
    if (!input.game.trim() || input.capacity < 2 || input.durationMinutes < 30) {
      throw new Error('Check the event details and try again.');
    }
    const id = `event-${this.events.length + 1}`;
    const event: GameEvent = {
      ...input,
      id,
      imageKey: 'cascadia',
      host: {
        id: DEMO_USER_ID,
        name: this.profile.displayName,
        gamesHosted: this.profile.gamesHosted,
        reliabilityPercent: this.profile.reliabilityPercent,
      },
      distanceKm: 1.8,
      confirmedCount: 1,
      status: 'open',
      membershipState: 'confirmed',
      attendeeIds: [DEMO_USER_ID],
    };
    this.events = [...this.events, event];
    this.messages.set(id, []);
    this.memberships.set(id, [
      { userId: DEMO_USER_ID, displayName: this.profile.displayName, state: 'confirmed', reliabilityPercent: this.profile.reliabilityPercent },
    ]);
    return this.visibleEvent(event);
  }

  async joinEvent(eventId: string) {
    const event = this.requireEvent(eventId);
    if (event.status !== 'open') {
      throw new Error('This game is no longer accepting players.');
    }
    if (['confirmed', 'pending', 'waitlisted'].includes(event.membershipState)) {
      return this.visibleEvent(event);
    }

    if (event.confirmedCount >= event.capacity) {
      event.membershipState = 'waitlisted';
    } else if (event.admissionPolicy === 'approval') {
      event.membershipState = 'pending';
    } else {
      event.membershipState = 'confirmed';
      event.confirmedCount += 1;
      event.attendeeIds = [...event.attendeeIds, DEMO_USER_ID];
    }
    return this.visibleEvent(event);
  }

  async leaveEvent(eventId: string) {
    const event = this.requireEvent(eventId);
    if (event.host.id === DEMO_USER_ID) {
      throw new Error('Hosts need to cancel the game instead of leaving it.');
    }
    if (event.membershipState === 'confirmed') {
      event.confirmedCount -= 1;
      event.attendeeIds = event.attendeeIds.filter((attendeeId) => attendeeId !== DEMO_USER_ID);
    }
    event.membershipState = 'left';
    return this.visibleEvent(event);
  }

  async listEventMemberships(eventId: string) {
    const event = this.requireEvent(eventId);
    if (event.host.id !== DEMO_USER_ID) {
      throw new Error('Only the host can manage this game.');
    }
    if (event.status !== 'open') {
      throw new Error('This game is no longer accepting seat decisions.');
    }
    return (this.memberships.get(eventId) ?? []).map((membership) => ({ ...membership }));
  }

  async cancelEvent(eventId: string) {
    const event = this.requireEvent(eventId);
    if (event.host.id !== DEMO_USER_ID) {
      throw new Error('Only the host can cancel this game.');
    }
    if (event.status === 'completed') {
      throw new Error('Completed games cannot be cancelled.');
    }
    event.status = 'cancelled';
    return this.visibleEvent(event);
  }

  async decideEventRequest(eventId: string, memberId: string, decision: MembershipDecision) {
    const event = this.requireEvent(eventId);
    if (event.host.id !== DEMO_USER_ID) {
      throw new Error('Only the host can manage this game.');
    }
    const memberships = this.memberships.get(eventId) ?? [];
    const membership = memberships.find((candidate) => candidate.userId === memberId);
    if (!membership || membership.state !== 'pending') {
      throw new Error('That seat request is no longer pending.');
    }
    if (decision === 'approve') {
      if (event.confirmedCount >= event.capacity) {
        throw new Error('The table is full. A confirmed player must leave before approval.');
      }
      membership.state = 'confirmed';
      event.confirmedCount += 1;
      event.attendeeIds = [...event.attendeeIds, memberId];
    } else {
      membership.state = 'declined';
    }
    return this.visibleEvent(event);
  }

  async listMessages(eventId: string) {
    const event = this.requireEvent(eventId);
    this.assertCanChat(event);
    return (this.messages.get(eventId) ?? []).filter((message) => !this.blocks.has(message.authorId));
  }

  async sendMessage(eventId: string, body: string) {
    const event = this.requireEvent(eventId);
    this.assertCanChat(event);
    const trimmedBody = body.trim();
    if (!trimmedBody) {
      throw new Error('Write a message before sending.');
    }
    const eventMessages = this.messages.get(eventId) ?? [];
    const message: ChatMessage = {
      id: `message-${eventMessages.length + 1}`,
      eventId,
      authorId: DEMO_USER_ID,
      author: this.profile.displayName,
      body: trimmedBody,
      createdAt: new Date().toISOString(),
    };
    this.messages.set(eventId, [...eventMessages, message]);
    return message;
  }

  async getProfile() {
    return { ...this.profile };
  }

  async updateProfile(input: Partial<Profile>) {
    this.profile = { ...this.profile, ...input, id: DEMO_USER_ID };
    return { ...this.profile };
  }

  async getPreferences() {
    return { ...this.preferences };
  }

  async updatePreferences(input: Partial<Preferences>) {
    this.preferences = { ...this.preferences, ...input };
    return { ...this.preferences };
  }

  async listBlocks() {
    return [...this.blocks.values()].map((block) => ({ ...block }));
  }

  async blockUser(targetUserId: string) {
    const target = this.knownPlayer(targetUserId);
    const existing = this.blocks.get(targetUserId);
    if (existing) return { ...existing };
    const block: UserBlock = {
      blockedUserId: targetUserId,
      displayName: target.displayName,
      createdAt: new Date().toISOString(),
    };
    this.blocks.set(targetUserId, block);
    return { ...block };
  }

  async unblockUser(targetUserId: string) {
    if (targetUserId === DEMO_USER_ID) {
      throw new Error('Choose another player.');
    }
    this.blocks.delete(targetUserId);
  }

  async createConductReport(input: ConductReportInput) {
    if (input.reportedUserId === DEMO_USER_ID) {
      throw new Error('Choose another player.');
    }
    this.knownPlayer(input.reportedUserId);
    if (input.eventId) this.requireEvent(input.eventId);
    const category = input.category.trim();
    const details = input.details.trim();
    if (!category || category.length > 80 || !details || details.length > 4000) {
      throw new Error('Check the report details and try again.');
    }
    const report: ConductReport = {
      id: `report-${this.reports.length + 1}`,
      reportedUserId: input.reportedUserId,
      eventId: input.eventId,
      category,
      status: 'open',
      createdAt: new Date().toISOString(),
    };
    this.reports.push(report);
    return { ...report };
  }

  async getAccountDeletionRequest() {
    return this.deletionRequest ? { ...this.deletionRequest } : null;
  }

  async requestAccountDeletion() {
    if (!this.deletionRequest) {
      this.deletionRequest = {
        id: 'deletion-1',
        status: 'pending',
        requestedAt: new Date().toISOString(),
      };
    }
    return { ...this.deletionRequest };
  }

  private requireEvent(eventId: string) {
    const event = this.events.find((candidate) => candidate.id === eventId);
    if (!event || this.blocks.has(event.host.id)) {
      throw new Error('That game is no longer available.');
    }
    return event;
  }

  private visibleEvent(event: GameEvent): GameEvent {
    const canRevealAddress =
      event.host.id === DEMO_USER_ID || event.membershipState === 'confirmed';
    const host = event.host.id === DEMO_USER_ID ? {
      ...event.host,
      name: this.profile.displayName,
      gamesHosted: this.profile.gamesHosted,
      reliabilityPercent: this.profile.reliabilityPercent,
    } : { ...event.host };
    return {
      ...event,
      host,
      attendeeIds: [...event.attendeeIds],
      exactAddress: canRevealAddress ? event.exactAddress : undefined,
    };
  }

  private assertCanChat(event: GameEvent) {
    if (event.host.id !== DEMO_USER_ID && event.membershipState !== 'confirmed') {
      throw new Error('Confirm a seat before opening event chat.');
    }
  }

  private knownPlayer(userId: string) {
    if (userId === DEMO_USER_ID) {
      throw new Error('Choose another player.');
    }
    const host = this.events.find((event) => event.host.id === userId)?.host;
    if (host) return { displayName: host.name };
    for (const memberships of this.memberships.values()) {
      const membership = memberships.find((candidate) => candidate.userId === userId);
      if (membership) return membership;
    }
    throw new Error('That player is no longer available.');
  }
}