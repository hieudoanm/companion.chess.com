# chess-bot

`chess-bot-pipeline` uv project: a chess.com player's game archive →
move-policy model exported as **ONNX**, mimicking that player's style.

## Pipeline

1. `../../data/games/download.py --player <user>` — fetches monthly archives
   into `../../data/games/players/<user>/` (`games.pgn` is the canonical record)
2. `chess-bot stats --player <user>` — dataset report (games, positions,
   unique positions/moves, colour split, top moves)
3. `chess-bot baseline --player <user>` — statistical reference models
   (global move frequency, exact-position lookup, opening book) scored
   on held-out games — the floor the NN must beat
4. `chess-bot train --player <user>` — trains a policy+value net on
   game-level-split positions, writes `bot.pt` (resume checkpoint) +
   `bot.onnx` + `bot.train.json` (config/history/val metrics)
5. `chess-bot predict --model bot.onnx --fen <FEN>` — top-k moves
6. `chess-bot play --model bot.onnx --player <user>` — replays their
   games and reports top-1/3/5 agreement + mean NLL (mimicry metrics)
7. `chess-bot analyze --player <user>` — Stockfish pass over their
   historical moves: centipawn loss by phase, game state, and colour
8. `chess-bot report --train-json bot.train.json` — loss/accuracy plots
9. `chess-bot label --player <user>` — Stockfish-eval every training
   position -> JSONL; feed to `train --value-labels` for an
   engine-distilled value head (position quality instead of game
   outcome — denser signal for arena search/MCTS)

## Model

Two architectures share the same heads and ONNX contract (`--arch`):

- `cnn` (default) — `PolicyValueNet`: 3-conv trunk → policy 8192 +
  value scalar
- `resnet` — `ResNetPolicyValueNet`: 6 residual blocks (96 ch) → same
  heads; use for the architecture comparison experiments

Both have two heads:

- **policy head** `[batch, 8192]` — masked softmax over the player's
  actual move choices (this is what preserves their style)
- **value head** `[batch]` — tanh score in [-1, 1]: expected game result
  for the side to move, trained on game outcomes (wins/draws/losses);
  `--value-labels` swaps the target for Stockfish evals
  (`clip(cp/1000)`) where a FEN matches — keep the two runs separate

Training details: positions are split **by whole game** (`game_split`)
so no game leaks across train/val; cosine LR schedule by default
(`--scheduler plateau|none`), optional early stopping (`--patience`),
and `--resume bot.pt` continues an interrupted run (arch is read from
the checkpoint).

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
uv run chess-bot stats    --player Hikaru
uv run chess-bot baseline --player Hikaru --max-games 5000
uv run chess-bot train    --player Hikaru --epochs 3 --out hikaru.onnx
uv run chess-bot train    --player Hikaru --arch resnet --patience 2
uv run chess-bot predict  --model hikaru.onnx --fen "<FEN>"
uv run chess-bot play     --model hikaru.onnx --player Hikaru --sample 500
uv run chess-bot analyze  --player Hikaru --depth 12 --sample 2000
uv run chess-bot label    --player Hikaru --depth 10 --out hikaru.labels.jsonl
uv run chess-bot train    --player Hikaru --value-labels hikaru.labels.jsonl
uv run chess-bot report   --train-json hikaru.train.json --out reports/
```

`stats`, `train`, `play`, `baseline`, `analyze`, and `label` accept
`--time-control` to keep only games of given speed classes
(comma-separated: `bullet,blitz,rapid`; default: `rapid`). Buckets
follow the PGN `TimeControl` header: bullet <3min, blitz 3–10min,
rapid 10–60min; ≥60min ("classical") and unset `-` ("correspondence")
games are always excluded — pass `--time-control ""` to disable the
filter entirely.

## Conventions

- Python 3.14 (`.python-version`) — onnxruntime has no cp315 wheels yet;
  do not bump past 3.14 without checking `onnxruntime` support.
- `*.onnx` / `*.pt` / `*.train.json` / `features.csv` are gitignored
  artifacts. `bot.pt` is a full training checkpoint (model + optimizer +
  history), not just weights — `--resume` it to continue training.
- Trained bots are per-player; keep `--out` names distinct.
- `play` agreement is a style-overlap metric, not strength — compare it
  against `baseline` top-1 and `analyze` cp-loss before claiming the NN
  learned anything; the value head + arena search (`chess-arena
--search`) is what adds tactics.
