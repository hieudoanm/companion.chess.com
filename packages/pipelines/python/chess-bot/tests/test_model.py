import chess
import numpy as np
import pytest
import torch

from chess_bot.dataset import MoveDataset, game_split, random_split
from chess_bot.features import (
    N_PLANES,
    board_to_planes,
    legal_mask,
)
from chess_bot.games import iter_games, iter_positions, player_color
from chess_bot.model import (
    POLICY_DIM,
    PolicyValueNet,
    ResNetPolicyValueNet,
    evaluate_model,
    export_onnx,
    masked_ce_loss,
)

PGN = """[Event "Test"]
[Site "https://www.chess.com"]
[Date "2024.01.01"]
[White "Alice"]
[Black "Bob"]
[Result "1-0"]

1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 Nf6 5. O-O Be7 6. Re1 b5 7. Bb3 d6 8. c3 O-O 9. h3 Nb8 10. d4 Nbd7 11. c4 c6 12. Nc3 Bb7 13. Bg5 b4 14. Nb1 h6 15. Bh4 Re8 16. Qc2 exd4 17. Nxd4 Nf8 18. Rac1 Ng6 19. Bxg6 fxg6 20. Qd3 Nh5 21. Qh7+ Kf8 22. Ng5 Qf6 23. Qxh6+ Kg8 24. Nf7 Qxf7 25. Qh7+ Kf8 26. Nh6 Qg7 27. Nf7 Qxf7 28. Qh8+ Ke7 29. Qg7+ Kd8 30. Qxf7+ Kc8 31. Qf8+ Kb7 32. Qf5+ Kc7 33. Qf7+ Kd8 34. Qf8+ Kc7 35. Qf5+ Kc8 36. Qf7 1-0

[Event "Test2"]
[White "Bob"]
[Black "Alice"]
[Result "0-1"]

1. e4 e5 2. Nf3 Nc6 3. Bc4 Bc5 4. c3 Nf6 5. d4 exd4 6. cxd4 Bb4+ 7. Nc3 Nxe4 8. O-O Nxc3 9. bxc3 Bxc3 10. Qb3 Bxa1 11. Bxf7+ Kf8 12. Bg5 Ne7 13. Ne5 Bxd4 14. h4 h6 15. Bh4 Kg8 16. Bxe7 Qxe7 17. Qxb7 Bd5 18. Nf7 Rf8 19. Nh6+ Kg7 20. Qg7+ Rxg7 21. hxg7 Kxg7 22. Re1 Qd7 23. Re7+ Kf6 24. Rxf7+ Kg6 25. f4 Qd3 26. Re7 Qxd1+ 27. Kf2 Qd5 28. Re6+ Kf5 29. g4+ Kxg4 30. Re5 Qd2+ 31. Kg1 Qe1+ 32. Kh2 Qxf2+ 33. Kg1 Qg2# 0-1
"""


def test_player_color_match(tmp_path):
    pgn = tmp_path / "g.pgn"
    pgn.write_text(PGN)
    games = list(iter_games(pgn))
    assert player_color(games[0], "alice") == chess.WHITE
    assert player_color(games[1], "BOB") == chess.WHITE  # Bob is White in game 2
    assert player_color(games[1], "alice") == chess.BLACK
    assert player_color(games[0], "carol") is None


def test_iter_positions_filters_player(tmp_path):
    pgn = tmp_path / "g.pgn"
    pgn.write_text(PGN)
    positions = list(iter_positions(pgn, "Alice", limit=10))
    assert len(positions) == 10
    for fen, uci, score in positions:
        board = chess.Board(fen)
        # every yielded move must be legal for the side to move
        assert chess.Move.from_uci(uci) in board.legal_moves
        assert score in (1.0, 0.0, -1.0)


def test_iter_positions_score_is_game_result(tmp_path):
    pgn = tmp_path / "g.pgn"
    pgn.write_text(PGN)
    # iter_positions only yields the player's own turns, so the
    # side-to-move score equals the player's game result:
    # Alice won both games (+1), Bob lost both (-1).
    alice = list(iter_positions(pgn, "Alice"))
    bob = list(iter_positions(pgn, "Bob"))
    assert alice and bob
    assert all(s == 1.0 for _, _, s in alice)
    assert all(s == -1.0 for _, _, s in bob)


VARIANT_PGN = """[Event "960"]
[Site "Chess.com"]
[Date "2024.01.01"]
[White "Alice"]
[Black "Bob"]
[Result "1-0"]
[SetUp "1"]
[FEN "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1 +0+0"]

1. e4 e5 2. Nf3 Nc6 1-0

[Event "Normal"]
[Site "Chess.com"]
[Date "2024.01.01"]
[White "Alice"]
[Black "Bob"]
[Result "1-0"]

1. e4 e5 2. Nf3 1-0
"""


