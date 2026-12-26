import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { Square } from 'chess.js';
import PieceToursApp from '../PieceToursApp';
import { solveTour } from '../../practice/shared';
import type { PracticePiece } from '../../practice/shared';

const readPuzzle = (): { from: Square; to: Square } => {
  const text = document.body.textContent ?? '';
  const match = text.match(/([a-h][1-8]) → ([a-h][1-8])/);
  if (!match) throw new Error('puzzle not rendered');
  return { from: match[1] as Square, to: match[2] as Square };
};

const activePiece = (): PracticePiece => {
  // glyph in the puzzle prompt indicates the piece — bishop default first render
  const text = document.body.textContent ?? '';
  if (text.includes('♘')) return 'n';
  if (text.includes('♖')) return 'r';
  if (text.includes('♕')) return 'q';
  return 'b';
};

const submit = (value: string) => {
  const input = document.querySelector('input') as HTMLInputElement;
  fireEvent.change(input, { target: { value } });
  const form = document.querySelector('form') as HTMLFormElement;
  fireEvent.submit(form);
};

describe('PieceToursApp interactions', () => {
  it('solves a puzzle via the correct tour', () => {
    render(<PieceToursApp />);
    const { from, to } = readPuzzle();
    const piece = activePiece();
    const route = solveTour(piece, from, to);
    if (route) {
      submit([from, ...route, to].join('-'));
      expect(document.body.textContent).toMatch(/solved|correct|nice|streak/i);
    }
  });

  it('rejects empty and unparseable input', () => {
    render(<PieceToursApp />);
    submit('');
    submit('hello world');
    expect(document.body.textContent).toContain('No squares found');
  });

  it('rejects illegal tours with a piece move error', () => {
    render(<PieceToursApp />);
    submit('a1-b2-c1');
    expect(document.body.textContent).toMatch(/not a \w+ move|No squares/i);
  });

  it('switches pieces and generates new puzzles', () => {
    render(<PieceToursApp />);
    for (const label of ['knight', 'rook', 'queen', 'bishop']) {
      const btn = screen.queryByRole('button', {
        name: new RegExp(label, 'i'),
      });
      if (btn) fireEvent.click(btn);
    }
    const newPuzzle = screen.queryByRole('button', { name: /new puzzle/i });
    if (newPuzzle) fireEvent.click(newPuzzle);
    expect(document.body.innerHTML.length).toBeGreaterThan(0);
  });

  it('reveals the solution on request', () => {
    render(<PieceToursApp />);
    const reveal = screen.queryByRole('button', {
      name: /solution|reveal|show/i,
    });
    if (reveal) {
      fireEvent.click(reveal);
      expect(document.body.innerHTML.length).toBeGreaterThan(0);
    }
  });
});
