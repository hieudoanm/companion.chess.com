'use client';

import type { Square } from 'chess.js';
import { useEffect, useRef, useState } from 'react';
import type { FC } from 'react';
import { PiArrowLeft, PiArrowRight } from 'react-icons/pi';
import { randomSquare, squareTone } from '../practice/shared';
import type { SquareTone } from '../practice/shared';

interface Round {
  square: Square;
  picked?: SquareTone;
}

interface Stats {
  answered: number;
  correct: number;
  streak: number;
  best: number;
}

const newRound = (): Round => ({ square: randomSquare() });

const SquareColoursApp: FC = () => {
  // Fixed seed for SSR/first client render (avoids hydration mismatch);
  // randomised right after mount.
  const [round, setRound] = useState<Round>({ square: 'e4' });
  const [stats, setStats] = useState<Stats>({
    answered: 0,
    correct: 0,
    streak: 0,
    best: 0,
  });
  useEffect(() => {
    const id = window.setTimeout(() => setRound(newRound()), 0);
    return () => window.clearTimeout(id);
  }, []);

  const tone = squareTone(round.square);
  const resolved = round.picked !== undefined;
  const correct = resolved && round.picked === tone;
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const pick = (choice: SquareTone) => {
    if (resolved) return;
    const right = choice === tone;
    setRound((prev) => ({ ...prev, picked: choice }));
    setStats((prev) => {
      const streak = right ? prev.streak + 1 : 0;
      return {
        answered: prev.answered + 1,
        correct: prev.correct + (right ? 1 : 0),
        streak,
        best: Math.max(prev.best, streak),
      };
    });
    // Brief pause to register the answer, then the next square appears.
    timer.current = window.setTimeout(() => setRound(newRound()), 900);
  };

  const next = () => {
    window.clearTimeout(timer.current);
    setRound(newRound());
  };

  // ← answers Light, → answers Dark — one keypress, no confirmation.
  // Once answered, either arrow advances to the next square.
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      event.preventDefault();
      if (resolved) {
        next();
      } else {
        pick(event.key === 'ArrowLeft' ? 'light' : 'dark');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-4">
      <div className="grid grid-cols-4 gap-3 text-center">
        {(
          [
            ['Answered', stats.answered],
            ['Correct', stats.correct],
            ['Streak', stats.streak],
            ['Best', stats.best],
          ] as [string, number][]
        ).map(([label, value]) => (
          <div
            key={label}
            className="border-base-300 bg-base-100 rounded-xl border px-3 py-3">
            <p className="text-base-content m-0 text-xl font-bold tabular-nums">
              {value}
            </p>
            <p className="text-base-content/50 m-0 text-xs">{label}</p>
          </div>
        ))}
      </div>

      <div className="border-base-300 bg-base-100 rounded-xl border p-5 text-center">
        <p className="text-base-content/60 m-0 text-xs font-semibold tracking-wider uppercase">
          Square
        </p>
        <p className="text-base-content m-0 mt-1 font-mono text-5xl font-black">
          {round.square}
        </p>

        <div className="mt-4 flex justify-center gap-3">
          <button
            type="button"
            onClick={() => pick('light')}
            disabled={resolved}
            aria-label="Light square"
            className={`btn border-base-300 bg-white text-neutral-900 hover:bg-neutral-100 ${
              resolved && round.picked === 'light'
                ? correct
                  ? 'ring-success ring-4'
                  : 'ring-error ring-4'
                : ''
            }`}>
            <PiArrowLeft aria-hidden="true" />
            Light
          </button>
          <button
            type="button"
            onClick={() => pick('dark')}
            disabled={resolved}
            aria-label="Dark square"
            className={`btn border-neutral-700 bg-neutral-900 text-white hover:bg-neutral-800 ${
              resolved && round.picked === 'dark'
                ? correct
                  ? 'ring-success ring-4'
                  : 'ring-error ring-4'
                : ''
            }`}>
            Dark
            <PiArrowRight aria-hidden="true" />
          </button>
        </div>

        {resolved && (
          <p
            className={`mt-3 mb-0 text-sm font-semibold ${
              correct ? 'text-success' : 'text-error'
            }`}>
            {round.square} is a {tone} square.
          </p>
        )}
      </div>

      <p className="text-base-content/60 text-sm">
        Say the colour out loud before answering — the point is to visualise the
        board, not to count ranks and files. A square is light when{' '}
        <code>file + rank</code> is even (a1 is dark, h1 is light).
      </p>
    </div>
  );
};

export default SquareColoursApp;
