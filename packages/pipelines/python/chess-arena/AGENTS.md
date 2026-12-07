# AGENTS.md — packages/pipelines/python/chess-arena

`chess-arena` uv project: run series of games between two chess-bot ONNX
models. Inference-only — no torch dependency.

## Structure

- `src/chess_arena/features.py` — **copy** of chess-bot's board/move
  encoding (26×8×8 planes + 8192-dim policy space). This is the wire
  contract for `.onnx` bots — must stay in sync with
  `../chess-bot/src/chess_bot/features.py`
- `src/chess_arena/policy.py` — `OnnxPolicy`: onnxruntime session,
  `evaluate` (probs+value), `choose_move` (greedy argmax, temperature
  sampling, `--search` 1/2-ply value lookahead blended with a
  policy-prior weight, or `--mcts` PUCT search — policy priors +
  value-head leaves, visit-count move choice)
- `src/chess_arena/book.py` — `OpeningBook`: vendored lichess ECO TSV →
  prefix→continuation map; `play_game` consults it before the policy
  (`--book`, default on; `--book off` disables)
- `src/chess_arena/game.py` — `play_game`: one game to mate/stalemate/
  move-limit draw, returns `chess.pgn.Game`
- `src/chess_arena/render.py` — PGN → animated board GIF: `chess.svg`
  per ply → `rsvg-convert` (system binary, same as asset pipeline) →
  Pillow GIF. One frame per position, last move highlighted
- `src/chess_arena/eval.py` — Stockfish (UCI via `chess.engine`) per-ply
  eval + centipawn loss; per-game JSON + series `summary.json`
- `src/chess_arena/cli.py` — `chess-arena match|render|eval`
- `tests/` — game-loop + encoding tests with stub policies (no ONNX
  fixture needed)

## Commands

```bash
uv sync
uv run pytest -q
uv run chess-arena match --model-a A.onnx --model-b B.onnx --games 40
uv run chess-arena render --dir results/<series>   # -> games/<series>/*.gif
uv run chess-arena eval --dir results/<series>     # -> evals/<series>/ (needs stockfish)
```

## Conventions

- Python **3.14** (`<3.15`) — onnxruntime has no cp315 wheels.
- Bots are `chess-bot` ONNX exports only; the arena does not train.
- Results land in gitignored `results/` — PGNs + `series.json`.
- Greedy (temperature 0) self-play between identical models is a draw
  machine; use `--temperature` or distinct models for real series.

## Validation

`uv run pytest -q` must pass; `chess-arena match` on two real `.onnx`
bots should produce `results/*/series.json` with 40 game entries.
