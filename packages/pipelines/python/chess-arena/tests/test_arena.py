import random

import chess
import pytest

from chess_arena.game import play_game
from chess_arena.features import (
    FEATURE_DIM,
    POLICY_DIM,
    board_to_features,
    index_to_move,
    legal_mask,
    move_to_index,
)


class RandomPolicy:
    def __init__(self, name="rand"):
        self.name = name

    def choose_move(self, board, temperature=0.0, rng=None):
        rng = rng or random
        return rng.choice(list(board.legal_moves))


class FirstPolicy:
    """Always picks the first legal move — deterministic."""

    def __init__(self, name="first"):
        self.name = name

    def choose_move(self, board, temperature=0.0, rng=None):
        return next(iter(board.legal_moves))


def test_play_game_completes():
    game = play_game(RandomPolicy("a"), RandomPolicy("b"), max_plies=200, seed=1)
    assert game.headers["Result"] in {"1-0", "0-1", "1/2-1/2"}
    assert game.headers["White"] == "a"
    assert game.headers["Black"] == "b"
    # PGN round-trips through python-chess
    reparsed = chess.pgn.read_game(__import__("io").StringIO(str(game)))
    assert reparsed is not None
    assert len(list(reparsed.mainline_moves())) > 0


def test_move_limit_draw():
    game = play_game(
        FirstPolicy("a"), FirstPolicy("b"), max_plies=10, seed=0
    )
    assert game.headers["Result"] == "1/2-1/2"
    assert game.headers["Termination"] == "move-limit"


def test_feature_contract_matches_chess_bot():
    # encoding contract shared with chess-bot exports — pinned values
    board = chess.Board()
    x = board_to_features(board)
    assert x.shape == (FEATURE_DIM,)
    assert x[768] == 0.0  # white to move
    mask = legal_mask(board)
    assert mask.shape == (POLICY_DIM,)
    assert mask.sum() == 20


def test_move_index_roundtrip():
    move = chess.Move.from_uci("e2e4")
    assert index_to_move(move_to_index(move)) == move


def test_render_pgn_to_gif(tmp_path):
    pytest.importorskip("PIL")
    pgn = tmp_path / "g.pgn"
    pgn.write_text(
        '[Event "t"]\n[White "a"]\n[Black "b"]\n[Result "1-0"]\n\n'
        "1. f3 e5 2. g4 Qh4# 1-0\n"
    )
    out = tmp_path / "g.gif"
    from chess_arena import render

    path = render.game_to_gif(pgn, out, size=200, delay_ms=50)
    assert path.exists() and path.stat().st_size > 1000
    from PIL import Image

    im = Image.open(path)
    assert im.n_frames >= 5  # startpos + 4 plies
