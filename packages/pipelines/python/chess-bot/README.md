# chess-bot

`chess-bot-pipeline` uv project: a chess.com player's game archive →
move-policy model exported as **ONNX**, mimicking that player's style.

## Pipeline

1. `../../data/download.py --player <user>` — fetches monthly archives
   into `../../data/players/<user>/` (`games.pgn` is the canonical record)
2. `chess-bot stats --player <user>` — game/move counts
3. `chess-bot train --player <user>` — trains `PolicyValueNet` (CNN
   policy + value heads) on the player's positions, writes `bot.pt` +
   `bot.onnx`
4. `chess-bot predict --model bot.onnx --fen <FEN>` — top-k moves
5. `chess-bot play --model bot.onnx --player <user>` — replays their
   games and reports top-1 agreement (the mimicry metric)

## Model

`PolicyValueNet` — a small CNN trunk over board planes with two heads:

- **policy head** `[batch, 8192]` — masked softmax over the player's
  actual move choices (this is what preserves their style)
- **value head** `[batch]` — tanh score in [-1, 1]: expected game result
  for the side to move, trained on game outcomes (wins/draws/losses)

ONNX contract (v2):

- **Input** `planes` `[batch, 26, 8, 8]` — 12 piece planes + side-to-move
  - 4 castling + 8 en-passant file + move-number planes
- **Input** `mask` `[batch, 8192]` — legal-move mask over the policy space
- **Outputs** `probs` `[batch, 8192]` (illegal moves ~0) + `value`
  `[batch]` — self-contained for any onnxruntime-compatible runtime

Policy index space (`features.py`): quiet moves `from*64+to` (0–4095),
promotions `4096 + from_idx*256 + to*4 + promo` over 16 promotion-source
pawn squares × 4 promo pieces.

## Commands

```bash
uv sync
uv run pytest -q
uv run chess-bot stats  --player Hikaru
uv run chess-bot train  --player Hikaru --epochs 3 --out hikaru.onnx
uv run chess-bot predict --model hikaru.onnx --fen "<FEN>"
uv run chess-bot play   --model hikaru.onnx --player Hikaru --sample 500
```

`stats`, `train`, and `play` accept `--time-control` to keep only games of
given speed classes (comma-separated: `bullet,blitz,rapid`; default:
`rapid`). Buckets follow the PGN `TimeControl` header: bullet <3min,
blitz 3–10min, rapid 10–60min; ≥60min ("classical") and unset `-`
("correspondence") games are always excluded.

## Conventions

- Python 3.14 (`.python-version`) — onnxruntime has no cp315 wheels yet;
  do not bump past 3.14 without checking `onnxruntime` support.
- `*.onnx` / `*.pt` / `features.csv` are gitignored artifacts.
- Trained bots are per-player; keep `--out` names distinct.
- `play` agreement is a style-overlap metric, not strength — the value
  head + arena search (`chess-arena --search`) is what adds tactics.
