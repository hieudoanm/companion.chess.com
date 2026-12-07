"""Opening book built from lichess-org/chess-openings ECO lines.

The vendored ``openings.tsv`` (``eco<TAB>name<TAB>pgn``, ~3.9k lines)
is compiled once into a map from played-move prefixes to the
statistically most common continuation. Lookup is by exact UCI move
sequence — transpositions simply miss the book and fall back to the
policy, which is the desired behaviour.
"""

import io
from collections import Counter
from pathlib import Path

import chess
import chess.pgn

DEFAULT_BOOK = Path(__file__).parent / "openings.tsv"


def _uci_line(pgn_movetext: str) -> list[str]:
    """SAN movetext -> UCI sequence (empty on parse failure)."""
    try:
        game = chess.pgn.read_game(io.StringIO(pgn_movetext))
    except ValueError:
        return []
    if game is None:
        return []
    return [m.uci() for m in game.mainline_moves()]


class OpeningBook:
    """Prefix -> most common continuation, over ECO move sequences."""

    def __init__(self, tsv_path: str | Path = DEFAULT_BOOK):
        # key: tuple of uci moves played so far; value: uci -> count
        self.next: dict[tuple[str, ...], Counter] = {}
        n_lines = 0
        with open(tsv_path, encoding="utf-8") as fh:
            header = fh.readline()  # eco\tname\tpgn
            for line in fh:
                parts = line.rstrip("\n").split("\t")
                if len(parts) < 3:
                    continue
                seq = _uci_line(parts[2])
                if not seq:
                    continue
                n_lines += 1
                for i in range(len(seq)):
                    self.next.setdefault(tuple(seq[:i]), Counter())[seq[i]] += 1
        self.n_lines = n_lines

    def move(
        self, board: chess.Board, rng=None
    ) -> chess.Move | None:
        """Book move for this exact position, or None if off-book.

        With ``rng`` the continuation is sampled proportional to line
        frequency (restores opening diversity); without it the most
        common line wins deterministically.
        """
        counter = self.next.get(tuple(m.uci() for m in board.move_stack))
        if not counter:
            return None
        if rng is None:
            uci = max(counter.items(), key=lambda kv: (kv[1], kv[0]))[0]
        else:
            total = sum(counter.values())
            pick = rng.randrange(total)
            acc = 0
            uci = next(iter(counter))
            for cand, count in counter.items():
                acc += count
                if pick < acc:
                    uci = cand
                    break
        move = chess.Move.from_uci(uci)
        return move if move in board.legal_moves else None
