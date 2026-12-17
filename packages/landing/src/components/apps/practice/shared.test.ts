import { describe, expect, it } from 'vitest';
import {
  intermediatesOf,
  isPseudoLegal,
  parseSquares,
  solveTour,
  squareTone,
  validateTour,
} from './shared';
import type { Square } from 'chess.js';

const sq = (name: string) => name as Square;

describe('squareTone', () => {
  it('knows the corner colours', () => {
    expect(squareTone(sq('a1'))).toBe('dark');
    expect(squareTone(sq('h1'))).toBe('light');
    expect(squareTone(sq('a8'))).toBe('light');
    expect(squareTone(sq('h8'))).toBe('dark');
    expect(squareTone(sq('e4'))).toBe('light');
    expect(squareTone(sq('d5'))).toBe('light'); // same diagonal colour as e4
    expect(squareTone(sq('d4'))).toBe('dark');
  });
});

describe('parseSquares', () => {
  it('extracts squares from free-form input', () => {
    expect(parseSquares('c5')).toEqual(['c5']);
    expect(parseSquares('g1-c5-f8')).toEqual(['g1', 'c5', 'f8']);
    expect(parseSquares('g1, c5, f8')).toEqual(['g1', 'c5', 'f8']);
    expect(parseSquares('Nf3')).toEqual(['f3']); // SAN fragments still parse as squares
    expect(parseSquares('hello')).toBeNull();
  });
});

describe('intermediatesOf', () => {
  it('strips matching endpoints', () => {
    expect(
      intermediatesOf([sq('g1'), sq('c5'), sq('f8')], sq('g1'), sq('f8'))
    ).toEqual([sq('c5')]);
    expect(intermediatesOf([sq('c5')], sq('g1'), sq('f8'))).toEqual([sq('c5')]);
    expect(intermediatesOf([sq('f8')], sq('g1'), sq('f8'))).toEqual([]);
  });
});

describe('isPseudoLegal', () => {
  it('validates bishop diagonals', () => {
    expect(isPseudoLegal('b', sq('g1'), sq('f8'))).toBe(false);
    expect(isPseudoLegal('b', sq('g1'), sq('c5'))).toBe(true);
    expect(isPseudoLegal('b', sq('c5'), sq('f8'))).toBe(true);
    expect(isPseudoLegal('b', sq('g1'), sq('g8'))).toBe(false);
  });
  it('validates knight jumps', () => {
    expect(isPseudoLegal('n', sq('g1'), sq('f3'))).toBe(true);
    expect(isPseudoLegal('n', sq('g1'), sq('h3'))).toBe(true);
    expect(isPseudoLegal('n', sq('g1'), sq('f2'))).toBe(false);
  });
  it('validates rook lines', () => {
    expect(isPseudoLegal('r', sq('a1'), sq('a8'))).toBe(true);
    expect(isPseudoLegal('r', sq('a1'), sq('h1'))).toBe(true);
    expect(isPseudoLegal('r', sq('a1'), sq('h8'))).toBe(false);
  });
  it('validates queen lines and diagonals', () => {
    expect(isPseudoLegal('q', sq('d1'), sq('h5'))).toBe(true);
    expect(isPseudoLegal('q', sq('d1'), sq('d8'))).toBe(true);
    expect(isPseudoLegal('q', sq('d1'), sq('h8'))).toBe(false);
  });
});

describe('validateTour', () => {
  it('accepts the g1–c5–f8 bishop tour from the exercise', () => {
    const result = validateTour('b', sq('g1'), [sq('c5')], sq('f8'));
    expect(result).toEqual({ ok: true, moves: 2 });
  });
  it('rejects an illegal step with a helpful error', () => {
    const result = validateTour('b', sq('g1'), [sq('e2')], sq('f8'));
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.error).toContain('g1→e2');
  });
  it('rejects a direct non-move', () => {
    const result = validateTour('b', sq('g1'), [], sq('f8'));
    expect(result.ok).toBe(false);
  });
  it('accepts a two-move knight tour', () => {
    const result = validateTour('n', sq('b1'), [sq('c3')], sq('d5'));
    expect(result).toEqual({ ok: true, moves: 2 });
  });
});

describe('solveTour', () => {
  it('finds a valid bishop route between same-colour squares', () => {
    const solution = solveTour('b', sq('g1'), sq('f8'));
    expect(solution).not.toBeNull();
    const route = [sq('g1'), ...(solution as Square[]), sq('f8')];
    for (let i = 0; i < route.length - 1; i += 1) {
      expect(isPseudoLegal('b', route[i], route[i + 1])).toBe(true);
    }
  });
  it('returns empty for adjacent squares', () => {
    expect(solveTour('r', sq('a1'), sq('a2'))).toEqual([]);
  });
});
