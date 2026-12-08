# AGENTS.md — packages/pipelines/python/chess-bot

`chess-bot-pipeline` uv project: chess.com player archives → policy+value
model → ONNX bot mimicking that player. `README.md` has the pipeline
overview; `../../data/` owns the downloader.

## Structure

- `src/chess_bot/features.py` — board → 782-dim features (legacy) **and**
  `board_to_planes` [26,8,8] (v2 contract); move ↔ index over the
  8192-dim policy space (4096 quiet + 4096 promotion slots);
  `legal_mask`
- `src/chess_bot/games.py` — PGN iteration, per-player colour matching;
  `iter_position_groups` yields `(gid, [(fen,uci,score,ply)], ucis)` per
  game — `score` = game result for the side to move (+1/-1/0), the
  value-head target; skips SetUp/FEN games; `iter_positions` flattens it
- `src/chess_bot/dataset.py` — `MoveDataset`/`collate`; `game_split`
  splits by whole game (no leakage); `load_positions`
  reservoir-samples with a stderr progress heartbeat and optional
  per-position game ids
- `src/chess_bot/model.py` — `PolicyValueNet` (CNN) +
  `ResNetPolicyValueNet` (`--arch`), same heads/ONNX contract; masked CE
  - smooth-L1 value loss; `train_model` (cosine/plateau LR, early stop,
    resume via checkpoint dict), `evaluate_model` (top-1/3/5 + CE),
    `export_onnx`
- `src/chess_bot/baseline.py` — statistical baselines (global move,
  exact-position, opening-book) scored on held-out games
- `src/chess_bot/analyze.py` — Stockfish cp-loss over the player's own
  games, bucketed by phase/state/colour (engine = reference, not
  teacher) + `label_games` per-position evals → JSONL value labels
  for `train --value-labels` (engine-_informed_ value head)
- `src/chess_bot/report.py` — matplotlib loss/accuracy curves from
  `*.train.json`
- `src/chess_bot/inference.py` — `OnnxPolicy`: onnxruntime session,
  `evaluate`/`probs`/`value`/`top_moves` for a `chess.Board`
- `src/chess_bot/cli.py` — `chess-bot stats|baseline|train|predict|play|
analyze|label|report`
- `tests/` — unit tests over synthetic positions (no dataset needed)

## Data contract

- Input: `../../data/games/players/<user>/games.pgn` (or `--games PATH`);
  produced by `../../data/games/download.py`. Player colour is matched
  case-insensitively on PGN `White`/`Black` headers.
- Output: `bot.pt` (full train checkpoint — resume with `--resume`) +
  `bot.onnx` + `bot.train.json` (config/history/val metrics), all
  gitignored.
- ONNX contract v2: inputs `planes` `[B,26,8,8]` + `mask` `[B,8192]`,
  outputs `probs` `[B,8192]` + `value` `[B]` (tanh, side-to-move score).
  Any onnxruntime-compatible runtime can play the bot.
- **v1 models (782-dim `features` input, probs-only output) are
  incompatible** — retrain or keep old `.onnx` files out of chess-arena.

## Commands

```bash
uv sync
uv run pytest -q
uv run chess-bot baseline --player <user> --max-games 5000
uv run chess-bot train    --player <user> --sample 400000 --epochs 4
uv run chess-bot play     --model bot.onnx --player <user> --sample 500
uv run chess-bot analyze  --player <user> --depth 12   # needs stockfish
uv run chess-bot label    --player <user> --depth 10 --out labels.jsonl
uv run chess-bot train    --player <user> --value-labels labels.jsonl
uv run chess-bot report   --train-json bot.train.json --out reports/
```

## Conventions

- Python **3.14** (`.python-version`, `requires-python <3.15`) —
  onnxruntime has no cp315 wheels; revisit when it does.
- Feature/policy dims are fixed constants in `features.py` — changing
  them invalidates every exported `.onnx`; bump the pipeline version.
- `board_to_planes` must stay byte-identical to the copy in
  `../chess-arena/src/chess_arena/features.py` — it is the wire format.
- The policy head learns the player's _move choices_ (style); the value
  head learns _outcomes_. Search lives in chess-arena, not here.
- `play`/`baseline` top-k agreement measures style mimicry, not playing
  strength — the NN must beat `baseline` top-1 to have learned anything;
  `analyze` cp-loss is the objective-strength yardstick.

## Validation

`uv run pytest -q` must pass without a dataset; `chess-bot train` on a
real `games.pgn` should show decreasing `val_loss`/`val_vloss` and
produce a loadable `bot.onnx` (verify with `onnxruntime` or
`chess-bot predict`).
