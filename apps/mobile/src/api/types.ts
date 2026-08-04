import type { AdmissionPolicy, GameEvent, MembershipState } from '@/domain/models';

export type Profile = {
  id: string;
  displayName: string;
  neighborhood: string;
  bio: string;
  gamesPlayed: number;
  gamesHosted: number;
  reliabilityPercent: number;
  lateCancellations: number;
  noShows: number;
};

export type Preferences = {
  radiusKm: number;
  pushReminders: boolean;
  emailSummaries: boolean;
  reminderMinutes: number;
};

export type ChatMessage = {
  id: string;
  eventId: string;
  authorId: string;
  author: string;
  body: string;
  createdAt: string;
};

export type EventMembership = {
  userId: string;
  displayName: string;
  state: MembershipState;
  reliabilityPercent: number;
};

export type MembershipDecision = 'approve' | 'decline';

export type UserBlock = {
  blockedUserId: string;
  displayName: string;
  createdAt: string;
};

export type ConductReportInput = {
  reportedUserId: string;
  eventId?: string;
  category: string;
  details: string;
};

export type ConductReport = {
  id: string;
  reportedUserId: string;
  eventId?: string;
  category: string;
  status: 'open' | 'reviewing' | 'resolved' | 'dismissed';
  createdAt: string;
};

export type AccountDeletionRequest = {
  id: string;
  status: 'pending' | 'processing' | 'completed' | 'cancelled';
  requestedAt: string;
};

export type CreateEventInput = {
  game: string;
  title: string;
  description: string;
  startsAt: string;
  durationMinutes: number;
  neighborhood: string;
  venueName: string;
  exactAddress: string;
  capacity: number;
  admissionPolicy: AdmissionPolicy;
  difficulty: string;
  teachingLevel: string;
};

export interface ApiClient {
  listEvents(): Promise<GameEvent[]>;
  getEvent(eventId: string): Promise<GameEvent>;
  createEvent(input: CreateEventInput): Promise<GameEvent>;
  joinEvent(eventId: string): Promise<GameEvent>;
  leaveEvent(eventId: string): Promise<GameEvent>;
  cancelEvent(eventId: string): Promise<GameEvent>;
  listEventMemberships(eventId: string): Promise<EventMembership[]>;
  decideEventRequest(eventId: string, memberId: string, decision: MembershipDecision): Promise<GameEvent>;
  listMessages(eventId: string): Promise<ChatMessage[]>;
  sendMessage(eventId: string, body: string): Promise<ChatMessage>;
  getProfile(): Promise<Profile>;
  updateProfile(input: Partial<Profile>): Promise<Profile>;
  getPreferences(): Promise<Preferences>;
  updatePreferences(input: Partial<Preferences>): Promise<Preferences>;
  listBlocks(): Promise<UserBlock[]>;
  blockUser(targetUserId: string): Promise<UserBlock>;
  unblockUser(targetUserId: string): Promise<void>;
  createConductReport(input: ConductReportInput): Promise<ConductReport>;
  getAccountDeletionRequest(): Promise<AccountDeletionRequest | null>;
  requestAccountDeletion(): Promise<AccountDeletionRequest>;
}