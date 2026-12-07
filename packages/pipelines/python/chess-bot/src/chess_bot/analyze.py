"""Stockfish analysis of a player's historical games.

For every move the player made, evaluate the position before and after
with Stockfish and record centipawn loss — aggregated by game phase
(opening/middlegame/endgame), by game state (winning/equal/losing from
the player's perspective), and by colour. Engine is an independent
reference, not a training target.

``label_games`` is the engine-*informed* counterpart: it emits per-position
evals as value-head training labels (used via ``train --value-labels``).
"""

import json
import sys
from collections import defaultdict
from pathlib import Path

import chess
import chess.engine
import chess.pgn

from .games import (
    RESULT_SCORE,
    iter_games,
    iter_position_groups,
    player_color,
    time_control_class,
)

MATE_CP = 10000
MAX_CP_LOSS = 2000  # cap mate/blunder outliers so averages stay meaningful
WIN_CP = 150  # |eval| above this = winning/losing position


def _phase(board: chess.Board, ply: int) -> str:
    if ply < 20:
        return "opening"
    if len(board.piece_map()) <= 10:
        return "endgame"
    return "middlegame"


def _bucket() -> dict:
    return {"moves": 0, "cp_loss": 0.0, "best": 0, "blunders": 0, "mistakes": 0}


def _finish_bucket(s: dict) -> dict:
    s["avg_cp_loss"] = round(s["cp_loss"] / max(s["moves"], 1), 1)
    return s


def _finish(stats: dict) -> dict:
    return {k: _finish_bucket(v) for k, v in stats.items()}


def analyze_games(
    pgn_path: str | Path,
    player: str,
    engine: chess.engine.SimpleEngine,
    depth: int = 12,
    max_positions: int = 0,
    time_control: set[str] | None = None,
) -> dict:
    """Walk every game; return aggregated move-quality stats for ``player``."""
    overall = _bucket()
    by_phase: dict[str, dict] = defaultdict(_bucket)
    by_state: dict[str, dict] = defaultdict(_bucket)
    by_color: dict[str, dict] = defaultdict(_bucket)
    n_games = n_positions = 0

    for game in iter_games(pgn_path):
        if time_control is not None and (
            time_control_class(game.headers.get("TimeControl", "")) not in time_control
        ):
            continue
        color = player_color(game, player)
        result_w = RESULT_SCORE.get(game.headers.get("Result", ""))
        if color is None or result_w is None:
            continue
        if game.headers.get("SetUp") or game.headers.get("FEN"):
            continue
        try:
            board = game.board()
        except ValueError:
            continue
        n_games += 1
        for move in game.mainline_moves():
            if board.turn != color:
                board.push(move)
                continue
            ply = board.ply()
            phase = _phase(board, ply)
            info = engine.analyse(board, chess.engine.Limit(depth=depth))
            e0 = info["score"].pov(board.turn).score(mate_score=MATE_CP)
            best = info["pv"][0] if info.get("pv") else None

            board.push(move)
            info2 = engine.analyse(board, chess.engine.Limit(depth=depth))
            # child stm = opponent; negate to the mover's perspective
            e1_stm = info2["score"].pov(board.turn).score(mate_score=MATE_CP)
            loss = max(0, min(e0 + e1_stm, MAX_CP_LOSS))

            if e0 > WIN_CP:
                state = "winning"
            elif e0 < -WIN_CP:
                state = "losing"
            else:
                state = "equal"
            color_name = "white" if color == chess.WHITE else "black"
            is_best = best is not None and best == move

            for bucket in (
                overall,
                by_phase[phase],
                by_state[state],
                by_color[color_name],
            ):
                bucket["moves"] += 1
                bucket["cp_loss"] += loss
                bucket["best"] += int(is_best)
                bucket["blunders"] += int(loss > 300)
                bucket["mistakes"] += int(100 < loss <= 300)
            n_positions += 1
            if max_positions and n_positions >= max_positions:
                return _report(
                    player, n_games, n_positions, depth,
                    _finish_bucket(overall), _finish(dict(by_phase)),
                    _finish(dict(by_state)), _finish(dict(by_color)),
                )
    return _report(
        player, n_games, n_positions, depth,
        _finish_bucket(overall), _finish(dict(by_phase)),
        _finish(dict(by_state)), _finish(dict(by_color)),
    )


def label_games(
    pgn_path: str | Path,
    player: str,
    engine: chess.engine.SimpleEngine,
    depth: int = 12,
    max_positions: int = 0,
    time_control: set[str] | None = None,
    out: str | Path | None = None,
) -> int:
    """Write ``{"fen", "value"}`` JSONL — one eval per position.

    ``value`` is the Stockfish eval for the side to move, normalized to
    [-1, 1] as ``clip(cp / 1000)`` (mate = ±1). FENs match
    ``load_positions`` exactly, so ``train --value-labels`` can join on
    them. Returns the number of labels written.
    """
    fh = open(out, "w", encoding="utf-8") if out else sys.stdout
    n = 0
    for _gid, positions, _ucis in iter_position_groups(
        pgn_path, player, time_control=time_control
    ):
        for fen, _uci, _score, _ply in positions:
            board = chess.Board(fen)
            info = engine.analyse(board, chess.engine.Limit(depth=depth))
            cp = info["score"].pov(board.turn).score(mate_score=MATE_CP)
            value = max(-1.0, min(1.0, cp / 1000.0))
            print(json.dumps({"fen": fen, "value": round(value, 4)}), file=fh)
            n += 1
            if max_positions and n >= max_positions:
                break
        if max_positions and n >= max_positions:
            break
    if out:
        fh.close()
    return n


def _report(player, n_games, n_positions, depth, overall, by_phase, by_state, by_color):
    return {
        "player": player,
        "games": n_games,
        "positions": n_positions,
        "depth": depth,
        "mate_cp": MATE_CP,
        "max_cp_loss": MAX_CP_LOSS,
        "overall": overall,
        "by_phase": by_phase,
        "by_state": by_state,
        "by_color": by_color,
    }


def print_report(report: dict) -> None:
    o = report["overall"]
    print(
        f"{report['player']}: {report['positions']:,} moves in "
        f"{report['games']:,} games (depth {report['depth']})"
    )
    print(
        f"  avg_cp_loss={o['avg_cp_loss']}  best={o['best'] / max(o['moves'], 1):.1%}"
        f"  mistakes={o['mistakes']:,}  blunders={o['blunders']:,}"
    )
    for title, groups in (
        ("phase", report["by_phase"]),
        ("state", report["by_state"]),
        ("color", report["by_color"]),
    ):
        print(f"  by {title}:")
        for name, s in sorted(groups.items()):
            print(
                f"    {name:<10} n={s['moves']:>7,} "
                f"avg_loss={s['avg_cp_loss']:>7} best={s['best'] / max(s['moves'], 1):>5.1%}"
            )
