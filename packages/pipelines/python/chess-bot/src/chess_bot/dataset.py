"""Torch dataset over (fen, uci) player positions."""

import sys
import time
from pathlib import Path

import chess
import numpy as np
import torch
from torch.utils.data import Dataset

from .features import (
    board_to_features,
    legal_mask,
    move_to_index,
    POLICY_DIM,
)
from .games import iter_positions


PROGRESS_EVERY = 50_000


def load_positions(
    pgn_path: str | Path,
    player: str,
    limit: int = 0,
    sample: int = 0,
    seed: int = 0,
) -> list[tuple[str, str]]:
    """Load (fen, uci) positions; ``sample`` reservoir-samples N uniformly.

    Prints a heartbeat to stderr every ``PROGRESS_EVERY`` positions so
    long PGN parses don't look stuck.
    """
    import random

    rng = random.Random(seed) if sample > 0 else None
    reservoir: list[tuple[str, str]] | None = [] if sample > 0 else None
    positions: list[tuple[str, str]] = []
    seen = 0
    t0 = time.time()
    for pos in iter_positions(pgn_path, player, limit=limit):
        seen += 1
        if seen % PROGRESS_EVERY == 0:
            kept = len(reservoir) if reservoir is not None else len(positions)
            print(
                f"  … {seen:,} positions scanned, {kept:,} kept "
                f"({time.time() - t0:.0f}s)",
                file=sys.stderr,
                flush=True,
            )
        if reservoir is not None:
            if len(reservoir) < sample:
                reservoir.append(pos)
            else:
                j = rng.randrange(seen)
                if j < sample:
                    reservoir[j] = pos
        else:
            positions.append(pos)
    if reservoir is not None:
        positions = reservoir
    if not positions:
        raise ValueError(f"no moves found for {player!r} in {pgn_path}")
    return positions


class MoveDataset(Dataset):
    """Each item: (features[782], target_index, legal_mask[8192])."""

    def __init__(self, positions: list[tuple[str, str]]):
        self.positions = positions

    def __len__(self) -> int:
        return len(self.positions)

    def __getitem__(self, i: int):
        fen, uci = self.positions[i]
        board = chess.Board(fen)
        move = chess.Move.from_uci(uci)
        target = move_to_index(move)
        if target is None or move not in board.legal_moves:
            # Promotion edge cases or corrupt data — skip via zero target
            target = 0
        x = torch.from_numpy(board_to_features(board))
        mask = torch.from_numpy(legal_mask(board))
        return x, target, mask


def collate(batch):
    xs = torch.stack([b[0] for b in batch])
    ys = torch.tensor([b[1] for b in batch], dtype=torch.long)
    masks = torch.stack([b[2] for b in batch])
    return xs, ys, masks


def random_split(
    positions: list[tuple[str, str]], val_frac: float, seed: int = 0
) -> tuple[MoveDataset, MoveDataset]:
    rng = np.random.default_rng(seed)
    order = rng.permutation(len(positions))
    n_val = max(1, int(len(positions) * val_frac))
    val_idx, train_idx = order[:n_val], order[n_val:]
    train = [positions[i] for i in train_idx]
    val = [positions[i] for i in val_idx]
    return MoveDataset(train), MoveDataset(val)
