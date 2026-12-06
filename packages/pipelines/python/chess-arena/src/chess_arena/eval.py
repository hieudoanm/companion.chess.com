"""Stockfish evaluation of arena games — per-move centipawn loss."""

import json
from pathlib import Path

import chess
import chess.engine
import chess.pgn

MATE_SCORE = 10000


def eval_white(info: dict, board: chess.Board) -> int:
    """Engine score in centipawns from White's perspective."""
    return info["score"].pov(chess.WHITE).score(mate_score=MATE_SCORE)


def analyze_game(
    game: chess.pgn.Game, engine: chess.engine.SimpleEngine, depth: int
) -> dict:
    """Walk the mainline; record eval + best move at every position."""
    board = game.board()
    moves = []
    evals = []  # eval_white at each position boundary (len = plies + 1)
    for move in game.mainline_moves():
        info = engine.analyse(board, chess.engine.Limit(depth=depth))
        evals.append(eval_white(info, board))
        best = info["pv"][0] if info.get("pv") else None
        moves.append(
            {
                "ply": board.ply(),
                "san": board.san(move),
                "uci": move.uci(),
                "eval_w": evals[-1],
                "best_uci": best.uci() if best else None,
                "best_san": board.san(best) if best else None,
            }
        )
        board.push(move)
    info = engine.analyse(board, chess.engine.Limit(depth=depth))
    evals.append(eval_white(info, board))

    # centipawn loss per move, from the mover's perspective
    for i, m in enumerate(moves):
        before, after = evals[i], evals[i + 1]
        stm_white = m["ply"] % 2 == 0
        loss = (before - after) if stm_white else (after - before)
        m["loss_cp"] = max(0, loss)

    return {
        "white": game.headers.get("White", "?"),
        "black": game.headers.get("Black", "?"),
        "result": game.headers.get("Result", "*"),
        "plies": len(moves),
        "moves": moves,
    }


def summarize(games: list[dict]) -> dict:
    """Aggregate per-player move quality across a series."""
    stats: dict[str, dict[str, float]] = {}
    for g in games:
        for side in ("white", "black"):
            name = g[side]
            losses = [
                m["loss_cp"]
                for m in g["moves"]
                if (m["ply"] % 2 == 0) == (side == "white")
            ]
            s = stats.setdefault(
                name,
                {"moves": 0, "blunders": 0, "mistakes": 0, "cp_loss": 0.0},
            )
            s["moves"] += len(losses)
            s["blunders"] += sum(1 for x in losses if x > 300)
            s["mistakes"] += sum(1 for x in losses if 100 < x <= 300)
            s["cp_loss"] += sum(losses)
    for s in stats.values():
        s["avg_cp_loss"] = round(s["cp_loss"] / max(s["moves"], 1), 1)
    return {"games": len(games), "players": stats}


def eval_series(
    pgn_paths: list[Path],
    engine: chess.engine.SimpleEngine,
    depth: int,
    out_dir: Path,
) -> dict:
    """Analyse every PGN; write per-game JSON + summary.json."""
    out_dir.mkdir(parents=True, exist_ok=True)
    games = []
    for i, path in enumerate(pgn_paths, 1):
        game = chess.pgn.read_game(open(path, encoding="utf-8"))
        if game is None:
            continue
        result = analyze_game(game, engine, depth)
        result["game"] = path.stem
        games.append(result)
        (out_dir / f"{path.stem}.json").write_text(
            json.dumps(result, indent=1) + "\n"
        )
        print(
            f"{path.stem}: {result['plies']} plies analysed "
            f"({result['white']} vs {result['black']} {result['result']})",
            flush=True,
        )
    summary = summarize(games)
    summary["depth"] = depth
    (out_dir / "summary.json").write_text(json.dumps(summary, indent=2) + "\n")
    return summary
