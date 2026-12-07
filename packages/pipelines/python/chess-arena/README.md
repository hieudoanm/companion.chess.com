# chess-arena

`chess-arena` uv project: pit two chess-bot ONNX models against each
other over a series of games.

## Usage

```bash
uv sync
uv run chess-arena match \
    --model-a models/hikaru/hikaru.onnx \
    --model-b models/magnuscarlsen/magnuscarlsen.onnx \
    --games 40
```

Trained bots live in `models/<username>/` (gitignored artifacts, produced
by `../chess-bot` `chess-bot train --out ../chess-arena/models/<user>/<user>.onnx`).
Each `.onnx` is a single self-contained file (weights embedded).

- Colours alternate each game (A is White on even games, Black on odd).
- `--search N` adds value-head lookahead on top of the policy:
  `0` = pure mimic (policy argmax only), `1` = 1-ply (score each move by
  `-V(child)`), `2` = 2-ply rollout (opponent replies with their top
  `--reply-k` policy moves — worst case for us — then evaluate).
  Default `1`. The policy log-prob stays in the score as a style prior
  (`--policy-weight`, `--value-weight`).
- `--mcts SIMS` runs PUCT Monte-Carlo search instead of `--search`:
  policy supplies move priors, the value head evaluates leaves, moves
  are chosen by visit count (or sampled ∝ visits^1/T under
  `--temperature`). This is the AlphaZero recipe the two-head export was
  built for — the main lever for playing strength vs. pure mimicry.
  `--mcts-c-puct` tunes exploration (default 1.5). ~32 sims ≈ 30 ms/move.
- `--book TSV` plays opening-book moves while the game follows a known
  ECO line (default: bundled `openings.tsv` — ~3.9k lines from
  lichess-org/chess-openings; `--book off` disables). Book moves are
  chosen by line frequency and recorded per game as `BookMoves` in the
  PGN + `book_moves` in `series.json`. `--book-plies N` caps how deep
  the book may dictate (default 0 = until the line runs out).
- `--temperature T` samples moves from the score distribution instead of
  greedy argmax — raises variety, lowers peak strength.
- `--max-plies N` caps game length (default 300 → draw).
- `--gifs` also renders each game to `games/<series>/game-NN.gif`.
- Each game is written as PGN plus a `series.json` summary under
  `results/<a>-vs-<b>-<timestamp>/`.
- Identical game lines (deterministic policies) are played once and
  counted as duplicates — `series.json` reports `unique_games` and
  `duplicates_skipped`.

## Tournaments (round-robin)

```bash
uv run chess-arena tournament \
    --model models/hikaru/hikaru.onnx \
    --model models/magnuscarlsen/magnuscarlsen.onnx \
    --model models/gmwso/gmwso.onnx \
    --games 40 --temperature 1.0
```

Every pair of `--model` bots plays `games` games (colours alternate).
Pair series land in `results/tournament-<ts>/<a>-vs-<b>/` and a
`standings.json` + printed table ranks players by points
(win=1, draw=0.5; tiebreak: wins).

## Rendering replays

```bash
# one PGN -> one GIF
uv run chess-arena render --pgn game-01.pgn --out game-01.gif

# a whole results/ series -> games/<series-name>/game-NN.gif
uv run chess-arena render --dir results/hikaru-vs-magnuscarlsen-20261206-180128
```

GIFs are one frame per ply (startpos + every move, last move
highlighted), `--size` px (default 400), `--delay` ms per ply
(default 700). Requires `rsvg-convert` on PATH (already used for this
repo's asset pipeline). `games/` and `results/` are gitignored.

## Evaluating games

```bash
# Stockfish (UCI) scores every position; per-move centipawn loss
uv run chess-arena eval --dir results/hikaru-vs-magnuscarlsen-20261206-180128
uv run chess-arena eval --pgn game-01.pgn --depth 15
```

Writes `evals/<series>/game-NN.json` (per-move eval, best move, loss)
plus `summary.json` (per-player moves / mistakes / blunders / avg loss).
Requires `stockfish` on PATH (or `--engine`). Mimic bots optimise style
overlap, not tactics — expect high cp loss vs. real masters.

## Model contract

Bots must be `chess-bot` **v2** ONNX exports: inputs `planes [B,26,8,8]`

- `mask [B,8192]`, outputs `probs [B,8192]` + `value [B]`. `features.py`
  here is a copy of `../chess-bot/src/chess_bot/features.py` — the
  encoding is the wire format; keep them in sync (tests pin the
  dimensions). v1 models (782-dim `features`, probs-only) are
  incompatible — retrain with the current chess-bot.

## Commands

```bash
uv run pytest -q
uv run chess-arena match --model-a A.onnx --model-b B.onnx --games 40
uv run chess-arena tournament --model A.onnx --model B.onnx --model C.onnx --games 20
```
