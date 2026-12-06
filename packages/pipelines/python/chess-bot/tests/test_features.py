import chess
import numpy as np
import pytest

from chess_bot.features import (
    FEATURE_DIM,
    POLICY_DIM,
    QUIET_DIM,
    board_to_features,
    index_to_move,
    legal_mask,
    masked_policy,
    move_to_index,
)

STARTPOS = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1"


def test_feature_dim_and_values():
    x = board_to_features(chess.Board(STARTPOS))
    assert x.shape == (FEATURE_DIM,)
    assert x.dtype == np.float32
    # 32 pieces + stm(0=white) + 4 castling + fullmove/100 (1/100)
    assert x.sum() == pytest.approx(36.01)
    assert x[768] == 0.0  # white to move


def test_black_to_move_flag():
    board = chess.Board(STARTPOS)
    board.push_san("e4")
    x = board_to_features(board)
    assert x[768] == 1.0


def test_move_index_roundtrip_quiet():
    board = chess.Board(STARTPOS)
    move = chess.Move.from_uci("e2e4")
    idx = move_to_index(move)
    assert idx == chess.E2 * 64 + chess.E4
    assert index_to_move(idx) == move


def test_move_index_roundtrip_promotion():
    board = chess.Board("8/P6k/8/8/8/8/8/K7 w - - 0 1")
    move = chess.Move.from_uci("a7a8q")
    idx = move_to_index(move)
    assert idx is not None and idx >= QUIET_DIM
    assert index_to_move(idx) == move


def test_promotion_from_other_square_rejected():
    # a3 (sq 16) is not a promotion-source square in our encoding
    assert move_to_index(chess.Move.from_uci("a3a8q")) is None


def test_index_to_move_bounds():
    assert index_to_move(-1) is None
    assert index_to_move(POLICY_DIM) is None
    assert index_to_move(POLICY_DIM - 1) is not None


def test_legal_mask_covers_legal_moves():
    board = chess.Board(STARTPOS)
    mask = legal_mask(board)
    assert mask.shape == (POLICY_DIM,)
    legal = {
        move_to_index(m) for m in board.legal_moves if move_to_index(m)
    }
    assert set(np.flatnonzero(mask).tolist()) == legal
    assert mask.sum() == 20  # startpos has 20 legal moves


def test_masked_policy_zeros_illegal():
    board = chess.Board(STARTPOS)
    probs = np.random.default_rng(0).random(POLICY_DIM).astype(np.float32)
    out = masked_policy(probs, board)
    assert out.sum() == pytest.approx(1.0)
    illegal = np.flatnonzero(legal_mask(board) == 0)
    assert (out[illegal] == 0).all()
