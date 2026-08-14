export type AdmissionPolicy = 'instant' | 'approval';

export type MembershipState =
  | 'none'
  | 'pending'
  | 'confirmed'
  | 'waitlisted'
  | 'declined'
  | 'left';

export type EventStatus = 'open' | 'cancelled' | 'completed';

export type HostSummary = {
  id: string;
  name: string;
  gamesHosted: number;
  reliabilityPercent: number;
};

export type GameEvent = {
  id: string;
  game: string;
  title: string;
  description: string;
  imageKey: string;
  host: HostSummary;
  startsAt: string;
  durationMinutes: number;
  neighborhood: string;
  venueName: string;
  exactAddress?: string;
  distanceKm: number;
  capacity: number;
  confirmedCount: number;
  admissionPolicy: AdmissionPolicy;
  difficulty: string;
  teachingLevel: string;
  status: EventStatus;
  membershipState: MembershipState;
  attendeeIds: string[];
};

export type EventFilters = {
  query?: string;
  maxDurationMinutes?: number;
  minimumOpenSeats?: number;
  difficulty?: string;
  teachingLevel?: string;
  dateWindow?: 'tonight' | 'tomorrow' | 'weekend';
};

export type EventSort = 'soonest' | 'closest' | 'openSeats';