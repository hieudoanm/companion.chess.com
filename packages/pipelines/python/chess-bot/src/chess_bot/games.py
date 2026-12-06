"""Load chess.com game archives (PGN) and extract a target player's moves."""

from pathlib import Path
from typing import Iterator

import chess
import chess.pgn

RESULT_SCORE = {"1-0": 1.0, "0-1": -1.0, "1/2-1/2": 0.0}

# selectable time-control buckets (by base time in seconds)
TC_CLASSES = ("bullet", "blitz", "rapid")


def time_control_seconds(tc: str) -> int | None:
    """Base seconds from a PGN TimeControl header ("180+2" -> 180)."""
    base = (tc or "").split("+")[0].strip()
    if base in ("", "-"):
        return None
    try:
        return int(base)
    except ValueError:
        return None


def time_control_class(tc: str) -> str:
    """Classify a TimeControl header.

    Selectable buckets are bullet <3m, blitz 3–10m, rapid 10–60m
    (``TC_CLASSES``); ≥60m is "classical" and unset ``-`` is
    "correspondence" — neither is selectable via ``--time-control``.
    """
    secs = time_control_seconds(tc)
    if secs is None:
        return "correspondence"
    if secs < 180:
        return "bullet"
    if secs < 600:
        return "blitz"
    if secs < 3600:
        return "rapid"
    return "classical"


def parse_time_controls(value: str | None) -> set[str] | None:
    """ "blitz,rapid" -> {"blitz", "rapid"}; empty/None -> None (no filter)."""
    if not value:
        return None
    classes = {c.strip().lower() for c in value.split(",") if c.strip()}
    bad = classes - set(TC_CLASSES)
    if bad:
        raise ValueError(f"unknown time control(s): {sorted(bad)}")
    return classes or None


def player_color(game: chess.pgn.Game, player: str) -> chess.Color | None:
    """Return the colour the player held, or None if absent from the game."""
    target = player.lower()
    for color, header in ((chess.WHITE, "White"), (chess.BLACK, "Black")):
        name = (game.headers.get(header) or "").split("[")[0].strip().lower()
        if name == target:
            return color
    return None


def iter_games(pgn_path: str | Path) -> Iterator[chess.pgn.Game]:
    """Yield every game in a concatenated PGN file."""
    with open(pgn_path, encoding="utf-8") as fh:
        while True:
            game = chess.pgn.read_game(fh)
            if game is None:
                return
            yield game


def iter_position_groups(
    pgn_path: str | Path,
    player: str,
    time_control: set[str] | None = None,
    stats: dict | None = None,
) -> Iterator[tuple[int, list[tuple[str, str, float, int]], list[str]]]:
    """Yield ``(game_index, positions, uci_moves)`` per used game.

    ``positions`` are ``(fen, uci, score, ply)`` — ``ply`` is the 0-based
    ply index in the full game (both sides). ``uci_moves`` is the full
    mainline UCI list, needed by opening-sequence baselines.
    """
    gid = 0
    for game in iter_games(pgn_path):
        if stats is not None:
            stats["games"] = stats.get("games", 0) + 1
        if time_control is not None and (
            time_control_class(game.headers.get("TimeControl", "")) not in time_control
        ):
            continue
        color = player_color(game, player)
        if color is None:
            continue
        result_w = RESULT_SCORE.get(game.headers.get("Result", ""))
        if result_w is None:
            continue
        # skip variant/custom-position games (Chess960, increment-suffixed
        # FEN headers) — the feature encoding assumes standard chess
        if game.headers.get("SetUp") or game.headers.get("FEN"):
            continue
        try:
            board = game.board()
        except ValueError:
            continue
        moves = list(game.mainline_moves())
        if not moves:
            continue
        if stats is not None:
            stats["used"] = stats.get("used", 0) + 1
        positions: list[tuple[str, str, float, int]] = []
        for ply, move in enumerate(moves):
            if board.turn == color:
                score = result_w if board.turn == chess.WHITE else -result_w
                positions.append((board.fen(), move.uci(), score, ply))
            board.push(move)
        gid += 1
        yield gid, positions, [m.uci() for m in moves]


def iter_positions(
    pgn_path: str | Path,
    player: str,
    limit: int = 0,
    time_control: set[str] | None = None,
    stats: dict | None = None,
) -> Iterator[tuple[str, str, float]]:
    """Yield (fen, uci, score) per move the player made.

    ``score`` is the game result for the side to move at that position:
    +1.0 win, 0.0 draw, -1.0 loss — the value-head training target.
    Games without a result are skipped. ``time_control`` restricts to
    games whose TimeControl class is in the set (see ``TC_CLASSES``).
    If ``stats`` is a dict it is updated with ``games`` (scanned) and
    ``used`` (passed all filters) counts.
    """
    count = 0
    for _gid, positions, _ucis in iter_position_groups(
        pgn_path, player, time_control=time_control, stats=stats
    ):
        for fen, uci, score, _ply in positions:
            yield fen, uci, score
            count += 1
            if limit and count >= limit:
                return
