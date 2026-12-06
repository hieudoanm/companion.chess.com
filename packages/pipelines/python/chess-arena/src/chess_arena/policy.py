"""ONNX policy+value wrapper with greedy/sampled/search move choice."""

import math
import random
from pathlib import Path

import chess
import numpy as np
import onnxruntime as ort

from .features import board_to_planes, index_to_move, legal_mask


class OnnxPolicy:
    """Runs an exported chess-bot PolicyValueNet via onnxruntime.

    The ONNX graph outputs ``(probs, value)`` — masked move probabilities
    plus a side-to-move expected score in [-1, 1].

    ``search`` controls lookahead when playing greedily:
      0 — pure policy argmax (pure style mimic)
      1 — 1-ply: score each move by -V(child); the value head sees the
          tactics the policy can't
      2 — 2-ply rollout: opponent replies with their top-1 policy move,
          then the value head evaluates the resulting position
    """

    def __init__(
        self,
        model_path: str | Path,
        name: str | None = None,
        search: int = 1,
        policy_weight: float = 0.3,
        value_weight: float = 1.0,
    ):
        self.path = Path(model_path)
        self.name = name or self.path.stem
        self.session = ort.InferenceSession(str(self.path))
        self.search = search
        self.policy_weight = policy_weight
        self.value_weight = value_weight

    def evaluate(self, board: chess.Board) -> tuple[np.ndarray, float]:
        """(masked move probabilities, side-to-move value) for a position."""
        x = board_to_planes(board)[None, :, :, :].astype(np.float32)
        mask = legal_mask(board)[None, :].astype(np.float32)
        probs, value = self.session.run(None, {"planes": x, "mask": mask})
        return probs[0], float(value[0])

    def probs(self, board: chess.Board) -> np.ndarray:
        return self.evaluate(board)[0]

    def _legal_indices(self, board: chess.Board) -> list[int]:
        return [
            i
            for i in np.flatnonzero(legal_mask(board))
            if index_to_move(int(i)) in board.legal_moves
        ]

    def _score(
        self, board: chess.Board, idx: int, prob: float
    ) -> float:
        """Search-aware score for one legal move index."""
        move = index_to_move(idx)
        if move is None:
            return -1e9
        log_prior = self.policy_weight * math.log(max(prob, 1e-12))
        if self.search <= 0:
            return log_prior
        board.push(move)
        try:
            if self.search == 1:
                _, child_v = self.evaluate(board)
                # child stm = opponent -> negate to our perspective
                return -self.value_weight * child_v + log_prior
            # search == 2: opponent replies with their top-1 policy move
            opp_probs, _ = self.evaluate(board)
            opp_idx = self._legal_indices(board)
            if not opp_idx:
                _, v = self.evaluate(board)
                return self.value_weight * v + log_prior
            best = max(opp_idx, key=lambda i: opp_probs[i])
            reply = index_to_move(best)
            if reply is not None and reply in board.legal_moves:
                board.push(reply)
                _, v = self.evaluate(board)
                board.pop()
                # stm = us again -> v is already our expected score
                return self.value_weight * v + log_prior
            _, v = self.evaluate(board)
            return -self.value_weight * v + log_prior
        finally:
            board.pop()

    def choose_move(
        self,
        board: chess.Board,
        temperature: float = 0.0,
        rng: random.Random | None = None,
    ) -> chess.Move:
        """Pick a legal move — argmax, softmax sampling, or search-augmented."""
        probs = self.probs(board)
        legal = [(i, float(probs[i])) for i in self._legal_indices(board)]
        if not legal:
            raise ValueError("no legal moves")
        if self.search > 0:
            scores = [self._score(board, i, p) for i, p in legal]
        else:
            scores = [math.log(max(p, 1e-12)) for _, p in legal]
        if temperature and temperature > 0:
            rng = rng or random
            scores = np.asarray(scores, dtype=np.float64) / temperature
            scores -= scores.max()
            weights = np.exp(scores)
            weights /= weights.sum()
            idx = int(np.searchsorted(np.cumsum(weights), rng.random()))
            idx = min(idx, len(legal) - 1)
            return index_to_move(legal[idx][0]) or board.legal_moves[0]
        best = int(np.argmax(scores))
        return index_to_move(legal[best][0]) or board.legal_moves[0]
