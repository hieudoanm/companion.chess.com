"""``chess-bot`` CLI — download stats, train, and evaluate player-mimic bots."""

from __future__ import annotations

import argparse
import json
import random
import shutil
import sys
from collections import Counter
from pathlib import Path

import chess
import numpy as np
import torch

from . import baseline as bl
from . import dataset as ds
from . import model as mdl
from .games import (
    TC_CLASSES,
    iter_games,
    iter_position_groups,
    iter_positions,
    parse_time_controls,
    player_color,
    time_control_class,
)
from .inference import OnnxPolicy
from .features import legal_mask, move_to_index

DEFAULT_DATA = Path(__file__).resolve().parents[4] / "data" / "games" / "players"


def default_games(player: str) -> Path:
    return DEFAULT_DATA / player.lower() / "games.pgn"


def cmd_stats(args: argparse.Namespace) -> None:
    games_path = Path(args.games) if args.games else default_games(args.player)
    tcs = parse_time_controls(args.time_control)
    n_games = 0
    results = {"1-0": 0, "0-1": 0, "1/2-1/2": 0}
    colors: Counter = Counter()
    for game in iter_games(games_path):
        if tcs is not None and (
            time_control_class(game.headers.get("TimeControl", "")) not in tcs
        ):
            continue
        color = player_color(game, args.player)
        if color is None:
            continue
        n_games += 1
        result = game.headers.get("Result", "")
        if result in results:
            results[result] += 1
        colors["white" if color == chess.WHITE else "black"] += 1

    positions = 0
    unique_fens: set[str] = set()
    unique_moves: set[str] = set()
    move_counts: Counter = Counter()
    plies: list[int] = []
    for _gid, game_positions, ucis in iter_position_groups(
        games_path, args.player, time_control=tcs
    ):
        plies.append(len(ucis))
        for fen, uci, _score, _ply in game_positions:
            positions += 1
            unique_fens.add(fen.rsplit(" ", 2)[0])
            unique_moves.add(uci)
            move_counts[uci] += 1
            if args.limit and positions >= args.limit:
                break
        if args.limit and positions >= args.limit:
            break

    scope = f" [{args.time_control}]" if args.time_control else ""
    print(f"{args.player}{scope}: {n_games} games, {positions:,} moves")
    print(f"  record: {results}")
    print(f"  colours: {dict(colors)}")
    if plies:
        print(
            f"  game length: mean {np.mean(plies):.0f} plies "
            f"(min {min(plies)}, max {max(plies)})"
        )
    print(
        f"  unique positions: {len(unique_fens):,}  "
        f"unique moves: {len(unique_moves):,}"
    )
    print("  top moves: " + ", ".join(f"{m}×{c}" for m, c in move_counts.most_common(10)))


