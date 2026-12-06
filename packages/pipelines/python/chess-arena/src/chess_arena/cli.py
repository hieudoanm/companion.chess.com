"""``chess-arena`` CLI — run a series of games between two ONNX bots."""

from __future__ import annotations

import argparse
import json
import random
import time
from pathlib import Path

from . import eval as ev
from .game import play_game
from .policy import OnnxPolicy
from . import render as rend


def cmd_match(args: argparse.Namespace) -> None:
    search_kwargs = {
        "search": args.search,
        "policy_weight": args.policy_weight,
        "value_weight": args.value_weight,
    }
    policy_a = OnnxPolicy(args.model_a, name=args.name_a, **search_kwargs)
    policy_b = OnnxPolicy(args.model_b, name=args.name_b, **search_kwargs)

    out_dir = Path(args.out)
    out_dir.mkdir(parents=True, exist_ok=True)

    wins = {policy_a.name: 0, policy_b.name: 0, "draw": 0}
    games = []
    t0 = time.time()
    for i in range(args.games):
        # alternate colours: even games A=White, odd games B=White
        if i % 2 == 0:
            white, black = policy_a, policy_b
        else:
            white, black = policy_b, policy_a
        game = play_game(
            white,
            black,
            max_plies=args.max_plies,
            temperature=args.temperature,
            seed=args.seed + i,
        )
        result = game.headers["Result"]
        if result == "1/2-1/2":
            wins["draw"] += 1
        elif result == "1-0":
            wins[white.name] += 1
        else:
            wins[black.name] += 1
        pgn_path = out_dir / f"game-{i + 1:02d}.pgn"
        pgn_path.write_text(str(game) + "\n")
        if args.gifs:
            gif_dir = Path("games") / out_dir.name
            rend.game_to_gif(
                pgn_path,
                gif_dir / f"game-{i + 1:02d}.gif",
                size=args.gif_size,
                delay_ms=args.gif_delay,
            )
        games.append(
            {
                "game": i + 1,
                "white": white.name,
                "black": black.name,
                "result": result,
                "termination": game.headers.get("Termination", ""),
                "pgn": pgn_path.name,
            }
        )
        print(
            f"game {i + 1:>2}/{args.games}: {white.name} vs {black.name} "
            f"-> {result} ({game.headers.get('Termination', '')})",
            flush=True,
        )

    elapsed = time.time() - t0
    summary = {
        "model_a": str(args.model_a),
        "model_b": str(args.model_b),
        "games": args.games,
        "score": wins,
        "elapsed_s": round(elapsed, 1),
    }
    (out_dir / "series.json").write_text(json.dumps({**summary, "games_detail": games}, indent=2) + "\n")
    print(
        f"\nseries over {args.games} games in {elapsed:.0f}s: "
        f"{policy_a.name} {wins[policy_a.name]} - "
        f"{wins['draw']} draws - {policy_b.name} {wins[policy_b.name]}"
    )
    print(f"games + series.json -> {out_dir}")


def cmd_render(args: argparse.Namespace) -> None:
    if args.pgn:
        out = args.out or Path("games") / (args.pgn.stem + ".gif")
        path = rend.game_to_gif(args.pgn, out, size=args.size, delay_ms=args.delay)
        print(f"{path} ({path.stat().st_size / 1e6:.1f} MB)")
        return
    pgns = sorted(args.dir.glob("*.pgn"))
    if not pgns:
        raise SystemExit(f"no .pgn files in {args.dir}")
    out_dir = args.out or Path("games") / args.dir.name
    out_dir.mkdir(parents=True, exist_ok=True)
    for pgn in pgns:
        path = rend.game_to_gif(
            pgn, out_dir / (pgn.stem + ".gif"), size=args.size, delay_ms=args.delay
        )
        print(f"{path.name} ({path.stat().st_size / 1e6:.1f} MB)", flush=True)


