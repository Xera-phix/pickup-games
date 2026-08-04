import type { GameEvent } from '@/domain/models';

import { ApiError, ApiNetworkError, ApiSessionExpiredError, ApiTimeoutError } from './errors';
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

type JsonResponse = {
  ok: boolean;
  status: number;
  json(): Promise<unknown>;
};

export type Fetcher = (url: string, init: RequestInit) => Promise<JsonResponse>;

export type HttpApiClientOptions = {
  getAccessToken?: () => Promise<string | null>;
  demoUserId?: string;
  fetcher?: Fetcher;
  timeoutMs?: number;
  onSessionExpired?: () => void | Promise<void>;
};

export class HttpApiClient implements ApiClient {
  private readonly baseUrl: string;
  private readonly fetcher: Fetcher;
  private readonly getAccessToken?: () => Promise<string | null>;
  private readonly demoUserId?: string;
  private readonly timeoutMs: number;
  private readonly onSessionExpired?: () => void | Promise<void>;

  constructor(baseUrl: string, options: HttpApiClientOptions = {}) {
    if (options.getAccessToken && options.demoUserId) {
      throw new Error('HttpApiClient cannot use bearer and development identities together.');
    }

    this.baseUrl = baseUrl.replace(/\/$/, '');
    this.fetcher = options.fetcher ?? ((url, init) => globalThis.fetch(url, init));
    this.getAccessToken = options.getAccessToken;
    this.demoUserId = options.demoUserId;
    this.timeoutMs = options.timeoutMs ?? 15_000;
    this.onSessionExpired = options.onSessionExpired;
  }

  async listEvents() {
    const response = await this.request<{ events: GameEvent[] }>('/v1/events');
    return response.events;
  }

  getEvent(eventId: string) {
    return this.request<GameEvent>(`/v1/events/${eventId}`);
  }

  createEvent(input: CreateEventInput) {
    return this.request<GameEvent>('/v1/events', { method: 'POST', body: JSON.stringify(input) });
  }

  joinEvent(eventId: string) {
    return this.request<GameEvent>(`/v1/events/${eventId}/join`, { method: 'POST' });
  }

  leaveEvent(eventId: string) {
    return this.request<GameEvent>(`/v1/events/${eventId}/leave`, { method: 'POST' });
  }

  cancelEvent(eventId: string) {
    return this.request<GameEvent>(`/v1/events/${eventId}/cancel`, { method: 'POST' });
  }

  async listEventMemberships(eventId: string) {
    const response = await this.request<{ memberships: EventMembership[] }>(`/v1/events/${eventId}/memberships`);
    return response.memberships;
  }

  decideEventRequest(eventId: string, memberId: string, decision: MembershipDecision) {
    return this.request<GameEvent>(`/v1/events/${eventId}/requests/${encodeURIComponent(memberId)}/decision`, {
      method: 'POST',
      body: JSON.stringify({ decision }),
    });
  }

  async listMessages(eventId: string) {
    const response = await this.request<{ messages: ChatMessage[] }>(`/v1/events/${eventId}/messages`);
    return response.messages;
  }

  sendMessage(eventId: string, body: string) {
    return this.request<ChatMessage>(`/v1/events/${eventId}/messages`, {
      method: 'POST',
      body: JSON.stringify({ body }),
    });
  }

  getProfile() {
    return this.request<Profile>('/v1/profile');
  }

  updateProfile(input: Partial<Profile>) {
    return this.request<Profile>('/v1/profile', { method: 'PATCH', body: JSON.stringify(input) });
  }

  getPreferences() {
    return this.request<Preferences>('/v1/preferences');
  }

  async updatePreferences(input: Partial<Preferences>) {
    const current = await this.getPreferences();
    return this.request<Preferences>('/v1/preferences', {
      method: 'PATCH',
      body: JSON.stringify({ ...current, ...input }),
    });
  }

  async listBlocks() {
    const response = await this.request<{ blocks: UserBlock[] }>('/v1/safety/blocks');
    return response.blocks;
  }

  blockUser(targetUserId: string) {
    return this.request<UserBlock>(`/v1/safety/blocks/${encodeURIComponent(targetUserId)}`, { method: 'POST' });
  }

  unblockUser(targetUserId: string) {
    return this.request<void>(`/v1/safety/blocks/${encodeURIComponent(targetUserId)}`, { method: 'DELETE' });
  }

  createConductReport(input: ConductReportInput) {
    return this.request<ConductReport>('/v1/safety/reports', {
      method: 'POST',
      body: JSON.stringify(input),
    });
  }

  getAccountDeletionRequest() {
    return this.request<AccountDeletionRequest | null>('/v1/account/deletion-request');
  }

  requestAccountDeletion() {
    return this.request<AccountDeletionRequest>('/v1/account/deletion-request', { method: 'POST' });
  }

  private async request<T>(path: string, init: RequestInit = {}): Promise<T> {
    const accessToken = await this.getAccessToken?.();
    const identityHeaders: Record<string, string> = {};
    if (accessToken) {
      identityHeaders.Authorization = `Bearer ${accessToken}`;
    } else if (this.demoUserId) {
      identityHeaders['X-Demo-User'] = this.demoUserId;
    }

    const abortController = new AbortController();
    let timedOut = false;
    const timeout = setTimeout(() => {
      timedOut = true;
      abortController.abort();
    }, this.timeoutMs);
    const abortFromCaller = () => abortController.abort();
    init.signal?.addEventListener('abort', abortFromCaller, { once: true });

    let response: JsonResponse;
    try {
      response = await this.fetcher(`${this.baseUrl}${path}`, {
        ...init,
        signal: abortController.signal,
        headers: {
          'Content-Type': 'application/json',
          ...identityHeaders,
          ...init.headers,
        },
      });
    } catch {
      if (timedOut) throw new ApiTimeoutError();
      throw new ApiNetworkError();
    } finally {
      clearTimeout(timeout);
      init.signal?.removeEventListener('abort', abortFromCaller);
    }
    if (response.ok && response.status === 204) {
      return undefined as T;
    }
    const payload = (await response.json()) as { code?: string; message?: string } & T;
    if (!response.ok) {
      const code = payload.code || 'request_failed';
      const message = payload.message || 'The server could not complete that request. Try again.';
      if (response.status === 401) {
        try {
          await this.onSessionExpired?.();
        } catch {
          // The request still resolves to the typed session error below.
        }
        throw new ApiSessionExpiredError(code, message);
      }
      throw new ApiError(response.status, code, message);
    }
    return payload;
  }
}