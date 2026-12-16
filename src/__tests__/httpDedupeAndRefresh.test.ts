import { describe, it, expect, vi, beforeEach } from 'vitest';
import axios from 'axios';
import { attachGetDeduplication } from '@/services/httpDedupe';
import { refreshAccessTokenSingleFlight } from '@/lib/jwt';
import { TokenStorage } from '@/lib/token-storage';

describe('RCA-5: Shared GET deduplication & single-flight token refresh', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('coalesces concurrent identical GET requests and bypasses when AbortSignal is provided', async () => {
    const client = axios.create({ baseURL: 'https://example.test/api/v1' });
    const adapterSpy = vi.fn(async (config: any) => ({
      data: { ok: true },
      status: 200,
      statusText: 'OK',
      headers: {},
      config,
    }));
    client.defaults.adapter = adapterSpy;

    attachGetDeduplication(client, 'test');

    const [r1, r2] = await Promise.all([
      client.get('/roles', { params: { page: 1, limit: 50 } }),
      client.get('/roles', { params: { limit: 50, page: 1 } }),
    ]);

    expect(adapterSpy).toHaveBeenCalledTimes(1);
    expect(r1.data).toEqual({ ok: true });
    expect(r2.data).toEqual({ ok: true });

    const controller = new AbortController();
    await Promise.all([
      client.get('/roles', { signal: controller.signal }),
      client.get('/roles', { signal: controller.signal }),
    ]);
    expect(adapterSpy).toHaveBeenCalledTimes(3);
  });

  it('executes only one POST /auth/refresh when multiple 401 handlers trigger simultaneously', async () => {
    TokenStorage.setRefreshToken('refresh-token-123', 604800);

    const postSpy = vi.spyOn(axios, 'post').mockResolvedValue({
      data: {
        access_token: 'new-access-token',
        refresh_token: 'new-refresh-token',
        expires_in: 3600,
      },
    } as any);

    const tokens = await Promise.all([
      refreshAccessTokenSingleFlight('https://example.test/api/v1'),
      refreshAccessTokenSingleFlight('https://example.test/api/v1'),
      refreshAccessTokenSingleFlight('https://example.test/api/v1'),
      refreshAccessTokenSingleFlight('https://example.test/api/v1'),
    ]);

    expect(postSpy).toHaveBeenCalledTimes(1);
    expect(tokens).toEqual([
      'new-access-token',
      'new-access-token',
      'new-access-token',
      'new-access-token',
    ]);
    expect(TokenStorage.getAccessToken()).toBe('new-access-token');
  });
});
