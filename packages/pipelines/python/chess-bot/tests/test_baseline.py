import chess

from chess_bot.baseline import (
    ExactPosition,
    GlobalMove,
    OpeningBook,
    evaluate_baselines,
)
from chess_bot.games import iter_position_groups

PGN = """\
[Event "Bullet"]
[White "Alice"]
[Black "Bob"]
[Result "1-0"]
[TimeControl "1+0"]

1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 1-0

[Event "Bullet"]
[White "Bob"]
[Black "Alice"]
[Result "0-1"]
[TimeControl "1+0"]

1. d4 d5 2. c4 e6 3. Nc3 Nf6 0-1

[Event "Bullet"]
[White "Alice"]
[Black "Bob"]
[Result "1/2-1/2"]
[TimeControl "1+0"]

1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 4. Ba4 Nf6 1/2-1/2
"""


def _groups(pgn, player="Alice"):
    return list(iter_position_groups(pgn, player))


def test_global_move_picks_most_frequent(tmp_path):
    pgn = tmp_path / "g.pgn"
    pgn.write_text(PGN)
    groups = _groups(pgn)
    model = GlobalMove()
    model.fit(groups)
    # Alice's most common move across these games
    assert model.counts.most_common(1)[0][0] in {"e2e4", "g1f3", "f1b5"}
    board = chess.Board()
    pred = model.predict(board, 0, [])
    assert pred in {"e2e4", "g1f3", "f1b5"}


def test_exact_position_hit_and_miss(tmp_path):
    pgn = tmp_path / "g.pgn"
    pgn.write_text(PGN)
    groups = _groups(pgn)
    train, test = groups[:2], groups[2:]
    model = ExactPosition()
    model.fit(train)
    # startpos was seen in game 1 -> predicts Alice's actual e2e4
    board = chess.Board()
    assert model.predict(board, 0, []) == "e2e4"
    # a FEN never seen (Sicilian — not in the fixture games) -> no prediction
    unseen = chess.Board("rnbqkbnr/pp1ppppp/8/2p5/4P3/8/PPPP1PPP/RNBQKBNR w KQkq c6 0 2")
    assert model.predict(unseen, 2, []) is None


def test_opening_book_prefix(tmp_path):
    pgn = tmp_path / "g.pgn"
    pgn.write_text(PGN)
    groups = _groups(pgn)
    model = OpeningBook()
    model.fit(groups)
    # after 1.e4 e5 (prefix len 2) Alice played Nf3 in both e4 games
    board = chess.Board("rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq e6 0 2")
    assert model.predict(board, 2, ["e2e4", "e7e5"]) == "g1f3"
    # beyond opening horizon -> abstains
    assert model.predict(board, 20, ["e2e4"] * 20) is None


def test_evaluate_baselines_metrics(tmp_path):
    pgn = tmp_path / "g.pgn"
    pgn.write_text(PGN)
    groups = _groups(pgn)
    train, test = groups[:2], groups[2:]
    models = [GlobalMove(), ExactPosition(), OpeningBook()]
    for m in models:
        m.fit(train)
    rows = evaluate_baselines(models, test)
    assert len(rows) == 3
    for r in rows:
        assert r["positions"] > 0
        assert 0.0 <= r["coverage"] <= 1.0
        assert 0.0 <= r["top1"] <= 1.0
