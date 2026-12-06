"""Torch dataset over (fen, uci, score) player positions."""

import sys
import time
from pathlib import Path

import chess
import numpy as np
import torch
from torch.utils.data import Dataset

from .features import (
    board_to_planes,
    legal_mask,
    move_to_index,
    POLICY_DIM,
)
from .games import iter_position_groups


PROGRESS_EVERY = 50_000


def load_positions(
    pgn_path: str | Path,
    player: str,
    limit: int = 0,
    sample: int = 0,
    seed: int = 0,
    time_control: set[str] | None = None,
    with_game_ids: bool = False,
):
    """Load (fen, uci, score) positions; ``sample`` reservoir-samples N uniformly.

    ``score`` is the game result for the side to move (+1/-1/0) — the
    value-head target. Prints a heartbeat to stderr every
    ``PROGRESS_EVERY`` positions so long PGN parses don't look stuck.
    With ``with_game_ids=True`` returns ``(positions, game_ids)`` — the
    id of the source game per position, for leakage-free splitting.
    """
    import random

    rng = random.Random(seed) if sample > 0 else None
    reservoir: list[tuple[tuple[str, str, float], int]] | None = (
        [] if sample > 0 else None
    )
    positions: list[tuple[str, str, float]] = []
    gids: list[int] = []
    stats: dict = {}
    seen = 0
    t0 = time.time()
    for gid, game_positions, _ucis in iter_position_groups(
        pgn_path, player, time_control=time_control, stats=stats
    ):
        for pos in game_positions:
            fen, uci, score, _ply = pos
            item = (fen, uci, score)
            seen += 1
            if limit and seen > limit:
                break
            if seen % PROGRESS_EVERY == 0:
                kept = len(reservoir) if reservoir is not None else len(positions)
                print(
                    f"  … {seen:,} positions scanned, {kept:,} kept "
                    f"({stats.get('games', 0):,} games, "
                    f"{time.time() - t0:.0f}s)",
                    file=sys.stderr,
                    flush=True,
                )
            if reservoir is not None:
                if len(reservoir) < sample:
                    reservoir.append((item, gid))
                else:
                    j = rng.randrange(seen)
                    if j < sample:
                        reservoir[j] = (item, gid)
            else:
                positions.append(item)
                gids.append(gid)
        if limit and seen >= limit:
            break
    if reservoir is not None:
        pairs = reservoir
        positions = [p for p, _g in pairs]
        gids = [g for _p, g in pairs]
    if not positions:
        raise ValueError(f"no moves found for {player!r} in {pgn_path}")
    print(
        f"  games: {stats.get('used', 0):,} used / "
        f"{stats.get('games', 0):,} scanned "
        f"({time.time() - t0:.0f}s)",
        file=sys.stderr,
        flush=True,
    )
    if with_game_ids:
        return positions, gids
    return positions


class MoveDataset(Dataset):
    """Each item: (planes[26,8,8], target_index, legal_mask[8192], value)."""

    def __init__(self, positions: list[tuple[str, str, float]]):
        self.positions = positions

    def __len__(self) -> int:
        return len(self.positions)

    def __getitem__(self, i: int):
        fen, uci, score = self.positions[i]
        board = chess.Board(fen)
        move = chess.Move.from_uci(uci)
        target = move_to_index(move)
        if target is None or move not in board.legal_moves:
            # Promotion edge cases or corrupt data — skip via zero target
            target = 0
        x = torch.from_numpy(board_to_planes(board))
        mask = torch.from_numpy(legal_mask(board))
        return x, target, mask, torch.tensor(score, dtype=torch.float32)


def collate(batch):
    xs = torch.stack([b[0] for b in batch])
    ys = torch.tensor([b[1] for b in batch], dtype=torch.long)
    masks = torch.stack([b[2] for b in batch])
    vs = torch.stack([b[3] for b in batch])
    return xs, ys, masks, vs


def random_split(
    positions: list[tuple[str, str, float]],
    val_frac: float,
    seed: int = 0,
) -> tuple[MoveDataset, MoveDataset]:
    rng = np.random.default_rng(seed)
    order = rng.permutation(len(positions))
    n_val = max(1, int(len(positions) * val_frac))
    val_idx, train_idx = order[:n_val], order[n_val:]
    train = [positions[i] for i in train_idx]
    val = [positions[i] for i in val_idx]
    return MoveDataset(train), MoveDataset(val)


def game_split(
    positions: list[tuple[str, str, float]],
    game_ids: list[int],
    val_frac: float,
    seed: int = 0,
) -> tuple[MoveDataset, MoveDataset]:
    """Split by whole games — no position of a game leaks across sides."""
    gids = np.array(game_ids)
    unique = np.unique(gids)
    rng = np.random.default_rng(seed)
    rng.shuffle(unique)
    n_val_games = max(1, int(round(len(unique) * val_frac)))
    val_gids = set(unique[:n_val_games].tolist())
    val_mask = np.array([g in val_gids for g in gids])
    train = [p for p, m in zip(positions, val_mask) if not m]
    val = [p for p, m in zip(positions, val_mask) if m]
    if not train or not val:
        raise ValueError("game_split produced an empty side — more games needed")
    return MoveDataset(train), MoveDataset(val)