def cmd_train(args: argparse.Namespace) -> None:
    games_path = Path(args.games) if args.games else default_games(args.player)
    positions, gids = ds.load_positions(
        str(games_path),
        args.player,
        limit=args.limit,
        sample=args.sample,
        time_control=parse_time_controls(args.time_control),
        with_game_ids=True,
    )
    print(f"{len(positions)} training positions from {games_path}")

    if args.value_labels:
        labels = {}
        for line in Path(args.value_labels).read_text().splitlines():
            if line.strip():
                row = json.loads(line)
                labels[row["fen"]] = row["value"]
        covered = sum(1 for f, _u, _s in positions if f in labels)
        positions = [
            (f, u, labels.get(f, s)) for f, u, s in positions
        ]
        print(
            f"engine value labels: {covered:,}/{len(positions):,} "
            f"positions from {args.value_labels}"
        )

    train_set, val_set = ds.game_split(
        positions, gids, val_frac=args.val_frac, seed=args.seed
    )
    print(
        f"split by game: {len(train_set)} train / {len(val_set)} val positions "
        f"({len(set(gids))} games, no leakage)"
    )

    init_state = None
    if args.resume:
        init_state = torch.load(args.resume, map_location="cpu", weights_only=True)
        saved_arch = init_state.get("arch")
        if saved_arch and saved_arch != args.arch:
            print(f"checkpoint arch={saved_arch}, overriding --arch {args.arch}")
            args.arch = saved_arch
        print(f"resuming from {args.resume} (epoch {init_state['epoch']})")
    net, history, ckpt = mdl.train_model(
        train_set,
        val_set,
        epochs=args.epochs,
        lr=args.lr,
        batch_size=args.batch_size,
        device=args.device,
        seed=args.seed,
        value_weight=args.value_weight,
        arch=args.arch,
        scheduler=args.scheduler,
        patience=args.patience,
        init_state=init_state,
    )
    ckpt["config"] = {
        k: v for k, v in vars(args).items() if k not in ("func",)
    }

    device = next(net.parameters()).device.type
    metrics = mdl.evaluate_model(net, val_set, device=device)
    print(
        f"val top-1={metrics['top1']:.4f} top-3={metrics['top3']:.4f} "
        f"top-5={metrics['top5']:.4f} ce={metrics['ce']:.4f} (n={metrics['n']:,})"
    )

    out = Path(args.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    pt_path = out.with_suffix(".pt")
    torch.save(ckpt, pt_path)
    mdl.export_onnx(net, str(out))
    train_json = out.with_suffix(".train.json")
    train_json.write_text(
        json.dumps({"config": ckpt["config"], "history": history,
                    "val_metrics": metrics}, indent=2) + "\n"
    )
    print(f"saved {pt_path}, {out}, {train_json}")
    final = history[-1]
    print(f"final val_acc={final['val_acc']:.4f} val_loss={final['val_loss']:.4f}")


def cmd_predict(args: argparse.Namespace) -> None:
    policy = OnnxPolicy(args.model)
    board = chess.Board(args.fen)
    for move, prob in policy.top_moves(board, k=args.top):
        print(f"{move.uci():<8} {prob:.4f}  {board.san(move)}")


def cmd_play(args: argparse.Namespace) -> None:
    """Replay the player's games; report top-k agreement + move NLL."""
    policy = OnnxPolicy(args.model)
    games_path = Path(args.games) if args.games else default_games(args.player)
    hits = np.zeros(5, dtype=np.int64)
    nll_sum = 0.0
    total = 0
    sampled = 0
    for fen, uci, _ in iter_positions(
        games_path,
        args.player,
        time_control=parse_time_controls(args.time_control),
    ):
        if args.sample and sampled >= args.sample:
            break
        sampled += 1
        board = chess.Board(fen)
        actual = chess.Move.from_uci(uci)
        idx = move_to_index(actual)
        if idx is None or actual not in board.legal_moves:
            continue
        probs = policy.probs(board)
        legal_idx = np.flatnonzero(legal_mask(board).astype(bool))
        p_actual = float(probs[idx])
        order = legal_idx[np.argsort(-probs[legal_idx])]
        rank = int(np.flatnonzero(order == idx)[0]) + 1
        total += 1
        nll_sum += -np.log(max(p_actual, 1e-12))
        for k in range(5):
            if rank <= k + 1:
                hits[k] += 1
    if total == 0:
        print(f"{args.player}: no positions evaluated")
        return
    print(
        f"{args.player}: {total:,} moves | "
        f"top-1 {hits[0] / total:.1%}  top-3 {hits[2] / total:.1%}  "
        f"top-5 {hits[4] / total:.1%}  mean_nll {nll_sum / total:.3f}"
    )


def _sample_groups(
    games_path: Path, player: str, max_games: int, seed: int, tcs
) -> list:
    """Reservoir-sample whole game groups (keeps positions+uci lists)."""
    rng = random.Random(seed)
    reservoir: list = []
    seen = 0
    for group in iter_position_groups(games_path, player, time_control=tcs):
        seen += 1
        if max_games <= 0 or len(reservoir) < max_games:
            reservoir.append(group)
        else:
            j = rng.randrange(seen)
            if j < max_games:
                reservoir[j] = group
    return reservoir


def _split_groups(groups: list, val_frac: float, seed: int):
    gids = sorted({g[0] for g in groups})
    rng = random.Random(seed)
    rng.shuffle(gids)
    n_val = max(1, int(round(len(gids) * val_frac)))
    val_gids = set(gids[:n_val])
    train = [g for g in groups if g[0] not in val_gids]
    test = [g for g in groups if g[0] in val_gids]
    return train, test


def cmd_baseline(args: argparse.Namespace) -> None:
    """Score statistical baselines on held-out games."""
    games_path = Path(args.games) if args.games else default_games(args.player)
    groups = _sample_groups(
        games_path, args.player, args.max_games, args.seed,
        parse_time_controls(args.time_control),
    )
    if not groups:
        raise SystemExit(f"no games found for {args.player!r} in {games_path}")
    train_groups, test_groups = _split_groups(groups, args.val_frac, args.seed)
    models = [bl.GlobalMove(), bl.ExactPosition(), bl.OpeningBook()]
    for m in models:
        m.fit(train_groups)
    rows = bl.evaluate_baselines(models, test_groups)
    print(
        f"{args.player}: {len(train_groups)} train / {len(test_groups)} test games"
    )
    print(f"  {'model':<16} {'coverage':>8} {'top1':>8}")
    for r in rows:
        print(f"  {r['model']:<16} {r['coverage']:>8.1%} {r['top1']:>8.1%}")


def cmd_analyze(args: argparse.Namespace) -> None:
    """Stockfish-eval the player's historical moves (cp loss by phase/state)."""
    import chess.engine

    from . import analyze as az

    engine_path = shutil.which("stockfish") or args.engine
    if not engine_path:
        raise SystemExit("stockfish not found on PATH (or --engine)")
    games_path = Path(args.games) if args.games else default_games(args.player)
    engine = chess.engine.SimpleEngine.popen_uci(engine_path)
    try:
        report = az.analyze_games(
            games_path,
            args.player,
            engine,
            depth=args.depth,
            max_positions=args.sample,
            time_control=parse_time_controls(args.time_control),
        )
    finally:
        engine.quit()
    az.print_report(report)
    if args.out:
        Path(args.out).write_text(json.dumps(report, indent=2) + "\n")
        print(f"wrote {args.out}")


def cmd_label(args: argparse.Namespace) -> None:
    """Stockfish-eval every training position -> value-label JSONL."""
    import chess.engine

    from . import analyze as az

    engine_path = shutil.which("stockfish") or args.engine
    if not engine_path:
        raise SystemExit("stockfish not found on PATH (or --engine)")
    games_path = Path(args.games) if args.games else default_games(args.player)
    engine = chess.engine.SimpleEngine.popen_uci(engine_path)
    try:
        n = az.label_games(
            games_path,
            args.player,
            engine,
            depth=args.depth,
            max_positions=args.sample,
            time_control=parse_time_controls(args.time_control),
            out=args.out,
        )
    finally:
        engine.quit()
    print(f"wrote {n:,} labels for {args.player}", file=sys.stderr)


def cmd_report(args: argparse.Namespace) -> None:
    """Plot train/val curves from a *.train.json metrics file."""
    from . import report as rp

    written = rp.plot_history(args.train_json, args.out)
    for p in written:
        print(f"wrote {p}")


def main() -> None:
    parser = argparse.ArgumentParser(prog="chess-bot", description=__doc__)
    sub = parser.add_subparsers(dest="command", required=True)

    def add_player(p: argparse.ArgumentParser) -> None:
        p.add_argument("--player", required=True, help="chess.com username")
        p.add_argument(
            "--games",
            default=None,
            help="games.pgn path (default: ../../data/games/players/<user>/games.pgn)",
        )
        p.add_argument("--limit", type=int, default=0, help="max positions")
        p.add_argument(
            "--time-control",
            default="rapid",
            metavar="CLASSES",
            help="comma-separated time controls to keep: "
            + ",".join(TC_CLASSES)
            + " (default: rapid)",
        )

    p_stats = sub.add_parser("stats", help="game/move counts for a player")
    add_player(p_stats)
    p_stats.set_defaults(func=cmd_stats)

    p_train = sub.add_parser("train", help="train a mimic bot -> ONNX")
    add_player(p_train)
    p_train.add_argument(
        "--sample",
        type=int,
        default=0,
        help="reservoir-sample N positions uniformly (0 = all)",
    )
    p_train.add_argument("--epochs", type=int, default=3)
    p_train.add_argument("--value-weight", type=float, default=1.0)
    p_train.add_argument("--lr", type=float, default=1e-3)
    p_train.add_argument("--batch-size", type=int, default=256)
    p_train.add_argument("--val-frac", type=float, default=0.05)
    p_train.add_argument("--seed", type=int, default=0)
    p_train.add_argument("--device", default="cpu")
    p_train.add_argument(
        "--arch", choices=["cnn", "resnet"], default="cnn",
        help="policy network architecture",
    )
    p_train.add_argument(
        "--scheduler", choices=["cosine", "plateau", "none"], default="cosine",
        help="LR schedule (cosine steps per-batch; plateau per-epoch)",
    )
    p_train.add_argument(
        "--patience", type=int, default=0,
        help="early-stop epochs without val_loss improvement (0 = off)",
    )
    p_train.add_argument(
        "--resume", default=None,
        help="checkpoint .pt from a previous train run to continue",
    )
    p_train.add_argument(
        "--value-labels",
        default=None,
        help="JSONL from `chess-bot label` — engine evals replace the "
        "game-result value target where a FEN matches",
    )
    p_train.add_argument("--out", default="bot.onnx")
    p_train.set_defaults(func=cmd_train)

    p_pred = sub.add_parser("predict", help="top moves for a FEN")
    p_pred.add_argument("--model", required=True)
    p_pred.add_argument("--fen", required=True)
    p_pred.add_argument("--top", type=int, default=5)
    p_pred.set_defaults(func=cmd_predict)

    p_play = sub.add_parser("play", help="replay games, measure agreement")
    add_player(p_play)
    p_play.add_argument("--model", required=True)
    p_play.add_argument(
        "--sample", type=int, default=0, help="max positions (0 = all)"
    )
    p_play.set_defaults(func=cmd_play)

    p_base = sub.add_parser(
        "baseline", help="score statistical baselines on held-out games"
    )
    add_player(p_base)
    p_base.add_argument(
        "--max-games", type=int, default=5000,
        help="reservoir-sample at most N games (0 = all)",
    )
    p_base.add_argument("--val-frac", type=float, default=0.1)
    p_base.add_argument("--seed", type=int, default=0)
    p_base.set_defaults(func=cmd_baseline)

    p_an = sub.add_parser(
        "analyze", help="Stockfish-eval the player's historical moves"
    )
    add_player(p_an)
    p_an.add_argument("--depth", type=int, default=12)
    p_an.add_argument(
        "--sample", type=int, default=0, help="max positions (0 = all)"
    )
    p_an.add_argument("--engine", default=None, help="stockfish binary path")
    p_an.add_argument("--out", default=None, help="write JSON report here")
    p_an.set_defaults(func=cmd_analyze)

    p_lab = sub.add_parser(
        "label", help="Stockfish-eval positions -> value-label JSONL "
        "(for train --value-labels)"
    )
    add_player(p_lab)
    p_lab.add_argument("--depth", type=int, default=12)
    p_lab.add_argument(
        "--sample", type=int, default=0, help="max positions (0 = all)"
    )
    p_lab.add_argument("--engine", default=None, help="stockfish binary path")
    p_lab.add_argument(
        "--out", default=None,
        help="output file (default: stdout)",
    )
    p_lab.set_defaults(func=cmd_label)

    p_rep = sub.add_parser("report", help="plot curves from *.train.json")
    p_rep.add_argument("--train-json", required=True)
    p_rep.add_argument("--out", default=".")
    p_rep.set_defaults(func=cmd_report)

    args = parser.parse_args()
    args.func(args)


if __name__ == "__main__":
    main()
