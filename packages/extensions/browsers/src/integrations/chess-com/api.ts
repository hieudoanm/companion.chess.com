import type {
  GameFormResult,
  LiveTimeClass,
  PeakRatings,
  PlayerInsight,
} from '../../shared/types';

const API_PLAYER_BASE = 'https://api.chess.com/pub/player';
const TIMEOUT_MS = 5000;
export const RECENT_FORM_LIMIT = 10;
export const ARCHIVE_MONTH_LIMIT = 6;

const LIVE_TIME_CLASSES = new Set<LiveTimeClass>(['rapid', 'blitz', 'bullet']);
const DRAW_RESULTS = new Set([
  'agreed',
  'repetition',
  'stalemate',
  'insufficient',
  '50move',
  'timevsinsufficient',
]);

interface RatingStats {
  best?: {
    rating?: number;
  };
}

interface PlayerStatsResponse {
  chess_rapid?: RatingStats;
  chess_blitz?: RatingStats;
  chess_bullet?: RatingStats;
}

interface ArchivesResponse {
  archives?: string[];
}

interface GamePlayer {
  username?: string;
  result?: string;
}

export interface ChessComArchiveGame {
  rules?: string;
  time_class?: string;
  end_time?: number;
  white?: GamePlayer;
  black?: GamePlayer;
}

interface MonthlyArchiveResponse {
  games?: ChessComArchiveGame[];
}

type FetchLike = (
  input: string,
  init?: { signal?: AbortSignal }
) => Promise<{
  ok: boolean;
  status: number;
  json: () => Promise<unknown>;
}>;

let requestQueue: Promise<void> = Promise.resolve();

const enqueue = <T>(task: () => Promise<T>): Promise<T> => {
  const request = requestQueue.then(task);
  requestQueue = request.then(
    () => undefined,
    () => undefined
  );
  return request;
};

const fetchJson = async <T>(url: string, fetcher: FetchLike): Promise<T> =>
  enqueue(async () => {
    const response = await fetcher(url, {
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) {
      throw new Error(`Chess.com API HTTP ${response.status}`);
    }
    return (await response.json()) as T;
  });

const peakRating = (stats: RatingStats | undefined): number | null =>
  typeof stats?.best?.rating === 'number' ? stats.best.rating : null;

export const peakRatingsFromStats = (
  stats: PlayerStatsResponse
): PeakRatings => ({
  rapid: peakRating(stats.chess_rapid),
  blitz: peakRating(stats.chess_blitz),
  bullet: peakRating(stats.chess_bullet),
});

const playerResult = (
  game: ChessComArchiveGame,
  username: string
): GameFormResult | null => {
  const normalized = username.toLowerCase();
  const player =
    game.white?.username?.toLowerCase() === normalized
      ? game.white
      : game.black?.username?.toLowerCase() === normalized
        ? game.black
        : null;
  if (!player?.result) return null;
  if (player.result === 'win') return 'W';
  if (DRAW_RESULTS.has(player.result)) return 'D';
  return 'L';
};

const isLiveChessGame = (game: ChessComArchiveGame): boolean =>
  game.rules === 'chess' &&
  LIVE_TIME_CLASSES.has(game.time_class as LiveTimeClass) &&
  typeof game.end_time === 'number';

interface FormEntry {
  endTime: number;
  result: GameFormResult;
}

const formEntriesFromGames = (
  username: string,
  games: readonly ChessComArchiveGame[]
): FormEntry[] =>
  games
    .filter(isLiveChessGame)
    .map((game) => ({
      endTime: game.end_time ?? 0,
      result: playerResult(game, username),
    }))
    .filter(
      (entry): entry is FormEntry => entry.endTime > 0 && entry.result !== null
    );

const formFromEntries = (
  entries: readonly FormEntry[],
  limit = RECENT_FORM_LIMIT
): GameFormResult[] =>
  [...entries]
    .sort((a, b) => b.endTime - a.endTime)
    .slice(0, limit)
    .map((entry) => entry.result)
    .reverse();

export const formFromGames = (
  username: string,
  games: readonly ChessComArchiveGame[],
  limit = RECENT_FORM_LIMIT
): GameFormResult[] =>
  formFromEntries(formEntriesFromGames(username, games), limit);

const archiveUrlsByRecency = (archives: readonly string[]): string[] =>
  [...archives].sort().slice(-ARCHIVE_MONTH_LIMIT).reverse();

export const fetchPlayerInsight = async (
  username: string,
  fetcher: FetchLike = fetch
): Promise<PlayerInsight> => {
  const encodedUsername = encodeURIComponent(username);
  const stats = await fetchJson<PlayerStatsResponse>(
    `${API_PLAYER_BASE}/${encodedUsername}/stats`,
    fetcher
  );
  const archiveList = await fetchJson<ArchivesResponse>(
    `${API_PLAYER_BASE}/${encodedUsername}/games/archives`,
    fetcher
  );

  const entries: FormEntry[] = [];
  for (const archiveUrl of archiveUrlsByRecency(archiveList.archives ?? [])) {
    const archive = await fetchJson<MonthlyArchiveResponse>(
      archiveUrl,
      fetcher
    );
    entries.push(...formEntriesFromGames(username, archive.games ?? []));
    if (entries.length >= RECENT_FORM_LIMIT) break;
  }

  return {
    username,
    form: formFromEntries(entries),
    peakRatings: peakRatingsFromStats(stats),
  };
};
