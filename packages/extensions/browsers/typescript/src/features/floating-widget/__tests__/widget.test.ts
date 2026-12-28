import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS } from '../../../settings/defaults';
import type { PlayerInsight, Settings } from '../../../shared/types';
import {
  FLOATING_WIDGET_ID,
  mountFloatingWidget,
  type FloatingWidgetActions,
  type FloatingWidgetState,
} from '../widget';

const nextTick = (): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, 0);
  });

const createSettings = (): Settings => ({
  ...DEFAULT_SETTINGS,
  features: { ...DEFAULT_SETTINGS.features },
});

const createState = (): FloatingWidgetState => ({
  extensionName: 'Chess.com Companion',
  version: '0.0.1',
  settings: createSettings(),
  lichess: { ok: true, message: 'Online' },
  pageType: 'puzzles',
});

const createActions = (): FloatingWidgetActions => ({
  saveSettings: vi.fn(),
  openSettings: vi.fn(),
});

const createPlayer = (
  overrides: Partial<PlayerInsight> = {}
): PlayerInsight => ({
  username: 'PlayerOne',
  form: ['W', 'D', 'L'],
  peakRatings: { rapid: 2100, blitz: 2050, bullet: 1999 },
  ...overrides,
});

const shadow = (): ShadowRoot =>
  document.getElementById(FLOATING_WIDGET_ID)?.shadowRoot as ShadowRoot;

