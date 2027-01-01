export const EXTENSION_NAME = 'Chess.com Companion';
export const EXTENSION_VERSION = '0.0.1';

export const CHESS_HOSTS = ['chess.com', 'www.chess.com'] as const;
export const CHESS_MATCHES = [
  '*://chess.com/*',
  '*://www.chess.com/*',
] as const;

export const LICHHESS_BASE = 'https://lichess.org';

export const SETTINGS_STORAGE_KEY = 'chessComCompanion.settings';
export const DATA_ATTRIBUTE = 'data-chess-com-companion';
export const STYLE_ELEMENT_ID = 'chess-com-companion-styles';
export const LINK_CLASS = 'chess-com-companion-link';
