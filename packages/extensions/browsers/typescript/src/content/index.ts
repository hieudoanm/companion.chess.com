import { log, warn } from '../shared/logger';
import type { PageType, PlayerInsight, Settings } from '../shared/types';
import { EXTENSION_NAME, EXTENSION_VERSION } from '../shared/constants';
import { DEFAULT_SETTINGS } from '../settings/defaults';
import { loadSettings, mergeWithDefaults } from '../settings/storage';
import { getMappingsForPage } from '../features';
import {
  mountFloatingWidget,
  type FloatingWidgetController,
  type FloatingWidgetState,
  type LichessWidgetStatus,
  type PlayerInsightsStatus,
} from '../features/floating-widget/widget';
import { detectPageType } from './navigation';
import { applyReplacements } from './dom/replacements';
import { startDomObserver, startSpaWatcher } from './observer';
import { setFocusMode } from './focus';
import { extractPlayPlayerUsernames, isOnlinePlayUrl } from './players';

interface StatusResponse {
  name: string;
  version: string;
  settings: Settings;
  lichess: LichessWidgetStatus;
}

interface PlayerInsightsResponse {
  ok?: boolean;
  players?: PlayerInsight[];
}

let settings: Settings | null = null;
let currentPageType: PageType = 'other';
let lichess: LichessWidgetStatus = { ok: false, message: 'Unknown' };
let widget: FloatingWidgetController | null = null;
let lastWidgetStateKey: string | null = null;
let playerInsights: PlayerInsight[] = [];
let playerInsightsStatus: PlayerInsightsStatus = 'idle';
let playerInsightsKey: string | null = null;
let playerInsightsFetchedAt = 0;
let playerInsightsRequest = 0;

const PLAYER_INSIGHTS_TTL_MS = 5 * 60 * 1000;

const send = <T>(message: unknown): Promise<T | null> =>
  new Promise((resolve) => {
    if (typeof chrome === 'undefined' || !chrome.runtime?.sendMessage) {
      resolve(null);
      return;
    }
    try {
      chrome.runtime.sendMessage(message, (response: T | undefined) => {
        if (chrome.runtime.lastError) resolve(null);
        else resolve(response ?? null);
      });
    } catch {
      resolve(null);
    }
  });

const refreshSettings = async (): Promise<void> => {
  try {
    settings = await loadSettings();
  } catch (error) {
    warn('Failed to load settings', error);
    settings = null;
  }
};

const buildWidgetState = (): FloatingWidgetState => ({
  extensionName: EXTENSION_NAME,
  version: EXTENSION_VERSION,
  settings: settings ?? DEFAULT_SETTINGS,
  lichess,
  pageType: currentPageType,
  players: playerInsights,
  playersStatus: playerInsightsStatus,
});

const syncWidget = (): void => {
  if (!widget) return;
  const nextState = buildWidgetState();
  const nextKey = JSON.stringify(nextState);
  if (nextKey === lastWidgetStateKey) return;
  lastWidgetStateKey = nextKey;
  widget.updateState(nextState);
};

const resetPlayerInsights = (): void => {
  playerInsights = [];
  playerInsightsStatus = 'idle';
  playerInsightsKey = null;
  playerInsightsFetchedAt = 0;
  playerInsightsRequest += 1;
};

const syncPlayerInsights = (): void => {
  if (
    currentPageType !== 'live-game' ||
    !isOnlinePlayUrl(window.location.href)
  ) {
    if (playerInsightsStatus !== 'idle' || playerInsights.length > 0) {
      resetPlayerInsights();
    }
    return;
  }

  const usernames = extractPlayPlayerUsernames(document);
  if (!usernames) {
    if (playerInsightsStatus !== 'idle' || playerInsights.length > 0) {
      resetPlayerInsights();
    }
    return;
  }

  const key = usernames
    .map((username) => username.toLowerCase())
    .sort()
    .join('|');
  const isFresh =
    playerInsightsFetchedAt > 0 &&
    Date.now() - playerInsightsFetchedAt < PLAYER_INSIGHTS_TTL_MS;
  if (
    key === playerInsightsKey &&
    (playerInsightsStatus === 'loading' || isFresh)
  ) {
    return;
  }

  playerInsights = [];
  playerInsightsStatus = 'loading';
  playerInsightsKey = key;
  playerInsightsFetchedAt = 0;
  const request = ++playerInsightsRequest;
  syncWidget();

  void send<PlayerInsightsResponse>({
    type: '@companion.chess.com/browser:get-player-insights',
    usernames,
  }).then((response) => {
    if (request !== playerInsightsRequest || key !== playerInsightsKey) return;
    playerInsightsFetchedAt = Date.now();
    if (response?.ok && Array.isArray(response.players)) {
      playerInsights = response.players;
      playerInsightsStatus = 'ready';
    } else {
      playerInsights = [];
      playerInsightsStatus = 'error';
    }
    syncWidget();
  });
};

const scan = (): void => {
  if (!settings) return;
  currentPageType = detectPageType(window.location.href);
  const mappings = getMappingsForPage(currentPageType);
  applyReplacements(document, mappings, settings);
  setFocusMode(settings.enabled && settings.focusMode);
  syncPlayerInsights();
  syncWidget();
};

const rescan = (): void => {
  void refreshSettings().then(scan);
};

export const getCurrentPageType = (): PageType => currentPageType;

const persistSettings = async (patch: Partial<Settings>): Promise<void> => {
  if (!settings) return;
  settings = mergeWithDefaults({ ...settings, ...patch });
  scan();
  widget?.setStatus('Saving settings…');

  const response = await send<{ ok?: boolean }>({
    type: '@companion.chess.com/browser:save-settings',
    settings: patch,
  });
  if (!response?.ok) {
    widget?.setStatus('Unable to save settings.', true);
    return;
  }

  await refreshSettings();
  scan();
  widget?.setStatus('Settings saved.');
};

const openSettings = (): void => {
  void send({ type: '@companion.chess.com/browser:open-options' });
};

const initializeWidget = async (): Promise<void> => {
  const status = await send<StatusResponse>({
    type: '@companion.chess.com/browser:get-status',
  });
  if (status) {
    lichess = status.lichess;
    settings = status.settings;
  }

  widget = mountFloatingWidget(
    {
      saveSettings: persistSettings,
      openSettings,
    },
    buildWidgetState()
  );
  lastWidgetStateKey = null;
  syncWidget();
};

const init = async (): Promise<void> => {
  await refreshSettings();
  scan();
  startDomObserver(() => scan());
  startSpaWatcher(rescan);
  if (typeof chrome !== 'undefined' && chrome.storage?.onChanged) {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === 'sync' && 'chessComCompanion.settings' in changes) {
        void refreshSettings().then(scan);
      }
    });
  }
  void initializeWidget();
  log('initialized on', currentPageType);
};

if (typeof document !== 'undefined') {
  void init();
}
