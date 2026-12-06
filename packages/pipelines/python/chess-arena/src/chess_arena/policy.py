"""ONNX policy wrapper with greedy/sampled move choice."""

import random
from pathlib import Path

import chess
import numpy as np
import onnxruntime as ort

from .features import board_to_features, index_to_move, legal_mask


class OnnxPolicy:
    """Runs an exported chess-bot PolicyNet via onnxruntime."""

    def __init__(self, model_path: str | Path, name: str | None = None):
        self.path = Path(model_path)
        self.name = name or self.path.stem
        self.session = ort.InferenceSession(str(self.path))

    def probs(self, board: chess.Board) -> np.ndarray:
        """Masked move probabilities for the side to move."""
        x = board_to_features(board)[None, :].astype(np.float32)
        mask = legal_mask(board)[None, :].astype(np.float32)
        out = self.session.run(None, {"features": x, "mask": mask})[0]
        return out[0]

    def choose_move(
        self,
        board: chess.Board,
        temperature: float = 0.0,
        rng: random.Random | None = None,
    ) -> chess.Move:
        """Pick a legal move — argmax, or softmax sampling if temperature > 0."""
        probs = self.probs(board)
        legal = [
            (i, float(probs[i]))
            for i in np.flatnonzero(legal_mask(board))
        ]
        if not legal:
            raise ValueError("no legal moves")
        if temperature and temperature > 0:
            rng = rng or random
            # softmax(log p / T) over legal moves
            logp = np.log(
                np.maximum(np.array([p for _, p in legal]), 1e-12)
            ) / temperature
            logp -= logp.max()
            weights = np.exp(logp)
            weights /= weights.sum()
            idx = int(np.searchsorted(np.cumsum(weights), rng.random()))
            idx = min(idx, len(legal) - 1)
            return index_to_move(legal[idx][0]) or board.legal_moves[0]
        best = max(legal, key=lambda t: t[1])
        return index_to_move(best[0]) or board.legal_moves[0]
