"""Load chess.com game archives (PGN) and extract a target player's moves."""

from pathlib import Path
from typing import Iterator

import chess
import chess.pgn

RESULT_SCORE = {"1-0": 1.0, "0-1": -1.0, "1/2-1/2": 0.0}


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


def iter_positions(
    pgn_path: str | Path, player: str, limit: int = 0
) -> Iterator[tuple[str, str, float]]:
    """Yield (fen, uci, score) per move the player made.

    ``score`` is the game result for the side to move at that position:
    +1.0 win, 0.0 draw, -1.0 loss — the value-head training target.
    Games without a result are skipped.
    """
    count = 0
    for game in iter_games(pgn_path):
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
        for move in game.mainline_moves():
            if board.turn == color:
                score = result_w if board.turn == chess.WHITE else -result_w
                yield board.fen(), move.uci(), score
                count += 1
                if limit and count >= limit:
                    return
            board.push(move)
