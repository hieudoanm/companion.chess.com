"""ONNX policy+value wrapper with greedy/sampled/search/MCTS move choice."""

import math
import random
from pathlib import Path

import chess
import numpy as np
import onnxruntime as ort

from .features import board_to_planes, index_to_move, legal_mask


class _Node:
    """MCTS node — visit count, value sum (stm perspective), children."""

    __slots__ = ("N", "W", "move", "prior", "children")

    def __init__(self) -> None:
        self.N = 0
        self.W = 0.0
        self.move: chess.Move | None = None
        self.prior = 0.0
        self.children: dict[int, _Node] = {}

    @property
    def Q(self) -> float:
        return self.W / self.N if self.N else 0.0


class OnnxPolicy:
    """Runs an exported chess-bot PolicyValueNet via onnxruntime.

    The ONNX graph outputs ``(probs, value)`` — masked move probabilities
    plus a side-to-move expected score in [-1, 1].

    ``search`` controls lookahead when playing greedily:
      0 — pure policy argmax (pure style mimic)
      1 — 1-ply: score each move by -V(child); the value head sees the
          tactics the policy can't
      2 — 2-ply rollout: opponent replies with their top-``reply_k``
          policy moves (worst-case for us), then the value head
          evaluates the resulting position

    ``mcts_sims`` > 0 runs PUCT Monte-Carlo search instead — the policy
    supplies move priors, the value head evaluates leaves. This is the
    AlphaZero recipe the two-head export was built for.
    """

    def __init__(
        self,
        model_path: str | Path,
        name: str | None = None,
        search: int = 1,
        policy_weight: float = 0.3,
        value_weight: float = 1.0,
        mcts_sims: int = 0,
        mcts_c_puct: float = 1.5,
        reply_k: int = 1,
    ):
        self.path = Path(model_path)
        self.name = name or self.path.stem
        self.session = ort.InferenceSession(str(self.path))
        self.search = search
        self.policy_weight = policy_weight
        self.value_weight = value_weight
        self.mcts_sims = mcts_sims
        self.mcts_c_puct = mcts_c_puct
        self.reply_k = reply_k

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
            # search == 2: opponent replies with their top-``reply_k``
            # policy moves; a rational opponent picks the worst for us
            opp_probs, _ = self.evaluate(board)
            opp_idx = self._legal_indices(board)
            if not opp_idx:
                _, v = self.evaluate(board)
                return self.value_weight * v + log_prior
            opp_idx.sort(key=lambda i: opp_probs[i], reverse=True)
            replies = opp_idx[: self.reply_k]
            worst = float("inf")
            for i in replies:
                reply = index_to_move(i)
                if reply is not None and reply in board.legal_moves:
                    board.push(reply)
                    _, v = self.evaluate(board)
                    board.pop()
                    # stm = us again -> v is already our expected score
                    worst = min(worst, v)
            if worst == float("inf"):
                _, worst = self.evaluate(board)
                return -self.value_weight * worst + log_prior
            return self.value_weight * worst + log_prior
        finally:
            board.pop()

    # ------------------------------------------------------------------
    # PUCT Monte-Carlo tree search
    # ------------------------------------------------------------------

    def _mcts_expand(self, node: _Node, board: chess.Board) -> float:
        """One ONNX eval -> child nodes for every legal move; returns value."""
        probs, v = self.evaluate(board)
        mask = legal_mask(board)
        for idx in np.flatnonzero(mask > 0.5):
            move = index_to_move(int(idx))
            if move is not None and move in board.legal_moves:
                child = _Node()
                child.move = move
                child.prior = float(probs[idx])
                node.children[int(idx)] = child
        return v

    @staticmethod
    def _mcts_leaf_value(board: chess.Board) -> float:
        """Terminal value in [-1, 1] for the side to move."""
        result = board.result(claim_draw=True)
        if result == "1/2-1/2":
            return 0.0
        white_won = result == "1-0"
        stm_white = board.turn == chess.WHITE
        won = white_won == stm_white
        return 1.0 if won else -1.0

    def _mcts(self, board: chess.Board) -> dict[int, _Node]:
        """PUCT search; returns root children with visit counts."""
        root = _Node()

        for _sim in range(self.mcts_sims):
            work = board.copy()
            # selection — descend while the node has children
            node = root
            path = [root]
            while node.children:
                n_parent = node.N
                best_idx = max(
                    node.children,
                    key=lambda i: -(node.children[i].Q)
                    + self.mcts_c_puct
                    * node.children[i].prior
                    * math.sqrt(max(n_parent, 1))
                    / (1 + node.children[i].N),
                )
                node = node.children[best_idx]
                assert node.move is not None
                work.push(node.move)
                path.append(node)

            leaf_board = work.copy()
            leaf = node

            # expansion + evaluation at the leaf
            if leaf_board.is_game_over(claim_draw=True):
                v = self._mcts_leaf_value(leaf_board)
            else:
                v = self._mcts_expand(leaf, leaf_board)

            # backup — v is for the leaf's stm; negate per ancestor
            for n in reversed(path):
                n.N += 1
                n.W += v
                v = -v

        return root.children

    def choose_move(
        self,
        board: chess.Board,
        temperature: float = 0.0,
        rng: random.Random | None = None,
    ) -> chess.Move:
        """Pick a legal move — argmax, softmax sampling, search, or MCTS."""
        if self.mcts_sims > 0:
            children = self._mcts(board)
            if children:
                rng = rng or random
                if temperature and temperature > 0:
                    # sample root moves proportional to visit counts^(1/T)
                    visits = np.array(
                        [c.N for c in children.values()], dtype=np.float64
                    )
                    weights = visits ** (1.0 / temperature)
                    weights /= weights.sum()
                    pick = int(np.searchsorted(np.cumsum(weights), rng.random()))
                    idx = list(children)[min(pick, len(children) - 1)]
                else:
                    idx = max(children, key=lambda i: children[i].N)
                return index_to_move(idx) or next(iter(board.legal_moves))
            # empty tree (terminal/degenerate) — fall through to greedy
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
            return index_to_move(legal[idx][0]) or next(iter(board.legal_moves))
        best = int(np.argmax(scores))
        return index_to_move(legal[best][0]) or next(iter(board.legal_moves))
