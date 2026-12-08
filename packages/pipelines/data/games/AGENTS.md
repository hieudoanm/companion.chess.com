# AGENTS.md — packages/pipelines/data/games

chess.com public-API game archive downloader. See `README.md`.

## Rules

- **Never commit `players/`** — downloaded archives are gitignored and
  re-fetchable. Tracked payload is `download.py`, docs, and this file.
- `download.py` is a `uv run --script` (`requests` dep) — no project env.
- Month caches are `games-YYYY-MM.pgn` (the `/pgn` endpoint returns ready
  PGN text); legacy `games-YYYY-MM.json` files are still consumed when
  assembling `games.pgn`.
- The chess.com API is unauthenticated and rate-limited (~100 req/min for
  heavy use); archives are fetched sequentially with a small delay. Do not
  add parallelism or credential handling.
- Archive JSON has `games[]` with `pgn`, `white{username,result,rating}`,
  `black{...}`, `time_control`, `end_time`, `rated`, `eco`. The PGN is the
  canonical game record — loaders in `../python` should parse PGN, not the
  JSON metadata.
- The player's colour varies per game — match `white.username` /
  `black.username` case-insensitively against the requested player.
