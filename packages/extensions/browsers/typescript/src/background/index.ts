import { EXTENSION_NAME, EXTENSION_VERSION } from '../shared/constants';
import {
  checkLichessStatus,
  type LichessStatus,
} from '../integrations/lichess/api';
import { loadSettings, saveSettings, resetSettings } from '../settings/storage';
import type { PlayerInsight, Settings } from '../shared/types';
import { mergeWithDefaults } from '../settings/storage';
import { fetchPlayerInsight } from '../integrations/chess-com/api';

interface StatusMessage {
  type: '@companion.chess.com/browser:get-status';
}

interface SaveMessage {
  type: '@companion.chess.com/browser:save-settings';
  settings: Partial<Settings>;
}

interface ResetMessage {
  type: '@companion.chess.com/browser:reset-settings';
}

interface OpenOptionsMessage {
  type: '@companion.chess.com/browser:open-options';
}

interface PlayerInsightsMessage {
  type: '@companion.chess.com/browser:get-player-insights';
  usernames: unknown;
}

type Message =
  | StatusMessage
  | SaveMessage
  | ResetMessage
  | OpenOptionsMessage
  | PlayerInsightsMessage;

const isMessage = (value: unknown): value is Message =>
  typeof value === 'object' &&
  value !== null &&
  typeof (value as { type?: unknown }).type === 'string';

const getStatus = async () => {
  const [settings, lichess] = await Promise.all([
    loadSettings(),
    checkLichessStatus(),
  ]);
  return {
    name: EXTENSION_NAME,
    version: EXTENSION_VERSION,
    settings,
    lichess: lichess satisfies LichessStatus,
  };
};

const PLAYER_INSIGHT_CACHE_TTL_MS = 5 * 60 * 1000;
const playerInsightCache = new Map<
  string,
  { expiresAt: number; promise: Promise<PlayerInsight> }
>();

const fetchCachedPlayerInsight = (username: string): Promise<PlayerInsight> => {
  const key = username.toLowerCase();
  const cached = playerInsightCache.get(key);
  if (cached && cached.expiresAt > Date.now()) return cached.promise;

  const promise = fetchPlayerInsight(username);
  const entry = {
    expiresAt: Date.now() + PLAYER_INSIGHT_CACHE_TTL_MS,
    promise,
  };
  playerInsightCache.set(key, entry);
  void promise.catch(() => {
    if (playerInsightCache.get(key) === entry) playerInsightCache.delete(key);
  });
  return promise;
};

const emptyPeakRatings = (): PlayerInsight['peakRatings'] => ({
  rapid: null,
  blitz: null,
  bullet: null,
});

const playerInsightError = (
  username: string,
  error: unknown
): PlayerInsight => ({
  username,
  form: [],
  peakRatings: emptyPeakRatings(),
  error: error instanceof Error ? error.message : 'Chess.com API unavailable',
});

const getPlayerInsights = async (value: unknown): Promise<unknown> => {
  if (!Array.isArray(value)) return { ok: false, players: [] };
  const usernames = [
    ...new Map(
      value
        .filter((username): username is string => typeof username === 'string')
        .map((username) => username.trim())
        .filter(Boolean)
        .map((username) => [username.toLowerCase(), username] as const)
    ).values(),
  ].slice(0, 2);
  if (usernames.length === 0) return { ok: false, players: [] };

  const players = await Promise.all(
    usernames.map(async (username) => {
      try {
        return await fetchCachedPlayerInsight(username);
      } catch (error) {
        return playerInsightError(username, error);
      }
    })
  );
  return { ok: true, players };
};

const handleMessage = async (message: Message): Promise<unknown> => {
  switch (message.type) {
    case '@companion.chess.com/browser:get-status':
      return getStatus();
    case '@companion.chess.com/browser:save-settings': {
      const current = await loadSettings();
      const next = mergeWithDefaults({ ...current, ...message.settings });
      await saveSettings(next);
      return { ok: true };
    }
    case '@companion.chess.com/browser:reset-settings':
      await resetSettings();
      return { ok: true };
    case '@companion.chess.com/browser:open-options':
      chrome.runtime.openOptionsPage();
      return { ok: true };
    case '@companion.chess.com/browser:get-player-insights':
      return getPlayerInsights(message.usernames);
    default:
      return { ok: false };
  }
};

chrome.runtime.onMessage.addListener((raw, _sender, sendResponse) => {
  if (!isMessage(raw)) return false;
  void handleMessage(raw).then(sendResponse);
  return true;
});
