const SIDE_CONTAINERS: Record<'top' | 'bottom', string[]> = {
  top: [
    '.board-layout-top',
    '.player-component.player-top',
    '.player-tagline-top',
    '[class*="playerinfo-top" i]',
  ],
  bottom: [
    '.board-layout-bottom',
    '.player-component.player-bottom',
    '.player-tagline-bottom',
    '[class*="playerinfo-bottom" i]',
  ],
};

const USERNAME_SELECTORS = [
  '.cc-user-username-component',
  '.user-username-component',
  '.user-tagline-username',
  '.user-tagline-compact-username',
  '[data-cy="user-tagline-username"]',
] as const;

const cleanUsername = (value: string | null | undefined): string | null => {
  const username = value?.replace(/\s+/g, ' ').trim();
  if (!username || username.toLowerCase() === 'opponent') return null;
  return username;
};

const usernameFrom = (root: ParentNode): string | null => {
  for (const selector of USERNAME_SELECTORS) {
    const username = cleanUsername(root.querySelector(selector)?.textContent);
    if (username) return username;
  }
  return null;
};

const sideUsername = (doc: Document, side: 'top' | 'bottom'): string | null => {
  for (const containerSelector of SIDE_CONTAINERS[side]) {
    const container = doc.querySelector(containerSelector);
    const username = container ? usernameFrom(container) : null;
    if (username) return username;
  }
  return null;
};

const currentUsername = (doc: Document): string | null =>
  cleanUsername(
    doc.getElementById('notifications-request')?.getAttribute('username')
  );

/**
 * Returns online-game usernames ordered as [bottom/self, top/opponent] when
 * they can be identified from Chess.com's board chrome. Chess.com renders the
 * current player at the bottom in play mode; the global notifications element
 * is used only as a confirmation signal when available.
 */
export const extractPlayPlayerUsernames = (
  doc: Document = document
): [string, string] | null => {
  const top = sideUsername(doc, 'top');
  const bottom = sideUsername(doc, 'bottom');
  if (!top || !bottom || top.toLowerCase() === bottom.toLowerCase()) {
    return null;
  }

  const current = currentUsername(doc)?.toLowerCase();
  if (current && current === top.toLowerCase()) return [top, bottom];
  return [bottom, top];
};

export const isOnlinePlayUrl = (url: string): boolean => {
  try {
    const pathname = new URL(url).pathname.toLowerCase();
    return (
      pathname.includes('/play/online') ||
      pathname.includes('/play/arena') ||
      pathname.includes('/game/live') ||
      pathname.includes('/live/game') ||
      pathname.includes('/analysis/game/live') ||
      /^\/game\/\d+(?:\/|$)/.test(pathname)
    );
  } catch {
    return false;
  }
};
