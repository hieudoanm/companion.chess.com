import pytest

from chess_bot.games import (
    iter_positions,
    parse_time_controls,
    time_control_class,
)

PGN = """\
[Event "Bullet"]
[White "Alice"]
[Black "Bob"]
[Result "1-0"]
[TimeControl "1+0"]

1. e4 e5 2. Nf3 Nc6 1-0

[Event "Blitz"]
[White "Alice"]
[Black "Bob"]
[Result "1/2-1/2"]
[TimeControl "300+0"]

1. d4 d5 2. c4 e6 1/2-1/2

[Event "Rapid"]
[White "Alice"]
[Black "Bob"]
[Result "0-1"]
[TimeControl "600+5"]

1. e4 c5 2. Nf3 d6 0-1

[Event "Daily"]
[White "Alice"]
[Black "Bob"]
[Result "1-0"]
[TimeControl "-"]

1. c4 e5 2. Nc3 Nf6 1-0
"""


@pytest.fixture
def pgn(tmp_path):
    path = tmp_path / "games.pgn"
    path.write_text(PGN)
    return path


def test_time_control_class():
    assert time_control_class("1+0") == "bullet"
    assert time_control_class("179+2") == "bullet"
    assert time_control_class("180+0") == "blitz"
    assert time_control_class("60+0") == "bullet"
    assert time_control_class("300+0") == "blitz"
    assert time_control_class("599+0") == "blitz"
    assert time_control_class("600+5") == "rapid"
    assert time_control_class("3600+0") == "classical"
    assert time_control_class("-") == "correspondence"
    assert time_control_class("") == "correspondence"


def test_parse_time_controls():
    assert parse_time_controls("") is None
    assert parse_time_controls(None) is None
    assert parse_time_controls("blitz,rapid") == {"blitz", "rapid"}
    with pytest.raises(ValueError):
        parse_time_controls("blitz,invalid")
    # classical/correspondence are classified but not selectable
    with pytest.raises(ValueError):
        parse_time_controls("classical")
    with pytest.raises(ValueError):
        parse_time_controls("correspondence")


def test_iter_positions_all(pgn):
    # Alice (White) moves twice per game x 4 games
    assert len(list(iter_positions(pgn, "Alice"))) == 8


def test_iter_positions_filter(pgn):
    blitz = parse_time_controls("blitz")
    rapid = parse_time_controls("rapid")
    assert len(list(iter_positions(pgn, "Alice", time_control=blitz))) == 2
    assert len(list(iter_positions(pgn, "Alice", time_control=rapid))) == 2
    both = parse_time_controls("bullet,rapid")
    assert len(list(iter_positions(pgn, "Alice", time_control=both))) == 4


def test_iter_positions_black_moves_filtered(pgn):
    # Bob (Black) moves twice per game; filter applies regardless of colour
    blitz = parse_time_controls("blitz")
    assert len(list(iter_positions(pgn, "Bob", time_control=blitz))) == 2
    assert len(list(iter_positions(pgn, "Bob"))) == 8


def test_iter_positions_stats(pgn):
    stats = {}
    blitz = parse_time_controls("blitz")
    list(iter_positions(pgn, "Alice", time_control=blitz, stats=stats))
    assert stats == {"games": 4, "used": 1}
