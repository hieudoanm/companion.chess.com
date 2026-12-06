"""Render a PGN game to an animated board GIF via chess.svg + rsvg-convert."""

import io
import subprocess
from pathlib import Path

import chess
import chess.pgn
import chess.svg
from PIL import Image

RSVG = "rsvg-convert"


def board_png(board: chess.Board, size: int, lastmove: chess.Move | None = None) -> bytes:
    """Rasterise one position to PNG bytes via rsvg-convert."""
    svg = chess.svg.board(
        board,
        size=size,
        lastmove=lastmove,
        coordinates=True,
        colors={"square light": "#f0d9b5", "square dark": "#b58863"},
    )
    res = subprocess.run(
        [RSVG, "-w", str(size), "-h", str(size)],
        input=svg.encode(),
        capture_output=True,
        check=True,
    )
    return res.stdout


def game_frames(
    game: chess.pgn.Game, size: int
) -> list[Image.Image]:
    """One PNG frame per position (startpos + after every move)."""
    board = game.board()
    frames = [Image.open(io.BytesIO(board_png(board, size)))]
    for move in game.mainline_moves():
        board.push(move)
        frames.append(
            Image.open(io.BytesIO(board_png(board, size, lastmove=move)))
        )
    return frames


def game_to_gif(
    pgn_path: str | Path,
    out_path: str | Path,
    size: int = 400,
    delay_ms: int = 700,
) -> Path:
    """Render every ply of the PGN's mainline to an animated GIF."""
    game = chess.pgn.read_game(open(pgn_path, encoding="utf-8"))
    if game is None:
        raise ValueError(f"no game in {pgn_path}")
    frames = game_frames(game, size)
    out = Path(out_path)
    out.parent.mkdir(parents=True, exist_ok=True)
    frames[0].save(
        out,
        save_all=True,
        append_images=frames[1:],
        duration=delay_ms,
        loop=0,
        optimize=True,
    )
    return out
