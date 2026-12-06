"""Board encoding and move-index space for the player-mimic policy model.

Input features (782 dims, float32):
    768  piece-square one-hot — 12 planes (white P,N,B,R,Q,K then black)
          × 64 squares, a1 = index 0
      1  side to move (0 = white, 1 = black)
      4  castling rights (KQkq)
      8  en-passant file one-hot (8 = none)
      1  fullmove number / 100

Policy space (8192 dims):
    0..4095    quiet moves — from_square * 64 + to_square
    4096..8191 promotions — 16 promotion-source pawn squares
               (rank 2 + rank 7) × 64 to-squares × 4 promo pieces
               index = 4096 + from_idx * 256 + to * 4 + promo_idx
"""

import chess
import numpy as np

PIECE_ORDER = [
    chess.PAWN,
    chess.KNIGHT,
    chess.BISHOP,
    chess.ROOK,
    chess.QUEEN,
    chess.KING,
]

FEATURE_DIM = 768 + 1 + 4 + 8 + 1
QUIET_DIM = 64 * 64
PROMO_FROM = list(range(8, 16)) + list(range(48, 56))  # rank2 + rank7 pawns
PROMO_DIM = len(PROMO_FROM) * 64 * 4
POLICY_DIM = QUIET_DIM + PROMO_DIM

PROMO_IDX = {
    chess.KNIGHT: 0,
    chess.BISHOP: 1,
    chess.ROOK: 2,
    chess.QUEEN: 3,
}
PROMO_PIECE = {v: k for k, v in PROMO_IDX.items()}

CASTLE_MASKS = [chess.BB_A1, chess.BB_H1, chess.BB_A8, chess.BB_H8]


def board_to_features(board: chess.Board) -> np.ndarray:
    """Encode a position as a fixed-size float32 vector."""
    x = np.zeros(FEATURE_DIM, dtype=np.float32)

    for square, piece in board.piece_map().items():
        color_offset = 0 if piece.color else 6
        plane = color_offset + PIECE_ORDER.index(piece.piece_type)
        x[plane * 64 + square] = 1.0

    x[768] = 1.0 if board.turn == chess.BLACK else 0.0
    for i, bit in enumerate(CASTLE_MASKS):
        if board.castling_rights & bit:
            x[769 + i] = 1.0
    if board.ep_square is not None:
        x[773 + chess.square_file(board.ep_square)] = 1.0
    # ep "none" = all-zero ep planes; slot 781 is fullmove/100
    x[781] = min(board.fullmove_number, 200) / 100.0
    return x


def move_to_index(move: chess.Move) -> int | None:
    """Map a legal move to its policy index, or None if unencodable."""
    if move.promotion is None:
        return move.from_square * 64 + move.to_square
    try:
        from_idx = PROMO_FROM.index(move.from_square)
    except ValueError:
        return None
    return QUIET_DIM + from_idx * 256 + move.to_square * 4 + PROMO_IDX[move.promotion]


def index_to_move(index: int) -> chess.Move | None:
    """Inverse of move_to_index — returns a pseudo-legal Move."""
    if index < 0 or index >= POLICY_DIM:
        return None
    if index < QUIET_DIM:
        return chess.Move(index // 64, index % 64)
    rem = index - QUIET_DIM
    from_idx, rest = divmod(rem, 256)
    to, promo = divmod(rest, 4)
    return chess.Move(
        PROMO_FROM[from_idx], to, promotion=PROMO_PIECE[promo]
    )


def legal_mask(board: chess.Board) -> np.ndarray:
    """Float32 mask (8192,) — 1.0 on indices of currently legal moves."""
    mask = np.zeros(POLICY_DIM, dtype=np.float32)
    for move in board.legal_moves:
        idx = move_to_index(move)
        if idx is not None:
            mask[idx] = 1.0
    return mask


def masked_policy(probs: np.ndarray, board: chess.Board) -> np.ndarray:
    """Zero out illegal moves and renormalise — safe top-k/pick helper."""
    legal = legal_mask(board).astype(bool)
    out = np.where(legal, probs, 0.0)
    total = out.sum()
    return out / total if total > 0 else out


# ---------------------------------------------------------------------------
# Plane encoding for the CNN policy+value net — the v2 ONNX contract.
# 26 channels × 8×8, row 0 = rank 8 (black's back rank), a1 = (7, 0).
#   0-5    white P,N,B,R,Q,K      6-11  black P,N,B,R,Q,K
#   12     side to move (1 = black)
#   13-16  castling rights K,Q,k,q (constant planes)
#   17-24  en-passant file one-hot (constant planes)
#   25     fullmove number / 200 (constant plane)
#
# MUST stay byte-identical to chess_bot.features.board_to_planes.
# ---------------------------------------------------------------------------

N_PLANES = 26


def board_to_planes(board: chess.Board) -> np.ndarray:
    """Encode a position as a [26, 8, 8] float32 tensor."""
    x = np.zeros((N_PLANES, 8, 8), dtype=np.float32)
    for square, piece in board.piece_map().items():
        rank, file = chess.square_rank(square), chess.square_file(square)
        offset = 0 if piece.color else 6
        x[offset + PIECE_ORDER.index(piece.piece_type), 7 - rank, file] = 1.0
    if board.turn == chess.BLACK:
        x[12] = 1.0
    for i, bit in enumerate(CASTLE_MASKS):
        if board.castling_rights & bit:
            x[13 + i] = 1.0
    if board.ep_square is not None:
        x[17 + chess.square_file(board.ep_square)] = 1.0
    x[25] = min(board.fullmove_number, 200) / 200.0
    return x
