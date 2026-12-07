"""``chess-arena`` CLI — run a series of games between two ONNX bots."""

from __future__ import annotations

import argparse
import json
import random
import time
from pathlib import Path

from . import eval as ev
from .book import DEFAULT_BOOK, OpeningBook
from .game import play_game
from .policy import OnnxPolicy
from . import render as rend


def _load_book(arg: str | None) -> OpeningBook | None:
    """None/"off" disables; default is the vendored ECO book."""
    if arg is None or arg.lower() in ("off", "none", ""):
        return None
    path = Path(arg)
    if not path.exists():
        raise SystemExit(f"opening book not found: {path}")
    book = OpeningBook(path)
    print(f"opening book: {book.n_lines:,} ECO lines from {path.name}")
    return book


def run_series(
    policy_a: OnnxPolicy,
    policy_b: OnnxPolicy,
    games: int,
    out_dir: Path,
    *,
    max_plies: int,
    temperature: float,
    seed: int,
    gifs: bool = False,
    gif_size: int = 400,
    gif_delay: int = 700,
    book: OpeningBook | None = None,
    book_plies: int = 0,
) -> dict:
    """Play `games` games between two policies; returns the series summary."""
    out_dir.mkdir(parents=True, exist_ok=True)

    wins = {policy_a.name: 0, policy_b.name: 0, "draw": 0}
    game_list = []
    seen: set[tuple[str, ...]] = set()
    duplicates = 0
    t0 = time.time()
    for i in range(games):
        # alternate colours: even games A=White, odd games B=White
        if i % 2 == 0:
            white, black = policy_a, policy_b
        else:
            white, black = policy_b, policy_a
        game = play_game(
            white,
            black,
            max_plies=max_plies,
            temperature=temperature,
            seed=seed + i,
            book=book,
            book_plies=book_plies,
        )
        # deterministic policies replay the identical line — count it once
        sig = tuple(m.uci() for m in game.mainline_moves())
        if sig in seen:
            duplicates += 1
            print(
                f"game {i + 1:>2}/{games}: duplicate line, skipped",
                flush=True,
            )
            continue
        seen.add(sig)
        result = game.headers["Result"]
        if result == "1/2-1/2":
            wins["draw"] += 1
        elif result == "1-0":
            wins[white.name] += 1
        else:
            wins[black.name] += 1
        n = len(game_list) + 1
        pgn_path = out_dir / f"game-{n:02d}.pgn"
        pgn_path.write_text(str(game) + "\n")
        if gifs:
            gif_dir = Path("games") / out_dir.name
            rend.game_to_gif(
                pgn_path,
                gif_dir / f"game-{n:02d}.gif",
                size=gif_size,
                delay_ms=gif_delay,
            )
        game_list.append(
            {
                "game": n,
                "white": white.name,
                "black": black.name,
                "result": result,
                "termination": game.headers.get("Termination", ""),
                "book_moves": int(game.headers.get("BookMoves", "0")),
                "pgn": pgn_path.name,
            }
        )
        print(
            f"game {n:>2}/{games}: {white.name} vs {black.name} "
            f"-> {result} ({game.headers.get('Termination', '')})",
            flush=True,
        )

    elapsed = time.time() - t0
    summary = {
        "model_a": policy_a.path.name,
        "model_b": policy_b.path.name,
        "games": games,
        "unique_games": len(game_list),
        "duplicates_skipped": duplicates,
        "score": wins,
        "elapsed_s": round(elapsed, 1),
    }
    (out_dir / "series.json").write_text(
        json.dumps({**summary, "games_detail": game_list}, indent=2) + "\n"
    )
    summary["games_detail"] = game_list
    print(
        f"\nseries over {len(game_list)} unique games"
        + (f" ({duplicates} duplicates skipped)" if duplicates else "")
        + f" in {elapsed:.0f}s: "
        f"{policy_a.name} {wins[policy_a.name]} - "
        f"{wins['draw']} draws - {policy_b.name} {wins[policy_b.name]}"
    )
    return summary


def _search_kwargs(args: argparse.Namespace) -> dict:
    return {
        "search": args.search,
        "policy_weight": args.policy_weight,
        "value_weight": args.value_weight,
        "mcts_sims": args.mcts,
        "mcts_c_puct": args.mcts_c_puct,
        "reply_k": args.reply_k,
    }


def cmd_match(args: argparse.Namespace) -> None:
    search_kwargs = _search_kwargs(args)
    policy_a = OnnxPolicy(args.model_a, name=args.name_a, **search_kwargs)
    policy_b = OnnxPolicy(args.model_b, name=args.name_b, **search_kwargs)

    run_series(
        policy_a,
        policy_b,
        args.games,
        Path(args.out),
        max_plies=args.max_plies,
        temperature=args.temperature,
        seed=args.seed,
        gifs=args.gifs,
        gif_size=args.gif_size,
        gif_delay=args.gif_delay,
        book=_load_book(args.book),
        book_plies=args.book_plies,
    )
    print(f"games + series.json -> {args.out}")


