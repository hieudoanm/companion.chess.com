"""ONNX inference wrapper — load a bot and rank/evaluate positions."""

from pathlib import Path

import chess
import numpy as np
import onnxruntime as ort

from .features import (
    board_to_planes,
    index_to_move,
    legal_mask,
)


class OnnxPolicy:
    """Runs an exported PolicyValueNet via onnxruntime.

    The ONNX graph outputs ``(probs, value)`` — probs are masked move
    probabilities, value is the side-to-move expected score in [-1, 1].
    """

    def __init__(self, model_path: str | Path):
        self.session = ort.InferenceSession(str(model_path))

    def evaluate(self, board: chess.Board) -> tuple[np.ndarray, float]:
        """(masked move probabilities, side-to-move value) for a position."""
        x = board_to_planes(board)[None, :, :, :].astype(np.float32)
        mask = legal_mask(board)[None, :].astype(np.float32)
        probs, value = self.session.run(
            None, {"planes": x, "mask": mask}
        )
        return probs[0], float(value[0])

    def probs(self, board: chess.Board) -> np.ndarray:
        return self.evaluate(board)[0]

    def value(self, board: chess.Board) -> float:
        """Side-to-move expected score in [-1, 1] (positive = good for stm)."""
        return self.evaluate(board)[1]

    def top_moves(
        self, board: chess.Board, k: int = 5
    ) -> list[tuple[chess.Move, float]]:
        """Top-k legal moves by model probability."""
        probs = self.probs(board)
        order = np.argsort(probs)[::-1]
        moves = []
        for idx in order:
            move = index_to_move(int(idx))
            if move is None or move not in board.legal_moves:
                continue
            moves.append((move, float(probs[idx])))
            if len(moves) >= k:
                break
        return moves
