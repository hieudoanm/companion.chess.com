"""Single-game loop between two policies."""

import random
from typing import Protocol

import chess
import chess.pgn


class Policy(Protocol):
    name: str

    def choose_move(
        self,
        board: chess.Board,
        temperature: float = 0.0,
        rng: random.Random | None = None,
    ) -> chess.Move: ...


def play_game(
    policy_white: Policy,
    policy_black: Policy,
    max_plies: int = 300,
    temperature: float = 0.0,
    seed: int = 0,
    book=None,
    book_plies: int = 0,
) -> chess.pgn.Game:
    """Play one game to completion; policies alternate by side to move.

    ``book`` (an ``OpeningBook``) dictates moves while the played line is
    a known ECO continuation — for the first ``book_plies`` plies, or
    indefinitely when ``book_plies <= 0``. Off-book positions fall back
    to the policies immediately.
    """
    rng = random.Random(seed)
    board = chess.Board()
    game = chess.pgn.Game()
    game.headers["Event"] = "chess-arena"
    game.headers["Site"] = "chess-arena"
    game.headers["White"] = policy_white.name
    game.headers["Black"] = policy_black.name
    game.headers["Result"] = "*"

    node = game
    plies = 0
    book_moves = 0
    # claim_draw=True ends the game on claimable draws too (threefold,
    # fifty-move) instead of letting them run to the move limit
    while not board.is_game_over(claim_draw=True) and plies < max_plies:
        move = None
        if book is not None and (book_plies <= 0 or plies < book_plies):
            move = book.move(board, rng)
        if move is not None:
            book_moves += 1
        else:
            policy = policy_white if board.turn == chess.WHITE else policy_black
            move = policy.choose_move(board, temperature=temperature, rng=rng)
        board.push(move)
        node = node.add_variation(move)
        plies += 1

    game.headers["BookMoves"] = str(book_moves)

    if board.is_game_over(claim_draw=True):
        result = board.result(claim_draw=True)
    else:
        # move-limit draw
        result = "1/2-1/2"
    game.headers["Result"] = result
    game.headers["Termination"] = (
        "normal" if plies < max_plies else "move-limit"
    )
    return game


def pgn_string(game: chess.pgn.Game) -> str:
    return str(game)
