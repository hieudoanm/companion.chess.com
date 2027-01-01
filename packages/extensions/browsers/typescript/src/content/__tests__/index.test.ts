import { afterEach, describe, expect, it, vi } from 'vitest';
import { FLOATING_WIDGET_ID } from '../../features/floating-widget/widget';
import { DEFAULT_SETTINGS } from '../../settings/defaults';
import { mergeWithDefaults } from '../../settings/storage';
import type { Settings } from '../../shared/types';

type StorageListener = (
  changes: Record<string, { newValue?: unknown }>,
  area: string
) => void;

interface RuntimeMock {
  sent: unknown[];
  storageListeners: StorageListener[];
  setStoredSettings: (settings: unknown) => void;
}

const flush = async (): Promise<void> => {
  for (let index = 0; index < 6; index += 1) {
    await new Promise((resolve) => {
      setTimeout(resolve, 0);
    });
  }
};

const cloneSettings = (overrides: Partial<Settings> = {}): Settings =>
  mergeWithDefaults({
    ...DEFAULT_SETTINGS,
    features: { ...DEFAULT_SETTINGS.features },
    ...overrides,
  });

const installChrome = (initialSettings: unknown): RuntimeMock => {
  const sent: unknown[] = [];
  const storageListeners: StorageListener[] = [];
  let storedSettings = initialSettings;

  const sendMessage = vi.fn(
    (
      message: {
        type?: string;
        settings?: Partial<Settings>;
        usernames?: string[];
      },
      callback: (response: unknown) => void
    ) => {
      sent.push(message);
      if (message.type === '@companion.chess.com/browser:get-status') {
        callback({
          name: 'Chess.com Companion',
          version: '0.0.1',
          settings: mergeWithDefaults(storedSettings),
          lichess: { ok: true, message: 'Online' },
        });
        return;
      }
      if (message.type === '@companion.chess.com/browser:get-player-insights') {
        callback({
          ok: true,
          players: (message.usernames ?? []).map((username) => ({
            username,
            form: ['W', 'D', 'L'],
            peakRatings: { rapid: 2000, blitz: 1900, bullet: 1800 },
          })),
        });
        return;
      }
      if (message.type === '@companion.chess.com/browser:save-settings') {
        const current = mergeWithDefaults(storedSettings);
        storedSettings = mergeWithDefaults({
          ...current,
          ...message.settings,
        });
      }
      callback({ ok: true });
    }
  );

  vi.stubGlobal('chrome', {
    runtime: {
      lastError: undefined,
      sendMessage,
    },
    storage: {
      sync: {
        get: (
          _keys: string[],
          callback: (items: Record<string, unknown>) => void
        ) => {
          callback({ 'chessComCompanion.settings': storedSettings });
        },
      },
      onChanged: {
        addListener: (listener: StorageListener) => {
          storageListeners.push(listener);
        },
      },
    },
  });

  return {
    sent,
    storageListeners,
    setStoredSettings: (settings) => {
      storedSettings = settings;
    },
  };
};

const shadow = (): ShadowRoot =>
  document.getElementById(FLOATING_WIDGET_ID)?.shadowRoot as ShadowRoot;

describe('content script integration', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('mounts the floating widget, applies replacements, persists controls, and reacts to storage changes', async () => {
    vi.resetModules();
    window.history.pushState({}, '', '/puzzles');
    document.body.innerHTML = `
      <nav><a href="/puzzles">Puzzles</a></nav>
      <div class="user-rating" style="display: inline-block">1200</div>
    `;
    const runtime = installChrome(cloneSettings({ enabled: false }));

    await import('../index');
    await flush();

    expect(document.getElementById(FLOATING_WIDGET_ID)).not.toBeNull();
    expect(shadow().textContent).toContain('Chess.com Companion');
    expect(shadow().textContent).toContain('puzzles');
    expect(
      shadow().querySelector<HTMLInputElement>('input[data-master-enabled]')
        ?.checked
    ).toBe(false);
    expect(
      document.querySelector('.@companion.chess.com/browser-link')
    ).toBeNull();

    shadow()
      .querySelector<HTMLInputElement>('input[data-master-enabled]')
      ?.click();
    await flush();

    expect(runtime.sent).toContainEqual({
      type: '@companion.chess.com/browser:save-settings',
      settings: { enabled: true },
    });
    expect(
      shadow().querySelector<HTMLInputElement>('input[data-master-enabled]')
        ?.checked
    ).toBe(true);
    expect(
      document.querySelector('.@companion.chess.com/browser-link')
    ).not.toBeNull();

    const rating = document.querySelector<HTMLElement>('.user-rating');
    expect(rating?.style.display).toBe('none');

    shadow().querySelector<HTMLInputElement>('input[data-focus-mode]')?.click();
    await flush();

    expect(runtime.sent).toContainEqual({
      type: '@companion.chess.com/browser:save-settings',
      settings: { focusMode: false },
    });
    expect(rating?.style.display).toBe('inline-block');

    shadow()
      .querySelector<HTMLButtonElement>('button[data-action="openSettings"]')
      ?.click();
    await flush();
    expect(runtime.sent).toContainEqual({
      type: '@companion.chess.com/browser:open-options',
    });

    runtime.setStoredSettings(cloneSettings({ enabled: false }));
    runtime.storageListeners[0]?.(
      {
        'chessComCompanion.settings': {
          newValue: cloneSettings({ enabled: false }),
        },
      },
      'sync'
    );
    await flush();

    expect(
      document.querySelector('.@companion.chess.com/browser-link')
    ).toBeNull();
    expect(
      shadow().querySelector<HTMLInputElement>('input[data-master-enabled]')
        ?.checked
    ).toBe(false);
  });
  it('loads and renders player insights for both players in online play mode', async () => {
    vi.resetModules();
    window.history.pushState({}, '', '/play/online/new');
    document.body.innerHTML = `
      <div class="board-layout-top"><span class="cc-user-username-component">TopPlayer</span></div>
      <div class="board-layout-bottom"><span class="cc-user-username-component">BottomPlayer</span></div>
    `;
    const runtime = installChrome(cloneSettings());

    await import('../index');
    await flush();

    expect(runtime.sent).toContainEqual({
      type: '@companion.chess.com/browser:get-player-insights',
      usernames: ['BottomPlayer', 'TopPlayer'],
    });
    expect(shadow().textContent).toContain('Players');
    expect(shadow().textContent).toContain('BottomPlayer');
    expect(shadow().textContent).toContain('TopPlayer');
    expect(shadow().textContent).toContain('Rapid peak');
    expect(shadow().textContent).toContain('2000');
    expect(shadow().textContent).toContain('Blitz peak');
    expect(shadow().textContent).toContain('1900');
    expect(shadow().textContent).toContain('Bullet peak');
    expect(shadow().textContent).toContain('1800');
    expect(shadow().querySelectorAll('.player-card')).toHaveLength(2);
    expect(shadow().querySelectorAll('.form-chip.win').length).toBeGreaterThan(
      0
    );
    expect(shadow().querySelectorAll('.form-chip.draw').length).toBeGreaterThan(
      0
    );
    expect(shadow().querySelectorAll('.form-chip.loss').length).toBeGreaterThan(
      0
    );
  });
});