def test_iter_positions_skips_variant_games(tmp_path):
    pgn = tmp_path / "g.pgn"
    pgn.write_text(VARIANT_PGN)
    positions = list(iter_positions(pgn, "Alice"))
    # only the normal game's moves survive (e4, Nf3)
    assert len(positions) == 2
    for fen, _, _ in positions:
        chess.Board(fen)  # must all be parseable


def test_move_dataset_item_shapes(tmp_path):
    pgn = tmp_path / "g.pgn"
    pgn.write_text(PGN)
    positions = list(iter_positions(pgn, "Alice"))[:20]
    ds = MoveDataset(positions)
    x, y, mask, v = ds[0]
    assert x.shape == (N_PLANES, 8, 8)
    assert mask.shape == (POLICY_DIM,)
    assert 0 <= int(y) < POLICY_DIM
    assert -1.0 <= float(v) <= 1.0


def test_board_to_planes_startpos():
    planes = board_to_planes(chess.Board())
    assert planes.shape == (N_PLANES, 8, 8)
    # 32 pieces on piece planes; stm plane 12 stays 0 (white to move)
    assert planes[:12].sum() == 32
    assert planes[12].sum() == 0.0
    # castling KQkq all set -> planes 13-16 all ones
    assert planes[13:17].sum() == 4 * 64


def test_random_split_covers_all():
    positions = [("8/8/8/8/8/8/8/K6k w - - 0 1", "a1a2", 1.0)] * 50
    train, val = random_split(positions, val_frac=0.1, seed=0)
    assert len(train) + len(val) == 50
    assert len(val) == 5


def test_game_split_no_leakage():
    # 10 games x 4 positions each; gids 0-9
    positions = [("fen", "e2e4", 1.0)] * 40
    gids = [g for g in range(10) for _ in range(4)]
    train, val = game_split(positions, gids, val_frac=0.2, seed=0)
    assert len(train) + len(val) == 40
    # 2 of 10 games held out -> 8 positions
    assert len(train.positions) == 32
    assert len(val.positions) == 8


def test_resnet_shapes():
    net = ResNetPolicyValueNet()
    x = torch.randn(2, N_PLANES, 8, 8)
    mask = torch.zeros(2, POLICY_DIM)
    mask[:, :10] = 1.0
    probs, value = net(x, mask)
    assert probs.shape == (2, POLICY_DIM)
    assert value.shape == (2,)
    assert torch.allclose(probs.sum(dim=-1), torch.ones(2), atol=1e-5)


def test_evaluate_model_metrics(tmp_path):
    pgn = tmp_path / "g.pgn"
    pgn.write_text(PGN)
    positions = list(iter_positions(pgn, "Alice"))
    ds = MoveDataset(positions)
    metrics = evaluate_model(PolicyValueNet(), ds, device="cpu", batch_size=8)
    assert metrics["n"] == len(positions)
    for key in ("top1", "top3", "top5", "ce"):
        assert key in metrics
    assert 0.0 <= metrics["top1"] <= metrics["top3"] <= metrics["top5"] <= 1.0
    assert metrics["ce"] > 0


def test_policy_value_net_shapes():
    net = PolicyValueNet()
    x = torch.randn(4, N_PLANES, 8, 8)
    mask = torch.zeros(4, POLICY_DIM)
    mask[:, :20] = 1.0
    probs, value = net(x, mask)
    assert probs.shape == (4, POLICY_DIM)
    assert value.shape == (4,)
    assert torch.allclose(probs.sum(dim=-1), torch.ones(4), atol=1e-5)
    assert (probs[:, 20:] < 1e-6).all()
    assert (value.abs() <= 1.0).all()


def test_masked_ce_loss_finite():
    logits = torch.randn(8, POLICY_DIM)
    target = torch.randint(0, 100, (8,))
    mask = torch.zeros(8, POLICY_DIM)
    mask[:, :100] = 1.0
    loss = masked_ce_loss(logits, target, mask)
    assert torch.isfinite(loss)


def test_export_onnx_roundtrip(tmp_path):
    onnxruntime = pytest.importorskip("onnxruntime")
    net = PolicyValueNet().eval()
    path = tmp_path / "bot.onnx"
    export_onnx(net, str(path))
    import onnx

    model = onnx.load(str(path))
    onnx.checker.check_model(model)
    sess = onnxruntime.InferenceSession(str(path))
    board = chess.Board()
    x = board_to_planes(board)[None].astype(np.float32)
    m = legal_mask(board)[None].astype(np.float32)
    probs, value = sess.run(None, {"planes": x, "mask": m})
    assert probs.shape == (1, POLICY_DIM)
    assert value.shape == (1,)
    # export is a single self-contained file — no external weights
    assert not (tmp_path / "bot.onnx.data").exists()
    probs = probs[0]
    assert probs.sum() == pytest.approx(1.0, abs=1e-4)
    assert probs[legal_mask(board) == 0].max() < 1e-6