def _new_row() -> dict:
    return {
        "points": 0.0,
        "mw": 0,
        "md": 0,
        "ml": 0,
        "wins": 0,
        "draws": 0,
        "losses": 0,
        "games": 0,
    }


def _series_players(summary: dict) -> list[str]:
    players = sorted(
        {g["white"] for g in summary["games_detail"]}
        | {g["black"] for g in summary["games_detail"]}
    )
    if len(players) != 2:
        raise ValueError(f"series involves {len(players)} players: {players}")
    return players


def _record_series(table: dict, summary: dict) -> None:
    """Fold one series summary into the standings table (match points)."""
    pa_name, pb_name = _series_players(summary)
    for name in (pa_name, pb_name):
        table[name]["games"] += summary["unique_games"]
    # per-game points inside this series decide the match result
    series_pts = {pa_name: 0.0, pb_name: 0.0}
    for g in summary["games_detail"]:
        w_name, b_name = g["white"], g["black"]
        if g["result"] == "1/2-1/2":
            series_pts[w_name] += 0.5
            series_pts[b_name] += 0.5
            table[w_name]["draws"] += 1
            table[b_name]["draws"] += 1
        elif g["result"] == "1-0":
            series_pts[w_name] += 1
            table[w_name]["wins"] += 1
            table[b_name]["losses"] += 1
        else:
            series_pts[b_name] += 1
            table[b_name]["wins"] += 1
            table[w_name]["losses"] += 1
    # match points: series winner +2, loser +0, tied series +1 each
    diff = series_pts[pa_name] - series_pts[pb_name]
    if diff > 0:
        table[pa_name]["points"] += 2
        table[pa_name]["mw"] += 1
        table[pb_name]["ml"] += 1
    elif diff < 0:
        table[pb_name]["points"] += 2
        table[pb_name]["mw"] += 1
        table[pa_name]["ml"] += 1
    else:
        table[pa_name]["points"] += 1
        table[pb_name]["points"] += 1
        table[pa_name]["md"] += 1
        table[pb_name]["md"] += 1
    print(
        f"  series: {pa_name} {series_pts[pa_name]:.1f} - "
        f"{series_pts[pb_name]:.1f} {pb_name}"
        + (" (tied)" if diff == 0 else ""),
        flush=True,
    )


def _ranked(table: dict) -> list:
    return sorted(
        table.items(),
        key=lambda kv: (-kv[1]["points"], -kv[1]["mw"], -kv[1]["wins"], kv[0]),
    )


def _print_standings(ranked: list) -> None:
    print("\n=== standings ===")
    print(
        f"{'player':<20} {'pts':>4} {'series':>9} {'W':>3} {'D':>3} "
        f"{'L':>3} {'games':>5}"
    )
    for name, s in ranked:
        series = f"{s['mw']}-{s['md']}-{s['ml']}"
        print(
            f"{name:<20} {s['points']:>4.0f} {series:>9} {s['wins']:>3} "
            f"{s['draws']:>3} {s['losses']:>3} {s['games']:>5}"
        )


def cmd_tournament(args: argparse.Namespace) -> None:
    """Round-robin: every pair of --model bots plays `games` games."""
    import itertools

    policies = [OnnxPolicy(m, **_search_kwargs(args)) for m in args.models]
    if len(policies) < 2:
        raise SystemExit("tournament needs at least 2 --model bots")
    names = [p.name for p in policies]
    if len(set(names)) != len(names):
        raise SystemExit("duplicate model names — pass unique files")

    out_dir = Path(args.out)
    out_dir.mkdir(parents=True, exist_ok=True)
    book = _load_book(args.book)

    # standings: match points per series (series winner +2, tied +1 each),
    # plus per-game W/D/L and series record for tiebreaks
    table = {n: _new_row() for n in names}
    pair_results = []
    for idx, (pa, pb) in enumerate(itertools.combinations(policies, 2)):
        print(f"\n=== {pa.name} vs {pb.name} ===", flush=True)
        series_dir = out_dir / f"{pa.name}-vs-{pb.name}"
        summary = run_series(
            pa,
            pb,
            args.games,
            series_dir,
            max_plies=args.max_plies,
            temperature=args.temperature,
            seed=args.seed + idx * 1000,
            gifs=args.gifs,
            gif_size=args.gif_size,
            gif_delay=args.gif_delay,
            book=book,
            book_plies=args.book_plies,
        )
        pair_results.append(
            {
                "a": pa.name,
                "b": pb.name,
                "dir": series_dir.name,
                "score": summary["score"],
                "unique_games": summary["unique_games"],
                "duplicates_skipped": summary["duplicates_skipped"],
            }
        )
        _record_series(table, summary)
    ranked = _ranked(table)
    _print_standings(ranked)
    standings = {
        "models": names,
        "games_per_pair": args.games,
        "pairs": pair_results,
        "standings": [{"player": n, **s} for n, s in ranked],
    }
    (out_dir / "standings.json").write_text(json.dumps(standings, indent=2) + "\n")
    print(f"\nstandings + pair series -> {out_dir}")


