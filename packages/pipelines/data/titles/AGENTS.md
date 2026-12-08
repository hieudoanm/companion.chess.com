# AGENTS.md — packages/pipelines/data/titles

chess.com titled-player collector → `chess-titles.docslite`. See `README.md`.

## Rules

- `collect.py` is a `uv run --script` (`requests` dep) — no project env.
- Requires the `docslite` CLI on PATH; all writes go through
  `docslite insert-many` in batches of 200. Do not add the Python SDK as a
  dependency — the CLI is the interface.
- The chess.com API is unauthenticated and rate-limited (~100 req/min);
  fetches are sequential with `--delay` (default 0.4s). Do not add
  parallelism or credential handling.
- `titled` is rebuilt wholesale each run (10 requests); `players`/`stats`
  resume via `docslite distinct players username` — keep that skip logic
  or re-runs refetch everything.
- `*.docslite` is gitignored — the database is derived data, never commit.
