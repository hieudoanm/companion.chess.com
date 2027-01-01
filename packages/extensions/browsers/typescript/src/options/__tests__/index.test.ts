import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS } from '../../settings/defaults';
import type { Settings } from '../../shared/types';

interface StatusResponse {
  name: string;
  version: string;
  settings: Settings;
  lichess: { ok: boolean; message: string };
}

interface RuntimeMock {
  sent: unknown[];
}

const flush = async (): Promise<void> => {
  await new Promise((resolve) => {
    setTimeout(resolve, 0);
  });
  await new Promise((resolve) => {
    setTimeout(resolve, 0);
  });
};

const installChrome = (
  settings: Settings,
  lichess = { ok: true, message: 'Online' }
): RuntimeMock => {
  const sent: unknown[] = [];
  const status: StatusResponse = {
    name: 'Chess.com Companion',
    version: '0.0.1',
    settings,
    lichess,
  };
  const sendMessage = vi.fn(
    (message: { type?: string }, callback: (response: unknown) => void) => {
      sent.push(message);
      callback(
        message.type === '@companion.chess.com/browser:get-status'
          ? status
          : { ok: true }
      );
    }
  );
  vi.stubGlobal('chrome', {
    runtime: {
      sendMessage,
    },
  });
  return { sent };
};

const loadOptions = async (settings: Settings): Promise<RuntimeMock> => {
  document.body.innerHTML = '<main id="app"></main>';
  const runtime = installChrome(settings);
  await import('../index');
  await flush();
  return runtime;
};

const enabledSettings = (): Settings => ({
  ...DEFAULT_SETTINGS,
  features: { ...DEFAULT_SETTINGS.features, insights: false },
});

const savedMessages = (runtime: RuntimeMock): Array<{ settings?: unknown }> =>
  runtime.sent.filter(
    (message): message is { type: string; settings?: unknown } =>
      typeof message === 'object' &&
      message !== null &&
      (message as { type?: unknown }).type ===
        '@companion.chess.com/browser:save-settings'
  );

describe('options page', () => {
  beforeEach(() => {
    vi.resetModules();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    document.body.innerHTML = '';
  });

  it('renders status, replacements, focus, behaviour, and reset controls', async () => {
    await loadOptions(enabledSettings());
    const app = document.getElementById('app') as HTMLElement;

    expect(app.querySelector('h1')?.textContent).toBe('Chess.com Companion');
    expect(app.textContent).toContain('Lichess: online');
    expect(app.querySelectorAll('input[data-feature]')).toHaveLength(8);
    expect(
      app.querySelector<HTMLInputElement>('input[data-feature="insights"]')
        ?.checked
    ).toBe(false);
    expect(app.querySelector<HTMLInputElement>('#enabled')?.checked).toBe(true);
    expect(app.querySelector<HTMLInputElement>('#focusMode')?.checked).toBe(
      true
    );
    expect(app.querySelector<HTMLSelectElement>('#strategy')?.value).toBe(
      'button'
    );
    expect(app.querySelector<HTMLSelectElement>('#openInNewTab')?.value).toBe(
      'true'
    );
    expect(
      app.querySelector<HTMLInputElement>('#transferContext')?.checked
    ).toBe(true);
    expect(app.querySelector('#reset')).not.toBeNull();
  });

  it('persists the master enabled toggle and re-renders dependent controls', async () => {
    const runtime = await loadOptions(enabledSettings());
    const input = document.querySelector<HTMLInputElement>('#enabled');

    input?.click();
    await flush();

    expect(savedMessages(runtime)[0]?.settings).toEqual({ enabled: false });
    expect(
      document.querySelector<HTMLInputElement>('input[data-feature="insights"]')
        ?.disabled
    ).toBe(true);
    expect(
      document.querySelector<HTMLInputElement>('#focusMode')?.disabled
    ).toBe(true);
  });

  it('persists replacement and focus toggles', async () => {
    const runtime = await loadOptions(enabledSettings());

    document
      .querySelector<HTMLInputElement>('input[data-feature="insights"]')
      ?.click();
    document.querySelector<HTMLInputElement>('#focusMode')?.click();

    const featurePatch = savedMessages(runtime)[0]?.settings as {
      features: Record<string, boolean>;
    };
    expect(featurePatch.features.insights).toBe(true);
    expect(featurePatch.features['unlimited-puzzles']).toBe(true);
    expect(savedMessages(runtime)[1]?.settings).toEqual({ focusMode: false });
  });

  it('persists behaviour settings', async () => {
    const runtime = await loadOptions(enabledSettings());
    const strategy = document.querySelector<HTMLSelectElement>('#strategy');
    const openInNewTab =
      document.querySelector<HTMLSelectElement>('#openInNewTab');
    const transferContext =
      document.querySelector<HTMLInputElement>('#transferContext');

    if (strategy) {
      strategy.value = 'navigation';
      strategy.dispatchEvent(new Event('change'));
    }
    if (openInNewTab) {
      openInNewTab.value = 'false';
      openInNewTab.dispatchEvent(new Event('change'));
    }
    transferContext?.click();

    expect(savedMessages(runtime)[0]?.settings).toEqual({
      strategy: 'navigation',
    });
    expect(savedMessages(runtime)[1]?.settings).toEqual({
      openInNewTab: false,
    });
    expect(savedMessages(runtime)[2]?.settings).toEqual({
      transferContext: false,
    });
  });

  it('renders disabled controls and an offline Lichess status', async () => {
    const settings = enabledSettings();
    settings.enabled = false;
    settings.focusMode = false;
    settings.strategy = 'navigation';
    settings.openInNewTab = false;
    settings.transferContext = false;
    document.body.innerHTML = '<main id="app"></main>';
    const runtime = installChrome(settings, {
      ok: false,
      message: 'Unreachable',
    });

    await import('../index');
    await flush();

    expect(document.body.textContent).toContain('Lichess: Unreachable');
    expect(
      document.querySelector<HTMLInputElement>('input[data-feature="insights"]')
        ?.disabled
    ).toBe(true);
    expect(
      document.querySelector<HTMLInputElement>('#focusMode')?.checked
    ).toBe(false);
    expect(document.querySelector<HTMLSelectElement>('#strategy')?.value).toBe(
      'navigation'
    );
    expect(
      document.querySelector<HTMLSelectElement>('#openInNewTab')?.value
    ).toBe('false');
    expect(
      document.querySelector<HTMLInputElement>('#transferContext')?.checked
    ).toBe(false);
    expect(runtime.sent[0]).toEqual({
      type: '@companion.chess.com/browser:get-status',
    });
  });

  it('sends a reset message from the reset button', async () => {
    const runtime = await loadOptions(enabledSettings());

    document.querySelector<HTMLButtonElement>('#reset')?.click();
    await flush();

    expect(runtime.sent).toContainEqual({
      type: '@companion.chess.com/browser:reset-settings',
    });
  });
});
