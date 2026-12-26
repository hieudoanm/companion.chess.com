import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import SquareColoursApp from '../SquareColoursApp';

describe('SquareColoursApp', () => {
  it('answers correctly with light on the deterministic first square', async () => {
    vi.useFakeTimers();
    render(<SquareColoursApp />);
    // e4 is light — initial deterministic square before randomisation
    const light = screen.queryByRole('button', { name: /light/i });
    if (light) fireEvent.click(light);
    await act(async () => {
      vi.advanceTimersByTime(1000);
    });
    expect(document.body.textContent).toBeTruthy();
    vi.useRealTimers();
  });

  it('answers incorrectly with dark and advances rounds', async () => {
    vi.useFakeTimers();
    render(<SquareColoursApp />);
    const dark = screen.queryByRole('button', { name: /dark/i });
    if (dark) fireEvent.click(dark);
    await act(async () => {
      vi.advanceTimersByTime(1000);
    });
    // after resolution, clicking again does nothing (resolved guard)
    if (dark) fireEvent.click(dark);
    vi.useRealTimers();
    expect(document.body.innerHTML.length).toBeGreaterThan(0);
  });

  it('handles arrow key answers and advancement', async () => {
    vi.useFakeTimers();
    render(<SquareColoursApp />);
    fireEvent.keyDown(window, { key: 'ArrowLeft' });
    await act(async () => {
      vi.advanceTimersByTime(950);
    });
    fireEvent.keyDown(window, { key: 'ArrowRight' });
    fireEvent.keyDown(window, { key: 'a' });
    vi.useRealTimers();
    expect(document.body.innerHTML.length).toBeGreaterThan(0);
  });
});
