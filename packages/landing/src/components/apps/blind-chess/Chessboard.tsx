import type { FC } from 'react';
import type { DisplaySquare } from './shared';
import { pieceGlyph } from './shared';

interface ChessboardProps {
  squares: DisplaySquare[];
  revealed: boolean;
  showCoordinates: boolean;
}

const cellClass = (square: DisplaySquare): string => {
  const base = square.light ? 'bg-[#f0d9b5]' : 'bg-[#b58863]';
  if (square.check) return `${base} ring-4 ring-inset ring-red-500`;
  if (square.lastMove) return `${base} ring-4 ring-inset ring-yellow-400/70`;
  return base;
};

const Chessboard: FC<ChessboardProps> = ({
  squares,
  revealed,
  showCoordinates,
}) => (
  <div className="border-base-300 bg-base-100 w-full max-w-[560px] overflow-hidden rounded-xl border shadow-lg">
    <div className="grid aspect-square w-full grid-cols-8">
      {squares.map((square) => {
        const rank = square.square[1];
        const file = square.square[0];
        const isEdgeRank = rank === '1' || rank === '8';
        const isEdgeFile = file === 'a' || file === 'h';
        return (
          <div
            key={square.square}
            className={`relative flex items-center justify-center ${cellClass(square)}`}>
            {revealed && square.piece && (
              <span
                className={`text-3xl leading-none sm:text-4xl ${
                  square.piece.color === 'w'
                    ? 'text-white drop-shadow-[0_1px_1px_rgba(0,0,0,0.6)]'
                    : 'text-neutral-900 drop-shadow-[0_1px_1px_rgba(255,255,255,0.35)]'
                }`}>
                {pieceGlyph(square.piece)}
              </span>
            )}
            {showCoordinates && (
              <>
                {isEdgeRank && (
                  <span className="text-base-content/70 absolute top-0.5 left-1 text-[10px] font-semibold">
                    {rank}
                  </span>
                )}
                {isEdgeFile && (
                  <span className="text-base-content/70 absolute right-1 bottom-0.5 text-[10px] font-semibold">
                    {file}
                  </span>
                )}
              </>
            )}
          </div>
        );
      })}
    </div>
  </div>
);

export default Chessboard;
