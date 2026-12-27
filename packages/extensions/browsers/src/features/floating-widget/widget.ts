import { FEATURE_MAPPINGS } from '..';
import { FEATURE_IDS } from '../../settings/defaults';
import { DATA_ATTRIBUTE } from '../../shared/constants';
import type { FeatureId, PageType, Settings } from '../../shared/types';

export interface LichessWidgetStatus {
  ok: boolean;
  message: string;
}

export interface FloatingWidgetState {
  extensionName: string;
  version: string;
  settings: Settings;
  lichess: LichessWidgetStatus;
  pageType: PageType;
}

export interface FloatingWidgetActions {
  saveSettings: (settings: Partial<Settings>) => void | Promise<void>;
  openSettings: () => void;
}

export interface FloatingWidgetController {
  unmount: () => void;
  updateState: (state: Partial<FloatingWidgetState>) => void;
  setStatus: (message: string, isError?: boolean) => void;
}

export const FLOATING_WIDGET_ID = 'chess-com-companion-floating-widget';

const FEATURE_LABELS: Record<FeatureId, string> = Object.fromEntries(
  FEATURE_MAPPINGS.map((mapping) => [mapping.id, mapping.name])
) as Record<FeatureId, string>;

const escapeHtml = (value: string): string =>
  value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');

let mountGeneration = 0;

const renderState = (state: FloatingWidgetState): string => {
  const enabledCount = FEATURE_IDS.filter(
    (id) => state.settings.features[id]
  ).length;
  const lichessBadge = state.lichess.ok
    ? '<span class="badge ok">Lichess online</span>'
    : `<span class="badge err">Lichess ${escapeHtml(state.lichess.message)}</span>`;
  const disabled = state.settings.enabled ? '' : 'disabled';

  return `
    <header>
      <div>
        <h1>${escapeHtml(state.extensionName)}</h1>
        <p class="muted">v${escapeHtml(state.version)}</p>
      </div>
      ${lichessBadge}
    </header>
    <section>
      <div class="row">
        <span>Status</span>
        <label class="inline-toggle">
          <input type="checkbox" data-master-enabled ${state.settings.enabled ? 'checked' : ''} />
          Enabled
        </label>
      </div>
      <div class="row"><span>Replacements</span><strong>${enabledCount}/${FEATURE_IDS.length} enabled</strong></div>
      <div class="row"><span>Page</span><strong>${escapeHtml(state.pageType)}</strong></div>
    </section>
    <section>
      <h2>Focus</h2>
      <label class="toggle-row">
        <input type="checkbox" data-focus-mode ${state.settings.focusMode ? 'checked' : ''} ${disabled} />
        <span>Hide overlays, taglines &amp; ratings</span>
      </label>
    </section>
    <section>
      <h2>Replacements</h2>
      <ul class="features">
        ${FEATURE_IDS.map(
          (id) => `
          <li>
            <label class="toggle-row">
              <input type="checkbox" data-feature="${id}" ${state.settings.features[id] ? 'checked' : ''} ${disabled} />
              <span>${escapeHtml(FEATURE_LABELS[id])}</span>
            </label>
          </li>`
        ).join('')}
      </ul>
    </section>
    <footer>
      <button class="action settings" data-action="openSettings" type="button">
        <span class="icon" aria-hidden="true">⚙</span>
        <span>Open settings</span>
      </button>
    </footer>
  `;
};

