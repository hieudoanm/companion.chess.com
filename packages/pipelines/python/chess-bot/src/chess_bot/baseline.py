"""Statistical baselines — 'what would this player usually play here?'

Three reference models evaluated on held-out games before/alongside the
neural net, per the imitation-learning spec:

- ``GlobalMove`` — the player's single most frequent move overall
- ``ExactPosition`` — most frequent move seen in an identical FEN
- ``OpeningBook`` — n-gram over the game's move prefix (first
  ``OPENING_PLIES`` plies), most frequent continuation

Each ``predict`` returns a UCI string or ``None`` when it has no opinion;
legal-move filtering happens against the actual board.
"""

from collections import Counter

import chess

OPENING_PLIES = 16  # first 8 full moves


def _pos_key(fen: str) -> str:
    """FEN without move counters — same position, different history."""
    return fen.rsplit(" ", 2)[0]


def _legal_uci(board: chess.Board, counts: Counter) -> str | None:
    """Most frequent UCI in ``counts`` that is legal in ``board``."""
    legal = board.legal_moves
    for uci, _n in counts.most_common():
        try:
            move = chess.Move.from_uci(uci)
        except ValueError:
            continue
        if move in legal:
            return uci
    return None


class GlobalMove:
    name = "global-move"

    def __init__(self) -> None:
        self.counts: Counter = Counter()

    def fit(self, groups) -> None:
        for _gid, positions, _ucis in groups:
            for _fen, uci, _score, _ply in positions:
                self.counts[uci] += 1

    def predict(self, board: chess.Board, _ply: int, _prefix) -> str | None:
        return _legal_uci(board, self.counts)


class ExactPosition:
    name = "exact-position"

    def __init__(self) -> None:
        self.counts: dict[str, Counter] = {}

    def fit(self, groups) -> None:
        for _gid, positions, _ucis in groups:
            for fen, uci, _score, _ply in positions:
                self.counts.setdefault(_pos_key(fen), Counter())[uci] += 1

    def predict(self, board: chess.Board, _ply: int, _prefix) -> str | None:
        key = _pos_key(board.fen())
        return _legal_uci(board, self.counts.get(key, Counter()))


class OpeningBook:
    name = "opening-book"

    def __init__(self, plies: int = OPENING_PLIES) -> None:
        self.plies = plies
        self.counts: dict[tuple[str, ...], Counter] = {}

    def fit(self, groups) -> None:
        for _gid, positions, ucis in groups:
            for _fen, uci, _score, ply in positions:
                if ply >= self.plies:
                    continue
                key = tuple(ucis[:ply])
                self.counts.setdefault(key, Counter())[uci] += 1

    def predict(self, board: chess.Board, ply: int, prefix) -> str | None:
        if ply >= self.plies:
            return None
        return _legal_uci(board, self.counts.get(tuple(prefix[:ply]), Counter()))


def evaluate_baselines(baselines: list, test_groups) -> list[dict]:
    """Score each baseline on held-out game groups.

    Returns one row per baseline: positions seen, coverage (fraction with
    a legal prediction), and top-1 agreement over ALL positions
    (unpredicted positions count as misses).
    """
    n = 0
    hits = [0] * len(baselines)
    covered = [0] * len(baselines)
    for _gid, positions, ucis in test_groups:
        for fen, uci, _score, ply in positions:
            board = chess.Board(fen)
            n += 1
            for i, model in enumerate(baselines):
                pred = model.predict(board, ply, ucis)
                if pred is None:
                    continue
                covered[i] += 1
                if pred == uci:
                    hits[i] += 1
    return [
        {
            "model": m.name,
            "positions": n,
            "coverage": c / max(n, 1),
            "top1": h / max(n, 1),
        }
        for m, h, c in zip(baselines, hits, covered)
    ]
