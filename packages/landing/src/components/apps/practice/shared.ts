import type { Square } from 'chess.js';

export type PracticePiece = 'b' | 'n' | 'r' | 'q';
export type SquareTone = 'light' | 'dark';

export const PIECE_LABEL: Record<PracticePiece, string> = {
  b: 'bishop',
  n: 'knight',
  r: 'rook',
  q: 'queen',
};

export const PIECE_GLYPH: Record<PracticePiece, string> = {
  b: '♗',
  n: '♘',
  r: '♖',
  q: '♕',
};

export const FILES = 'abcdefgh';

export const ALL_SQUARES: Square[] = FILES.split('').flatMap((file) =>
  [1, 2, 3, 4, 5, 6, 7, 8].map((rank) => `${file}${rank}` as Square)
);

const fileOf = (square: Square): number => FILES.indexOf(square[0]);
const rankOf = (square: Square): number => Number(square[1]);

/** a1 is dark, h1 is light — (file + rank) even means light. */
export const squareTone = (square: Square): SquareTone =>
  (fileOf(square) + rankOf(square)) % 2 === 0 ? 'light' : 'dark';

export const randomSquare = (): Square =>
  ALL_SQUARES[Math.floor(Math.random() * ALL_SQUARES.length)];

const SQUARE_PATTERN = /[a-h][1-8]/g;

/**
 * Pull every square token out of free-form input (`c5`, `g1-c5-f8`,
 * `g1, c5, f8` all work). Returns null when nothing parses.
 */
export const parseSquares = (input: string): Square[] | null => {
  const matches = input.toLowerCase().match(SQUARE_PATTERN);
  if (!matches || matches.length === 0) return null;
  return [...new Set(matches)] as Square[];
};

/**
 * Normalise user input into the *intermediate* squares of a tour: full
 * routes that start on `from` or end on `to` have those endpoints stripped.
 */
export const intermediatesOf = (
  squares: Square[],
  from: Square,
  to: Square
): Square[] => {
  let route = squares;
  if (route[0] === from) route = route.slice(1);
  if (route[route.length - 1] === to) route = route.slice(0, -1);
  return route;
};

/** Pseudo-legal move for the piece, ignoring any pieces on the board. */
export const isPseudoLegal = (
  piece: PracticePiece,
  from: Square,
  to: Square
): boolean => {
  if (from === to) return false;
  const df = Math.abs(fileOf(to) - fileOf(from));
  const dr = Math.abs(rankOf(to) - rankOf(from));
  switch (piece) {
    case 'b':
      return df === dr;
    case 'n':
      return (df === 1 && dr === 2) || (df === 2 && dr === 1);
    case 'r':
      return df === 0 || dr === 0;
    case 'q':
      return df === 0 || dr === 0 || df === dr;
  }
};

export type TourResult =
  { ok: true; moves: number } | { ok: false; error: string };

/**
 * Validate a tour `from → …intermediates… → to`: every consecutive pair
 * must be a pseudo-legal move for the piece.
 */
export const validateTour = (
  piece: PracticePiece,
  from: Square,
  intermediates: Square[],
  to: Square
): TourResult => {
  const route = [from, ...intermediates, to];
  for (let i = 0; i < route.length - 1; i += 1) {
    const a = route[i];
    const b = route[i + 1];
    if (!isPseudoLegal(piece, a, b)) {
      return {
        ok: false,
        error: `${a}→${b} is not a ${PIECE_LABEL[piece]} move.`,
      };
    }
  }
  return { ok: true, moves: route.length - 1 };
};

/**
 * Breadth-first search for the shortest tour. Returns the intermediate
 * squares (excluding `from`, including nothing after `to` is stripped by
 * the caller), or null when unreachable — impossible on an empty board
 * for these pieces, but kept for safety.
 */
export const solveTour = (
  piece: PracticePiece,
  from: Square,
  to: Square
): Square[] | null => {
  if (from === to) return [];
  const queue: Square[][] = [[from]];
  const seen = new Set<Square>([from]);
  while (queue.length > 0) {
    const path = queue.shift() as Square[];
    const current = path[path.length - 1];
    for (const next of ALL_SQUARES) {
      if (seen.has(next) || !isPseudoLegal(piece, current, next)) continue;
      const extended = [...path, next];
      if (next === to) return extended.slice(1, -1);
      seen.add(next);
      queue.push(extended);
    }
  }
  return null;
};