def cmd_eval(args: argparse.Namespace) -> None:
    import shutil

    import chess.engine

    engine_path = shutil.which("stockfish") or args.engine
    if not engine_path:
        raise SystemExit("stockfish not found on PATH (or --engine)")
    engine = chess.engine.SimpleEngine.popen_uci(engine_path)
    try:
        if args.pgn:
            paths = [args.pgn]
            out_dir = args.out or Path("evals") / args.pgn.stem
        else:
            paths = sorted(args.dir.glob("*.pgn"))
            if not paths:
                raise SystemExit(f"no .pgn files in {args.dir}")
            out_dir = args.out or Path("evals") / args.dir.name
        summary = ev.eval_series(paths, engine, args.depth, out_dir)
    finally:
        engine.quit()
    for name, s in summary["players"].items():
        print(
            f"{name}: {s['moves']} moves, avg loss {s['avg_cp_loss']}cp, "
            f"{s['mistakes']} mistakes, {s['blunders']} blunders"
        )
    print(f"evals -> {out_dir}")


def main() -> None:
    parser = argparse.ArgumentParser(prog="chess-arena", description=__doc__)
    sub = parser.add_subparsers(dest="command", required=True)

    p = sub.add_parser("match", help="play N games between two ONNX bots")
    p.add_argument("--model-a", required=True, help="ONNX bot A (even games: White)")
    p.add_argument("--model-b", required=True, help="ONNX bot B (odd games: White)")
    p.add_argument("--name-a", default=None, help="label for A (default: file stem)")
    p.add_argument("--name-b", default=None, help="label for B (default: file stem)")
    p.add_argument("--games", type=int, default=40)
    p.add_argument("--max-plies", type=int, default=300)
    p.add_argument(
        "--temperature",
        type=float,
        default=0.0,
        help="0 = greedy argmax; >0 samples softmax(log p / T)",
    )
    p.add_argument("--seed", type=int, default=0)
    p.add_argument(
        "--search",
        type=int,
        default=1,
        choices=[0, 1, 2],
        help="policy+value lookahead: 0=pure mimic, 1=1-ply, 2=2-ply rollout",
    )
    p.add_argument(
        "--policy-weight",
        type=float,
        default=0.3,
        help="weight of log policy prob as search prior",
    )
    p.add_argument(
        "--value-weight",
        type=float,
        default=1.0,
        help="weight of the value head in search scoring",
    )
    p.add_argument(
        "--out",
        type=Path,
        default=None,
        help="output dir (default: results/<name-a>-vs-<name-b>-<ts>/)",
    )
    p.add_argument(
        "--gifs",
        action="store_true",
        help="also render each game to games/<series>/game-NN.gif",
    )
    p.add_argument("--gif-size", type=int, default=400)
    p.add_argument("--gif-delay", type=int, default=700, help="ms per ply")
    p.set_defaults(func=cmd_match)

    p_r = sub.add_parser("render", help="render PGN game(s) to GIF(s)")
    src = p_r.add_mutually_exclusive_group(required=True)
    src.add_argument("--pgn", type=Path, help="single PGN file")
    src.add_argument("--dir", type=Path, help="directory of game-NN.pgn files")
    p_r.add_argument("--out", type=Path, default=None, help="output GIF or dir")
    p_r.add_argument("--size", type=int, default=400)
    p_r.add_argument("--delay", type=int, default=700, help="ms per ply")
    p_r.set_defaults(func=cmd_render)

    p_e = sub.add_parser("eval", help="Stockfish-evaluate PGN game(s)")
    src_e = p_e.add_mutually_exclusive_group(required=True)
    src_e.add_argument("--pgn", type=Path, help="single PGN file")
    src_e.add_argument("--dir", type=Path, help="directory of game-NN.pgn files")
    p_e.add_argument("--engine", default=None, help="stockfish binary path")
    p_e.add_argument("--depth", type=int, default=12)
    p_e.add_argument("--out", type=Path, default=None, help="output dir")
    p_e.set_defaults(func=cmd_eval)

    args = parser.parse_args()
    if args.command == "match" and args.out is None:
        import datetime

        stamp = datetime.datetime.now().strftime("%Y%m%d-%H%M%S")
        a = args.name_a or Path(args.model_a).stem
        b = args.name_b or Path(args.model_b).stem
        args.out = Path("results") / f"{a}-vs-{b}-{stamp}"
    args.func(args)


if __name__ == "__main__":
    main()
