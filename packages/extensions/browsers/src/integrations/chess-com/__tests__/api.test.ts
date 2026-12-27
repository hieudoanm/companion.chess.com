import { describe, expect, it, vi } from 'vitest';
import {
  ARCHIVE_MONTH_LIMIT,
  RECENT_FORM_LIMIT,
  fetchPlayerInsight,
  formFromGames,
  peakRatingsFromStats,
  type ChessComArchiveGame,
} from '../api';

const jsonResponse = (body: unknown, ok = true, status = 200) =>
  Promise.resolve({
    ok,
    status,
    json: () => Promise.resolve(body),
  });

const game = (
  username: string,
  result: string,
  endTime: number,
  overrides: Partial<ChessComArchiveGame> = {}
): ChessComArchiveGame => ({
  rules: 'chess',
  time_class: 'blitz',
  end_time: endTime,
  white: { username, result },
  black: {
    username: 'opponent',
    result: result === 'win' ? 'resigned' : 'win',
  },
  ...overrides,
});

describe('Chess.com API player insights', () => {
  it('extracts peak ratings for rapid, blitz and bullet', () => {
    expect(
      peakRatingsFromStats({
        chess_rapid: { best: { rating: 2100 } },
        chess_blitz: { best: { rating: 2050 } },
        chess_bullet: { best: { rating: 1999 } },
      })
    ).toEqual({ rapid: 2100, blitz: 2050, bullet: 1999 });
    expect(peakRatingsFromStats({})).toEqual({
      rapid: null,
      blitz: null,
      bullet: null,
    });
  });

  it('classifies results, ignores non-live games, and orders form oldest to newest', () => {
    const form = formFromGames('player', [
      game('player', 'win', 100),
      game('player', 'resigned', 200),
      game('player', 'agreed', 300),
      game('player', 'win', 400, { time_class: 'daily' }),
      game('player', 'win', 500, { rules: 'chess960' }),
      game('opponent', 'win', 600, {
        white: { username: 'opponent', result: 'win' },
        black: { username: 'player', result: 'checkmated' },
      }),
    ]);

    expect(form).toEqual(['W', 'L', 'D', 'L']);
  });

  it('limits form to the most recent ten games with the newest game last', () => {
    const games = Array.from({ length: 12 }, (_, index) =>
      game('player', index % 2 === 0 ? 'win' : 'resigned', index + 1)
    );

    const form = formFromGames('player', games);

    expect(form).toHaveLength(RECENT_FORM_LIMIT);
    expect(form[0]).toBe('W');
    expect(form[9]).toBe('L');
  });

  it('fetches stats and recent monthly archives until ten games are available', async () => {
    const requested: string[] = [];
    const latestGames = Array.from({ length: 4 }, (_, index) =>
      game('player', 'win', 400 + index)
    );
    const previousGames = Array.from({ length: 6 }, (_, index) =>
      game('player', 'resigned', 300 + index)
    );
    const fetcher = vi.fn((url: string) => {
      requested.push(url);
      if (url.endsWith('/stats')) {
        return jsonResponse({
          chess_rapid: { best: { rating: 1800 } },
          chess_blitz: { best: { rating: 1700 } },
          chess_bullet: { best: { rating: 1600 } },
        });
      }
      if (url.endsWith('/games/archives')) {
        return jsonResponse({
          archives: [
            'https://api.chess.com/pub/player/player/games/2024/01',
            'https://api.chess.com/pub/player/player/games/2024/02',
          ],
        });
      }
      if (url.endsWith('/2024/02')) return jsonResponse({ games: latestGames });
      if (url.endsWith('/2024/01')) {
        return jsonResponse({ games: previousGames });
      }
      throw new Error(`unexpected URL ${url}`);
    });

    const insight = await fetchPlayerInsight('player', fetcher);

    expect(insight).toEqual({
      username: 'player',
      form: ['L', 'L', 'L', 'L', 'L', 'L', 'W', 'W', 'W', 'W'],
      peakRatings: { rapid: 1800, blitz: 1700, bullet: 1600 },
    });
    expect(requested).toHaveLength(4);
    expect(requested[0]).toBe('https://api.chess.com/pub/player/player/stats');
    expect(requested[2]).toContain('/2024/02');
    expect(requested[3]).toContain('/2024/01');
  });

  it('does not fetch older archives once the latest archive has ten games', async () => {
    const requested: string[] = [];
    const games = Array.from({ length: RECENT_FORM_LIMIT }, (_, index) =>
      game('player', 'win', index + 1)
    );
    const fetcher = vi.fn((url: string) => {
      requested.push(url);
      if (url.endsWith('/stats')) return jsonResponse({});
      if (url.endsWith('/games/archives')) {
        return jsonResponse({
          archives: [
            'https://api.chess.com/pub/player/player/games/2024/01',
            'https://api.chess.com/pub/player/player/games/2024/02',
          ],
        });
      }
      return jsonResponse({ games });
    });

    await fetchPlayerInsight('player', fetcher);

    expect(requested).toHaveLength(3);
    expect(requested.some((url) => url.endsWith('/2024/01'))).toBe(false);
  });

  it('uses at most the configured number of recent archive months', async () => {
    const requested: string[] = [];
    const archives = Array.from(
      { length: ARCHIVE_MONTH_LIMIT + 2 },
      (_, index) =>
        `https://api.chess.com/pub/player/player/games/2024/${String(index + 1).padStart(2, '0')}`
    );
    const fetcher = vi.fn((url: string) => {
      requested.push(url);
      if (url.endsWith('/stats')) return jsonResponse({});
      if (url.endsWith('/games/archives')) return jsonResponse({ archives });
      return jsonResponse({ games: [] });
    });

    const insight = await fetchPlayerInsight('player', fetcher);

    expect(insight.form).toEqual([]);
    expect(requested.filter((url) => /\/games\/2024\//.test(url))).toHaveLength(
      ARCHIVE_MONTH_LIMIT
    );
    expect(requested.some((url) => url.endsWith('/2024/01'))).toBe(false);
    expect(requested.some((url) => url.endsWith('/2024/02'))).toBe(false);
  });

  it('propagates Chess.com API failures', async () => {
    const fetcher = vi.fn(() => jsonResponse({}, false, 404));

    await expect(fetchPlayerInsight('missing', fetcher)).rejects.toThrow(
      'Chess.com API HTTP 404'
    );
  });
});
