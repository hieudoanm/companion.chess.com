import { Chess } from 'chess.js';
import type { Square } from 'chess.js';
import { describe, expect, it } from 'vitest';
import { buildSquares, pieceGlyph } from './shared';

describe('buildSquares', () => {
  it('returns 64 squares with pieces on the back rank', () => {
    const squares = buildSquares(new Chess(), 'w');
    expect(squares).toHaveLength(64);
    expect(squares[0].square).toBe('a8');
    expect(squares[63].square).toBe('h1');
    expect(squares[0].piece?.type).toBe('r');
    expect(squares[36].square).toBe('e4');
    expect(squares[36].piece).toBeUndefined();
    expect(squares[52].piece?.type).toBe('p'); // a2
  });

  it('marks light and dark squares correctly (a1 is dark)', () => {
    const squares = buildSquares(new Chess(), 'w');
    const a1 = squares.find((s) => s.square === 'a1');
    const h1 = squares.find((s) => s.square === 'h1');
    expect(a1?.light).toBe(false);
    expect(h1?.light).toBe(true);
  });

  it('reverses the display order for black orientation', () => {
    const squares = buildSquares(new Chess(), 'b');
    expect(squares[0].square).toBe('h1');
    expect(squares[63].square).toBe('a8');
  });

  it('highlights the squares of the last move', () => {
    const game = new Chess();
    game.move('e4');
    game.move('e5');
    const squares = buildSquares(game, 'w', 'e7' as Square, 'e5' as Square);
    expect(squares.find((s) => s.square === 'e7')?.lastMove).toBe(true);
    expect(squares.find((s) => s.square === 'e5')?.lastMove).toBe(true);
    expect(squares.find((s) => s.square === 'e4')?.lastMove).toBe(false);
  });

  it('highlights the king of the side to move when in check', () => {
    const game = new Chess();
    game.move('f3'); // fool's mate line
    game.move('e5');
    game.move('g4');
    game.move('Qh4'); // checkmate — white to move, king on e1 in check
    const squares = buildSquares(game, 'w');
    expect(game.isCheck()).toBe(true);
    expect(squares.find((s) => s.square === 'e1')?.check).toBe(true);
  });
});

describe('pieceGlyph', () => {
  it('maps pieces to unicode glyphs', () => {
    expect(pieceGlyph({ type: 'k', color: 'w' })).toBe('♔');
    expect(pieceGlyph({ type: 'q', color: 'b' })).toBe('♛');
    expect(pieceGlyph({ type: 'p', color: 'w' })).toBe('♙');
  });
});
