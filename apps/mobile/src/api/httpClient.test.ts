import { HttpApiClient } from './httpClient';

describe('HttpApiClient', () => {
  it('calls the browser fetch implementation with the global receiver', async () => {
    const originalFetch = globalThis.fetch;
    const browserFetch = jest.fn(function (this: unknown) {
      if (this !== globalThis) throw new TypeError('Illegal invocation');
      return Promise.resolve({
        ok: true,
        status: 200,
        json: async () => ({ events: [] }),
      });
    });
    globalThis.fetch = browserFetch as unknown as typeof fetch;

    try {
      const client = new HttpApiClient('http://localhost:8080');

      await expect(client.listEvents()).resolves.toEqual([]);
      expect(browserFetch).toHaveBeenCalledTimes(1);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it('unwraps event lists and sends an explicit development identity header', async () => {
    const fetcher = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ events: [{ id: 'wingspan', title: 'Wingspan at Snakes & Lattes' }] }),
    });
    const client = new HttpApiClient('http://localhost:8080', { demoUserId: 'dev-user', fetcher });

    await expect(client.listEvents()).resolves.toEqual([
      expect.objectContaining({ id: 'wingspan' }),
    ]);
    expect(fetcher).toHaveBeenCalledWith(
      'http://localhost:8080/v1/events',
      expect.objectContaining({
        headers: expect.objectContaining({ 'X-Demo-User': 'dev-user' }),
      }),
    );
    expect(fetcher.mock.calls[0][1].headers).not.toHaveProperty('Authorization');
  });

  it('sends the current bearer token without a demo identity header', async () => {
    const fetcher = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ events: [] }),
    });
    const getAccessToken = jest.fn().mockResolvedValue('fresh-access-token');
    const client = new HttpApiClient('https://api.pickup.games', { getAccessToken, fetcher });

    await client.listEvents();

    expect(getAccessToken).toHaveBeenCalledTimes(1);
    expect(fetcher).toHaveBeenCalledWith(
      'https://api.pickup.games/v1/events',
      expect.objectContaining({
        headers: expect.objectContaining({ Authorization: 'Bearer fresh-access-token' }),
      }),
    );
    expect(fetcher.mock.calls[0][1].headers).not.toHaveProperty('X-Demo-User');
  });

  it('omits identity headers when the production token is unavailable', async () => {
    const fetcher = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ events: [] }),
    });
    const client = new HttpApiClient('https://api.pickup.games', {
      getAccessToken: async () => null,
      fetcher,
    });

    await client.listEvents();

    expect(fetcher.mock.calls[0][1].headers).not.toHaveProperty('Authorization');
    expect(fetcher.mock.calls[0][1].headers).not.toHaveProperty('X-Demo-User');
  });

  it('omits identity headers when no identity option is configured', async () => {
    const fetcher = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ events: [] }),
    });
    const client = new HttpApiClient('https://api.pickup.games', { fetcher });

    await client.listEvents();

    expect(fetcher.mock.calls[0][1].headers).not.toHaveProperty('Authorization');
    expect(fetcher.mock.calls[0][1].headers).not.toHaveProperty('X-Demo-User');
  });

  it('surfaces the API recovery message for failed requests', async () => {
    const fetcher = jest.fn().mockResolvedValue({
      ok: false,
      status: 403,
      json: async () => ({ code: 'membership_required', message: 'Confirm a seat before opening event chat.' }),
    });
    const client = new HttpApiClient('http://localhost:8080', { fetcher });

    await expect(client.listMessages('wingspan')).rejects.toThrow(
      'Confirm a seat before opening event chat.',
    );
  });

  it('aborts a request that exceeds its configured timeout', async () => {
    jest.useFakeTimers();
    const fetcher = jest.fn((_url: string, init: RequestInit) => new Promise<never>((_resolve, reject) => {
      if (!init.signal) {
        reject(new Error('Missing request abort signal.'));
        return;
      }
      init.signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), { once: true });
    }));
    const client = new HttpApiClient('https://api.pickup.games', { fetcher, timeoutMs: 50 });

    try {
      const expectation = expect(client.listEvents()).rejects.toMatchObject({
        name: 'ApiTimeoutError',
        status: 408,
        code: 'request_timeout',
      });
      await jest.advanceTimersByTimeAsync(50);
      await expectation;
    } finally {
      jest.useRealTimers();
    }
  });

  it('marks a 401 as an expired session and signals the provider', async () => {
    const onSessionExpired = jest.fn();
    const fetcher = jest.fn().mockResolvedValue({
      ok: false,
      status: 401,
      json: async () => ({ code: 'invalid_token', message: 'Your session is no longer valid.' }),
    });
    const client = new HttpApiClient('https://api.pickup.games', { fetcher, onSessionExpired });

    await expect(client.listEvents()).rejects.toMatchObject({
      name: 'ApiSessionExpiredError',
      status: 401,
      code: 'invalid_token',
    });
    expect(onSessionExpired).toHaveBeenCalledTimes(1);
  });

  it('distinguishes transport failures from API responses', async () => {
    const fetcher = jest.fn().mockRejectedValue(new TypeError('Failed to fetch'));
    const client = new HttpApiClient('https://api.pickup.games', { fetcher });

    await expect(client.listEvents()).rejects.toMatchObject({
      name: 'ApiNetworkError',
      status: 0,
      code: 'network_unavailable',
    });
  });

  it('calls the safety and account routes with encoded targets and private report details', async () => {
  const fetcher = jest.fn()
    .mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ blocks: [] }) })
    .mockResolvedValueOnce({ ok: true, status: 201, json: async () => ({ blockedUserId: 'maya/chen' }) })
    .mockResolvedValueOnce({ ok: true, status: 201, json: async () => ({ id: 'report-1', status: 'open' }) })
    .mockResolvedValueOnce({ ok: true, status: 200, json: async () => null })
    .mockResolvedValueOnce({ ok: true, status: 202, json: async () => ({ id: 'deletion-1', status: 'pending' }) });
  const client = new HttpApiClient('https://api.pickup.games', { demoUserId: 'dev-user', fetcher });

  await expect(client.listBlocks()).resolves.toEqual([]);
  await client.blockUser('maya/chen');
  await client.createConductReport({
    reportedUserId: 'maya', eventId: 'wingspan', category: 'harassment', details: 'Private report details',
  });
  await expect(client.getAccountDeletionRequest()).resolves.toBeNull();
  await client.requestAccountDeletion();

  expect(fetcher.mock.calls.map(([url]) => url)).toEqual([
    'https://api.pickup.games/v1/safety/blocks',
    'https://api.pickup.games/v1/safety/blocks/maya%2Fchen',
    'https://api.pickup.games/v1/safety/reports',
    'https://api.pickup.games/v1/account/deletion-request',
    'https://api.pickup.games/v1/account/deletion-request',
  ]);
  expect(fetcher.mock.calls[2][1]).toEqual(expect.objectContaining({
    method: 'POST',
    body: JSON.stringify({
    reportedUserId: 'maya', eventId: 'wingspan', category: 'harassment', details: 'Private report details',
    }),
  }));
  });

  it('does not decode a no-content unblock response', async () => {
  const json = jest.fn();
  const fetcher = jest.fn().mockResolvedValue({ ok: true, status: 204, json });
  const client = new HttpApiClient('https://api.pickup.games', { demoUserId: 'dev-user', fetcher });

  await expect(client.unblockUser('maya')).resolves.toBeUndefined();
  expect(json).not.toHaveBeenCalled();
  expect(fetcher).toHaveBeenCalledWith(
    'https://api.pickup.games/v1/safety/blocks/maya',
    expect.objectContaining({ method: 'DELETE' }),
  );
  });
});