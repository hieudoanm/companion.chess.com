# AGENTS.md — packages/pipelines/python/chess-bot

`chess-bot-pipeline` uv project: chess.com player archives → move-policy
model → ONNX bot mimicking that player. `README.md` has the pipeline
overview; `../../data/` owns the downloader.

## Structure

- `src/chess_bot/features.py` — board → 782-dim features; move ↔ index
  over the 8192-dim policy space (4096 quiet + 4096 promotion slots);
  `legal_mask`
- `src/chess_bot/games.py` — PGN iteration, per-player colour matching,
  `(fen, uci)` position stream
- `src/chess_bot/dataset.py` — `MoveDataset`/`random_split`/`collate`;
  `load_positions` resolves the default `../../data/players/<user>/games.pgn`
- `src/chess_bot/model.py` — `PolicyNet` (782→512→512→8192 MLP), masked
  CE loss, `train_model`, `export_onnx`
- `src/chess_bot/inference.py` — `OnnxPolicy`: onnxruntime session,
  `probs`/`top_moves` for a `chess.Board`
- `src/chess_bot/cli.py` — `chess-bot stats|train|predict|play`
- `tests/` — unit tests over synthetic positions (no dataset needed)

## Data contract

- Input: `../../data/players/<user>/games.pgn` (or `--games PATH`);
  produced by `../../data/download.py`. Player colour is matched
  case-insensitively on PGN `White`/`Black` headers.
- Output: `bot.pt` + `bot.onnx` (gitignored), metrics on stdout.
- ONNX contract: inputs `features` `[B,782]` + `mask` `[B,8192]`,
  output `probs` `[B,8192]` — probabilities already zeroed on illegal
  moves. Any onnxruntime-compatible runtime can play the bot.

## Commands

```bash
uv sync
uv run pytest -q
uv run chess-bot train --player <user> --epochs 3
uv run chess-bot play  --model bot.onnx --player <user> --sample 500
```

## Conventions

- Python **3.14** (`.python-version`, `requires-python <3.15`) —
  onnxruntime has no cp315 wheels; revisit when it does.
- Feature/policy dims are fixed constants in `features.py` — changing
  them invalidates every exported `.onnx`; bump the pipeline version.
- `play` top-1 agreement measures style mimicry, not playing strength.

## Validation

`uv run pytest -q` must pass without a dataset; `chess-bot train` on a
real `games.pgn` should show decreasing `val_loss` and produce a
loadable `bot.onnx` (verify with `onnxruntime` or `chess-bot predict`).
