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
      type: 'chess-com-companion:get-status',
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
      type: 'chess-com-companion:save-settings',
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
      type: 'chess-com-companion:reset-settings',
    })) as { response: { ok: boolean } };

    expect(outcome.response.ok).toBe(true);
    expect(chromeMock.data['chessComCompanion.settings']).toBeUndefined();
  });

  it('opens the options page', async () => {
    const chromeMock = installChrome();
    const listener = await importBackground(chromeMock);

    const outcome = (await dispatch(listener, {
      type: 'chess-com-companion:open-options',
    })) as { response: { ok: boolean } };

    expect(outcome.response.ok).toBe(true);
    expect(chromeMock.openOptionsPage).toHaveBeenCalledTimes(1);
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
