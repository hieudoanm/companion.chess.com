import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS } from '../../settings/defaults';

type SendResponse = (response: unknown) => void;
type MessageListener = (
  message: unknown,
  sender: unknown,
  sendResponse: SendResponse
) => boolean;

const flush = (): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, 0);
  });

const installChrome = () => {
  const data: Record<string, unknown> = {};
  let listener: MessageListener | null = null;
  const openOptionsPage = vi.fn();
  const chromeMock = {
    runtime: {
      lastError: undefined,
      openOptionsPage,
      onMessage: {
        addListener: vi.fn((nextListener: MessageListener) => {
          listener = nextListener;
        }),
      },
    },
    storage: {
      sync: {
        get: (
          _keys: string[],
          callback: (items: Record<string, unknown>) => void
        ) => {
          callback({
            'chessComCompanion.settings': data['chessComCompanion.settings'],
          });
        },
        set: (items: Record<string, unknown>, callback?: () => void) => {
          Object.assign(data, items);
          callback?.();
        },
        remove: (keys: string[], callback?: () => void) => {
          for (const key of keys) delete data[key];
          callback?.();
        },
      },
    },
  };
  vi.stubGlobal('chrome', chromeMock);
  return {
    data,
    openOptionsPage,
    getListener: (): MessageListener => {
      if (!listener) throw new Error('message listener was not registered');
      return listener;
    },
  };
};

const importBackground = async (
  chromeMock: ReturnType<typeof installChrome>
): Promise<MessageListener> => {
  await import('../index');
  return chromeMock.getListener();
};

const dispatch = async (
  listener: MessageListener,
  message: unknown
): Promise<unknown> => {
  const sendResponse = vi.fn();
  const result = listener(message, {}, sendResponse);
  await flush();
  return { result, response: sendResponse.mock.calls[0]?.[0] };
};

const jsonResponse = (body: unknown, ok = true, status = 200) =>
  Promise.resolve({
    ok,
    status,
    json: () => Promise.resolve(body),
  });

const installChessComFetch = () => {
  const fetchMock = vi.fn((url: string) => {
    if (url.includes('/missing/')) return jsonResponse({}, false, 404);
    if (url.endsWith('/stats')) {
      return jsonResponse({
        chess_rapid: { best: { rating: 2000 } },
        chess_blitz: { best: { rating: 1900 } },
        chess_bullet: { best: { rating: 1800 } },
      });
    }
    if (url.endsWith('/games/archives')) {
      return jsonResponse({ archives: [] });
    }
    return jsonResponse({ games: [] });
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
};

describe('background message handler', () => {
  beforeEach(() => {
    vi.resetModules();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('returns extension status with settings and Lichess health', async () => {
    const chromeMock = installChrome();
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: () => Promise.resolve({ uptime: 1 }),
      })
    );
    const listener = await importBackground(chromeMock);

    const outcome = (await dispatch(listener, {
      type: '@companion.chess.com/browser:get-status',
    })) as {
      result: boolean;
      response: {
        name: string;
        version: string;
        settings: unknown;
        lichess: { ok: boolean; message: string };
      };
    };

    expect(outcome.result).toBe(true);
    expect(outcome.response.name).toBe('Chess.com Companion');
    expect(outcome.response.version).toBe('0.0.1');
    expect(outcome.response.settings).toEqual(DEFAULT_SETTINGS);
    expect(outcome.response.lichess).toEqual({ ok: true, message: 'Online' });
  });

  it('merges and persists replacement settings', async () => {
    const chromeMock = installChrome();
    const listener = await importBackground(chromeMock);
    const features = { ...DEFAULT_SETTINGS.features, insights: false };

    const outcome = (await dispatch(listener, {
      type: '@companion.chess.com/browser:save-settings',
      settings: { enabled: false, features },
    })) as { response: { ok: boolean } };

    expect(outcome.response.ok).toBe(true);
    const stored = chromeMock.data['chessComCompanion.settings'] as {
      enabled: boolean;
      features: Record<string, boolean>;
    };
    expect(stored.enabled).toBe(false);
    expect(stored.features.insights).toBe(false);
    expect(stored.features['unlimited-puzzles']).toBe(true);
  });

  it('resets stored settings', async () => {
    const chromeMock = installChrome();
    chromeMock.data['chessComCompanion.settings'] = { enabled: false };
    const listener = await importBackground(chromeMock);

    const outcome = (await dispatch(listener, {
      type: '@companion.chess.com/browser:reset-settings',
    })) as { response: { ok: boolean } };

    expect(outcome.response.ok).toBe(true);
    expect(chromeMock.data['chessComCompanion.settings']).toBeUndefined();
  });

  it('opens the options page', async () => {
    const chromeMock = installChrome();
    const listener = await importBackground(chromeMock);

    const outcome = (await dispatch(listener, {
      type: '@companion.chess.com/browser:open-options',
    })) as { response: { ok: boolean } };

    expect(outcome.response.ok).toBe(true);
    expect(chromeMock.openOptionsPage).toHaveBeenCalledTimes(1);
  });

  it('returns Chess.com form and peak rating insights for both players', async () => {
    const chromeMock = installChrome();
    installChessComFetch();
    const listener = await importBackground(chromeMock);

    const outcome = (await dispatch(listener, {
      type: '@companion.chess.com/browser:get-player-insights',
      usernames: ['playerone', 'playertwo'],
    })) as {
      response: {
        ok: boolean;
        players: Array<{
          username: string;
          form: string[];
          peakRatings: { rapid: number; blitz: number; bullet: number };
        }>;
      };
    };

    expect(outcome.response.ok).toBe(true);
    expect(outcome.response.players).toHaveLength(2);
    expect(outcome.response.players[0]).toEqual({
      username: 'playerone',
      form: [],
      peakRatings: { rapid: 2000, blitz: 1900, bullet: 1800 },
    });
    expect(outcome.response.players[1].username).toBe('playertwo');
  });

  it('returns per-player errors when one Chess.com profile cannot be loaded', async () => {
    const chromeMock = installChrome();
    installChessComFetch();
    const listener = await importBackground(chromeMock);

    const outcome = (await dispatch(listener, {
      type: '@companion.chess.com/browser:get-player-insights',
      usernames: ['missing', 'playerone'],
    })) as {
      response: {
        ok: boolean;
        players: Array<{ username: string; error?: string }>;
      };
    };

    expect(outcome.response.ok).toBe(true);
    expect(outcome.response.players[0].error).toBe('Chess.com API HTTP 404');
    expect(outcome.response.players[1].error).toBeUndefined();
  });

  it('rejects player-insight requests without usernames', async () => {
    const chromeMock = installChrome();
    const listener = await importBackground(chromeMock);

    const outcome = (await dispatch(listener, {
      type: '@companion.chess.com/browser:get-player-insights',
      usernames: [],
    })) as { response: { ok: boolean; players: unknown[] } };

    expect(outcome.response).toEqual({ ok: false, players: [] });
  });

  it('rejects non-message values and handles unknown message types safely', async () => {
    const chromeMock = installChrome();
    const listener = await importBackground(chromeMock);

    expect(listener(null, {}, vi.fn())).toBe(false);
    const outcome = (await dispatch(listener, { type: 'unknown' })) as {
      response: { ok: boolean };
    };
    expect(outcome.response.ok).toBe(false);
  });
});
