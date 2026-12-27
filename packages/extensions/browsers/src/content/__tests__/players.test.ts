import { beforeEach, describe, expect, it } from 'vitest';
import { extractPlayPlayerUsernames, isOnlinePlayUrl } from '../players';

beforeEach(() => {
  document.body.innerHTML = '';
});

describe('extractPlayPlayerUsernames', () => {
  it('extracts board usernames with the bottom player first', () => {
    document.body.innerHTML = `
      <div class="board-layout-top"><span class="cc-user-username-component">TopPlayer</span></div>
      <div class="board-layout-bottom"><span class="cc-user-username-component">BottomPlayer</span></div>
    `;

    expect(extractPlayPlayerUsernames(document)).toEqual([
      'BottomPlayer',
      'TopPlayer',
    ]);
  });

  it('puts the current player first when Chess.com reports them at the top', () => {
    document.body.innerHTML = `
      <div id="notifications-request" username="TopPlayer"></div>
      <div class="board-layout-top"><span class="cc-user-username-component">TopPlayer</span></div>
      <div class="board-layout-bottom"><span class="cc-user-username-component">BottomPlayer</span></div>
    `;

    expect(extractPlayPlayerUsernames(document)).toEqual([
      'TopPlayer',
      'BottomPlayer',
    ]);
  });

  it('supports current and legacy Chess.com username markup', () => {
    document.body.innerHTML = `
      <div class="player-component player-top"><span class="user-username-component">LegacyTop</span></div>
      <div class="player-component player-bottom"><span class="user-tagline-compact-username">CompactBottom</span></div>
    `;

    expect(extractPlayPlayerUsernames(document)).toEqual([
      'CompactBottom',
      'LegacyTop',
    ]);
  });

  it('ignores Chess.com opponent placeholders before matchmaking finishes', () => {
    document.body.innerHTML = `
      <div class="board-layout-top"><span class="cc-user-username-component">Opponent</span></div>
      <div class="board-layout-bottom"><span class="cc-user-username-component">BottomPlayer</span></div>
    `;

    expect(extractPlayPlayerUsernames(document)).toBeNull();
  });

  it('returns null when either player is missing or duplicated', () => {
    document.body.innerHTML = `
      <div class="board-layout-top"><span class="cc-user-username-component">SamePlayer</span></div>
    `;
    expect(extractPlayPlayerUsernames(document)).toBeNull();

    document.body.innerHTML = `
      <div class="board-layout-top"><span class="cc-user-username-component">SamePlayer</span></div>
      <div class="board-layout-bottom"><span class="cc-user-username-component">sameplayer</span></div>
    `;
    expect(extractPlayPlayerUsernames(document)).toBeNull();
  });
});

describe('isOnlinePlayUrl', () => {
  it('detects online play and live game URLs', () => {
    expect(isOnlinePlayUrl('https://www.chess.com/play/online/new')).toBe(true);
    expect(isOnlinePlayUrl('https://www.chess.com/game/live/123')).toBe(true);
    expect(isOnlinePlayUrl('https://www.chess.com/play/arena/123')).toBe(true);
    expect(isOnlinePlayUrl('https://www.chess.com/live/game/123')).toBe(true);
    expect(isOnlinePlayUrl('https://www.chess.com/game/190978074042')).toBe(
      true
    );
  });

  it('rejects computer, archive, and invalid URLs', () => {
    expect(isOnlinePlayUrl('https://www.chess.com/play/computer')).toBe(false);
    expect(isOnlinePlayUrl('https://www.chess.com/games/archive')).toBe(false);
    expect(isOnlinePlayUrl('https://www.chess.com/game/daily/123')).toBe(false);
    expect(isOnlinePlayUrl('not a url')).toBe(false);
  });
});
