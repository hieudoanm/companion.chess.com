"""ONNX inference wrapper — load a bot and rank moves for a position."""

from pathlib import Path

import chess
import numpy as np
import onnxruntime as ort

from .features import (
    board_to_features,
    index_to_move,
    legal_mask,
)


class OnnxPolicy:
    """Runs an exported PolicyNet via onnxruntime."""

    def __init__(self, model_path: str | Path):
        self.session = ort.InferenceSession(str(model_path))

    def probs(self, board: chess.Board) -> np.ndarray:
        """Masked move probabilities for the side to move."""
        x = board_to_features(board)[None, :].astype(np.float32)
        mask = legal_mask(board)[None, :].astype(np.float32)
        out = self.session.run(None, {"features": x, "mask": mask})[0]
        return out[0]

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
