# AGENTS.md — packages/pipelines/python/chess-bot

`chess-bot-pipeline` uv project: chess.com player archives → policy+value
model → ONNX bot mimicking that player. `README.md` has the pipeline
overview; `../../data/` owns the downloader.

## Structure

- `src/chess_bot/features.py` — board → 782-dim features (legacy) **and**
  `board_to_planes` [26,8,8] (v2 contract); move ↔ index over the
  8192-dim policy space (4096 quiet + 4096 promotion slots);
  `legal_mask`
- `src/chess_bot/games.py` — PGN iteration, per-player colour matching,
  `(fen, uci, score)` position stream — `score` = game result for the
  side to move (+1/-1/0), the value-head target; skips SetUp/FEN games
- `src/chess_bot/dataset.py` — `MoveDataset`/`random_split`/`collate`;
  `load_positions` reservoir-samples with a stderr progress heartbeat
- `src/chess_bot/model.py` — `PolicyValueNet` (CNN trunk → policy 8192 +
  value scalar heads), masked CE + smooth-L1 value loss, `train_model`,
  `export_onnx`
- `src/chess_bot/inference.py` — `OnnxPolicy`: onnxruntime session,
  `evaluate`/`probs`/`value`/`top_moves` for a `chess.Board`
- `src/chess_bot/cli.py` — `chess-bot stats|train|predict|play`
- `tests/` — unit tests over synthetic positions (no dataset needed)

## Data contract

- Input: `../../data/players/<user>/games.pgn` (or `--games PATH`);
  produced by `../../data/download.py`. Player colour is matched
  case-insensitively on PGN `White`/`Black` headers.
- Output: `bot.pt` + `bot.onnx` (gitignored), metrics on stdout.
- ONNX contract v2: inputs `planes` `[B,26,8,8]` + `mask` `[B,8192]`,
  outputs `probs` `[B,8192]` + `value` `[B]` (tanh, side-to-move score).
  Any onnxruntime-compatible runtime can play the bot.
- **v1 models (782-dim `features` input, probs-only output) are
  incompatible** — retrain or keep old `.onnx` files out of chess-arena.

## Commands

```bash
uv sync
uv run pytest -q
uv run chess-bot train --player <user> --sample 400000 --epochs 4
uv run chess-bot play  --model bot.onnx --player <user> --sample 500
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
- `play` top-1 agreement measures style mimicry, not playing strength.

## Validation

`uv run pytest -q` must pass without a dataset; `chess-bot train` on a
real `games.pgn` should show decreasing `val_loss`/`val_vloss` and
produce a loadable `bot.onnx` (verify with `onnxruntime` or
`chess-bot predict`).
