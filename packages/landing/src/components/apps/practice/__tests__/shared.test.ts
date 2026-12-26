import { describe, expect, it } from 'vitest';
import {
  ALL_SQUARES,
  PIECE_GLYPH,
  PIECE_LABEL,
  intermediatesOf,
  isPseudoLegal,
  parseSquares,
  randomSquare,
  solveTour,
  squareTone,
  validateTour,
} from '../shared';

describe('squareTone', () => {
  it('a1 is dark and h1 is light', () => {
    expect(squareTone('a1')).toBe('dark');
    expect(squareTone('h1')).toBe('light');
  });
});

describe('parseSquares', () => {
  it('parses diverse formats and dedupes', () => {
    expect(parseSquares('c5')).toEqual(['c5']);
    expect(parseSquares('g1-c5-f8')).toEqual(['g1', 'c5', 'f8']);
    expect(parseSquares('g1, c5, f8')).toEqual(['g1', 'c5', 'f8']);
    expect(parseSquares('C5 c5')).toEqual(['c5']);
  });
  it('returns null when nothing parses', () => {
    expect(parseSquares('hello')).toBeNull();
    expect(parseSquares('i9 z0')).toBeNull();
  });
});

describe('intermediatesOf', () => {
  it('strips endpoints when present', () => {
    expect(intermediatesOf(['a1', 'c3', 'h8'], 'a1', 'h8')).toEqual(['c3']);
  });
  it('keeps full list when endpoints absent', () => {
    expect(intermediatesOf(['c3', 'd4'], 'a1', 'h8')).toEqual(['c3', 'd4']);
  });
});

describe('isPseudoLegal', () => {
  it('rejects same-square moves', () => {
    expect(isPseudoLegal('q', 'a1', 'a1')).toBe(false);
  });
  it('bishop moves diagonally only', () => {
    expect(isPseudoLegal('b', 'c1', 'h6')).toBe(true);
    expect(isPseudoLegal('b', 'c1', 'c8')).toBe(false);
  });
  it('knight moves in L shapes', () => {
    expect(isPseudoLegal('n', 'b1', 'c3')).toBe(true);
    expect(isPseudoLegal('n', 'b1', 'b3')).toBe(false);
  });
  it('rook moves in straight lines', () => {
    expect(isPseudoLegal('r', 'a1', 'a8')).toBe(true);
    expect(isPseudoLegal('r', 'a1', 'h1')).toBe(true);
    expect(isPseudoLegal('r', 'a1', 'b2')).toBe(false);
  });
  it('queen moves both ways', () => {
    expect(isPseudoLegal('q', 'd1', 'd8')).toBe(true);
    expect(isPseudoLegal('q', 'd1', 'h5')).toBe(true);
    expect(isPseudoLegal('q', 'd1', 'b4')).toBe(false);
  });
});

describe('validateTour', () => {
  it('accepts legal tours', () => {
    expect(validateTour('r', 'a1', [], 'a8')).toEqual({ ok: true, moves: 1 });
  });
  it('rejects illegal hops with a piece-specific message', () => {
    const result = validateTour('n', 'a1', [], 'a2');
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toContain('knight');
  });
});

describe('solveTour', () => {
  it('returns empty for identical endpoints', () => {
    expect(solveTour('q', 'e4', 'e4')).toEqual([]);
  });
  it('solves knight tours in a few moves', () => {
    const route = solveTour('n', 'a1', 'h8');
    expect(route).not.toBeNull();
    const validation = validateTour('n', 'a1', route ?? [], 'h8');
    expect(validation.ok).toBe(true);
  });
  it('solves bishop tours or reports impossibility by colour', () => {
    // bishops are colour-bound: a1 (dark) can never reach h1 (light)
    expect(solveTour('b', 'a1', 'h1')).toBeNull();
    const route = solveTour('b', 'a1', 'h8');
    expect(route).not.toBeNull();
  });
});

describe('constants', () => {
  it('covers the full board', () => {
    expect(ALL_SQUARES).toHaveLength(64);
  });
  it('has labels and glyphs for every piece', () => {
    for (const piece of ['b', 'n', 'r', 'q'] as const) {
      expect(PIECE_LABEL[piece].length).toBeGreaterThan(0);
      expect(PIECE_GLYPH[piece].length).toBeGreaterThan(0);
    }
  });
  it('randomSquare always yields valid squares', () => {
    for (let i = 0; i < 10; i++) {
      expect(ALL_SQUARES).toContain(randomSquare());
    }
  });
});
