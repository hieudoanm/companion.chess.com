'use client';

import { Chess } from 'chess.js';
import type { Move, Square } from 'chess.js';
import { useMemo, useRef, useState } from 'react';
import type { FC, FormEvent } from 'react';
import {
  PiArrowsLeftRight,
  PiCopy,
  PiEye,
  PiEyeSlash,
  PiTrash,
} from 'react-icons/pi';

import Chessboard from './Chessboard';
import { bestMove } from './engine';
import { buildSquares } from './shared';
import type { Color } from './shared';

interface MoveRecord {
  san: string;
  from: Square;
  to: Square;
}

type Opponent = 'human' | 'engine';
type Difficulty = 'casual' | 'club' | 'master';

const ENGINE_DEPTH: Record<Difficulty, number> = {
  casual: 6,
  club: 10,
  master: 14,
};

const uciToMove = (
  uci: string
):
  | { from: Square; to: Square; promotion?: 'q' | 'r' | 'b' | 'n' }
  | undefined => {
  if (uci.length < 4) return undefined;
  const promotion = uci[4];
  return {
    from: uci.slice(0, 2) as Square,
    to: uci.slice(2, 4) as Square,
    promotion:
      promotion === 'q' ||
      promotion === 'r' ||
      promotion === 'b' ||
      promotion === 'n'
        ? promotion
        : undefined,
  };
};

const START_FEN = new Chess().fen();

