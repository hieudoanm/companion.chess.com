'use client';

import type { Square } from 'chess.js';
import { useEffect, useState } from 'react';
import type { FC, FormEvent } from 'react';
import {
  ALL_SQUARES,
  PIECE_GLYPH,
  PIECE_LABEL,
  intermediatesOf,
  parseSquares,
  randomSquare,
  solveTour,
  squareTone,
  validateTour,
} from '../practice/shared';
import type { PracticePiece } from '../practice/shared';

interface Puzzle {
  piece: PracticePiece;
  from: Square;
  to: Square;
}

type Verdict = { ok: true; route: Square[] } | { ok: false; error: string };

interface Stats {
  attempted: number;
  solved: number;
  streak: number;
  best: number;
}

const PIECES: PracticePiece[] = ['b', 'n', 'r', 'q'];

const newPuzzle = (piece: PracticePiece): Puzzle => {
  const from = randomSquare();
  let to = from;
  // Bishops stay on one colour — the rest can reach any square.
  while (
    to === from ||
    (piece === 'b' && squareTone(to) !== squareTone(from))
  ) {
    to = ALL_SQUARES[Math.floor(Math.random() * ALL_SQUARES.length)];
  }
  return { piece, from, to };
};

const PieceToursApp: FC = () => {
  const [piece, setPiece] = useState<PracticePiece>('b');
  // Fixed seed for SSR/first client render (avoids hydration mismatch);
  // randomised right after mount.
  const [puzzle, setPuzzle] = useState<Puzzle>({
    piece: 'b',
    from: 'g1',
    to: 'f8',
  });
  useEffect(() => {
    const id = window.setTimeout(() => setPuzzle(newPuzzle('b')), 0);
    return () => window.clearTimeout(id);
  }, []);
  const [input, setInput] = useState('');
  const [verdict, setVerdict] = useState<Verdict | null>(null);
  const [solution, setSolution] = useState<Square[] | null>(null);
  const [stats, setStats] = useState<Stats>({
    attempted: 0,
    solved: 0,
    streak: 0,
    best: 0,
  });

  const reset = (nextPiece: PracticePiece) => {
    setPiece(nextPiece);
    setPuzzle(newPuzzle(nextPiece));
    setInput('');
    setVerdict(null);
    setSolution(null);
  };

  const check = (event: FormEvent) => {
    event.preventDefault();
    const text = input.trim();
    if (!text) return;
    const squares = parseSquares(text);
    if (!squares) {
      setVerdict({
        ok: false,
        error: 'No squares found — try c5 or g1-c5-f8.',
      });
      setStats((prev) => ({ ...prev, attempted: prev.attempted + 1 }));
      return;
    }
    const intermediates = intermediatesOf(squares, puzzle.from, puzzle.to);
    const result = validateTour(
      puzzle.piece,
      puzzle.from,
      intermediates,
      puzzle.to
    );
    if (result.ok) {
      const route = [puzzle.from, ...intermediates, puzzle.to];
      setVerdict({ ok: true, route });
      setSolution(intermediates);
      setStats((prev) => {
        const streak = prev.streak + 1;
        return {
          attempted: prev.attempted + 1,
          solved: prev.solved + 1,
          streak,
          best: Math.max(prev.best, streak),
        };
      });
    } else {
      setVerdict({ ok: false, error: result.error });
      setStats((prev) => ({
        ...prev,
        attempted: prev.attempted + 1,
        streak: 0,
      }));
    }
  };

  const solved = verdict?.ok === true;

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-4">
      <div className="grid grid-cols-4 gap-3 text-center">
        {(
          [
            ['Attempts', stats.attempted],
            ['Solved', stats.solved],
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

      <div className="border-base-300 bg-base-100 rounded-xl border p-5">
        <div className="flex flex-wrap items-center gap-3">
          <select
            value={piece}
            onChange={(event) => reset(event.target.value as PracticePiece)}
            aria-label="Piece"
            className="select select-bordered select-sm">
            {PIECES.map((p) => (
              <option key={p} value={p}>
                {PIECE_GLYPH[p]} {PIECE_LABEL[p]}
              </option>
            ))}
          </select>
          <p className="text-base-content m-0 font-mono text-lg font-bold">
            {puzzle.from} → {puzzle.to}
          </p>
          <button
            type="button"
            onClick={() => reset(piece)}
            className="btn btn-sm ml-auto">
            New puzzle
          </button>
        </div>
        {piece === 'b' && (
          <p className="text-base-content/50 mt-2 mb-0 text-xs">
            Both squares are the same colour — a bishop can never change square
            colour.
          </p>
        )}

        <form onSubmit={check} className="mt-4 flex gap-2">
          <input
            value={input}
            onChange={(event) => setInput(event.target.value)}
            placeholder={
              solved ? verdict.route.join(' ') : 'e.g. c5 or g1-c5-f8'
            }
            aria-label="Route"
            autoComplete="off"
            spellCheck={false}
            disabled={solved}
            className="input input-bordered w-full font-mono"
          />
          <button type="submit" className="btn btn-primary" disabled={solved}>
            Check
          </button>
        </form>

        {verdict && !verdict.ok && (
          <p className="text-error mt-2 mb-0 text-sm font-semibold">
            {verdict.error}
          </p>
        )}
        {solved && (
          <p className="text-success mt-2 mb-0 text-sm font-semibold">
            Correct — {verdict.route.join(' → ')} ({verdict.route.length - 1}{' '}
            move{verdict.route.length - 1 === 1 ? '' : 's'})
          </p>
        )}

        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() =>
              setSolution(solveTour(puzzle.piece, puzzle.from, puzzle.to))
            }
            className="btn btn-outline btn-sm">
            Show a solution
          </button>
          {solved && (
            <button
              type="button"
              onClick={() => reset(piece)}
              className="btn btn-primary btn-sm">
              Next puzzle →
            </button>
          )}
        </div>
        {solution && !solved && (
          <p className="text-base-content/60 mt-2 mb-0 font-mono text-sm">
            One solution:{' '}
            {solution.length > 0
              ? `${puzzle.from} → ${solution.join(' → ')} → ${puzzle.to}`
              : `${puzzle.from} → ${puzzle.to} (direct)`}
          </p>
        )}
      </div>

      <p className="text-base-content/60 text-sm">
        Enter only the turning squares — endpoints are optional, so{' '}
        <code>c5</code>, <code>g1 c5 f8</code> and <code>g1-c5-f8</code> all
        work. Every step must be a legal move for the piece.
      </p>
    </div>
  );
};

export default PieceToursApp;
