# chess-bot

`chess-bot-pipeline` uv project: a chess.com player's game archive →
move-policy model exported as **ONNX**, mimicking that player's style.

## Pipeline

1. `../../data/download.py --player <user>` — fetches monthly archives
   into `../../data/players/<user>/` (`games.pgn` is the canonical record)
2. `chess-bot stats --player <user>` — game/move counts
3. `chess-bot train --player <user>` — trains `PolicyNet` on the player's
   positions, writes `bot.pt` + `bot.onnx`
4. `chess-bot predict --model bot.onnx --fen <FEN>` — top-k moves
5. `chess-bot play --model bot.onnx --player <user>` — replays their
   games and reports top-1 agreement (the mimicry metric)

## Model

- **Input** `features` `[batch, 782]` — 768 piece-square one-hot +
  side-to-move + castling + en-passant + move number
- **Input** `mask` `[batch, 8192]` — legal-move mask over the policy space
- **Output** `probs` `[batch, 8192]` — softmax over legal moves only
  (illegal moves get ~0 probability; the mask is an input so the graph
  is self-contained for any runtime)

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

## Conventions

- Python 3.14 (`.python-version`) — onnxruntime has no cp315 wheels yet;
  do not bump past 3.14 without checking `onnxruntime` support.
- `*.onnx` / `*.pt` / `features.csv` are gitignored artifacts.
- Trained bots are per-player; keep `--out` names distinct.
- `play` agreement is a style-overlap metric, not strength — a mimic bot
  should score well below an engine and that is expected.