export const mountFloatingWidget = (
  actions: FloatingWidgetActions,
  initialState: FloatingWidgetState
): FloatingWidgetController => {
  let state: FloatingWidgetState = {
    ...initialState,
    settings: {
      ...initialState.settings,
      features: { ...initialState.settings.features },
    },
  };
  const generation = ++mountGeneration;
  document.getElementById(FLOATING_WIDGET_ID)?.remove();

  const host = document.createElement('div');
  host.id = FLOATING_WIDGET_ID;
  host.setAttribute(DATA_ATTRIBUTE, 'floating-widget');
  host.style.cssText = [
    'all: initial',
    'display: block',
    'position: fixed',
    'top: 20px',
    'right: 20px',
    'z-index: 2147483647',
  ].join(';');

  const shadow = host.attachShadow({ mode: 'open' });
  const style = document.createElement('style');
  style.textContent = `
    .widget {
      box-sizing: border-box;
      display: flex;
      align-items: flex-end;
      flex-direction: column;
      width: 44px;
      height: 44px;
      padding: 5px;
      border: 1px solid rgba(22, 223, 255, 0.35);
      border-radius: 999px;
      background: rgba(2, 8, 19, 0.92);
      box-shadow: 0 10px 30px rgba(0, 0, 0, 0.35);
      backdrop-filter: blur(14px);
      color: #ededed;
      font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    }

    .widget.expanded {
      width: max-content;
      min-width: 260px;
      max-width: min(320px, calc(100vw - 40px));
      height: auto;
      padding: 6px;
      border-radius: 18px;
    }

    .launcher {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 32px;
      height: 32px;
      padding: 0;
      border: 0;
      border-radius: 999px;
      background: rgba(22, 223, 255, 0.1);
      color: #16dfff;
      font: 700 15px/1 ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      cursor: pointer;
    }

    .launcher:focus-visible {
      outline: 2px solid #16dfff;
      outline-offset: 2px;
    }

    .widget.expanded .launcher {
      background: rgba(22, 223, 255, 0.18);
      color: #8afaff;
    }

    .panel {
      align-self: stretch;
      margin-top: 6px;
      padding-top: 10px;
      border-top: 1px solid rgba(22, 223, 255, 0.18);
    }

    .panel[hidden] {
      display: none;
    }

    .content {
      width: min(308px, calc(100vw - 52px));
      max-height: min(640px, calc(100vh - 52px));
      overflow-y: auto;
      padding: 8px 10px 10px;
      scrollbar-width: thin;
    }

    header {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 8px;
    }

    h1 {
      margin: 0;
      color: #ededed;
      font-size: 13px;
      line-height: 1.3;
    }

    h2 {
      margin: 0 0 6px;
      color: #8afaff;
      font-size: 10px;
      font-weight: 700;
      letter-spacing: 0.08em;
      text-transform: uppercase;
    }

    section {
      margin-top: 12px;
    }

    .muted {
      margin: 2px 0 0;
      color: #7d93ad;
      font-size: 10px;
    }

    .row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      padding: 4px 0;
      color: #ededed;
      font-size: 11px;
    }

    .row strong {
      color: #8afaff;
      font-weight: 600;
    }

    .badge {
      flex: none;
      padding: 2px 8px;
      border-radius: 999px;
      font-size: 9px;
      line-height: 1.5;
      white-space: nowrap;
    }

    .badge.ok {
      background: rgba(129, 199, 132, 0.16);
      color: #9be89b;
    }

    .badge.err {
      background: rgba(255, 93, 108, 0.16);
      color: #ff8b96;
    }

    .features {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 2px 8px;
      margin: 0;
      padding: 0;
      list-style: none;
    }

    .toggle-row,
    .inline-toggle {
      display: flex;
      align-items: center;
      gap: 7px;
      min-height: 22px;
      color: #ededed;
      font-size: 10px;
      line-height: 1.35;
      cursor: pointer;
      user-select: none;
    }

    .inline-toggle {
      min-height: auto;
    }

    .toggle-row input,
    .inline-toggle input {
      flex: none;
      width: 13px;
      height: 13px;
      margin: 0;
      accent-color: #008cff;
      cursor: pointer;
    }

    .toggle-row input:disabled,
    .inline-toggle input:disabled {
      cursor: not-allowed;
      opacity: 0.5;
    }

    .action {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
      min-height: 32px;
      padding: 7px 10px;
      border: 0;
      border-radius: 10px;
      background: #008cff;
      color: #fff;
      font: 500 11px/1 ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
      letter-spacing: 0.01em;
      white-space: nowrap;
      cursor: pointer;
      transition:
        background 150ms ease,
        color 150ms ease,
        transform 150ms ease;
    }

    .action:hover:not(:disabled) {
      background: #16dfff;
      color: #020813;
      transform: translateY(-1px);
    }

    .action:active:not(:disabled) {
      transform: translateY(0);
    }

    .action:focus-visible,
    .toggle-row input:focus-visible,
    .inline-toggle input:focus-visible {
      outline: 2px solid #16dfff;
      outline-offset: 2px;
    }

    .settings {
      width: 100%;
      margin-top: 12px;
    }

    .icon {
      color: currentColor;
      font-size: 13px;
      line-height: 1;
    }

    .notice {
      min-height: 14px;
      margin: 6px 0 0;
      color: #7d93ad;
      font-size: 10px;
      line-height: 1.4;
    }

    .notice.error {
      color: #ff5d6c;
    }
  `;

  const widget = document.createElement('div');
  widget.className = 'widget';

  const launcherButton = document.createElement('button');
  launcherButton.type = 'button';
  launcherButton.className = 'launcher';
  launcherButton.textContent = '♞';
  launcherButton.setAttribute('aria-label', 'Chess.com Companion actions');
  launcherButton.setAttribute('aria-expanded', 'false');
  launcherButton.title = 'Chess.com Companion actions';

  const panel = document.createElement('div');
  panel.className = 'panel';
  panel.hidden = true;

  const content = document.createElement('div');
  content.className = 'content';

  const notice = document.createElement('p');
  notice.className = 'notice';
  notice.setAttribute('role', 'status');

  panel.append(content, notice);
  widget.append(launcherButton, panel);
  shadow.append(style, widget);

  type FocusTarget =
    | { kind: 'master' }
    | { kind: 'focusMode' }
    | { kind: 'feature'; id: string };

  const controlTarget = (input: HTMLInputElement): FocusTarget | null => {
    if (input.hasAttribute('data-master-enabled')) return { kind: 'master' };
    if (input.hasAttribute('data-focus-mode')) return { kind: 'focusMode' };
    const feature = input.dataset.feature;
    return feature ? { kind: 'feature', id: feature } : null;
  };

  let lastFocusedControl: FocusTarget | null = null;
  content.addEventListener('focusin', (event) => {
    if (event.target instanceof HTMLInputElement) {
      lastFocusedControl = controlTarget(event.target);
    }
  });
  content.addEventListener('focusout', (event) => {
    if (event.target instanceof HTMLInputElement) {
      lastFocusedControl = null;
    }
  });

  const bindControls = (): void => {
    content
      .querySelector<HTMLInputElement>('input[data-master-enabled]')
      ?.addEventListener('change', (event) => {
        void actions.saveSettings({
          enabled: (event.target as HTMLInputElement).checked,
        });
      });

    content
      .querySelector<HTMLInputElement>('input[data-focus-mode]')
      ?.addEventListener('change', (event) => {
        void actions.saveSettings({
          focusMode: (event.target as HTMLInputElement).checked,
        });
      });

    content
      .querySelectorAll<HTMLInputElement>('input[data-feature]')
      .forEach((input) => {
        input.addEventListener('change', () => {
          const features = { ...state.settings.features };
          features[input.dataset.feature as FeatureId] = input.checked;
          void actions.saveSettings({ features });
        });
      });

    content
      .querySelector<HTMLButtonElement>('button[data-action="openSettings"]')
      ?.addEventListener('click', actions.openSettings);
  };

  const focusedControl = (): FocusTarget | null => {
    const active = shadow.activeElement;
    if (active instanceof HTMLInputElement) {
      return controlTarget(active) ?? lastFocusedControl;
    }
    return lastFocusedControl;
  };

  const restoreFocusedControl = (target: FocusTarget | null): void => {
    if (!target) return;
    let input: HTMLInputElement | null | undefined;
    if (target.kind === 'master') {
      input = content.querySelector<HTMLInputElement>(
        'input[data-master-enabled]'
      );
    } else if (target.kind === 'focusMode') {
      input = content.querySelector<HTMLInputElement>('input[data-focus-mode]');
    } else {
      input = [
        ...content.querySelectorAll<HTMLInputElement>('input[data-feature]'),
      ].find((candidate) => candidate.dataset.feature === target.id);
    }
    input?.focus({ preventScroll: true });
  };

  const render = (): void => {
    const focusTarget = focusedControl();
    content.innerHTML = renderState(state);
    bindControls();
    restoreFocusedControl(focusTarget);
  };

  const setExpanded = (expanded: boolean): void => {
    widget.classList.toggle('expanded', expanded);
    panel.hidden = !expanded;
    launcherButton.setAttribute('aria-expanded', String(expanded));
  };
  const handleLauncherClick = (): void => {
    setExpanded(panel.hidden !== false);
  };
  const handleMouseEnter = (): void => {
    setExpanded(true);
  };
  const handleMouseLeave = (): void => {
    setExpanded(false);
  };
  const handleFocusIn = (): void => {
    setExpanded(true);
  };
  const handleFocusOut = (): void => {
    setTimeout(() => {
      if (!shadow.activeElement && !host.matches(':hover')) setExpanded(false);
    }, 0);
  };

  launcherButton.addEventListener('click', handleLauncherClick);
  host.addEventListener('mouseenter', handleMouseEnter);
  host.addEventListener('mouseleave', handleMouseLeave);
  widget.addEventListener('focusin', handleFocusIn);
  widget.addEventListener('focusout', handleFocusOut);

  let observedBody: HTMLElement | null = null;
  const ensureMounted = (): void => {
    const parent = document.body ?? document.documentElement;
    if (!host.isConnected) parent.appendChild(host);
  };
  const observer = new MutationObserver(() => {
    if (generation !== mountGeneration) {
      observer.disconnect();
      return;
    }
    ensureMounted();
    if (document.body && observedBody !== document.body) {
      observedBody = document.body;
      observer.observe(document.body, { childList: true });
    }
  });

  render();
  ensureMounted();
  observer.observe(document.documentElement, { childList: true });
  if (document.body) {
    observedBody = document.body;
    observer.observe(document.body, { childList: true });
  }

  return {
    unmount: () => {
      observer.disconnect();
      launcherButton.removeEventListener('click', handleLauncherClick);
      host.removeEventListener('mouseenter', handleMouseEnter);
      host.removeEventListener('mouseleave', handleMouseLeave);
      widget.removeEventListener('focusin', handleFocusIn);
      widget.removeEventListener('focusout', handleFocusOut);
      host.remove();
    },
    updateState: (nextState) => {
      state = {
        ...state,
        ...nextState,
        settings: nextState.settings
          ? {
              ...nextState.settings,
              features: { ...nextState.settings.features },
            }
          : state.settings,
      };
      render();
    },
    setStatus: (message, isError = false) => {
      notice.textContent = message;
      notice.classList.toggle('error', isError);
    },
  };
};
