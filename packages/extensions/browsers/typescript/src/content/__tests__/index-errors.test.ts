import { afterEach, describe, expect, it, vi } from 'vitest';
import { FLOATING_WIDGET_ID } from '../../features/floating-widget/widget';

const flush = async (): Promise<void> => {
  for (let index = 0; index < 6; index += 1) {
    await new Promise((resolve) => {
      setTimeout(resolve, 0);
    });
  }
};

const shadow = (): ShadowRoot =>
  document.getElementById(FLOATING_WIDGET_ID)?.shadowRoot as ShadowRoot;

describe('content script messaging failures', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    document.body.innerHTML = '';
  });

  it('falls back safely and reports when settings cannot be saved', async () => {
    vi.resetModules();
    window.history.pushState({}, '', '/puzzles');
    document.body.innerHTML = '<nav><a href="/puzzles">Puzzles</a></nav>';
    vi.stubGlobal('chrome', {
      runtime: {
        lastError: undefined,
        sendMessage: vi.fn(() => {
          throw new Error('worker unavailable');
        }),
      },
      storage: {
        sync: {
          get: (
            _keys: string[],
            callback: (items: Record<string, unknown>) => void
          ) => {
            callback({});
          },
        },
        onChanged: {
          addListener: vi.fn(),
        },
      },
    });

    await import('../index');
    await flush();

    expect(document.getElementById(FLOATING_WIDGET_ID)).not.toBeNull();
    expect(shadow().textContent).toContain('Lichess Unknown');

    shadow()
      .querySelector<HTMLInputElement>('input[data-master-enabled]')
      ?.click();
    await flush();

    const notice = shadow().querySelector<HTMLElement>('.notice');
    expect(notice?.textContent).toBe('Unable to save settings.');
    expect(notice?.classList.contains('error')).toBe(true);
  });
});