const BlindChessApp: FC = () => {
  const [positions, setPositions] = useState<string[]>([START_FEN]);
  const [moves, setMoves] = useState<MoveRecord[]>([]);
  const [orientation, setOrientation] = useState<Color>('w');
  const [revealed, setRevealed] = useState(true);
  const [coordinates, setCoordinates] = useState(true);
  const [side, setSide] = useState<'w' | 'b' | 'random'>('w');
  const [playerColor, setPlayerColor] = useState<Color>('w');
  const [opponent, setOpponent] = useState<Opponent>('human');
  const [difficulty, setDifficulty] = useState<Difficulty>('club');
  const [searching, setSearching] = useState<string | null>(null);
  const [input, setInput] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const fen = positions[positions.length - 1];
  const game = useMemo(() => new Chess(fen), [fen]);
  const last = moves[moves.length - 1];
  const squares = buildSquares(game, orientation, last?.from, last?.to);
  // Latest position + in-flight search, mirrored into refs so async engine
  // replies can detect stale results without reading state in render.
  const fenRef = useRef(START_FEN);
  const searchRef = useRef<string | null>(null);

  const engineColor: Color = playerColor === 'w' ? 'b' : 'w';
  const gameOver = game.isGameOver();
  const engineTurn =
    opponent === 'engine' && !gameOver && game.turn() === engineColor;
  const thinking = engineTurn && searching === fen;

  const status = () => {
    if (game.isCheckmate()) return 'Checkmate';
    if (game.isStalemate()) return 'Stalemate — draw';
    if (game.isDraw()) return 'Draw';
    if (game.isCheck()) return 'Check';
    if (thinking) return 'Stockfish is thinking…';
    return `${game.turn() === 'w' ? 'White' : 'Black'} to move`;
  };

  const cancelSearch = () => {
    searchRef.current = null;
    setSearching(null);
  };

  const requestEngine = (position: string) => {
    searchRef.current = position;
    setSearching(position);
    bestMove(position, ENGINE_DEPTH[difficulty])
      .then((uci) => {
        if (searchRef.current !== position || fenRef.current !== position) {
          return;
        }
        searchRef.current = null;
        setSearching(null);
        if (!uci) return;
        const move = uciToMove(uci);
        const next = new Chess(position);
        let played: Move | undefined;
        try {
          played = move ? next.move(move) : undefined;
        } catch {
          played = undefined;
        }
        if (!played) return;
        fenRef.current = next.fen();
        setPositions((prev) => [...prev, next.fen()]);
        setMoves((prev) => [
          ...prev,
          { san: played.san, from: played.from, to: played.to },
        ]);
      })
      .catch(() => {
        if (searchRef.current === position) {
          searchRef.current = null;
          setSearching(null);
        }
      });
  };

  const engineToMove = (g: Chess): boolean =>
    opponent === 'engine' && !g.isGameOver() && g.turn() === engineColor;

  const newGame = () => {
    const color: Color =
      side === 'random' ? (Math.random() < 0.5 ? 'w' : 'b') : side;
    cancelSearch();
    fenRef.current = START_FEN;
    setPositions([START_FEN]);
    setMoves([]);
    setPlayerColor(color);
    setOrientation(color);
    setInput('');
    setError('');
    setNotice('');
    // Stockfish has White when the player chose Black — it opens the game.
    if (opponent === 'engine' && color === 'b') {
      requestEngine(START_FEN);
    }
  };

  const playMove = (event: FormEvent) => {
    event.preventDefault();
    if (engineTurn || thinking) return;
    const text = input.trim();
    if (!text) return;
    const next = new Chess(fen);
    let move: Move | undefined;
    try {
      move = next.move(text);
    } catch {
      move = undefined;
    }
    if (!move) {
      setError(`Illegal move: ${text}`);
      return;
    }
    fenRef.current = next.fen();
    setPositions((prev) => [...prev, next.fen()]);
    setMoves((prev) => [
      ...prev,
      { san: move.san, from: move.from, to: move.to },
    ]);
    setInput('');
    setError('');
    if (engineToMove(next)) {
      requestEngine(next.fen());
    }
  };

  const undo = () => {
    if (positions.length <= 1) return;
    const nextPositions = positions.slice(0, -1);
    const nextFen = nextPositions[nextPositions.length - 1];
    cancelSearch();
    fenRef.current = nextFen;
    setPositions(nextPositions);
    setMoves((prev) => prev.slice(0, -1));
    setError('');
    const g = new Chess(nextFen);
    if (engineToMove(g)) {
      requestEngine(nextFen);
    }
  };

  const copyPgn = async () => {
    try {
      await navigator.clipboard.writeText(game.pgn());
      setNotice('PGN copied to clipboard.');
    } catch {
      setNotice('Could not copy PGN.');
    }
  };

  const pairs: [string, string | undefined][] = [];
  for (let i = 0; i < moves.length; i += 2) {
    pairs.push([moves[i].san, moves[i + 1]?.san]);
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,560px)_1fr]">
      <div className="flex flex-col items-center gap-3">
        <Chessboard
          squares={squares}
          revealed={revealed}
          showCoordinates={coordinates}
        />
        <p className="text-base-content/60 text-sm font-semibold">{status()}</p>
      </div>

      <div className="flex flex-col gap-4">
        <form
          onSubmit={playMove}
          className="border-base-300 bg-base-100 flex gap-2 rounded-xl border p-3">
          <input
            value={input}
            onChange={(event) => setInput(event.target.value)}
            placeholder={engineTurn ? 'Stockfish to move…' : 'e2e4 or Nf3'}
            aria-label="Move"
            autoComplete="off"
            spellCheck={false}
            disabled={engineTurn}
            className="input input-bordered w-full font-mono"
          />
          <button
            type="submit"
            className="btn btn-primary"
            disabled={engineTurn}>
            Play
          </button>
        </form>
        {error && <p className="text-error text-sm font-semibold">{error}</p>}
        {notice && <p className="text-base-content/60 text-sm">{notice}</p>}

        <div className="flex flex-wrap gap-2">
          <select
            value={side}
            onChange={(event) =>
              setSide(event.target.value as 'w' | 'b' | 'random')
            }
            aria-label="Your side"
            className="select select-bordered select-sm">
            <option value="w">Play White</option>
            <option value="b">Play Black</option>
            <option value="random">Random side</option>
          </select>
          <select
            value={opponent}
            onChange={(event) => {
              const next = event.target.value as Opponent;
              setOpponent(next);
              if (next === 'human') {
                cancelSearch();
              } else if (!gameOver && game.turn() === engineColor) {
                requestEngine(fen);
              }
            }}
            aria-label="Opponent"
            className="select select-bordered select-sm">
            <option value="human">vs Human</option>
            <option value="engine">vs Stockfish</option>
          </select>
          {opponent === 'engine' && (
            <select
              value={difficulty}
              onChange={(event) =>
                setDifficulty(event.target.value as Difficulty)
              }
              aria-label="Difficulty"
              className="select select-bordered select-sm">
              <option value="casual">Casual</option>
              <option value="club">Club</option>
              <option value="master">Master</option>
            </select>
          )}
          <button type="button" onClick={newGame} className="btn btn-sm">
            <PiTrash aria-hidden="true" /> New game
          </button>
          <button
            type="button"
            onClick={undo}
            disabled={positions.length <= 1}
            className="btn btn-sm">
            Undo
          </button>
          <button
            type="button"
            onClick={() => setOrientation((o) => (o === 'w' ? 'b' : 'w'))}
            className="btn btn-sm">
            <PiArrowsLeftRight aria-hidden="true" /> Flip
          </button>
          <button
            type="button"
            onClick={() => setRevealed((r) => !r)}
            className={`btn btn-sm ${revealed ? 'btn-outline' : 'btn-neutral'}`}>
            {revealed ? (
              <>
                <PiEyeSlash aria-hidden="true" /> Blindfold
              </>
            ) : (
              <>
                <PiEye aria-hidden="true" /> Reveal board
              </>
            )}
          </button>
          <button
            type="button"
            onClick={() => setCoordinates((c) => !c)}
            className={`btn btn-sm ${coordinates ? 'btn-neutral' : 'btn-outline'}`}>
            Coordinates
          </button>
          <button
            type="button"
            onClick={copyPgn}
            disabled={moves.length === 0}
            className="btn btn-sm">
            <PiCopy aria-hidden="true" /> PGN
          </button>
        </div>

        <div className="border-base-300 bg-base-100 rounded-xl border">
          <div className="border-base-300 flex items-center justify-between border-b px-4 py-2">
            <h2 className="m-0 text-sm font-bold">Moves</h2>
            <span className="text-base-content/50 text-xs">
              SAN or UCI ·{' '}
              {opponent === 'engine'
                ? `you play ${playerColor === 'w' ? 'White' : 'Black'}, Stockfish plays the other side`
                : 'you play both sides'}
            </span>
          </div>
          <ol className="max-h-72 overflow-y-auto p-3 font-mono text-sm">
            {pairs.length === 0 && (
              <li className="text-base-content/50">
                Enter a move to start — e.g. <code>e2e4</code>, <code>Nf3</code>
                , <code>O-O</code>.
              </li>
            )}
            {pairs.map(([white, black], index) => (
              <li key={index} className="flex gap-3 py-0.5">
                <span className="text-base-content/40 w-8 shrink-0">
                  {index + 1}.
                </span>
                <span className="w-20">{white}</span>
                <span>{black ?? ''}</span>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </div>
  );
};

export default BlindChessApp;