def cmd_standings(args: argparse.Namespace) -> None:
    """Aggregate *-vs-*/series.json dirs (e.g. from parallel `match` runs)."""
    root = Path(args.dir)
    series_paths = sorted(root.glob("*-vs-*/series.json"))
    if not series_paths:
        raise SystemExit(f"no *-vs-*/series.json under {root}")
    summaries = [json.loads(p.read_text()) for p in series_paths]
    names = sorted({n for s in summaries for n in _series_players(s)})
    table = {n: _new_row() for n in names}
    pair_results = []
    for path, summary in zip(series_paths, summaries):
        a_name, b_name = _series_players(summary)
        pair_results.append(
            {
                "a": a_name,
                "b": b_name,
                "dir": path.parent.name,
                "score": summary["score"],
                "unique_games": summary["unique_games"],
                "duplicates_skipped": summary["duplicates_skipped"],
            }
        )
        print(f"\n=== {a_name} vs {b_name} ===", flush=True)
        _record_series(table, summary)
    ranked = _ranked(table)
    _print_standings(ranked)
    games_per_pair = args.games or max(s["unique_games"] for s in summaries)
    standings = {
        "models": names,
        "games_per_pair": games_per_pair,
        "pairs": pair_results,
        "standings": [{"player": n, **s} for n, s in ranked],
    }
    out_dir = Path(args.out) if args.out else root
    out_dir.mkdir(parents=True, exist_ok=True)
    (out_dir / "standings.json").write_text(json.dumps(standings, indent=2) + "\n")
    print(f"\nstandings -> {out_dir / 'standings.json'}")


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
        "--mcts",
        type=int,
        default=0,
        metavar="SIMS",
        help="PUCT MCTS simulations per move (0 = off; overrides --search)",
    )
    p.add_argument(
        "--mcts-c-puct",
        type=float,
        default=1.5,
        help="PUCT exploration constant",
    )
    p.add_argument(
        "--reply-k",
        type=int,
        default=1,
        help="opponent replies considered in --search 2",
    )
    p.add_argument(
        "--book",
        default=str(DEFAULT_BOOK),
        metavar="TSV|off",
        help="opening-book TSV (default: bundled lichess ECO lines; "
        "'off' disables)",
    )
    p.add_argument(
        "--book-plies",
        type=int,
        default=0,
        help="max plies the book may dictate (0 = until lines run out)",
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

    p_t = sub.add_parser(
        "tournament",
        help="round-robin: every pair of --model bots plays a series",
    )
    p_t.add_argument(
        "--model", dest="models", nargs="+", required=True, help="ONNX bots (2+)"
    )
    p_t.add_argument("--games", type=int, default=40)
    p_t.add_argument("--max-plies", type=int, default=300)
    p_t.add_argument("--temperature", type=float, default=0.0)
    p_t.add_argument("--seed", type=int, default=0)
    p_t.add_argument("--search", type=int, default=1, choices=[0, 1, 2])
    p_t.add_argument("--policy-weight", type=float, default=0.3)
    p_t.add_argument("--value-weight", type=float, default=1.0)
    p_t.add_argument("--mcts", type=int, default=0, metavar="SIMS")
    p_t.add_argument("--mcts-c-puct", type=float, default=1.5)
    p_t.add_argument("--reply-k", type=int, default=1)
    p_t.add_argument("--book", default=str(DEFAULT_BOOK), metavar="TSV|off")
    p_t.add_argument("--book-plies", type=int, default=0)
    p_t.add_argument("--out", type=Path, default=None)
    p_t.add_argument("--gifs", action="store_true")
    p_t.add_argument("--gif-size", type=int, default=400)
    p_t.add_argument("--gif-delay", type=int, default=700)
    p_t.set_defaults(func=cmd_tournament)

    p_s = sub.add_parser(
        "standings",
        help="aggregate *-vs-*/series.json dirs into standings.json",
    )
    p_s.add_argument(
        "--dir",
        type=Path,
        required=True,
        help="dir containing *-vs-*/series.json (e.g. results/tournament)",
    )
    p_s.add_argument(
        "--games",
        type=int,
        default=None,
        help="games per pair for standings.json (default: max seen)",
    )
    p_s.add_argument(
        "--out",
        type=Path,
        default=None,
        help="output dir for standings.json (default: --dir)",
    )
    p_s.set_defaults(func=cmd_standings)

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
    if args.command == "tournament" and args.out is None:
        import datetime

        stamp = datetime.datetime.now().strftime("%Y%m%d-%H%M%S")
        args.out = Path("results") / f"tournament-{stamp}"
    args.func(args)


if __name__ == "__main__":
    main()