beforeEach(() => {
  document.body.innerHTML = '';
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('mountFloatingWidget', () => {
  it('adds a fixed collapsed launcher with the control panel hidden', () => {
    const controller = mountFloatingWidget(createActions(), createState());

    const host = document.getElementById(FLOATING_WIDGET_ID);
    expect(host).not.toBeNull();
    expect(host?.parentElement).toBe(document.body);
    expect(host?.style.position).toBe('fixed');
    expect(host?.style.top).toBe('20px');
    expect(host?.style.right).toBe('20px');

    const widget = shadow().querySelector('.widget');
    const launcher = shadow().querySelector<HTMLButtonElement>('.launcher');
    const panel = shadow().querySelector<HTMLElement>('.panel');
    expect(widget?.classList.contains('expanded')).toBe(false);
    expect(launcher?.textContent).toBe('♞');
    expect(launcher?.getAttribute('aria-expanded')).toBe('false');
    expect(panel?.hidden).toBe(true);

    expect(shadow().querySelector('h1')?.textContent).toBe(
      'Chess.com Companion'
    );
    expect(shadow().querySelector('.badge')?.textContent).toBe(
      'Lichess online'
    );
    expect(shadow().querySelector('.row strong')?.textContent).toBe(
      '8/8 enabled'
    );
    expect(shadow().textContent).toContain('puzzles');
    expect(shadow().querySelector('.players-section')).toBeNull();

    controller.unmount();
    expect(document.getElementById(FLOATING_WIDGET_ID)).toBeNull();
  });

  it('expands on hover and collapses when the mouse leaves', () => {
    const controller = mountFloatingWidget(createActions(), createState());
    const host = document.getElementById(FLOATING_WIDGET_ID) as HTMLElement;
    const widget = shadow().querySelector('.widget');
    const panel = shadow().querySelector<HTMLElement>('.panel');
    const launcher = shadow().querySelector<HTMLButtonElement>('.launcher');

    host.dispatchEvent(new MouseEvent('mouseenter'));
    expect(widget?.classList.contains('expanded')).toBe(true);
    expect(panel?.hidden).toBe(false);
    expect(launcher?.getAttribute('aria-expanded')).toBe('true');

    host.dispatchEvent(new MouseEvent('mouseleave'));
    expect(widget?.classList.contains('expanded')).toBe(false);
    expect(panel?.hidden).toBe(true);
    expect(launcher?.getAttribute('aria-expanded')).toBe('false');

    controller.unmount();
  });

  it('toggles expansion from the launcher and keyboard focus', async () => {
    const controller = mountFloatingWidget(createActions(), createState());
    const widget = shadow().querySelector('.widget') as HTMLElement;
    const panel = shadow().querySelector<HTMLElement>('.panel');
    const launcher = shadow().querySelector<HTMLButtonElement>('.launcher');

    launcher?.click();
    expect(widget.classList.contains('expanded')).toBe(true);
    expect(panel?.hidden).toBe(false);

    launcher?.click();
    expect(widget.classList.contains('expanded')).toBe(false);
    expect(panel?.hidden).toBe(true);

    widget.dispatchEvent(new FocusEvent('focusin'));
    expect(widget.classList.contains('expanded')).toBe(true);
    widget.dispatchEvent(new FocusEvent('focusout'));
    await nextTick();
    expect(widget.classList.contains('expanded')).toBe(false);

    controller.unmount();
  });

  it('saves master enabled and focus mode changes', () => {
    const actions = createActions();
    const controller = mountFloatingWidget(actions, createState());

    shadow()
      .querySelector<HTMLInputElement>('input[data-master-enabled]')
      ?.click();
    expect(actions.saveSettings).toHaveBeenCalledWith({ enabled: false });

    shadow().querySelector<HTMLInputElement>('input[data-focus-mode]')?.click();
    expect(actions.saveSettings).toHaveBeenCalledWith({ focusMode: false });

    controller.unmount();
  });

  it('saves a complete feature map when a replacement is toggled', () => {
    const actions = createActions();
    const controller = mountFloatingWidget(actions, createState());

    shadow()
      .querySelector<HTMLInputElement>(
        'input[data-feature="unlimited-puzzles"]'
      )
      ?.click();

    expect(actions.saveSettings).toHaveBeenCalledTimes(1);
    const patch = vi.mocked(actions.saveSettings).mock.calls[0][0];
    expect(patch.features?.['unlimited-puzzles']).toBe(false);
    expect(patch.features?.insights).toBe(true);
    expect(Object.keys(patch.features ?? {})).toHaveLength(8);

    controller.unmount();
  });

  it('collapses and expands the replacement feature group as an accordion', async () => {
    const controller = mountFloatingWidget(createActions(), createState());
    const details = shadow().querySelector<HTMLDetailsElement>(
      'details[data-features-accordion]'
    );

    expect(details?.open).toBe(true);
    details?.querySelector('summary')?.click();
    await nextTick();
    expect(details?.open).toBe(false);

    controller.updateState({ lichess: { ok: false, message: 'Offline' } });
    const rerendered = shadow().querySelector<HTMLDetailsElement>(
      'details[data-features-accordion]'
    );
    expect(rerendered?.open).toBe(false);

    rerendered?.querySelector('summary')?.click();
    await nextTick();
    expect(rerendered?.open).toBe(true);

    controller.updateState({ lichess: { ok: true, message: 'Online' } });
    expect(
      shadow().querySelector<HTMLDetailsElement>(
        'details[data-features-accordion]'
      )?.open
    ).toBe(true);

    controller.unmount();
  });

  it('opens settings from the footer action', () => {
    const actions = createActions();
    const controller = mountFloatingWidget(actions, createState());

    shadow()
      .querySelector<HTMLButtonElement>('button[data-action="openSettings"]')
      ?.click();

    expect(actions.openSettings).toHaveBeenCalledTimes(1);
    controller.unmount();
  });

  it('restores input focus when state updates re-render the panel', () => {
    const focusedElements: HTMLElement[] = [];
    vi.spyOn(HTMLElement.prototype, 'focus').mockImplementation(function (
      this: HTMLElement
    ) {
      focusedElements.push(this);
    });
    const controller = mountFloatingWidget(createActions(), createState());
    const before = shadow().querySelector<HTMLInputElement>(
      'input[data-feature="insights"]'
    );
    before?.focus();
    before?.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));

    const nextSettings = createSettings();
    nextSettings.features.insights = false;
    controller.updateState({ settings: nextSettings });

    const after = shadow().querySelector<HTMLInputElement>(
      'input[data-feature="insights"]'
    );
    expect(after).not.toBe(before);
    expect(focusedElements[focusedElements.length - 1]).toBe(after);

    controller.unmount();
  });

  it.each([
    ['master enabled', 'input[data-master-enabled]'],
    ['focus mode', 'input[data-focus-mode]'],
  ])(
    'restores %s focus when state updates re-render the panel',
    (_label, selector) => {
      const focusedElements: HTMLElement[] = [];
      vi.spyOn(HTMLElement.prototype, 'focus').mockImplementation(function (
        this: HTMLElement
      ) {
        focusedElements.push(this);
      });
      const controller = mountFloatingWidget(createActions(), createState());
      const before = shadow().querySelector<HTMLInputElement>(selector);
      before?.focus();
      before?.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));

      controller.updateState({ settings: createSettings() });

      const after = shadow().querySelector<HTMLInputElement>(selector);
      expect(after).not.toBe(before);
      expect(focusedElements[focusedElements.length - 1]).toBe(after);

      controller.unmount();
    }
  );

  it('does not restore focus after the focused input blurs', () => {
    const focusSpy = vi.spyOn(HTMLElement.prototype, 'focus');
    const controller = mountFloatingWidget(createActions(), createState());
    const input = shadow().querySelector<HTMLInputElement>(
      'input[data-feature="insights"]'
    );
    input?.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    input?.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
    focusSpy.mockClear();

    controller.updateState({ settings: createSettings() });

    expect(focusSpy).not.toHaveBeenCalled();
    controller.unmount();
  });

  it('updates rendered state and disables dependent controls while disabled', () => {
    const controller = mountFloatingWidget(createActions(), createState());
    const nextSettings = createSettings();
    nextSettings.enabled = false;
    nextSettings.features.insights = false;

    controller.updateState({
      settings: nextSettings,
      lichess: { ok: false, message: 'HTTP 503' },
      pageType: 'stats',
    });

    expect(shadow().querySelector('.badge.err')?.textContent).toBe(
      'Lichess HTTP 503'
    );
    expect(shadow().textContent).toContain('7/8 enabled');
    expect(shadow().textContent).toContain('stats');
    expect(
      shadow().querySelector<HTMLInputElement>('input[data-focus-mode]')
        ?.disabled
    ).toBe(true);
    expect(
      shadow().querySelector<HTMLInputElement>('input[data-feature="insights"]')
        ?.checked
    ).toBe(false);

    controller.unmount();
  });

  it('escapes dynamic text in the rendered state', () => {
    const state = createState();
    state.extensionName = '<img src=x onerror=alert(1)>';
    const controller = mountFloatingWidget(createActions(), state);

    expect(shadow().querySelector('h1 img')).toBeNull();
    expect(shadow().querySelector('h1')?.textContent).toBe(
      '<img src=x onerror=alert(1)>'
    );

    controller.unmount();
  });

  it('renders both players with recent form and all peak ratings in live games', () => {
    const state = createState();
    state.pageType = 'live-game';
    state.playersStatus = 'ready';
    state.players = [
      createPlayer(),
      createPlayer({
        username: 'PlayerTwo',
        form: ['L', 'L', 'W', 'D', 'W', 'D', 'L', 'W', 'D', 'W'],
        peakRatings: { rapid: 1800, blitz: 1750, bullet: null },
      }),
    ];
    const controller = mountFloatingWidget(createActions(), state);

    const cards = shadow().querySelectorAll('.player-card');
    expect(cards).toHaveLength(2);
    expect(cards[0].textContent).toContain('PlayerOne');
    expect(cards[0].querySelectorAll('.form-chip')).toHaveLength(3);
    expect(cards[0].querySelector('.form-chip.win')?.textContent).toBe('W');
    expect(cards[0].querySelector('.form-chip.draw')?.textContent).toBe('D');
    expect(cards[0].querySelector('.form-chip.loss')?.textContent).toBe('L');
    expect(cards[0].textContent).toContain('Rapid peak');
    expect(cards[0].textContent).toContain('2100');
    expect(cards[0].textContent).toContain('Blitz peak');
    expect(cards[0].textContent).toContain('2050');
    expect(cards[0].textContent).toContain('Bullet peak');
    expect(cards[0].textContent).toContain('1999');
    expect(cards[1].querySelectorAll('.form-chip')).toHaveLength(10);
    expect(cards[1].textContent).toContain('—');

    controller.unmount();
  });

  it('renders play-mode loading, error, empty, and player-error states', () => {
    const state = createState();
    state.pageType = 'live-game';
    state.playersStatus = 'loading';
    const controller = mountFloatingWidget(createActions(), state);

    expect(shadow().textContent).toContain('Loading player insights…');

    controller.updateState({ playersStatus: 'error', players: [] });
    expect(shadow().textContent).toContain('Player insights are unavailable.');

    controller.updateState({ playersStatus: 'idle', players: [] });
    expect(shadow().textContent).toContain(
      'Players appear once an online game starts.'
    );

    controller.updateState({
      playersStatus: 'ready',
      players: [
        createPlayer({
          username: '<script>alert(1)</script>',
          form: [],
          error: 'Chess.com API HTTP 404',
        }),
      ],
    });
    expect(shadow().textContent).toContain('Chess.com API HTTP 404');
    expect(shadow().querySelector('.player-card script')).toBeNull();

    controller.unmount();
  });

  it('exposes transient status text', () => {
    const controller = mountFloatingWidget(createActions(), createState());
    const notice = shadow().querySelector<HTMLElement>('.notice');

    controller.setStatus('Saving settings…');
    expect(notice?.textContent).toBe('Saving settings…');
    expect(notice?.classList.contains('error')).toBe(false);

    controller.setStatus('Unable to save settings.', true);
    expect(notice?.textContent).toBe('Unable to save settings.');
    expect(notice?.classList.contains('error')).toBe(true);

    controller.unmount();
  });

  it('restores the widget if page rendering removes it', async () => {
    const controller = mountFloatingWidget(createActions(), createState());
    const host = document.getElementById(FLOATING_WIDGET_ID);

    host?.remove();
    await nextTick();

    expect(host?.isConnected).toBe(true);
    expect(document.getElementById(FLOATING_WIDGET_ID)).toBe(host);

    controller.unmount();
  });

  it('moves into a replacement body element', async () => {
    const controller = mountFloatingWidget(createActions(), createState());
    const host = document.getElementById(FLOATING_WIDGET_ID);
    const replacementBody = document.createElement('body');

    document.documentElement.replaceChild(replacementBody, document.body);
    await nextTick();

    expect(host?.parentElement).toBe(replacementBody);

    controller.unmount();
  });

  it('replaces a stale widget instead of duplicating it', async () => {
    mountFloatingWidget(createActions(), createState());
    const controller = mountFloatingWidget(createActions(), createState());

    await nextTick();

    expect(document.querySelectorAll(`#${FLOATING_WIDGET_ID}`)).toHaveLength(1);

    controller.unmount();
  });
});
