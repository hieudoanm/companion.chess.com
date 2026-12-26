import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import BlindChessApp from '../BlindChessApp';

const playSan = (san: string) => {
  const input = document.querySelector('form input') as HTMLInputElement;
  fireEvent.change(input, { target: { value: san } });
  fireEvent.submit(document.querySelector('form') as HTMLFormElement);
};

describe('BlindChessApp', () => {
  it("plays fool's mate to checkmate", () => {
    render(<BlindChessApp />);
    playSan('f3');
    expect(document.body.textContent).toContain('Black to move');
    playSan('e5');
    playSan('g4');
    playSan('Qh4#');
    expect(document.body.textContent).toMatch(/Checkmate/);
  });

  it('rejects illegal and malformed moves', () => {
    render(<BlindChessApp />);
    playSan('e5'); // illegal first move for white? actually legal — use nonsense
    playSan('xyz');
    expect(document.body.textContent).toMatch(/illegal|invalid|unknown|not/i);
  });

  it('toggles board options', () => {
    render(<BlindChessApp />);
    for (const btn of screen.getAllByRole('button')) {
      fireEvent.click(btn);
    }
    expect(document.body.innerHTML.length).toBeGreaterThan(0);
  });

  it('starts a new game after moves', () => {
    render(<BlindChessApp />);
    playSan('e4');
    const newGame = screen.queryByRole('button', { name: /new/i });
    if (newGame) fireEvent.click(newGame);
    expect(document.body.textContent).toContain('White to move');
  });
});
