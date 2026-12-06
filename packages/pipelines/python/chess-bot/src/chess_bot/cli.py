"""``chess-bot`` CLI — download stats, train, and evaluate player-mimic bots."""

from __future__ import annotations

import argparse
from pathlib import Path

import chess
import torch

from . import dataset as ds
from . import model as mdl
from .games import (
    TC_CLASSES,
    iter_games,
    iter_positions,
    parse_time_controls,
    time_control_class,
)
from .inference import OnnxPolicy

DEFAULT_DATA = Path(__file__).resolve().parents[4] / "data" / "players"


def default_games(player: str) -> Path:
    return DEFAULT_DATA / player.lower() / "games.pgn"


def cmd_stats(args: argparse.Namespace) -> None:
    games_path = Path(args.games) if args.games else default_games(args.player)
    tcs = parse_time_controls(args.time_control)
    n_games = 0
    results = {"1-0": 0, "0-1": 0, "1/2-1/2": 0}
    for game in iter_games(games_path):
        if tcs is not None and (
            time_control_class(game.headers.get("TimeControl", "")) not in tcs
        ):
            continue
        n_games += 1
        result = game.headers.get("Result", "")
        if result in results:
            results[result] += 1
    positions = list(
        iter_positions(games_path, args.player, limit=args.limit, time_control=tcs)
    )
    scope = f" [{args.time_control}]" if args.time_control else ""
    print(f"{args.player}{scope}: {n_games} games, {len(positions)} moves")
    print(f"  record: {results}")


def cmd_train(args: argparse.Namespace) -> None:
    games_path = Path(args.games) if args.games else default_games(args.player)
    positions = ds.load_positions(
        str(games_path),
        args.player,
        limit=args.limit,
        sample=args.sample,
        time_control=parse_time_controls(args.time_control),
    )
    print(f"{len(positions)} training positions from {games_path}")

    train_set, val_set = ds.random_split(
        positions, val_frac=args.val_frac, seed=args.seed
    )
    net, history = mdl.train_model(
        train_set,
        val_set,
        epochs=args.epochs,
        lr=args.lr,
        batch_size=args.batch_size,
        device=args.device,
        seed=args.seed,
        value_weight=args.value_weight,
    )

    out = Path(args.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    pt_path = out.with_suffix(".pt")
    torch.save(net.state_dict(), pt_path)
    mdl.export_onnx(net, str(out))
    print(f"saved {pt_path} and {out}")
    final = history[-1]
    print(f"final val_acc={final['val_acc']:.4f} val_loss={final['val_loss']:.4f}")


def cmd_predict(args: argparse.Namespace) -> None:
    policy = OnnxPolicy(args.model)
    board = chess.Board(args.fen)
    for move, prob in policy.top_moves(board, k=args.top):
        print(f"{move.uci():<8} {prob:.4f}  {board.san(move)}")


def cmd_play(args: argparse.Namespace) -> None:
    """Replay the player's games; report top-1 agreement with their moves."""
    policy = OnnxPolicy(args.model)
    games_path = Path(args.games) if args.games else default_games(args.player)
    agree = total = 0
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
        top = policy.top_moves(board, k=1)
        total += 1
        if top and top[0][0] == actual:
            agree += 1
    print(
        f"{args.player}: bot matched {agree}/{total} moves "
        f"({agree / max(total, 1):.1%} top-1 agreement)"
    )


def main() -> None:
    parser = argparse.ArgumentParser(prog="chess-bot", description=__doc__)
    sub = parser.add_subparsers(dest="command", required=True)

    def add_player(p: argparse.ArgumentParser) -> None:
        p.add_argument("--player", required=True, help="chess.com username")
        p.add_argument(
            "--games",
            default=None,
            help="games.pgn path (default: ../../data/players/<user>/games.pgn)",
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

    args = parser.parse_args()
    args.func(args)


if __name__ == "__main__":
    main()
