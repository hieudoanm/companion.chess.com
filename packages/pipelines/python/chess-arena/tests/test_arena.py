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


def _fake_onnx_policy(sims=20, search=0, reply_k=1):
    """OnnxPolicy without a real session — stubbed evaluate()."""
    import numpy as np

    from chess_arena.policy import OnnxPolicy

    p = OnnxPolicy.__new__(OnnxPolicy)
    p.name = "fake"
    p.search = search
    p.policy_weight = 0.3
    p.value_weight = 1.0
    p.mcts_sims = sims
    p.mcts_c_puct = 1.5
    p.reply_k = reply_k

    def evaluate(board):
        probs = np.full(POLICY_DIM, 1.0 / POLICY_DIM, dtype=np.float32)
        return probs, 0.1 if board.turn == chess.WHITE else -0.1

    p.evaluate = evaluate
    return p


def test_mcts_returns_legal_move_and_visits():
    p = _fake_onnx_policy(sims=30)
    board = chess.Board()
    children = p._mcts(board)
    assert children, "root should have children after sims"
    assert sum(c.N for c in children.values()) == 29  # first sim expands root
    move = p.choose_move(board, temperature=0.0, rng=random.Random(0))
    assert move in board.legal_moves


def test_mcts_terminal_safe():
    p = _fake_onnx_policy(sims=10)
    board = chess.Board("7k/8/8/8/8/8/8/K6R w - - 0 1")
    move = p.choose_move(board, temperature=0.0, rng=random.Random(0))
    assert move in board.legal_moves


def test_search2_reply_k():
    p = _fake_onnx_policy(sims=0, search=2, reply_k=3)
    board = chess.Board()
    move = p.choose_move(board, temperature=0.0, rng=random.Random(0))
    assert move in board.legal_moves


def test_opening_book_drives_known_lines(tmp_path):
    import chess

    from chess_arena.book import OpeningBook
    from chess_arena.game import play_game

    tsv = tmp_path / "mini.tsv"
    tsv.write_text(
        "eco\tname\tpgn\n"
        "C20\tKings Pawn\t1. e4 e5 2. Nf3 Nc6 3. Bb5\n"
        "C50\tGiuoco\t1. e4 e5 2. Nf3 Nc6 3. Bc4\n"
        "D00\tQGD\t1. d4 d5\n"
    )
    book = OpeningBook(tsv)
    board = chess.Board()
    assert book.move(board).uci() == "e2e4"
    board.push_uci("e2e4")
    board.push_uci("d7d5")  # off every book line
    assert book.move(board) is None

    game = play_game(
        FirstPolicy("a"), RandomPolicy("b"), max_plies=20, seed=0, book=book
    )
    assert int(game.headers["BookMoves"]) >= 2  # e4 + reply at least

    # weighted sampling: different seeds should eventually diverge
    openings = set()
    for seed in range(30):
        g = play_game(
            FirstPolicy("a"), RandomPolicy("b"),
            max_plies=4, seed=seed, book=book,
        )
        openings.add(list(g.mainline_moves())[0].uci())
    assert "d2d4" in openings  # QGD line reachable via sampling
