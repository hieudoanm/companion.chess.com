import { Chess } from 'chess.js';
import type { PieceSymbol, Square } from 'chess.js';

export type Color = 'w' | 'b';

export interface DisplayPiece {
  type: PieceSymbol;
  color: Color;
}

export interface DisplaySquare {
  square: Square;
  piece?: DisplayPiece;
  light: boolean;
  lastMove: boolean;
  check: boolean;
}

const FILES = 'abcdefgh';

const PIECE_GLYPHS: Record<Color, Record<PieceSymbol, string>> = {
  w: { k: '♔', q: '♕', r: '♖', b: '♗', n: '♘', p: '♙' },
  b: { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' },
};

export const pieceGlyph = (piece: DisplayPiece): string =>
  PIECE_GLYPHS[piece.color][piece.type];

const isLightSquare = (file: number, rank: number): boolean =>
  (file + rank) % 2 === 0;

const kingSquare = (game: Chess, color: Color): Square | undefined => {
  for (const row of game.board()) {
    for (const cell of row) {
      if (cell && cell.type === 'k' && cell.color === color) {
        return cell.square;
      }
    }
  }
  return undefined;
};

/**
 * Flatten the board into 64 display squares in top-left → bottom-right
 * order for the given orientation. `lastFrom`/`lastTo` highlight the most
 * recent move; the king of the side to move is highlighted when in check.
 */
export const buildSquares = (
  game: Chess,
  orientation: Color,
  lastFrom?: Square,
  lastTo?: Square
): DisplaySquare[] => {
  const checkSquare = game.isCheck()
    ? kingSquare(game, game.turn())
    : undefined;
  const ranks =
    orientation === 'w' ? [8, 7, 6, 5, 4, 3, 2, 1] : [1, 2, 3, 4, 5, 6, 7, 8];
  const files =
    orientation === 'w' ? [0, 1, 2, 3, 4, 5, 6, 7] : [7, 6, 5, 4, 3, 2, 1, 0];
  const board = game.board();

  return ranks.flatMap((rank) =>
    files.map((file) => {
      const name = `${FILES[file]}${rank}` as Square;
      const piece = board[8 - rank][file];
      return {
        square: name,
        piece: piece ? { type: piece.type, color: piece.color } : undefined,
        light: isLightSquare(file, rank),
        lastMove: name === lastFrom || name === lastTo,
        check: name === checkSquare,
      };
    })
  );
};
